from dotenv import load_dotenv
from pathlib import Path
import os
import re
import json
import uuid
import hmac
import hashlib
import secrets
import random
import asyncio
import logging
import time
import smtplib
from urllib.parse import urlencode
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict, Any
import bcrypt
import jwt
import httpx
import asyncpg
from fastapi import FastAPI, APIRouter, Request, HTTPException, Depends, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from starlette.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr

from profit_lock import (
    ALLOWED_PROFIT_LOCK_PCTS,
    normalize_side,
    normalize_margin_mode,
    get_mmr_for_leverage,
    calc_unrealized_pnl,
    calc_liq_price,
    compute_cross_pool_metrics,
    normalize_tp_targets,
    is_target_triggered,
    compute_close_settlement,
)
from mexc_feed import (
    create_mexc_router,
    start_mexc_live_sync,
    stop_mexc_live_sync,
    get_cached_exchange_prices,
    has_active_price_override,
    get_real_global_price,
    get_real_global_volume,
    apply_override_to_price,
    apply_override_to_volume,
    set_coin_override,
    return_coin_to_normal,
    clear_coin_override,
    export_override_record,
    load_overrides_from_records,
    get_coin_override_snapshot,
    get_all_overrides_snapshot,
    fetch_symbol_klines,
    fetch_symbol_coin_info,
    sync_live_tickers,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ------------------------------------------------------------------ DB (Supabase / PostgreSQL)
DATABASE_URL = os.environ.get("DATABASE_URL") or os.environ.get("SUPABASE_DB_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is required (SUPABASE_DB_URL or DATABASE_URL)")

_POOL: Optional[asyncpg.Pool] = None


async def _init_conn(conn: asyncpg.Connection):
    await conn.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")
    await conn.set_type_codec("json", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")


async def get_pool() -> asyncpg.Pool:
    global _POOL
    if _POOL is None:
        kwargs = dict(dsn=DATABASE_URL, min_size=1, max_size=15, timeout=15, command_timeout=20, statement_cache_size=0, init=_init_conn)
        low = DATABASE_URL.lower()
        if "localhost" not in low and "127.0.0.1" not in low and "sslmode" not in low:
            kwargs["ssl"] = "require"
        _POOL = await asyncpg.create_pool(**kwargs)
    return _POOL


async def db_fetchrow(q: str, *args) -> Optional[dict]:
    pool = await get_pool()
    async with pool.acquire() as c:
        r = await c.fetchrow(q, *args)
        return dict(r) if r else None


async def db_fetch(q: str, *args) -> List[dict]:
    pool = await get_pool()
    async with pool.acquire() as c:
        rows = await c.fetch(q, *args)
        return [dict(r) for r in rows]


async def db_execute(q: str, *args):
    pool = await get_pool()
    async with pool.acquire() as c:
        return await c.execute(q, *args)


async def db_scalar(q: str, *args):
    pool = await get_pool()
    async with pool.acquire() as c:
        return await c.fetchval(q, *args)


# ------------------------------------------------------------------ App
app = FastAPI(title="AuraX API")
api_router = APIRouter(prefix="/api")


class WSManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict):
        dead = []
        for ws in list(self.active):
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


ws_manager = WSManager()

SIM_SAMPLES = [
    {"ntype": "deposit", "message": "قام مستخدم بإيداع 3,200 USDT عبر شبكة TRC20"},
    {"ntype": "withdraw", "message": "تمت معالجة سحب بقيمة 1,500 USDT عبر شبكة ERC20"},
    {"ntype": "market", "message": "ارتفاع حاد في حجم التداول على BTC/USDT"},
    {"ntype": "deposit", "message": "إيداع 0.45 BTC تم تأكيده بنجاح"},
    {"ntype": "market", "message": "إدراج جديد متاح الآن على منصة AuraX"},
    {"ntype": "system", "message": "مرحباً بك في منصة AuraX للتداول الرقمي."},
]


async def sim_events():
    while True:
        await asyncio.sleep(12)
        try:
            await ws_manager.broadcast({"type": "notification", **random.choice(SIM_SAMPLES)})
        except asyncio.CancelledError:
            break
        except Exception:
            pass


async def log_admin(admin: dict, action: str, target_user_id=None, target_email=None, details=None):
    await db_execute(
        "INSERT INTO admin_logs (id, admin_email, action, target_user_id, target_email, details, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7)",
        f"log_{uuid.uuid4().hex[:10]}",
        admin.get("email"),
        action,
        target_user_id,
        target_email,
        details or {},
        datetime.now(timezone.utc).isoformat(),
    )


async def log_capital_flow(
    user_id: str,
    pair: str,
    currency: str,
    flow_type: str,
    amount: float,
    note: str = "",
):
    try:
        await db_execute(
            "INSERT INTO futures_capital_flow (id, user_id, pair, currency, flow_type, amount, note, created_at) "
            "VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
            f"cfl_{uuid.uuid4().hex[:10]}",
            user_id,
            pair or "",
            (currency or "USDT").strip().upper(),
            flow_type,
            round(float(amount or 0.0), 8),
            note or "",
            datetime.now(timezone.utc).isoformat(),
        )
    except Exception as exc:
        logger.warning(f"log_capital_flow warning: {exc}")


logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("aurax")

JWT_SECRET = os.environ.get("JWT_SECRET", "aurax-dev-secret-change-me")
JWT_ALGORITHM = "HS256"
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://txfbymcnrccquwshxgxe.supabase.co").rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.environ.get(
    "SUPABASE_PUBLISHABLE_KEY",
    os.environ.get("SUPABASE_ANON_KEY", "sb_publishable_E7bbkcNhvU0Wd1xpMthbg_eYJETwu"),
)
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()

VAPID_PUBLIC_KEY = os.environ.get("VAPID_PUBLIC_KEY", "").strip()
VAPID_PRIVATE_KEY_RAW = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
VAPID_SUBJECT = os.environ.get("VAPID_SUBJECT", "mailto:support@aurax.io").strip()

EMAIL_FROM = os.environ.get("EMAIL_FROM", "").strip()

SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_PASS = (os.environ.get("SMTP_PASS") or os.environ.get("SMTP_PASSWORD") or "").strip()
SMTP_FROM = (EMAIL_FROM or os.environ.get("SMTP_FROM") or SMTP_USER).strip()
BRAND_NAME = (os.environ.get("BRAND_NAME") or os.environ.get("EMAIL_FROM_NAME") or "AuraX").strip()
BRAND_LOGO_URL = os.environ.get("BRAND_LOGO_URL", "").strip()
FRONTEND_URL = os.environ.get("FRONTEND_URL", "").strip().rstrip("/")

# Optional automated on-chain crypto payout via MEXC Withdraw API
MEXC_API_KEY = os.environ.get("MEXC_API_KEY", "").strip()
MEXC_API_SECRET = os.environ.get("MEXC_API_SECRET", "").strip()
AUTO_CRYPTO_PAYOUT_ENABLED = os.environ.get("AUTO_CRYPTO_PAYOUT_ENABLED", "false").strip().lower() in (
    "1",
    "true",
    "yes",
)

MEXC_NETWORK_MAP = {
    "TRC20": "TRC20",
    "ERC20": "ERC20",
    "BEP20": "BEP20(BSC)",
    "SOL": "SOL",
    "BTC": "BTC",
    "POLYGON": "MATIC",
}


async def execute_mexc_withdraw(coin: str, network: str, address: str, amount: float) -> Dict[str, Any]:
    """Send real on-chain crypto withdrawal to any external wallet/exchange via MEXC Spot v3 API."""
    if not MEXC_API_KEY or not MEXC_API_SECRET:
        raise RuntimeError("مفاتيح MEXC_API_KEY و MEXC_API_SECRET غير مضبوطة في متغيرات البيئة (.env)")

    coin_up = (coin or "USDT").strip().upper()
    net_up = (network or "TRC20").strip().upper()
    mexc_net = MEXC_NETWORK_MAP.get(net_up, net_up)
    ts = int(time.time() * 1000)

    params = {
        "coin": coin_up,
        "network": mexc_net,
        "address": address.strip(),
        "amount": f"{float(amount):.8f}".rstrip("0").rstrip("."),
        "timestamp": ts,
        "recvWindow": 10000,
    }
    query_str = urlencode(params)
    sig = hmac.new(MEXC_API_SECRET.encode("utf-8"), query_str.encode("utf-8"), hashlib.sha256).hexdigest()
    url = f"https://api.mexc.com/api/v3/capital/withdraw?{query_str}&signature={sig}"
    headers = {
        "X-MEXC-APIKEY": MEXC_API_KEY,
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, headers=headers)
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400 or (isinstance(data, dict) and data.get("code") and int(data.get("code")) != 0):
            err_msg = data.get("msg") or data.get("message") or resp.text or f"HTTP {resp.status_code}"
            raise RuntimeError(f"MEXC Withdraw Error: {err_msg}")
        tx_id = str(data.get("id") or data.get("withdrawId") or data.get("txId") or "")
        return {"ok": True, "tx_id": tx_id, "raw": data}


def _normalize_vapid_private_key(raw_val: str) -> str:
    val = (raw_val or "").strip()
    if not val:
        return ""
    if "\\n" in val and "\n" not in val:
        val = val.replace("\\n", "\n")
    return val


VAPID_PRIVATE_KEY = _normalize_vapid_private_key(VAPID_PRIVATE_KEY_RAW)


def _ensure_ephemeral_vapid_if_missing():
    global VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
    if VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY:
        return
    try:
        import base64
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives import serialization

        priv_key = ec.generate_private_key(ec.SECP256R1())
        priv_pem = priv_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        ).decode("utf-8")
        pub_raw = priv_key.public_key().public_bytes(
            encoding=serialization.Encoding.X962,
            format=serialization.PublicFormat.UncompressedPoint,
        )
        pub_b64 = base64.urlsafe_b64encode(pub_raw).decode("utf-8").rstrip("=")
        VAPID_PRIVATE_KEY = priv_pem
        VAPID_PUBLIC_KEY = pub_b64
        logger.warning("VAPID keys were not set in env; generated temporary runtime VAPID keys")
    except Exception as exc:
        logger.warning(f"Could not generate fallback VAPID keys: {exc}")


# ================================================================== EMAIL DEPOSIT NOTIFICATIONS
def _normalize_logo_url(raw_url: str) -> str:
    u = (raw_url or "").strip()
    if not u:
        return ""
    if u.startswith(("https://", "http://")):
        return u
    return f"https://{u.lstrip('/')}"


def build_deposit_email_html(
    username: str,
    amount_str: str,
    currency: str,
    timestamp_str: str,
    spot_balance_str: str,
) -> str:
    safe_user = username or "مستخدمنا العزيز"
    clean_logo = _normalize_logo_url(BRAND_LOGO_URL)
    logo_block = (
        f'<img src="{clean_logo}" alt="{BRAND_NAME}" width="56" height="56" '
        f'style="display:block;border-radius:12px;margin:0 auto 10px auto;" />'
        if clean_logo
        else ""
    )
    base_url = FRONTEND_URL or "#"

    return f"""<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>تأكيد إيداع الرصيد [{BRAND_NAME}]</title>
</head>
<body style="margin:0;padding:0;background-color:#0e0f12;font-family:Tahoma,Arial,sans-serif;color:#f3f4f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0f12;padding:20px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#16181d;border-radius:12px;overflow:hidden;border:1px solid #262a34;">
          <tr>
            <td align="center" style="background-color:#1c2436;padding:20px;">
              {logo_block}
              <div style="font-size:20px;font-weight:bold;color:#ffffff;">{BRAND_NAME}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;text-align:right;line-height:1.7;">
              <p style="margin:0 0 14px 0;font-size:15px;color:#e5e7eb;">
                عزيزي <strong>{safe_user}</strong>،
              </p>
              <p style="margin:0 0 18px 0;font-size:14px;color:#d1d5db;">
                لديك <strong>{currency}</strong> إيداع تم إضافته إلى رصيدك بنجاح. التفاصيل هي كما يلي:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#1f222a;border-radius:10px;border:1px solid #2e3340;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px;">
                    <div style="font-size:12px;color:#9ca3af;margin-bottom:4px;">مبلغ الإيداع:</div>
                    <div style="font-size:16px;font-weight:bold;color:#ffffff;margin-bottom:14px;">{amount_str} {currency}</div>

                    <div style="font-size:12px;color:#9ca3af;margin-bottom:4px;">وقت الإيداع:</div>
                    <div style="font-size:14px;font-weight:bold;color:#e5e7eb;margin-bottom:14px;">{timestamp_str}</div>

                    <div style="font-size:12px;color:#9ca3af;margin-bottom:4px;">رصيد الحساب الفوري:</div>
                    <div style="font-size:16px;font-weight:bold;color:#34d399;">{spot_balance_str} {currency}</div>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 18px 0;font-size:12px;color:#f87171;">
                تذكير: يرجى عدم مشاركة معلومات حسابك مع أي شخص.
              </p>
              <div style="text-align:center;font-size:12px;color:#9ca3af;border-top:1px solid #262a34;padding-top:14px;">
                <a href="{base_url}/support" style="color:#93c5fd;text-decoration:none;">الدعم</a>
                &nbsp;•&nbsp;
                <a href="{base_url}/markets" style="color:#93c5fd;text-decoration:none;">الأسواق</a>
                &nbsp;•&nbsp;
                <a href="{base_url}/wallet" style="color:#93c5fd;text-decoration:none;">المحفظة</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _send_smtp_email_sync(to_email: str, subject: str, html_body: str):
    if not SMTP_HOST or not SMTP_USER or not SMTP_PASS:
        return
    host_low = SMTP_HOST.lower()
    if "brevo" in host_low or "sendinblue" in host_low:
        return
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = SMTP_FROM or SMTP_USER
    msg["To"] = to_email
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    if SMTP_PORT == 465:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.login(SMTP_USER, SMTP_PASS)
            server.sendmail(SMTP_FROM or SMTP_USER, [to_email], msg.as_string())
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            server.sendmail(SMTP_FROM or SMTP_USER, [to_email], msg.as_string())


async def send_deposit_confirmation_email(
    to_email: str,
    username: str,
    added_amount: float,
    currency: str,
    spot_balance: float,
):
    if not to_email or float(added_amount or 0) <= 0:
        return
    if not SMTP_HOST or not SMTP_USER or not SMTP_PASS:
        return
    host_low = SMTP_HOST.lower()
    if "brevo" in host_low or "sendinblue" in host_low:
        return
    cur_up = (currency or "USDT").strip().upper()
    amt_str = f"{float(added_amount):g}"
    spot_str = f"{float(spot_balance or 0):g}"
    now_str = datetime.now(timezone(timedelta(hours=3))).strftime("%Y/%m/%d %H:%M:%S (UTC+3)")
    subject = f"تأكيد إيداع الرصيد [{BRAND_NAME}]"
    html_body = build_deposit_email_html(
        username=username or to_email.split("@")[0],
        amount_str=amt_str,
        currency=cur_up,
        timestamp_str=now_str,
        spot_balance_str=spot_str,
    )
    try:
        await asyncio.to_thread(_send_smtp_email_sync, to_email, subject, html_body)
    except Exception as exc:
        logger.warning(f"Failed sending deposit email to {to_email}: {exc}")


# ================================================================== PUSH / MOBILE NOTIFICATIONS
class PushSubscriptionIn(BaseModel):
    endpoint: str
    keys: Dict[str, Any] = {}
    user_agent: Optional[str] = None


class PushUnsubscribeIn(BaseModel):
    endpoint: str


async def _send_web_push_raw(sub_record: dict, title: str, body: str, url: str = "/wallet") -> bool:
    endpoint = (sub_record.get("endpoint") or "").strip()
    keys = sub_record.get("keys") or {}
    if not endpoint or not VAPID_PUBLIC_KEY or not VAPID_PRIVATE_KEY:
        return False
    payload = json.dumps(
        {
            "title": title,
            "body": body,
            "icon": "/icon-192.png",
            "badge": "/badge-a-96.png",
            "url": url,
        },
        ensure_ascii=False,
    )
    try:
        from pywebpush import webpush
    except ImportError:
        logger.warning("pywebpush is not installed; skipping WebPush delivery")
        return False

    def _sync_send():
        webpush(
            subscription_info={"endpoint": endpoint, "keys": keys},
            data=payload,
            vapid_private_key=VAPID_PRIVATE_KEY,
            vapid_claims={"sub": VAPID_SUBJECT},
            ttl=120,
        )

    try:
        await asyncio.to_thread(_sync_send)
        return True
    except Exception as exc:
        status_code = getattr(getattr(exc, "response", None), "status_code", None)
        if status_code in (404, 410):
            try:
                await db_execute("DELETE FROM push_subscriptions WHERE endpoint = $1", endpoint)
            except Exception:
                pass
        logger.warning(f"WebPush send failed for {endpoint[:45]}: {exc}")
        return False


async def send_mobile_notification_to_user(
    user_id: str,
    body: str,
    title: str = "AuraX",
    ntype: str = "deposit",
    url: str = "/wallet",
) -> int:
    _ensure_ephemeral_vapid_if_missing()
    now_iso = datetime.now(timezone.utc).isoformat()
    ntf_id = f"ntf_{uuid.uuid4().hex[:10]}"
    try:
        await db_execute(
            "INSERT INTO notifications (id, ntype, message, created_at) VALUES ($1,$2,$3,$4)",
            ntf_id,
            ntype,
            body,
            now_iso,
        )
    except Exception as exc:
        logger.warning(f"Failed saving notification row: {exc}")

    try:
        await ws_manager.broadcast(
            {
                "type": "push_notification",
                "target_user_id": user_id,
                "title": title,
                "body": body,
                "icon": "/icon-192.png",
                "badge": "/badge-a-96.png",
                "url": url,
                "ntype": ntype,
                "created_at": now_iso,
            }
        )
    except Exception as exc:
        logger.warning(f"WS notification error: {exc}")

    sub_count = 0
    try:
        subs = await db_fetch(
            "SELECT endpoint, keys FROM push_subscriptions WHERE user_id = $1",
            user_id,
        )
        sub_count = len(subs)
        for sub in subs:
            await _send_web_push_raw(sub, title=title, body=body, url=url)
    except Exception as exc:
        logger.warning(f"Push subscriptions lookup error: {exc}")

    return sub_count


async def _delayed_deposit_confirmed_notification(user_id: str, amount_str: str, currency: str):
    try:
        await asyncio.sleep(60)
        msg = (
            f"تم إيداع مبلغ {amount_str} {currency} في حسابك. "
            "تحقق من حسابك الآن واستمتع بتداول مربح"
        )
        await send_mobile_notification_to_user(
            user_id=user_id,
            title="AuraX",
            body=msg,
            ntype="deposit",
            url="/wallet",
        )
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        logger.error(f"60s deposit notification error: {exc}")


def schedule_balance_credit_notifications(user_id: str, added_amount: float, currency: str):
    cur_up = (currency or "USDT").strip().upper()
    amt_val = float(added_amount or 0)
    if amt_val <= 0:
        return
    amt_str = f"{amt_val:g}"
    now_sa = datetime.now(timezone(timedelta(hours=3))).strftime("%Y-%m-%d %H:%M")
    first_msg = f"تم لديك وديعة بمبلغ {amt_str} {cur_up} بتاريخ {now_sa}"

    asyncio.create_task(
        send_mobile_notification_to_user(
            user_id=user_id,
            title="AuraX",
            body=first_msg,
            ntype="deposit",
            url="/wallet",
        )
    )

    asyncio.create_task(
        _delayed_deposit_confirmed_notification(
            user_id=user_id,
            amount_str=amt_str,
            currency=cur_up,
        )
    )


# ================================================================== SUPABASE AUTH EMAIL
async def supabase_auth_request(
    method: str, path: str, payload: Optional[dict] = None, access_token: Optional[str] = None
) -> dict:
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(status_code=500, detail="إعدادات Supabase Auth غير مكتملة")
    headers = {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
    }
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    try:
        async with httpx.AsyncClient(timeout=12) as c:
            r = await c.request(method, f"{SUPABASE_URL}/auth/v1/{path.lstrip('/')}", headers=headers, json=payload or {})
            data = r.json() if r.content else {}
            if r.status_code >= 400:
                detail = data.get("msg") or data.get("message") or data.get("error_description") or data.get("error")
                raise HTTPException(status_code=400, detail=detail or "فشل طلب Supabase Auth")
            return data
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Supabase Auth error: {e}")
        raise HTTPException(status_code=502, detail="تعذر الاتصال بخدمة Supabase Auth")


async def supabase_current_user(access_token: str) -> Optional[dict]:
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=6) as c:
            r = await c.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "apikey": SUPABASE_PUBLISHABLE_KEY,
                    "Authorization": f"Bearer {access_token}",
                },
            )
            if r.status_code != 200:
                return None
            return r.json()
    except Exception:
        return None


async def delete_supabase_auth_user_by_email(email: str):
    """Best-effort removal from Supabase Auth if SUPABASE_SERVICE_ROLE_KEY is configured."""
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY or not email:
        return
    target = email.strip().lower()
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
    }
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(f"{SUPABASE_URL}/auth/v1/admin/users", params={"per_page": 200}, headers=headers)
            if r.status_code != 200:
                return
            payload = r.json() or {}
            users_list = payload.get("users") if isinstance(payload, dict) else payload
            for su in (users_list or []):
                if (su.get("email") or "").strip().lower() == target and su.get("id"):
                    await c.delete(f"{SUPABASE_URL}/auth/v1/admin/users/{su['id']}", headers=headers)
                    break
    except Exception as exc:
        logger.warning(f"Supabase Auth admin delete skipped for {target}: {exc}")


# ================================================================== AUTH, WALLET & CURRENCY HELPERS
USD_TO_SAR_RATE = float(os.environ.get("USD_TO_SAR_RATE", "3.75"))

SAUDI_BANKS = [
    {"id": "ALRAJHI", "name": "مصرف الراجحي (Al Rajhi Bank)"},
    {"id": "SNB", "name": "البنك الأهلي السعودي (SNB)"},
    {"id": "ALINMA", "name": "مصرف الإنماء (Alinma Bank)"},
    {"id": "RIYAD", "name": "بنك الرياض (Riyad Bank)"},
    {"id": "ALJAZIRA", "name": "بنك الجزيرة (Bank AlJazira)"},
    {"id": "ALBILAD", "name": "بنك البلاد (Bank Albilad)"},
    {"id": "BSF", "name": "البنك السعودي الفرنسي (Banque Saudi Fransi)"},
    {"id": "SAB", "name": "البنك السعودي الأول (SAB)"},
    {"id": "GIB", "name": "بنك الخليج الدولي - السعودية (GIB)"},
    {"id": "SABB_OTHER", "name": "بنك آخر معتمد في السعودية"},
]

DEFAULT_SAR_BANK_DETAILS = {
    "bank_id": "ALRAJHI",
    "bank_name": "مصرف الراجحي (Al Rajhi Bank)",
    "account_name": "شركة أوراكس للخدمات الرقمية",
    "account_number": "458000010006080123456",
    "iban": "SA0380000458608012345678",
    "transfer_purpose": "تحويل رسوم التحقق والخدمات الرقمية",
}


def _normalize_wallet_state(raw_balances: Optional[dict]) -> Dict[str, Any]:
    raw = dict(raw_balances or {})
    has_structured = isinstance(raw.get("_spot"), dict) or isinstance(raw.get("_futures"), dict)

    raw_spot = raw.get("_spot") if isinstance(raw.get("_spot"), dict) else {}
    raw_futures = raw.get("_futures") if isinstance(raw.get("_futures"), dict) else {}
    raw_withdrawable_in = raw.get("_withdrawable") if isinstance(raw.get("_withdrawable"), dict) else {}
    raw_trading_credit_in = raw.get("_trading_credit") if isinstance(raw.get("_trading_credit"), dict) else {}
    raw_fiat_in = raw.get("_fiat") if isinstance(raw.get("_fiat"), dict) else {}
    raw_prediction_in = raw.get("_prediction") if isinstance(raw.get("_prediction"), dict) else {}
    raw_cost_basis_in = raw.get("_spot_cost_basis") if isinstance(raw.get("_spot_cost_basis"), dict) else {}
    raw_spot_pnl_in = raw.get("_spot_pnl_log") if isinstance(raw.get("_spot_pnl_log"), list) else []

    spot: Dict[str, float] = {}
    futures: Dict[str, float] = {}
    fiat: Dict[str, float] = {}
    prediction: Dict[str, float] = {}

    if has_structured:
        for k, v in raw_spot.items():
            cur = str(k).strip().upper()
            if cur:
                spot[cur] = round(max(0.0, float(v or 0.0)), 8)
        for k, v in raw_futures.items():
            cur = str(k).strip().upper()
            if cur:
                futures[cur] = round(max(0.0, float(v or 0.0)), 8)
        for k, v in raw_fiat_in.items():
            cur = str(k).strip().upper()
            if cur:
                fiat[cur] = round(max(0.0, float(v or 0.0)), 8)
        for k, v in raw_prediction_in.items():
            cur = str(k).strip().upper()
            if cur:
                prediction[cur] = round(max(0.0, float(v or 0.0)), 8)
    else:
        for k, v in raw.items():
            if str(k).startswith("_"):
                continue
            cur = str(k).strip().upper()
            if cur:
                spot[cur] = round(max(0.0, float(v or 0.0)), 8)

    raw_withdrawable: Dict[str, float] = {}
    for k, v in raw_withdrawable_in.items():
        cur = str(k).strip().upper()
        if cur:
            val = round(max(0.0, float(v or 0.0)), 8)
            if val > 0 or cur in ("USDT", "SAR"):
                raw_withdrawable[cur] = val

    trading_credit: Dict[str, float] = {}
    for k, v in raw_trading_credit_in.items():
        cur = str(k).strip().upper()
        if cur:
            val = round(max(0.0, float(v or 0.0)), 8)
            if val > 0:
                trading_credit[cur] = val

    spot_cost_basis: Dict[str, Dict[str, float]] = {}
    for k, v in raw_cost_basis_in.items():
        cur = str(k).strip().upper()
        if cur and isinstance(v, dict):
            q = round(max(0.0, float(v.get("qty") or 0.0)), 8)
            c = round(max(0.0, float(v.get("cost_usdt") or 0.0)), 8)
            if q > 1e-8 and c >= 0:
                spot_cost_basis[cur] = {"qty": q, "cost_usdt": c}

    all_coins = set(spot.keys()) | set(futures.keys()) | set(fiat.keys()) | set(prediction.keys()) | set(raw_withdrawable.keys())
    combined: Dict[str, float] = {}
    withdrawable: Dict[str, float] = {}
    trading: Dict[str, float] = {}

    for cur in sorted(all_coins):
        total_c = round(
            float(spot.get(cur, 0.0))
            + float(futures.get(cur, 0.0))
            + float(fiat.get(cur, 0.0))
            + float(prediction.get(cur, 0.0)),
            8,
        )
        w_eff = round(min(float(raw_withdrawable.get(cur, 0.0)), total_c), 8)
        t_eff = round(max(0.0, total_c - w_eff), 8)
        if total_c > 0 or cur in ("USDT", "SAR"):
            combined[cur] = total_c
        if w_eff > 0 or cur in ("USDT", "SAR"):
            withdrawable[cur] = w_eff
        if t_eff > 0 or cur in ("USDT", "SAR"):
            trading[cur] = t_eff

    return {
        "combined": combined,
        "spot": spot,
        "futures": futures,
        "fiat": fiat,
        "prediction": prediction,
        "raw_withdrawable": raw_withdrawable,
        "withdrawable": withdrawable,
        "trading": trading,
        "trading_credit": trading_credit,
        "spot_cost_basis": spot_cost_basis,
        "spot_pnl_log": [x for x in raw_spot_pnl_in if isinstance(x, dict)][-150:],
    }


def _pack_wallet_state(
    spot: Dict[str, float],
    futures: Dict[str, float],
    raw_withdrawable: Optional[Dict[str, float]] = None,
    trading_credit: Optional[Dict[str, float]] = None,
    spot_cost_basis: Optional[Dict[str, Dict[str, float]]] = None,
    fiat: Optional[Dict[str, float]] = None,
    prediction: Optional[Dict[str, float]] = None,
    spot_pnl_log: Optional[List[dict]] = None,
) -> Dict[str, Any]:
    clean_spot = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (spot or {}).items()
        if str(k).strip() and not str(k).startswith("_")
    }
    clean_futures = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (futures or {}).items()
        if str(k).strip() and not str(k).startswith("_")
    }
    clean_withdrawable = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (raw_withdrawable or {}).items()
        if str(k).strip() and not str(k).startswith("_")
    }
    clean_trading_credit = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (trading_credit or {}).items()
        if str(k).strip() and not str(k).startswith("_") and float(v or 0.0) > 0
    }
    clean_basis: Dict[str, Dict[str, float]] = {}
    for k, v in (spot_cost_basis or {}).items():
        cur = str(k).strip().upper()
        if cur and isinstance(v, dict):
            q = round(max(0.0, float(v.get("qty") or 0.0)), 8)
            c = round(max(0.0, float(v.get("cost_usdt") or 0.0)), 8)
            if q > 1e-8:
                clean_basis[cur] = {"qty": q, "cost_usdt": c}

    clean_fiat = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (fiat or {}).items()
        if str(k).strip() and not str(k).startswith("_")
    }
    clean_prediction = {
        str(k).strip().upper(): round(max(0.0, float(v or 0.0)), 8)
        for k, v in (prediction or {}).items()
        if str(k).strip() and not str(k).startswith("_")
    }

    all_coins = (
        set(clean_spot.keys())
        | set(clean_futures.keys())
        | set(clean_fiat.keys())
        | set(clean_prediction.keys())
    )
    packed: Dict[str, Any] = {}
    for cur in sorted(all_coins):
        tot = round(
            float(clean_spot.get(cur, 0.0))
            + float(clean_futures.get(cur, 0.0))
            + float(clean_fiat.get(cur, 0.0))
            + float(clean_prediction.get(cur, 0.0)),
            8,
        )
        if tot > 0 or cur in ("USDT", "SAR"):
            packed[cur] = tot

    packed["_spot"] = {k: v for k, v in clean_spot.items() if v > 0 or k in ("USDT", "SAR")}
    packed["_futures"] = {k: v for k, v in clean_futures.items() if v > 0 or k in ("USDT", "SAR")}
    packed["_fiat"] = {k: v for k, v in clean_fiat.items() if v > 0}
    packed["_prediction"] = {k: v for k, v in clean_prediction.items() if v > 0}
    packed["_withdrawable"] = {k: v for k, v in clean_withdrawable.items() if v > 0 or k in ("USDT", "SAR")}
    packed["_trading_credit"] = clean_trading_credit
    packed["_spot_cost_basis"] = clean_basis
    if isinstance(spot_pnl_log, list):
        packed["_spot_pnl_log"] = [x for x in spot_pnl_log if isinstance(x, dict)][-150:]
    else:
        packed["_spot_pnl_log"] = []
    return packed


def generate_referral_code(seed: str = "") -> str:
    base = "".join(ch for ch in (seed or "").upper() if ch.isascii() and ch.isalnum())[:4]
    suffix = uuid.uuid4().hex[:5].upper()
    return f"AX{base}{suffix}"[:10]


_UID_COL_READY = False
_SUPPORT_TBL_READY = False
_KYC_SCHEMA_READY = False


def effective_kyc_status(u: Optional[dict]) -> str:
    if not u:
        return "unverified"
    if u.get("role") == "admin":
        return "verified"
    raw = str(u.get("kyc_status") or "").strip().lower()
    if raw in ("unverified", "pending", "verified", "rejected"):
        return raw
    return "unverified"


def require_kyc_verified(u: dict):
    st = effective_kyc_status(u)
    if st == "verified":
        return
    if st == "pending":
        raise HTTPException(
            status_code=403,
            detail="جارٍ مراجعة التحقق من الهوية، لا يمكنك التداول أو الإيداع أو السحب حتى إتمام التحقق",
        )
    raise HTTPException(
        status_code=403,
        detail="يرجى إكمال إجراءات التحقق من الهوية (KYC) أولاً لتفعيل التداول والإيداع والسحب",
    )


async def ensure_kyc_schema_safe() -> bool:
    global _KYC_SCHEMA_READY
    if _KYC_SCHEMA_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'unverified'")
            await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_rejection_reason TEXT DEFAULT ''")
            await c.execute(
                """
                CREATE TABLE IF NOT EXISTS kyc_submissions (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL,
                  user_uid TEXT DEFAULT '',
                  user_email TEXT DEFAULT '',
                  user_name TEXT DEFAULT '',
                  country TEXT NOT NULL,
                  doc_type TEXT NOT NULL,
                  front_image TEXT NOT NULL,
                  back_image TEXT DEFAULT '',
                  selfie_image TEXT NOT NULL,
                  status TEXT DEFAULT 'pending',
                  rejection_reason TEXT DEFAULT '',
                  reviewed_by TEXT DEFAULT '',
                  created_at TEXT,
                  reviewed_at TEXT
                );
                CREATE INDEX IF NOT EXISTS kyc_submissions_user_idx ON kyc_submissions(user_id);
                CREATE INDEX IF NOT EXISTS kyc_submissions_status_idx ON kyc_submissions(status);
                """
            )
        _KYC_SCHEMA_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_kyc_schema_safe warning: {exc}")
        return False


def fallback_uid_from_user_id(user_id: str) -> str:
    raw = str(user_id or "00000000")
    h = int(hashlib.sha256(raw.encode("utf-8")).hexdigest()[:8], 16)
    return str(10000000 + (h % 90000000))


async def ensure_uid_column_safe() -> bool:
    global _UID_COL_READY
    if _UID_COL_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS uid TEXT")
            try:
                await c.execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS users_uid_idx ON users(uid) WHERE uid IS NOT NULL AND uid <> ''"
                )
            except Exception as idx_err:
                logger.warning(f"users_uid_idx warning: {idx_err}")
        _UID_COL_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_uid_column_safe warning: {exc}")
        return False


async def ensure_support_table_safe() -> bool:
    global _SUPPORT_TBL_READY
    if _SUPPORT_TBL_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute(
                """
                CREATE TABLE IF NOT EXISTS market_overrides (
  symbol TEXT PRIMARY KEY,
  config JSONB DEFAULT '{}'::jsonb,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS support_messages (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL,
                  user_uid TEXT DEFAULT '',
                  user_email TEXT DEFAULT '',
                  user_name TEXT DEFAULT '',
                  sender_role TEXT NOT NULL,
                  sender_name TEXT DEFAULT '',
                  message TEXT NOT NULL,
                  read_by_admin BOOLEAN DEFAULT FALSE,
                  read_by_user BOOLEAN DEFAULT TRUE,
                  created_at TEXT
                );
                CREATE INDEX IF NOT EXISTS support_messages_user_idx ON support_messages(user_id);
                """
            )
        _SUPPORT_TBL_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_support_table_safe warning: {exc}")
        return False


async def generate_unique_uid(seed_user_id: str = "") -> str:
    uid_ready = await ensure_uid_column_safe()
    if not uid_ready:
        return fallback_uid_from_user_id(seed_user_id or uuid.uuid4().hex)
    try:
        for _ in range(15):
            candidate = str(secrets.randbelow(90000000) + 10000000)
            taken = await db_fetchrow("SELECT user_id FROM users WHERE uid = $1", candidate)
            if not taken:
                return candidate
    except Exception as exc:
        logger.warning(f"generate_unique_uid fallback: {exc}")
    return fallback_uid_from_user_id(seed_user_id or uuid.uuid4().hex)


async def ensure_user_referral_code(u: dict) -> dict:
    if not u:
        return u
    patch = {}
    code = (u.get("referral_code") or "").strip().upper()
    if not code:
        try:
            for _ in range(6):
                candidate = generate_referral_code(u.get("name") or u.get("email") or "")
                taken = await db_fetchrow(
                    "SELECT user_id FROM users WHERE UPPER(COALESCE(referral_code, '')) = $1",
                    candidate,
                )
                if not taken:
                    code = candidate
                    break
        except Exception as exc:
            logger.warning(f"referral_code check warning: {exc}")
        if not code:
            code = f"AX{uuid.uuid4().hex[:7].upper()}"
        patch["referral_code"] = code
        u["referral_code"] = code
    else:
        u["referral_code"] = code

    cur_uid = str(u.get("uid") or "").strip()
    if not cur_uid or not cur_uid.isdigit() or len(cur_uid) < 8:
        new_uid = await generate_unique_uid(u.get("user_id") or "")
        u["uid"] = new_uid
        if _UID_COL_READY:
            patch["uid"] = new_uid
    else:
        u["uid"] = cur_uid

    if patch:
        try:
            await update_user_fields(u["user_id"], patch)
        except Exception as exc:
            logger.warning(f"ensure_user_referral_code patch warning: {exc}")
            # Retry referral_code alone if uid column caused issue
            if "referral_code" in patch and "uid" in patch:
                try:
                    await update_user_fields(u["user_id"], {"referral_code": patch["referral_code"]})
                except Exception:
                    pass
    return u


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        if not plain or not hashed:
            return False
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


SESSION_INACTIVITY_DAYS = 7
SESSION_TOUCH_THROTTLE_SECONDS = 300  # 5 minutes throttle for sliding DB updates
_SESSION_TOUCH_CACHE: Dict[str, float] = {}
_SESSIONS_COL_READY = False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(days=SESSION_INACTIVITY_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def ensure_sessions_schema_safe() -> bool:
    global _SESSIONS_COL_READY
    if _SESSIONS_COL_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute("ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS last_active_at TEXT")
            await c.execute("ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS created_at TEXT")
        _SESSIONS_COL_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_sessions_schema_safe warning: {exc}")
        return False


async def create_persistent_session(user_id: str, raw_token: Optional[str] = None) -> Dict[str, str]:
    await ensure_sessions_schema_safe()
    token = (raw_token or "").strip() or f"axs_{secrets.token_urlsafe(48)}"
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    expires_iso = (now + timedelta(days=SESSION_INACTIVITY_DAYS)).isoformat()
    try:
        if _SESSIONS_COL_READY:
            await db_execute(
                "INSERT INTO user_sessions (session_token, user_id, expires_at, last_active_at, created_at) "
                "VALUES ($1,$2,$3,$4,$5) "
                "ON CONFLICT (session_token) DO UPDATE SET user_id = EXCLUDED.user_id, "
                "expires_at = EXCLUDED.expires_at, last_active_at = EXCLUDED.last_active_at",
                token,
                user_id,
                expires_iso,
                now_iso,
                now_iso,
            )
        else:
            await db_execute(
                "INSERT INTO user_sessions (session_token, user_id, expires_at) VALUES ($1,$2,$3) "
                "ON CONFLICT (session_token) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at",
                token,
                user_id,
                expires_iso,
            )
        if len(_SESSION_TOUCH_CACHE) > 5000:
            _SESSION_TOUCH_CACHE.clear()
        _SESSION_TOUCH_CACHE[token] = time.time()
        # Clean up already-expired sessions for this user in background
        asyncio.create_task(
            _cleanup_expired_user_sessions(user_id, now_iso)
        )
    except Exception as exc:
        logger.warning(f"create_persistent_session warning: {exc}")
    return {"token": token, "expires_at": expires_iso, "last_active_at": now_iso}


async def _cleanup_expired_user_sessions(user_id: str, now_iso: str):
    try:
        await db_execute(
            "DELETE FROM user_sessions WHERE user_id = $1 AND expires_at IS NOT NULL AND expires_at < $2",
            user_id,
            now_iso,
        )
    except Exception:
        pass


async def _touch_session_sliding(token: str, force: bool = False):
    now_ts = time.time()
    last_touch = _SESSION_TOUCH_CACHE.get(token, 0.0)
    if not force and (now_ts - last_touch) < SESSION_TOUCH_THROTTLE_SECONDS:
        return
    if len(_SESSION_TOUCH_CACHE) > 5000:
        _SESSION_TOUCH_CACHE.clear()
    _SESSION_TOUCH_CACHE[token] = now_ts
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    new_exp_iso = (now + timedelta(days=SESSION_INACTIVITY_DAYS)).isoformat()
    try:
        if _SESSIONS_COL_READY:
            await db_execute(
                "UPDATE user_sessions SET expires_at = $1, last_active_at = $2 WHERE session_token = $3",
                new_exp_iso,
                now_iso,
                token,
            )
        else:
            await db_execute(
                "UPDATE user_sessions SET expires_at = $1 WHERE session_token = $2",
                new_exp_iso,
                token,
            )
    except Exception as exc:
        logger.warning(f"_touch_session_sliding warning: {exc}")


def public_user(u: dict, include_sensitive_wallets: bool = False) -> dict:
    role = u.get("role", "user")
    crypto_fee_enabled = bool(
        u.get("release_fee_enabled")
        if u.get("release_fee_enabled") is not None
        else u.get("withdrawal_fee_enabled", False)
    )
    bank_fee_enabled = bool(
        u.get("bank_release_fee_enabled")
        if u.get("bank_release_fee_enabled") is not None
        else (
            u.get("bank_withdrawal_fee_enabled")
            if u.get("bank_withdrawal_fee_enabled") is not None
            else u.get("sar_release_fee_enabled", False)
        )
    )
    bank_fee_amt = (
        u.get("bank_release_fee_amount")
        if u.get("bank_release_fee_amount") is not None
        else u.get("sar_fee_amount")
    )
    bank_fee_msg = u.get("bank_release_fee_message") or u.get("sar_message")
    wallet_state = _normalize_wallet_state(u.get("balances"))

    return {
        "user_id": u["user_id"],
        "uid": str(u.get("uid") or "").strip() or fallback_uid_from_user_id(u.get("user_id") or ""),
        "email": u["email"],
        "name": u.get("name", ""),
        "role": role,
        "is_sub_admin": role == "sub_admin",
        "is_super_admin": role == "admin",
        "referral_code": u.get("referral_code"),
        "referred_by": u.get("referred_by"),
        "is_verified": bool(u.get("is_verified", False)),
        "kyc_status": effective_kyc_status(u),
        "kyc_verified": effective_kyc_status(u) == "verified",
        "kyc_rejection_reason": str(u.get("kyc_rejection_reason") or ""),
        "frozen": bool(u.get("frozen", False)),
        "balances": wallet_state["combined"],
        "spot_balances": wallet_state["spot"],
        "futures_balances": wallet_state["futures"],
        "fiat_balances": wallet_state["fiat"],
        "prediction_balances": wallet_state["prediction"],
        "withdrawable_balances": wallet_state["withdrawable"],
        "trading_balances": wallet_state["trading"],
        "spot_cost_basis": wallet_state["spot_cost_basis"],
        "spot_pnl_log": wallet_state["spot_pnl_log"],
        "withdrawable_display_enabled": bool(u.get("withdrawable_display_enabled", False)),
        "picture": u.get("picture"),
        "fee_verified": bool(u.get("fee_verified", False)),
        "withdrawal_fee_enabled": crypto_fee_enabled,
        "release_fee_enabled": crypto_fee_enabled,
        "bank_release_fee_enabled": bank_fee_enabled,
        "bank_withdrawal_fee_enabled": bank_fee_enabled,
        "sar_release_fee_enabled": bank_fee_enabled,
        "bank_release_fee_amount": bank_fee_amt,
        "bank_release_fee_message": bank_fee_msg,
        "verification_fee_amount": u.get("verification_fee_amount"),
        "verification_currency": u.get("verification_currency"),
        "verification_message": u.get("verification_message"),
        "currency_switch_enabled": bool(u.get("currency_switch_enabled", False)),
        "preferred_currency": (u.get("preferred_currency") or "USDT").strip().upper(),
        "wallet_addresses": (u.get("wallet_addresses") or {}) if (include_sensitive_wallets or effective_kyc_status(u) == "verified") else {},
        "sar_bank_details": (u.get("sar_bank_details") or {}) if (include_sensitive_wallets or effective_kyc_status(u) == "verified") else {},
        "sar_fee_amount": bank_fee_amt,
        "sar_message": bank_fee_msg,
        "created_at": u.get("created_at"),
    }


async def get_user_by_email(email: str) -> Optional[dict]:
    return await db_fetchrow("SELECT * FROM users WHERE email = $1", email)


async def get_user_by_id(user_id: str) -> Optional[dict]:
    return await db_fetchrow("SELECT * FROM users WHERE user_id = $1", user_id)


USER_COLUMNS = {
    "uid",
    "email",
    "name",
    "password_hash",
    "role",
    "referral_code",
    "referred_by",
    "is_verified",
    "kyc_status",
    "kyc_rejection_reason",
    "frozen",
    "fee_verified",
    "withdrawal_fee_enabled",
    "release_fee_enabled",
    "bank_release_fee_enabled",
    "bank_withdrawal_fee_enabled",
    "sar_release_fee_enabled",
    "bank_release_fee_amount",
    "bank_release_fee_message",
    "currency_switch_enabled",
    "withdrawable_display_enabled",
    "preferred_currency",
    "picture",
    "auth_provider",
    "balances",
    "verification_fee_amount",
    "verification_currency",
    "verification_message",
    "wallet_addresses",
    "sar_fee_amount",
    "sar_message",
    "sar_bank_details",
    "created_at",
}


async def update_user_fields(user_id: str, fields: dict):
    fields = {k: v for k, v in fields.items() if k in USER_COLUMNS}
    if not fields:
        return
    cols = list(fields.keys())
    set_clause = ", ".join(f"{c} = ${i + 1}" for i, c in enumerate(cols))
    vals = list(fields.values())
    await db_execute(f"UPDATE users SET {set_clause} WHERE user_id = ${len(cols) + 1}", *vals, user_id)


async def _resolve_token_session(token: str):
    """Returns (user_dict_or_None, reason_or_None). Enforces 7-day sliding inactivity expiry."""
    now = datetime.now(timezone.utc)
    sess = await db_fetchrow("SELECT * FROM user_sessions WHERE session_token = $1", token)
    if sess:
        exp = sess.get("expires_at")
        if isinstance(exp, str) and exp.strip():
            try:
                exp = datetime.fromisoformat(exp)
            except Exception:
                exp = None
        if exp and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp and exp <= now:
            _SESSION_TOUCH_CACHE.pop(token, None)
            try:
                await db_execute("DELETE FROM user_sessions WHERE session_token = $1", token)
            except Exception:
                pass
            return None, "expired_inactivity"
        u = await get_user_by_id(sess["user_id"])
        if not u:
            _SESSION_TOUCH_CACHE.pop(token, None)
            try:
                await db_execute("DELETE FROM user_sessions WHERE session_token = $1", token)
            except Exception:
                pass
            return None, "invalid"
        asyncio.create_task(_touch_session_sliding(token))
        return u, None

    # Fallback for already-logged-in legacy JWT tokens (auto-upgrade into 7-day sliding user_sessions)
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") == "access":
            u = await get_user_by_id(payload["sub"])
            if u:
                await create_persistent_session(u["user_id"], raw_token=token)
                return u, None
    except jwt.ExpiredSignatureError:
        return None, "expired_inactivity"
    except jwt.InvalidTokenError:
        pass

    # Fallback for active Supabase access tokens (auto-upgrade into 7-day sliding user_sessions)
    su = await supabase_current_user(token)
    email = (su or {}).get("email")
    if email:
        u = await get_user_by_email(email.lower())
        if u:
            await create_persistent_session(u["user_id"], raw_token=token)
            return u, None
    return None, "invalid"


async def _user_from_token(token: str) -> Optional[dict]:
    u, _ = await _resolve_token_session(token)
    return u


def _extract_request_token(request: Request) -> str:
    token = request.cookies.get("access_token") or request.cookies.get("session_token") or ""
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
    return token


async def get_current_user(request: Request) -> dict:
    token = _extract_request_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="غير مصرح")
    u, reason = await _resolve_token_session(token)
    if not u:
        if reason == "expired_inactivity":
            raise HTTPException(
                status_code=401,
                detail="انتهت صلاحية الجلسة لعدم الدخول لمدة 7 أيام، يرجى تسجيل الدخول مجدداً",
            )
        raise HTTPException(status_code=401, detail="الجلسة منتهية أو غير صالحة")
    return u


async def get_admin_user(request: Request) -> dict:
    u = await get_current_user(request)
    if u.get("role") not in ("admin", "sub_admin"):
        raise HTTPException(status_code=403, detail="صلاحيات الآدمن مطلوبة")
    if u.get("role") == "sub_admin":
        kyc_st = effective_kyc_status(u)
        if kyc_st != "verified":
            if kyc_st == "pending":
                raise HTTPException(
                    status_code=403,
                    detail="جارٍ مراجعة التحقق من هويتك، لا يمكنك الدخول إلى لوحة الإدارة الفرعية حتى إتمام التحقق",
                )
            raise HTTPException(
                status_code=403,
                detail="يرجى إكمال إجراءات التحقق من الهوية (KYC) أولاً للدخول إلى لوحة الإدارة الفرعية",
            )
    return await ensure_user_referral_code(u)


async def require_super_admin(admin: dict) -> dict:
    if admin.get("role") != "admin":
        raise HTTPException(status_code=403, detail="هذه الصلاحية متاحة للأدمن الرئيسي فقط")
    return admin


async def _user_in_sub_admin_scope(admin: dict, target_user: dict) -> bool:
    if admin.get("role") == "admin":
        return True
    ref_code = (admin.get("referral_code") or "").strip().upper()
    if not ref_code:
        return False
    return (target_user.get("referred_by") or "").strip().upper() == ref_code


def _sub_admin_ref_key(user: dict) -> Optional[str]:
    code = (user.get("referral_code") or "").strip().upper()
    return code or None


def _clean_bank_details(raw: Optional[dict]) -> dict:
    if not isinstance(raw, dict):
        return {}
    out = {}
    for k in ("bank_id", "bank_name", "account_name", "account_number", "iban", "transfer_purpose"):
        v = raw.get(k)
        if v is not None and str(v).strip():
            out[k] = str(v).strip()
    if out.get("bank_id") and not out.get("bank_name"):
        matched = next((b["name"] for b in SAUDI_BANKS if b["id"] == out["bank_id"]), None)
        if matched:
            out["bank_name"] = matched
    return out


# ================================================================== MODELS
class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    ref_code: Optional[str] = None


class VerifyIn(BaseModel):
    email: EmailStr
    code: str


class ResendIn(BaseModel):
    email: EmailStr


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionIn(BaseModel):
    session_token: str
    ref_code: Optional[str] = None


class WalletTransferIn(BaseModel):
    from_account: str
    to_account: str
    currency: str = "USDT"
    amount: float


class ProfitLockTargetIn(BaseModel):
    price: float
    pct: float
    triggered: bool = False


class OrderIn(BaseModel):
    pair: str
    symbol: Optional[str] = None
    market: str = "spot"
    side: str
    order_type: str = "market"
    price: Optional[float] = None
    entry_price: Optional[float] = None
    amount: float
    leverage: int = 1
    margin_mode: Optional[str] = "cross"
    stop_loss: Optional[float] = None
    take_profit: Optional[float] = None
    auto_lock_profits: bool = False
    profit_lock_steps: Optional[List[float]] = None
    profit_lock_gap_pct: float = 2.0
    tp_targets: Optional[List[ProfitLockTargetIn]] = None
    trigger_price: Optional[float] = None
    callback_rate: Optional[float] = None


class AdjustMarginIn(BaseModel):
    amount: float
    action: str = "add"  # "add" | "reduce"


class SwitchMarginModeIn(BaseModel):
    margin_mode: str
    symbol: Optional[str] = None
    apply_all: bool = False


class AdjustLeverageIn(BaseModel):
    leverage: int
    symbol: Optional[str] = None
    apply_all: bool = False


class CloseAllPositionsIn(BaseModel):
    symbol: Optional[str] = None


class ClosePositionIn(BaseModel):
    close_price: Optional[float] = None
    close_pct: Optional[float] = 100.0


class PositionTpSlIn(BaseModel):
    stop_loss: Optional[float] = None
    take_profit: Optional[float] = None


class PositionProfitLockIn(BaseModel):
    enabled: bool = True
    targets: Optional[List[ProfitLockTargetIn]] = None
    steps_pct: Optional[List[float]] = None
    step_gap_pct: float = 2.0


class LockProfitNowIn(BaseModel):
    pct: float = 25.0
    close_price: Optional[float] = None


class WithdrawIn(BaseModel):
    currency: Optional[str] = "USDT"
    network: Optional[str] = "TRC20"
    destination_platform: Optional[str] = ""
    address: Optional[str] = ""
    amount: float
    method: Optional[str] = None
    bank_name: Optional[str] = None
    account_name: Optional[str] = None
    account_number: Optional[str] = None
    iban: Optional[str] = None
    purpose: Optional[str] = None


class AdminWithdrawalActionIn(BaseModel):
    status: Optional[str] = None
    tx_hash: Optional[str] = ""
    admin_note: Optional[str] = ""
    execute_mexc: Optional[bool] = False


class SubmitFeeIn(BaseModel):
    network: str
    txid: str


class MarketControlApplyIn(BaseModel):
    symbol: str
    mode: Optional[str] = None  # "pump" | "dump" | "target" | None (liquidity only)
    pct: Optional[float] = None
    target_price: Optional[float] = None
    duration_sec: float = 0.0
    custom_liquidity_usd: Optional[float] = None
    liquidity_mult: Optional[float] = None
    reset_liquidity: bool = False


class MarketControlReturnIn(BaseModel):
    symbol: str
    duration_sec: float = 0.0


class SwitchCurrencyIn(BaseModel):
    currency: Optional[str] = None


class AdminUserUpdate(BaseModel):
    add_balance_currency: Optional[str] = None
    add_balance_amount: Optional[float] = None
    add_balance_type: Optional[str] = "trading"
    add_balance_wallet: Optional[str] = "spot"
    add_balance_network: Optional[str] = "BEP20"
    set_balance_currency: Optional[str] = None
    set_balance_amount: Optional[float] = None
    set_withdrawable_currency: Optional[str] = None
    set_withdrawable_amount: Optional[float] = None
    reset_balance_currency: Optional[str] = None
    reset_all_balances: Optional[bool] = None
    verification_fee_amount: Optional[float] = None
    verification_currency: Optional[str] = None
    verification_message: Optional[str] = None
    wallet_addresses: Optional[dict] = None
    sar_fee_amount: Optional[float] = None
    sar_message: Optional[str] = None
    sar_bank_details: Optional[dict] = None
    bank_release_fee_amount: Optional[float] = None
    bank_release_fee_message: Optional[str] = None
    frozen: Optional[bool] = None
    is_verified: Optional[bool] = None
    kyc_status: Optional[str] = None
    kyc_rejection_reason: Optional[str] = None
    fee_verified: Optional[bool] = None
    withdrawal_fee_enabled: Optional[bool] = None
    release_fee_enabled: Optional[bool] = None
    bank_release_fee_enabled: Optional[bool] = None
    bank_withdrawal_fee_enabled: Optional[bool] = None
    sar_release_fee_enabled: Optional[bool] = None
    currency_switch_enabled: Optional[bool] = None
    withdrawable_display_enabled: Optional[bool] = None
    role: Optional[str] = None
    sub_admin_enabled: Optional[bool] = None
    generate_referral: Optional[bool] = None


class SettingsUpdate(BaseModel):
    verification_fee_amount: Optional[float] = None
    verification_currency: Optional[str] = None
    verification_message: Optional[str] = None
    wallet_addresses: Optional[dict] = None
    sub_admin_wallet_addresses: Optional[dict] = None
    sar_fee_amount: Optional[float] = None
    sar_message: Optional[str] = None
    sar_bank_details: Optional[dict] = None
    sub_admin_sar_configs: Optional[dict] = None
    networks: Optional[list] = None
    auto_verify_enabled: Optional[bool] = None
    auto_verify_delay: Optional[int] = None
    community_enabled: Optional[bool] = None
    community_channels: Optional[list] = None


class SubAdminWalletsIn(BaseModel):
    wallet_addresses: dict


class SubAdminSarConfigIn(BaseModel):
    sar_fee_amount: Optional[float] = None
    sar_message: Optional[str] = None
    sar_bank_details: Optional[dict] = None


class BroadcastIn(BaseModel):
    ntype: str = "market"
    message: str


class SupportMessageIn(BaseModel):
    message: str


class KycSubmitIn(BaseModel):
    country: str
    doc_type: str  # "id_card" | "driver_license" | "passport"
    front_image: str
    back_image: Optional[str] = ""
    selfie_image: str


class AdminKycReviewIn(BaseModel):
    status: str  # "verified" | "rejected"
    rejection_reason: Optional[str] = ""


class ProfileUpdateIn(BaseModel):
    name: Optional[str] = None


# ================================================================== DEFAULTS
DEFAULT_NETWORKS = [
    {"id": "TRC20", "name": "Tron (TRC20)"},
    {"id": "ERC20", "name": "Ethereum (ERC20)"},
    {"id": "BEP20", "name": "BNB Smart Chain (BEP20)"},
    {"id": "SOL", "name": "Solana"},
    {"id": "BTC", "name": "Bitcoin"},
    {"id": "POLYGON", "name": "Polygon"},
]

DEFAULT_WALLETS = {
    "TRC20": "TXk9QhpzY4aurAX00DemoAddr1122334455",
    "ERC20": "0xAuRaX00Demo00Ethereum00Address00112233",
    "BEP20": "0xAuRaX00Demo00Bsc00Address00445566778899",
    "SOL": "AuraXSoLDemoAddr9911223344556677889900zz",
    "BTC": "bc1qaurax00demo00btc00address00998877665544",
    "POLYGON": "0xAuRaX00Demo00Polygon00Addr00223344556677",
}

DEFAULT_MESSAGE = (
    "لإتمام عملية التحقق من حسابك وتفعيل السحب الكامل، يرجى دفع رسوم التحقق "
    "لمرة واحدة. بعد الدفع أرسل رقم عملية التحويل (TXID) وسيتم تفعيل حسابك خلال دقائق."
)

DEFAULT_SAR_MESSAGE = (
    "لإتمام التحقق البنكي عبر التحويل المحلي في المملكة العربية السعودية، يرجى تحويل "
    "رسوم التحقق إلى بيانات الحساب البنكي الموضحة أدناه ثم إرسال رقم المرجع / العملية."
)

DEFAULT_COMMUNITY_CHANNELS = [
    {"id": "telegram", "name": "قناة Telegram الرسمية", "handle": "@AuraX_Official"},
    {"id": "twitter", "name": "منصة X (تويتر)", "handle": "@AuraX_Trade"},
    {"id": "arab_community", "name": "مجتمع المتداولين العرب", "handle": "AuraX MENA"},
]

_COMMUNITY_COL_READY = False


def _clean_community_channels(raw: Optional[list]) -> List[Dict[str, str]]:
    if not isinstance(raw, list):
        return []
    cleaned: List[Dict[str, str]] = []
    for idx, item in enumerate(raw[:20]):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()[:120]
        handle = str(item.get("handle") or "").strip()[:160]
        if not name and not handle:
            continue
        cid = str(item.get("id") or f"ch_{idx + 1}").strip()[:40]
        cleaned.append(
            {
                "id": cid,
                "name": name or handle,
                "handle": handle,
            }
        )
    return cleaned


async def ensure_community_settings_schema_safe() -> bool:
    global _COMMUNITY_COL_READY
    if _COMMUNITY_COL_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS community_enabled BOOLEAN DEFAULT FALSE")
            await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS community_channels JSONB")
        _COMMUNITY_COL_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_community_settings_schema_safe warning: {exc}")
        return False


def generate_unique_txid(network: str = "BEP20") -> str:
    net = (network or "BEP20").strip().upper()
    if net == "BANK_TRANSFER":
        return f"AXB{secrets.token_hex(12).upper()}"
    if net in ("BEP20", "BSC", "ERC20", "ETH", "POLYGON", "MATIC", "ARBITRUM", "OPTIMISM"):
        return "0x" + secrets.token_hex(32)
    if net == "SOL":
        alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
        return "".join(secrets.choice(alphabet) for _ in range(64))
    return secrets.token_hex(32)


def resolve_user_deposit_address(u: dict, settings_doc: dict, network: str = "BEP20") -> str:
    net_up = (network or "BEP20").strip().upper()
    user_w = u.get("wallet_addresses") or {}
    if isinstance(user_w, dict):
        val = user_w.get(net_up) or user_w.get(network)
        if val and str(val).strip():
            return str(val).strip()

    ref_by = (u.get("referred_by") or "").strip().upper()
    if ref_by:
        all_sub = settings_doc.get("sub_admin_wallet_addresses") or {}
        if isinstance(all_sub, dict):
            sub_w = all_sub.get(ref_by) or {}
            if isinstance(sub_w, dict):
                val = sub_w.get(net_up) or sub_w.get(network)
                if val and str(val).strip():
                    return str(val).strip()

    global_w = settings_doc.get("wallet_addresses") or {}
    if isinstance(global_w, dict):
        val = global_w.get(net_up) or global_w.get(network)
        if val and str(val).strip():
            return str(val).strip()

    return DEFAULT_WALLETS.get(net_up, DEFAULT_WALLETS["BEP20"])


def calc_withdraw_fee(currency: str, network: str, is_bank: bool = False) -> float:
    if is_bank:
        return 0.0
    cur = (currency or "USDT").strip().upper()
    net = (network or "BEP20").strip().upper()
    if cur in ("USDT", "USDC"):
        if net in ("BEP20", "BSC", "POLYGON", "SOL"):
            return 0.01
        return 1.0
    if cur == "BTC":
        return 0.0001
    if cur == "ETH":
        return 0.0005
    return 0.01


async def get_settings() -> dict:
    await ensure_community_settings_schema_safe()
    s = await db_fetchrow("SELECT * FROM settings WHERE id = 'global'")
    if not s:
        await db_execute(
            "INSERT INTO settings (id, verification_fee_amount, verification_currency, "
            "verification_message, wallet_addresses, sub_admin_wallet_addresses, "
            "sar_fee_amount, sar_message, sar_bank_details, sub_admin_sar_configs, "
            "networks, auto_verify_enabled, auto_verify_delay) "
            "VALUES ('global',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) DO NOTHING",
            50.0,
            "USDT",
            DEFAULT_MESSAGE,
            DEFAULT_WALLETS,
            {},
            187.5,
            DEFAULT_SAR_MESSAGE,
            DEFAULT_SAR_BANK_DETAILS,
            {},
            DEFAULT_NETWORKS,
            False,
            20,
        )
        s = await db_fetchrow("SELECT * FROM settings WHERE id = 'global'")
    s = dict(s or {})
    s.pop("id", None)
    if s.get("auto_verify_enabled") is None:
        s["auto_verify_enabled"] = False
    if s.get("auto_verify_delay") is None:
        s["auto_verify_delay"] = 20
    if not isinstance(s.get("sub_admin_wallet_addresses"), dict):
        s["sub_admin_wallet_addresses"] = {}
    if s.get("sar_fee_amount") is None:
        s["sar_fee_amount"] = round(float(s.get("verification_fee_amount") or 50.0) * USD_TO_SAR_RATE, 2)
    if not s.get("sar_message"):
        s["sar_message"] = DEFAULT_SAR_MESSAGE
    if not isinstance(s.get("sar_bank_details"), dict) or not s.get("sar_bank_details"):
        s["sar_bank_details"] = dict(DEFAULT_SAR_BANK_DETAILS)
    if not isinstance(s.get("sub_admin_sar_configs"), dict):
        s["sub_admin_sar_configs"] = {}
    s["community_enabled"] = bool(s.get("community_enabled", False))
    raw_comm = s.get("community_channels")
    if raw_comm is None:
        s["community_channels"] = [dict(c) for c in DEFAULT_COMMUNITY_CHANNELS]
    elif isinstance(raw_comm, list):
        s["community_channels"] = _clean_community_channels(raw_comm)
    else:
        s["community_channels"] = [dict(c) for c in DEFAULT_COMMUNITY_CHANNELS]
    return s


async def get_sar_rate() -> float:
    return USD_TO_SAR_RATE


# ================================================================== CRYPTO DATA (MERGED MEXC + BINANCE)
_CACHE: dict = {}
CG_BASE = "https://api.coingecko.com/api/v3"

FALLBACK_MARKETS = [
    {"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "current_price": 67250.0, "market_cap": 1320000000000, "market_cap_rank": 1, "price_change_percentage_24h": 1.85, "total_volume": 28000000000, "high_24h": 68100, "low_24h": 66200, "image": "https://assets.coingecko.com/coins/images/1/large/bitcoin.png"},
    {"id": "ethereum", "symbol": "eth", "name": "Ethereum", "current_price": 3480.0, "market_cap": 418000000000, "market_cap_rank": 2, "price_change_percentage_24h": 2.4, "total_volume": 15000000000, "high_24h": 3550, "low_24h": 3390, "image": "https://assets.coingecko.com/coins/images/279/large/ethereum.png"},
    {"id": "tether", "symbol": "usdt", "name": "Tether", "current_price": 1.0, "market_cap": 112000000000, "market_cap_rank": 3, "price_change_percentage_24h": 0.01, "total_volume": 45000000000, "high_24h": 1.001, "low_24h": 0.999, "image": "https://assets.coingecko.com/coins/images/325/large/Tether.png"},
    {"id": "binancecoin", "symbol": "bnb", "name": "BNB", "current_price": 605.0, "market_cap": 89000000000, "market_cap_rank": 4, "price_change_percentage_24h": -0.75, "total_volume": 1800000000, "high_24h": 615, "low_24h": 598, "image": "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png"},
    {"id": "solana", "symbol": "sol", "name": "Solana", "current_price": 168.5, "market_cap": 78000000000, "market_cap_rank": 5, "price_change_percentage_24h": 4.2, "total_volume": 3200000000, "high_24h": 172, "low_24h": 160, "image": "https://assets.coingecko.com/coins/images/4128/large/solana.png"},
    {"id": "ripple", "symbol": "xrp", "name": "XRP", "current_price": 0.612, "market_cap": 34000000000, "market_cap_rank": 6, "price_change_percentage_24h": 1.1, "total_volume": 1100000000, "high_24h": 0.62, "low_24h": 0.6, "image": "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png"},
    {"id": "usd-coin", "symbol": "usdc", "name": "USD Coin", "current_price": 1.0, "market_cap": 33000000000, "market_cap_rank": 7, "price_change_percentage_24h": 0.0, "total_volume": 5000000000, "high_24h": 1.001, "low_24h": 0.999, "image": "https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png"},
    {"id": "dogecoin", "symbol": "doge", "name": "Dogecoin", "current_price": 0.158, "market_cap": 22000000000, "market_cap_rank": 8, "price_change_percentage_24h": 5.6, "total_volume": 1400000000, "high_24h": 0.164, "low_24h": 0.149, "image": "https://assets.coingecko.com/coins/images/5/large/dogecoin.png"},
    {"id": "cardano", "symbol": "ada", "name": "Cardano", "current_price": 0.452, "market_cap": 16000000000, "market_cap_rank": 9, "price_change_percentage_24h": -1.3, "total_volume": 420000000, "high_24h": 0.46, "low_24h": 0.445, "image": "https://assets.coingecko.com/coins/images/975/large/cardano.png"},
    {"id": "tron", "symbol": "trx", "name": "TRON", "current_price": 0.128, "market_cap": 11000000000, "market_cap_rank": 10, "price_change_percentage_24h": 0.9, "total_volume": 320000000, "high_24h": 0.13, "low_24h": 0.126, "image": "https://assets.coingecko.com/coins/images/1094/large/tron-logo.png"},
    {"id": "avalanche-2", "symbol": "avax", "name": "Avalanche", "current_price": 36.2, "market_cap": 14000000000, "market_cap_rank": 11, "price_change_percentage_24h": 3.1, "total_volume": 480000000, "high_24h": 37, "low_24h": 35, "image": "https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png"},
    {"id": "chainlink", "symbol": "link", "name": "Chainlink", "current_price": 14.8, "market_cap": 9000000000, "market_cap_rank": 12, "price_change_percentage_24h": 2.2, "total_volume": 380000000, "high_24h": 15.1, "low_24h": 14.3, "image": "https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png"},
    {"id": "polkadot", "symbol": "dot", "name": "Polkadot", "current_price": 6.05, "market_cap": 8600000000, "market_cap_rank": 13, "price_change_percentage_24h": -0.6, "total_volume": 210000000, "high_24h": 6.2, "low_24h": 5.95, "image": "https://assets.coingecko.com/coins/images/12171/large/polkadot.png"},
    {"id": "matic-network", "symbol": "matic", "name": "Polygon", "current_price": 0.545, "market_cap": 5400000000, "market_cap_rank": 14, "price_change_percentage_24h": 1.7, "total_volume": 190000000, "high_24h": 0.56, "low_24h": 0.53, "image": "https://assets.coingecko.com/coins/images/4713/large/polygon.png"},
    {"id": "shiba-inu", "symbol": "shib", "name": "Shiba Inu", "current_price": 0.0000172, "market_cap": 10000000000, "market_cap_rank": 15, "price_change_percentage_24h": 6.8, "total_volume": 520000000, "high_24h": 0.0000181, "low_24h": 0.0000161, "image": "https://assets.coingecko.com/coins/images/11939/large/shiba.png"},
    {"id": "litecoin", "symbol": "ltc", "name": "Litecoin", "current_price": 72.4, "market_cap": 5400000000, "market_cap_rank": 16, "price_change_percentage_24h": 0.4, "total_volume": 340000000, "high_24h": 74, "low_24h": 71, "image": "https://assets.coingecko.com/coins/images/2/large/litecoin.png"},
    {"id": "uniswap", "symbol": "uni", "name": "Uniswap", "current_price": 7.85, "market_cap": 4700000000, "market_cap_rank": 17, "price_change_percentage_24h": 2.9, "total_volume": 160000000, "high_24h": 8.1, "low_24h": 7.6, "image": "https://assets.coingecko.com/coins/images/12504/large/uniswap-logo.png"},
    {"id": "pepe", "symbol": "pepe", "name": "Pepe", "current_price": 0.0000098, "market_cap": 4100000000, "market_cap_rank": 18, "price_change_percentage_24h": 8.4, "total_volume": 900000000, "high_24h": 0.0000105, "low_24h": 0.0000089, "image": "https://assets.coingecko.com/coins/images/29850/large/pepe-token.jpeg"},
    {"id": "aptos", "symbol": "apt", "name": "Aptos", "current_price": 8.9, "market_cap": 4000000000, "market_cap_rank": 19, "price_change_percentage_24h": -2.1, "total_volume": 140000000, "high_24h": 9.2, "low_24h": 8.6, "image": "https://assets.coingecko.com/coins/images/26455/large/aptos_round.png"},
    {"id": "near", "symbol": "near", "name": "NEAR Protocol", "current_price": 5.2, "market_cap": 5600000000, "market_cap_rank": 20, "price_change_percentage_24h": 3.4, "total_volume": 230000000, "high_24h": 5.4, "low_24h": 5.0, "image": "https://assets.coingecko.com/coins/images/10365/large/near.jpg"},
    {"id": "tether-gold", "symbol": "xaut", "name": "GOLD(XAUT)", "current_price": 2650.0, "market_cap": 700000000, "market_cap_rank": 21, "price_change_percentage_24h": 0.02, "total_volume": 120000000, "high_24h": 2670, "low_24h": 2630, "image": "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png"},
    {"id": "zcash", "symbol": "zec", "name": "Zcash", "current_price": 52.0, "market_cap": 850000000, "market_cap_rank": 22, "price_change_percentage_24h": 0.5, "total_volume": 95000000, "high_24h": 54, "low_24h": 50, "image": "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png"},
    {"id": "kaspa", "symbol": "kas", "name": "Kaspa", "current_price": 0.14, "market_cap": 3500000000, "market_cap_rank": 23, "price_change_percentage_24h": 1.2, "total_volume": 110000000, "high_24h": 0.15, "low_24h": 0.13, "image": "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png"},
    {"id": "injective-protocol", "symbol": "inj", "name": "Injective", "current_price": 24.5, "market_cap": 2400000000, "market_cap_rank": 24, "price_change_percentage_24h": 1.5, "total_volume": 180000000, "high_24h": 25.2, "low_24h": 23.8, "image": "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png"},
]

BINANCE_SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "USDCUSDT", "DOGEUSDT",
    "ADAUSDT", "TRXUSDT", "AVAXUSDT", "LINKUSDT", "DOTUSDT", "MATICUSDT", "SHIBUSDT",
    "LTCUSDT", "UNIUSDT", "PEPEUSDT", "APTUSDT", "NEARUSDT", "ZECUSDT", "INJUSDT",
    "PAXGUSDT", "TRBUSDT", "STRKUSDT",
]


async def _fetch_binance_prices() -> dict:
    for base in ("https://data-api.binance.vision/api/v3", "https://api.binance.com/api/v3"):
        try:
            async with httpx.AsyncClient(timeout=5) as c:
                r = await c.get(
                    f"{base}/ticker/24hr",
                    params={"symbols": json.dumps(BINANCE_SYMBOLS)},
                )
                if r.status_code != 200:
                    continue
                return {item.get("symbol"): item for item in (r.json() or []) if item.get("symbol")}
        except Exception as e:
            logger.warning(f"Binance markets error {e}")
    return {}


async def fetch_markets(allow_network: bool = True) -> List[dict]:
    now = datetime.now(timezone.utc).timestamp()
    cached = _CACHE.get("markets")
    active_ov = get_all_overrides_snapshot()
    cache_ttl = 1.2 if active_ov else 5.0
    if cached and now - cached["ts"] < cache_ttl:
        return cached["data"]
    if not allow_network:
        return cached["data"] if cached else FALLBACK_MARKETS
    base_list = [dict(m) for m in FALLBACK_MARKETS]
    try:
        params = {
            "vs_currency": "usd",
            "order": "market_cap_desc",
            "per_page": 100,
            "page": 1,
            "sparkline": "true",
            "price_change_percentage": "1h,24h,7d",
        }
        headers = {}
        key = os.environ.get("COINGECKO_API_KEY")
        if key:
            headers["x-cg-demo-api-key"] = key
        async with httpx.AsyncClient(timeout=6) as c:
            r = await c.get(f"{CG_BASE}/coins/markets", params=params, headers=headers)
            if r.status_code == 200 and r.json():
                base_list = r.json()
    except Exception as e:
        logger.warning(f"CoinGecko markets error {e}")

    # Overlay live MEXC + Binance cached prices first
    live_merged = get_cached_exchange_prices()
    binance_map = {} if live_merged else await _fetch_binance_prices()

    seen_syms = set()
    for m in base_list:
        sym = str(m.get("symbol") or "").upper()
        seen_syms.add(sym)
        if sym in live_merged:
            t = live_merged[sym]
            if float(t.get("price") or 0) > 0:
                m["current_price"] = float(t["price"])
                m["price_change_percentage_24h"] = round(float(t.get("change24h") or 0), 2)
                if float(t.get("high") or 0) > 0:
                    m["high_24h"] = float(t["high"])
                if float(t.get("low") or 0) > 0:
                    m["low_24h"] = float(t["low"])
                if float(t.get("volume") or 0) > 0:
                    m["total_volume"] = float(t["volume"])
        elif binance_map:
            pair_key = f"{sym}USDT"
            t = binance_map.get(pair_key)
            if t and float(t.get("lastPrice") or 0) > 0:
                m["current_price"] = float(t["lastPrice"])
                m["price_change_percentage_24h"] = round(
                    float(t.get("priceChangePercent") or m.get("price_change_percentage_24h") or 0), 2
                )
            if t and float(t.get("highPrice") or 0) > 0:
                m["high_24h"] = float(t["highPrice"])
            if t and float(t.get("lowPrice") or 0) > 0:
                m["low_24h"] = float(t["lowPrice"])
            if t and float(t.get("quoteVolume") or 0) > 0:
                m["total_volume"] = float(t["quoteVolume"])

    # Append MEXC-only popular coins + any super-admin controlled coins if missing from CoinGecko top 100
    extra_syms = list(dict.fromkeys(list(active_ov.keys()) + ["XAUT", "ZEC", "KAS", "STRK", "TRB", "INJ"]))
    for extra_sym in extra_syms:
        if extra_sym not in seen_syms and extra_sym in live_merged:
            t = live_merged[extra_sym]
            base_list.append({
                "id": extra_sym.lower(),
                "symbol": extra_sym.lower(),
                "name": "GOLD(XAUT)" if extra_sym == "XAUT" else extra_sym,
                "current_price": float(t.get("price") or 0),
                "market_cap": 0,
                "market_cap_rank": 101,
                "price_change_percentage_24h": float(t.get("change24h") or 0),
                "total_volume": float(t.get("volume") or 0),
                "high_24h": float(t.get("high") or t.get("price") or 0),
                "low_24h": float(t.get("low") or t.get("price") or 0),
                "image": t.get("image") or "",
            })

    _CACHE["markets"] = {"ts": now, "data": base_list}
    return base_list


def gen_ohlc(base: float, days: int) -> List[list]:
    points = 60
    now = datetime.now(timezone.utc)
    step = max(1, days) * 24 * 3600 * 1000 // points
    out = []
    price = base * 0.96
    t = int(now.timestamp() * 1000) - step * points
    for _ in range(points):
        o = price
        change = (random.random() - 0.48) * base * 0.01
        c = max(0.0000001, o + change)
        h = max(o, c) * (1 + random.random() * 0.004)
        l = min(o, c) * (1 - random.random() * 0.004)
        out.append([t, round(o, 8), round(h, 8), round(l, 8), round(c, 8)])
        price = c
        t += step
    return out


async def fetch_ohlc(coin_id: str, days: int) -> List[list]:
    now = datetime.now(timezone.utc).timestamp()
    ck = f"ohlc:{coin_id}:{days}"
    cached = _CACHE.get(ck)
    if cached and now - cached["ts"] < 120:
        return cached["data"]
    try:
        headers = {}
        key = os.environ.get("COINGECKO_API_KEY")
        if key:
            headers["x-cg-demo-api-key"] = key
        async with httpx.AsyncClient(timeout=6) as c:
            r = await c.get(f"{CG_BASE}/coins/{coin_id}/ohlc", params={"vs_currency": "usd", "days": days}, headers=headers)
            if r.status_code == 200:
                data = r.json()
                if data:
                    _CACHE[ck] = {"ts": now, "data": data}
                    return data
    except Exception as e:
        logger.warning(f"CoinGecko ohlc error {e}")
    base = 100.0
    for m in (_CACHE.get("markets", {}).get("data") or FALLBACK_MARKETS):
        if m["id"] == coin_id:
            base = m["current_price"]
            break
    data = gen_ohlc(base, days)
    _CACHE[ck] = {"ts": now, "data": data}
    return data


# ================================================================== MOUNT LIVE MEXC + BINANCE ROUTER
api_router.include_router(create_mexc_router())


# ================================================================== AUTH ROUTES
@api_router.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.lower()
    existing = await get_user_by_email(email)
    if existing and existing.get("is_verified"):
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجّل بالفعل")
    ref_clean = (body.ref_code or "").strip().upper() or None
    own_ref = generate_referral_code(body.name or email)
    data = await supabase_auth_request(
        "POST",
        "/signup",
        {"email": email, "password": body.password, "data": {"name": body.name}},
    )
    su = data.get("user") or {}
    if not existing:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        own_uid = await generate_unique_uid(user_id)
        if _UID_COL_READY:
            await db_execute(
                "INSERT INTO users (user_id, uid, email, name, password_hash, role, referral_code, referred_by, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
                user_id,
                own_uid,
                email,
                body.name,
                None,
                "user",
                own_ref,
                ref_clean,
                bool(su.get("email_confirmed_at")),
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "supabase",
                datetime.now(timezone.utc).isoformat(),
            )
        else:
            await db_execute(
                "INSERT INTO users (user_id, email, name, password_hash, role, referral_code, referred_by, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
                user_id,
                email,
                body.name,
                None,
                "user",
                own_ref,
                ref_clean,
                bool(su.get("email_confirmed_at")),
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "supabase",
                datetime.now(timezone.utc).isoformat(),
            )
    else:
        patch_fields = {
            "name": body.name,
            "password_hash": None,
            "auth_provider": "supabase",
            "is_verified": bool(su.get("email_confirmed_at")),
        }
        if not (existing.get("referral_code") or "").strip():
            patch_fields["referral_code"] = own_ref
        if ref_clean and not (existing.get("referred_by") or "").strip():
            patch_fields["referred_by"] = ref_clean
        await update_user_fields(existing["user_id"], patch_fields)
    if data.get("session"):
        u = await get_user_by_email(email)
        if u:
            await update_user_fields(u["user_id"], {"is_verified": True})
        u = await ensure_user_referral_code(await get_user_by_email(email))
        sess_info = await create_persistent_session(u["user_id"])
        return {
            "status": "authenticated",
            "token": sess_info["token"],
            "session_expires_at": sess_info["expires_at"],
            "user": public_user(u),
        }
    return {"status": "code_sent", "email": email, "supabase_user_id": su.get("id")}


@api_router.post("/auth/verify")
async def verify(body: VerifyIn):
    email = body.email.lower()
    data = await supabase_auth_request(
        "POST",
        "/verify",
        {"type": "signup", "token": body.code.strip(), "email": email},
    )
    u = await get_user_by_email(email)
    if not u:
        raise HTTPException(status_code=404, detail="الحساب المحلي غير موجود")
    await update_user_fields(u["user_id"], {"is_verified": True, "auth_provider": "supabase", "password_hash": None})
    u = await ensure_user_referral_code(await get_user_by_email(email))
    sess_info = await create_persistent_session(u["user_id"])
    return {
        "token": sess_info["token"],
        "session_expires_at": sess_info["expires_at"],
        "user": public_user(u),
    }


@api_router.post("/auth/resend-code")
async def resend_code(body: ResendIn):
    email = body.email.lower()
    u = await get_user_by_email(email)
    if not u:
        raise HTTPException(status_code=404, detail="الحساب غير موجود")
    await supabase_auth_request("POST", "/resend", {"type": "signup", "email": email})
    return {"status": "code_sent"}


@api_router.post("/auth/login")
async def login(body: LoginIn):
    email = body.email.lower()
    u = await get_user_by_email(email)
    if u and u.get("role") == "admin":
        if not u.get("password_hash") or not verify_password(body.password, u["password_hash"]):
            raise HTTPException(status_code=401, detail="بيانات الدخول غير صحيحة")
        if u.get("frozen"):
            raise HTTPException(status_code=403, detail="تم تجميد الحساب، تواصل مع الدعم")
        u = await ensure_user_referral_code(u)
        sess_info = await create_persistent_session(u["user_id"])
        return {
            "token": sess_info["token"],
            "session_expires_at": sess_info["expires_at"],
            "user": public_user(u),
        }
    data = await supabase_auth_request(
        "POST",
        "/token?grant_type=password",
        {"email": email, "password": body.password},
    )
    session = data.get("session") or data
    token = session.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="تعذر إنشاء جلسة الدخول")
    su = await supabase_current_user(token)
    if not bool((su or {}).get("email_confirmed_at")):
        raise HTTPException(status_code=403, detail="الحساب غير مفعّل، فعّل بريدك أولاً")
    if not u:
        deleted_row = await db_fetchrow("SELECT email FROM deleted_accounts WHERE email = $1", email)
        if deleted_row:
            raise HTTPException(status_code=403, detail="تم حذف هذا الحساب نهائياً من قبل الإدارة")
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        own_uid = await generate_unique_uid(user_id)
        name_val = ((su or {}).get("user_metadata") or {}).get("name", "")
        if _UID_COL_READY:
            await db_execute(
                "INSERT INTO users (user_id, uid, email, name, password_hash, role, referral_code, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
                user_id,
                own_uid,
                email,
                name_val,
                None,
                "user",
                generate_referral_code(name_val or email),
                True,
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "supabase",
                datetime.now(timezone.utc).isoformat(),
            )
        else:
            await db_execute(
                "INSERT INTO users (user_id, email, name, password_hash, role, referral_code, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
                user_id,
                email,
                name_val,
                None,
                "user",
                generate_referral_code(name_val or email),
                True,
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "supabase",
                datetime.now(timezone.utc).isoformat(),
            )
        u = await get_user_by_email(email)
    else:
        if u.get("frozen"):
            raise HTTPException(status_code=403, detail="تم تجميد الحساب، تواصل مع الدعم")
        await update_user_fields(u["user_id"], {"is_verified": True, "auth_provider": "supabase", "password_hash": None})
        u = await get_user_by_email(email)
    u = await ensure_user_referral_code(u)
    sess_info = await create_persistent_session(u["user_id"])
    return {
        "token": sess_info["token"],
        "session_expires_at": sess_info["expires_at"],
        "user": public_user(u),
    }


@api_router.post("/auth/google/session")
async def google_session(body: GoogleSessionIn):
    su = await supabase_current_user(body.session_token)
    if not su:
        raise HTTPException(status_code=401, detail="فشل تسجيل الدخول عبر Google")
    email = su.get("email", "").lower()
    if not email:
        raise HTTPException(status_code=400, detail="البريد الإلكتروني غير متوفر")
    ref_clean = (body.ref_code or "").strip().upper() or None
    u = await get_user_by_email(email)
    meta = su.get("user_metadata", {})
    if not u:
        deleted_row = await db_fetchrow("SELECT email FROM deleted_accounts WHERE email = $1", email)
        if deleted_row:
            raise HTTPException(status_code=403, detail="تم حذف هذا الحساب نهائياً من قبل الإدارة")
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        own_uid = await generate_unique_uid(user_id)
        full_name = meta.get("full_name", meta.get("name", ""))
        if _UID_COL_READY:
            await db_execute(
                "INSERT INTO users (user_id, uid, email, name, picture, role, referral_code, referred_by, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
                user_id,
                own_uid,
                email,
                full_name,
                meta.get("avatar_url", ""),
                "user",
                generate_referral_code(full_name or email),
                ref_clean,
                True,
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "google",
                datetime.now(timezone.utc).isoformat(),
            )
        else:
            await db_execute(
                "INSERT INTO users (user_id, email, name, picture, role, referral_code, referred_by, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
                user_id,
                email,
                full_name,
                meta.get("avatar_url", ""),
                "user",
                generate_referral_code(full_name or email),
                ref_clean,
                True,
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "google",
                datetime.now(timezone.utc).isoformat(),
            )
        u = await get_user_by_email(email)
    else:
        patch_fields = {}
        if u.get("auth_provider") != "google":
            patch_fields["auth_provider"] = "google"
        if ref_clean and not (u.get("referred_by") or "").strip():
            patch_fields["referred_by"] = ref_clean
        if patch_fields:
            await update_user_fields(u["user_id"], patch_fields)
            u = await get_user_by_email(email)
    if u.get("frozen"):
        raise HTTPException(status_code=403, detail="تم تجميد الحساب")
    u = await ensure_user_referral_code(u)
    sess_info = await create_persistent_session(u["user_id"], raw_token=body.session_token)
    return {
        "token": sess_info["token"],
        "session_expires_at": sess_info["expires_at"],
        "user": public_user(u),
    }


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    u = await ensure_user_referral_code(user)
    return public_user(u)


@api_router.patch("/auth/profile")
async def update_profile(body: ProfileUpdateIn, user: dict = Depends(get_current_user)):
    patch = {}
    if body.name is not None:
        clean_name = body.name.strip()[:80]
        if clean_name:
            patch["name"] = clean_name
    if patch:
        await update_user_fields(user["user_id"], patch)
    u = await ensure_user_referral_code(await get_user_by_id(user["user_id"]))
    return public_user(u)


@api_router.post("/auth/session/ping")
async def ping_session(request: Request, user: dict = Depends(get_current_user)):
    token = _extract_request_token(request)
    if token:
        await _touch_session_sliding(token, force=True)
    return {
        "status": "active",
        "inactivity_days": SESSION_INACTIVITY_DAYS,
        "user_id": user["user_id"],
    }


@api_router.post("/auth/logout")
async def logout(request: Request):
    token = _extract_request_token(request)
    if token:
        _SESSION_TOUCH_CACHE.pop(token, None)
        await db_execute("DELETE FROM user_sessions WHERE session_token = $1", token)
    return {"status": "ok"}


# ================================================================== CRYPTO ROUTES
@api_router.get("/crypto/markets")
async def crypto_markets():
    return await fetch_markets(allow_network=True)


@api_router.get("/market-overrides")
async def public_market_overrides():
    return {
        "overrides": get_all_overrides_snapshot(),
        "server_ts": time.time(),
    }


@api_router.get("/crypto/ticker")
async def crypto_ticker():
    data = await fetch_markets(allow_network=True)
    return [
        {"symbol": m["symbol"].upper(), "id": m["id"], "price": m["current_price"], "change": m.get("price_change_percentage_24h") or 0}
        for m in data[:30]
    ]


@api_router.get("/crypto/coin/{coin_id}")
async def crypto_coin(coin_id: str):
    data = await fetch_markets(allow_network=True)
    for m in data:
        if m["id"] == coin_id:
            return m
    raise HTTPException(status_code=404, detail="العملة غير موجودة")


@api_router.get("/crypto/ohlc/{coin_id}")
async def crypto_ohlc(coin_id: str, days: int = 1):
    return await fetch_ohlc(coin_id, days)


# ================================================================== WALLET / TRANSFER / CURRENCY SWITCH / ORDERS
@api_router.get("/wallet")
async def wallet(user: dict = Depends(get_current_user)):
    fresh_user = await get_user_by_id(user["user_id"]) or user
    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    balances = wallet_state["combined"]
    rate = await get_sar_rate()
    markets = await fetch_markets(allow_network=False)
    price_map = {m["symbol"].upper(): float(m["current_price"] or 0) for m in markets}
    for sym, t in get_cached_exchange_prices().items():
        if float(t.get("price") or 0) > 0:
            price_map[sym] = float(t["price"])
    price_map["USDT"] = 1.0
    price_map["SAR"] = round(1.0 / rate, 8)
    total_usdt = 0.0
    total_withdrawable_usdt = 0.0
    total_trading_usdt = 0.0
    assets = []
    for cur, amt in balances.items():
        c_up = str(cur).strip().upper()
        f_amt = float(amt or 0)
        w_amt = float(wallet_state["withdrawable"].get(c_up, 0.0))
        t_amt = float(wallet_state["trading"].get(c_up, 0.0))
        price_usdt = price_map.get(c_up, 0.0)
        value_usdt = f_amt * price_usdt
        total_usdt += value_usdt
        total_withdrawable_usdt += w_amt * price_usdt
        total_trading_usdt += t_amt * price_usdt
        assets.append({
            "currency": c_up,
            "amount": f_amt,
            "spot_amount": float(wallet_state["spot"].get(c_up, 0.0)),
            "futures_amount": float(wallet_state["futures"].get(c_up, 0.0)),
            "fiat_amount": float(wallet_state["fiat"].get(c_up, 0.0)),
            "prediction_amount": float(wallet_state["prediction"].get(c_up, 0.0)),
            "withdrawable_amount": w_amt,
            "trading_amount": t_amt,
            "value_usdt": round(value_usdt, 2),
            "value_sar": round(value_usdt * rate, 2),
        })
    assets.sort(key=lambda x: x["value_usdt"], reverse=True)
    await ensure_wallet_activity_tables_safe()
    recent_deposits = []
    recent_withdrawals = []
    try:
        recent_deposits = await db_fetch(
            "SELECT * FROM deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
            fresh_user["user_id"],
        )
    except Exception:
        recent_deposits = []
    try:
        recent_withdrawals = await db_fetch(
            "SELECT * FROM withdrawals WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
            fresh_user["user_id"],
        )
    except Exception:
        recent_withdrawals = []
    return {
        "total_usdt": round(total_usdt, 2),
        "total_sar": round(total_usdt * rate, 2),
        "total_withdrawable_usdt": round(total_withdrawable_usdt, 2),
        "total_withdrawable_sar": round(total_withdrawable_usdt * rate, 2),
        "total_trading_usdt": round(total_trading_usdt, 2),
        "total_trading_sar": round(total_trading_usdt * rate, 2),
        "usd_to_sar_rate": rate,
        "currency_switch_enabled": bool(fresh_user.get("currency_switch_enabled", False)),
        "withdrawable_display_enabled": bool(fresh_user.get("withdrawable_display_enabled", False)),
        "preferred_currency": (fresh_user.get("preferred_currency") or "USDT").strip().upper(),
        "balances": balances,
        "spot_balances": wallet_state["spot"],
        "futures_balances": wallet_state["futures"],
        "fiat_balances": wallet_state["fiat"],
        "prediction_balances": wallet_state["prediction"],
        "withdrawable_balances": wallet_state["withdrawable"],
        "trading_balances": wallet_state["trading"],
        "spot_cost_basis": wallet_state["spot_cost_basis"],
        "spot_pnl_log": wallet_state["spot_pnl_log"],
        "recent_deposits": recent_deposits,
        "recent_withdrawals": recent_withdrawals,
        "assets": assets,
    }


async def _process_wallet_transfer(body: WalletTransferIn, user: dict) -> dict:
    fresh_user = await get_user_by_id(user["user_id"]) or user
    if fresh_user.get("frozen"):
        raise HTTPException(status_code=403, detail="الحساب مجمّد")
    require_kyc_verified(fresh_user)

    from_acc = (body.from_account or "").strip().lower()
    to_acc = (body.to_account or "").strip().lower()
    account_labels = {
        "spot": "العقود الفورية",
        "futures": "العقود الآجلة",
        "fiat": "الفيات",
        "prediction": "سوق التوقعات",
    }
    valid_accounts = set(account_labels.keys())
    if from_acc not in valid_accounts or to_acc not in valid_accounts or from_acc == to_acc:
        raise HTTPException(status_code=400, detail="يجب أن تكون المحفظتان مختلفتين")

    cur = (body.currency or "USDT").strip().upper()
    if not cur:
        raise HTTPException(status_code=400, detail="العملة مطلوبة")

    amt = float(body.amount or 0)
    if amt <= 0:
        raise HTTPException(status_code=400, detail="أدخل مبلغاً أكبر من صفر")

    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    buckets = {
        "spot": dict(wallet_state["spot"]),
        "futures": dict(wallet_state["futures"]),
        "fiat": dict(wallet_state["fiat"]),
        "prediction": dict(wallet_state["prediction"]),
    }

    src_map = buckets[from_acc]
    dst_map = buckets[to_acc]

    src_bal = float(src_map.get(cur, 0.0) or 0.0)
    if src_bal + 1e-9 < amt:
        raise HTTPException(
            status_code=400,
            detail=f"الرصيد المتاح في {account_labels[from_acc]} غير كافٍ",
        )

    src_map[cur] = round(max(0.0, src_bal - amt), 8)
    dst_map[cur] = round(float(dst_map.get(cur, 0.0) or 0.0) + amt, 8)

    packed = _pack_wallet_state(
        buckets["spot"],
        buckets["futures"],
        raw_withdrawable=wallet_state["raw_withdrawable"],
        trading_credit=wallet_state["trading_credit"],
        spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
        fiat=buckets["fiat"],
        prediction=buckets["prediction"],
    )
    await update_user_fields(fresh_user["user_id"], {"balances": packed})
    if to_acc == "futures":
        flow_t = "transfer_in"
        flow_amt = amt
    elif from_acc == "futures":
        flow_t = "transfer_out"
        flow_amt = -amt
    else:
        flow_t = "transfer_internal"
        flow_amt = amt
    await log_capital_flow(
        user_id=fresh_user["user_id"],
        pair=f"{cur}",
        currency=cur,
        flow_type=flow_t,
        amount=flow_amt,
        note=f"نقل من {account_labels[from_acc]} إلى {account_labels[to_acc]}",
    )
    updated = await get_user_by_id(fresh_user["user_id"])
    pub = public_user(updated)

    return {
        "status": "transferred",
        "from_account": from_acc,
        "to_account": to_acc,
        "currency": cur,
        "amount": round(amt, 8),
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "fiat_balances": pub["fiat_balances"],
        "prediction_balances": pub["prediction_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
        "user": pub,
    }


@api_router.post("/wallet/transfer")
async def api_wallet_transfer(body: WalletTransferIn, user: dict = Depends(get_current_user)):
    return await _process_wallet_transfer(body, user)


@app.post("/wallet/transfer")
async def root_wallet_transfer(body: WalletTransferIn, user: dict = Depends(get_current_user)):
    return await _process_wallet_transfer(body, user)


@api_router.post("/wallet/switch-currency")
async def switch_currency(body: Optional[SwitchCurrencyIn] = None, user: dict = Depends(get_current_user)):
    fresh_user = await get_user_by_id(user["user_id"]) or user
    require_kyc_verified(fresh_user)
    if not bool(fresh_user.get("currency_switch_enabled", False)):
        raise HTTPException(status_code=403, detail="ميزة التبديل غير مفعّلة لحسابك حالياً")
    current = (fresh_user.get("preferred_currency") or "USDT").strip().upper()
    requested = (body.currency if body and body.currency else "").strip().upper()
    if requested in ("USDT", "SAR"):
        target = requested
    else:
        target = "SAR" if current == "USDT" else "USDT"

    rate = await get_sar_rate()
    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    fiat = dict(wallet_state["fiat"])
    prediction = dict(wallet_state["prediction"])
    raw_withdrawable = dict(wallet_state["raw_withdrawable"])
    trading_credit = dict(wallet_state["trading_credit"])

    for bucket in (spot, futures, fiat, prediction, raw_withdrawable, trading_credit):
        usdt_bal = float(bucket.get("USDT", 0) or 0)
        sar_bal = float(bucket.get("SAR", 0) or 0)
        if target == "SAR":
            if usdt_bal > 0:
                converted_sar = round(usdt_bal * rate, 4)
                bucket["SAR"] = round(sar_bal + converted_sar, 4)
                bucket["USDT"] = 0.0
        else:
            if sar_bal > 0:
                converted_usdt = round(sar_bal / rate, 8)
                bucket["USDT"] = round(usdt_bal + converted_usdt, 8)
                bucket["SAR"] = 0.0

    packed = _pack_wallet_state(
        spot,
        futures,
        raw_withdrawable=raw_withdrawable,
        trading_credit=trading_credit,
        spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
        fiat=fiat,
        prediction=prediction,
    )
    await update_user_fields(fresh_user["user_id"], {"balances": packed, "preferred_currency": target})
    updated = await get_user_by_id(fresh_user["user_id"])
    pub = public_user(updated)
    return {
        "status": "switched",
        "preferred_currency": target,
        "usd_to_sar_rate": rate,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "fiat_balances": pub["fiat_balances"],
        "prediction_balances": pub["prediction_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
        "user": pub,
    }


@api_router.get("/wallet/deposit-config")
async def wallet_deposit_config(user: dict = Depends(get_current_user)):
    s = await get_settings()
    global_wallets = {
        str(k).strip().upper(): str(v).strip()
        for k, v in (s.get("wallet_addresses") or {}).items()
        if str(k).strip() and str(v).strip()
    }
    ref_by = (user.get("referred_by") or "").strip().upper()
    sub_wallets = {}
    if ref_by:
        all_sub_wallets = s.get("sub_admin_wallet_addresses") or {}
        if isinstance(all_sub_wallets, dict):
            sub_wallets = {
                str(k).strip().upper(): str(v).strip()
                for k, v in (all_sub_wallets.get(ref_by) or {}).items()
                if str(k).strip() and str(v).strip()
            }
    user_wallets = {
        str(k).strip().upper(): str(v).strip()
        for k, v in (user.get("wallet_addresses") or {}).items()
        if str(k).strip() and str(v).strip()
    }
    merged_wallets = {**global_wallets, **sub_wallets, **user_wallets}
    markets = await fetch_markets(allow_network=False)
    coins = [
        {
            "id": m.get("id"),
            "symbol": (m.get("symbol") or "").upper(),
            "name": m.get("name") or (m.get("symbol") or "").upper(),
            "image": m.get("image") or "",
        }
        for m in markets
    ]
    sar_cfg = effective_sar_config(user, s)
    kyc_st = effective_kyc_status(user)
    if kyc_st != "verified":
        return {
            "kyc_locked": True,
            "kyc_status": kyc_st,
            "networks": s.get("networks") or DEFAULT_NETWORKS,
            "wallet_addresses": {},
            "sub_admin_wallet_addresses": {},
            "user_wallet_addresses": {},
            "global_wallet_addresses": {},
            "sar_bank_details": {},
            "sar_message": "",
            "sar_fee_amount": sar_cfg.get("sar_fee_amount"),
            "coins": coins,
            "usd_to_sar_rate": await get_sar_rate(),
        }
    return {
        "kyc_locked": False,
        "kyc_status": kyc_st,
        "networks": s.get("networks") or DEFAULT_NETWORKS,
        "wallet_addresses": merged_wallets,
        "sub_admin_wallet_addresses": sub_wallets,
        "user_wallet_addresses": user_wallets,
        "global_wallet_addresses": global_wallets,
        "sar_bank_details": sar_cfg.get("sar_bank_details") or {},
        "sar_message": sar_cfg.get("sar_message") or "",
        "sar_fee_amount": sar_cfg.get("sar_fee_amount"),
        "coins": coins,
        "usd_to_sar_rate": await get_sar_rate(),
    }


_WALLET_ACT_TABLES_READY = False


async def ensure_wallet_activity_tables_safe() -> bool:
    global _WALLET_ACT_TABLES_READY
    if _WALLET_ACT_TABLES_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute(
                """
                CREATE TABLE IF NOT EXISTS deposits (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL,
                  email TEXT DEFAULT '',
                  currency TEXT DEFAULT 'USDT',
                  network TEXT DEFAULT 'BEP20',
                  address TEXT DEFAULT '',
                  amount DOUBLE PRECISION DEFAULT 0,
                  tx_hash TEXT DEFAULT '',
                  status TEXT DEFAULT 'completed',
                  created_at TEXT
                );
                CREATE INDEX IF NOT EXISTS deposits_user_idx ON deposits(user_id);
                CREATE TABLE IF NOT EXISTS withdrawals (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL,
                  email TEXT DEFAULT '',
                  method TEXT DEFAULT 'crypto',
                  currency TEXT DEFAULT 'USDT',
                  network TEXT DEFAULT 'TRC20',
                  destination_platform TEXT DEFAULT '',
                  address TEXT DEFAULT '',
                  bank_details JSONB DEFAULT '{}'::jsonb,
                  amount DOUBLE PRECISION DEFAULT 0,
                  fee DOUBLE PRECISION DEFAULT 0.01,
                  status TEXT DEFAULT 'pending',
                  tx_hash TEXT DEFAULT '',
                  admin_note TEXT DEFAULT '',
                  created_at TEXT,
                  processed_at TEXT
                );
                CREATE INDEX IF NOT EXISTS withdrawals_user_idx ON withdrawals(user_id);
                """
            )
            await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS fee DOUBLE PRECISION DEFAULT 0.01")
            await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS processed_at TEXT")
            await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS tx_hash TEXT DEFAULT ''")
            await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS destination_platform TEXT DEFAULT ''")
        _WALLET_ACT_TABLES_READY = True
        return True
    except Exception as exc:
        logger.warning(f"ensure_wallet_activity_tables_safe warning: {exc}")
        return False


@api_router.get("/deposits")
async def list_user_deposits(user: dict = Depends(get_current_user)):
    await ensure_wallet_activity_tables_safe()
    try:
        return await db_fetch(
            "SELECT * FROM deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
            user["user_id"],
        )
    except Exception as exc:
        logger.warning(f"list_user_deposits warning: {exc}")
        return []


@api_router.get("/withdrawals")
async def list_user_withdrawals(user: dict = Depends(get_current_user)):
    await ensure_wallet_activity_tables_safe()
    try:
        return await db_fetch(
            "SELECT * FROM withdrawals WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
            user["user_id"],
        )
    except Exception as exc:
        logger.warning(f"list_user_withdrawals warning: {exc}")
        return []


@api_router.post("/withdrawals/{withdrawal_id}/cancel")
async def cancel_user_withdrawal(withdrawal_id: str, user: dict = Depends(get_current_user)):
    rec = await db_fetchrow(
        "SELECT * FROM withdrawals WHERE id = $1 AND user_id = $2",
        withdrawal_id,
        user["user_id"],
    )
    if not rec:
        raise HTTPException(status_code=404, detail="طلب السحب غير موجود")
    if rec.get("status") != "pending":
        raise HTTPException(status_code=400, detail="لا يمكن إلغاء هذا السحب بعد معالجته")

    fresh_u = await get_user_by_id(user["user_id"]) or user
    cur = str(rec.get("currency") or "USDT").strip().upper()
    amt = float(rec.get("amount") or 0.0)
    ws = _normalize_wallet_state(fresh_u.get("balances"))
    spot = dict(ws["spot"])
    futures = dict(ws["futures"])
    raw_withdrawable = dict(ws["raw_withdrawable"])
    spot[cur] = round(float(spot.get(cur, 0.0) or 0.0) + amt, 8)
    if bool(fresh_u.get("withdrawable_display_enabled", False)):
        raw_withdrawable[cur] = round(float(raw_withdrawable.get(cur, 0.0) or 0.0) + amt, 8)
    packed = _pack_wallet_state(
        spot,
        futures,
        raw_withdrawable=raw_withdrawable,
        trading_credit=ws["trading_credit"],
        spot_cost_basis=ws["spot_cost_basis"],
        spot_pnl_log=ws.get("spot_pnl_log"),
        fiat=ws["fiat"],
        prediction=ws["prediction"],
    )
    await update_user_fields(fresh_u["user_id"], {"balances": packed})
    now_iso = datetime.now(timezone.utc).isoformat()
    await db_execute(
        "UPDATE withdrawals SET status = 'cancelled', admin_note = 'تم الإلغاء بواسطة المستخدم', processed_at = $1 WHERE id = $2",
        now_iso,
        withdrawal_id,
    )
    updated_rec = await db_fetchrow("SELECT * FROM withdrawals WHERE id = $1", withdrawal_id)
    pub = public_user(await get_user_by_id(fresh_u["user_id"]))
    return {
        "status": "cancelled",
        "withdrawal": updated_rec,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.post("/withdraw")
async def create_withdraw(body: WithdrawIn, user: dict = Depends(get_current_user)):
    fresh_user = await get_user_by_id(user["user_id"]) or user
    if fresh_user.get("frozen"):
        raise HTTPException(status_code=403, detail="الحساب مجمّد")
    require_kyc_verified(fresh_user)

    is_bank = (
        (body.method or "").strip().lower() in ("bank", "bank_transfer")
        or (body.network or "").strip().upper() == "BANK_TRANSFER"
        or (body.currency or "").strip().upper() == "SAR"
    )
    cur = (body.currency or ("SAR" if is_bank else "USDT")).strip().upper()
    addr = (body.address or body.iban or body.account_number or "").strip()
    amt = float(body.amount or 0)
    if amt <= 0:
        raise HTTPException(status_code=400, detail="أدخل مبلغاً أكبر من صفر")
    if not is_bank and (not cur or not addr):
        raise HTTPException(status_code=400, detail="أدخل العملة والعنوان ومبلغاً أكبر من صفر")

    s = await get_settings()
    if not bool(fresh_user.get("fee_verified", False)):
        if is_bank:
            bank_fee_enabled = bool(
                fresh_user.get("bank_release_fee_enabled")
                if fresh_user.get("bank_release_fee_enabled") is not None
                else (
                    fresh_user.get("bank_withdrawal_fee_enabled")
                    if fresh_user.get("bank_withdrawal_fee_enabled") is not None
                    else fresh_user.get("sar_release_fee_enabled", False)
                )
            )
            if bank_fee_enabled:
                sar_cfg = effective_sar_config(fresh_user, s)
                raise HTTPException(
                    status_code=402,
                    detail={
                        "code": "WITHDRAWAL_FEE_REQUIRED",
                        "fee_amount": sar_cfg.get("sar_fee_amount", 0),
                        "currency": "SAR",
                        "message": sar_cfg.get("sar_message") or "مطلوب دفع رسوم التحرير البنكي لإتمام السحب",
                    },
                )
        else:
            crypto_fee_enabled = bool(
                fresh_user.get("release_fee_enabled")
                if fresh_user.get("release_fee_enabled") is not None
                else fresh_user.get("withdrawal_fee_enabled", False)
            )
            if crypto_fee_enabled:
                crypto_cfg = effective_config(fresh_user, s)
                raise HTTPException(
                    status_code=402,
                    detail={
                        "code": "WITHDRAWAL_FEE_REQUIRED",
                        "fee_amount": crypto_cfg.get("fee_amount", 0),
                        "currency": crypto_cfg.get("currency", "USDT"),
                        "message": crypto_cfg.get("message") or "مطلوب إتمام رسوم التحقق لتفعيل السحب على هذا الحساب",
                    },
                )

    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    raw_withdrawable = dict(wallet_state["raw_withdrawable"])
    avail_withdrawable = float(wallet_state["withdrawable"].get(cur, 0.0) or 0.0)
    total_avail = float(spot.get(cur, 0.0) or 0.0) + float(futures.get(cur, 0.0) or 0.0)

    withdrawable_display_enabled = bool(fresh_user.get("withdrawable_display_enabled", False))
    spot_bal = float(spot.get(cur, 0.0) or 0.0)

    if withdrawable_display_enabled:
        if amt > avail_withdrawable + 1e-9:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"لا يمكن سحب رصيد التداول المضاف من الإدارة. "
                    f"الأرباح القابلة للسحب حالياً لعملة {cur} هي {avail_withdrawable:g} {cur} فقط."
                ),
            )
        if total_avail + 1e-9 < amt:
            raise HTTPException(status_code=400, detail=f"الرصيد المتاح لعملة {cur} غير كافٍ")

        if spot_bal >= amt:
            spot[cur] = round(max(0.0, spot_bal - amt), 8)
        else:
            rem = round(amt - spot_bal, 8)
            spot[cur] = 0.0
            futures[cur] = round(max(0.0, float(futures.get(cur, 0.0) or 0.0) - rem), 8)

        raw_withdrawable[cur] = round(max(0.0, float(raw_withdrawable.get(cur, 0.0) or 0.0) - amt), 8)
    else:
        if spot_bal + 1e-9 < amt:
            raise HTTPException(status_code=400, detail=f"رصيد {cur} الفوري غير كافٍ")
        spot[cur] = round(max(0.0, spot_bal - amt), 8)
        raw_withdrawable[cur] = round(max(0.0, float(raw_withdrawable.get(cur, 0.0) or 0.0) - amt), 8)

    packed = _pack_wallet_state(
        spot,
        futures,
        raw_withdrawable=raw_withdrawable,
        trading_credit=wallet_state["trading_credit"],
        spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
        fiat=wallet_state["fiat"],
        prediction=wallet_state["prediction"],
    )
    await update_user_fields(fresh_user["user_id"], {"balances": packed})

    now_iso = datetime.now(timezone.utc).isoformat()
    net_val = "BANK_TRANSFER" if is_bank else (body.network or "TRC20").strip().upper()
    dest_platform = (body.destination_platform or ("تحويل بنكي" if is_bank else "محفظة خارجية")).strip()
    bank_info = {}
    if is_bank:
        bank_info = {
            "bank_name": (body.bank_name or "").strip(),
            "account_name": (body.account_name or "").strip(),
            "account_number": (body.account_number or "").strip(),
            "iban": (body.iban or "").strip(),
            "purpose": (body.purpose or "").strip(),
        }

    w_status = "pending"
    tx_hash = ""
    admin_note = ""
    processed_at = None

    if not is_bank and AUTO_CRYPTO_PAYOUT_ENABLED and MEXC_API_KEY and MEXC_API_SECRET:
        try:
            mexc_res = await execute_mexc_withdraw(cur, net_val, addr, amt)
            w_status = "completed"
            tx_hash = mexc_res.get("tx_id") or ""
            admin_note = "تم الإرسال تلقائياً عبر MEXC API"
            processed_at = now_iso
        except Exception as exc:
            logger.warning(f"Auto MEXC withdraw fallback to manual review: {exc}")
            admin_note = f"بانتظار المراجعة اليدوية ({str(exc)[:140]})"

    w_fee = calc_withdraw_fee(cur, net_val, is_bank)
    withdrawal_rec = {
        "id": f"wdr_{uuid.uuid4().hex[:10]}",
        "user_id": fresh_user["user_id"],
        "email": fresh_user.get("email") or "",
        "method": "bank_transfer" if is_bank else "crypto",
        "currency": cur,
        "network": net_val,
        "destination_platform": dest_platform,
        "address": addr,
        "bank_details": bank_info,
        "amount": round(amt, 8),
        "fee": w_fee,
        "status": w_status,
        "tx_hash": tx_hash,
        "admin_note": admin_note,
        "created_at": now_iso,
        "processed_at": processed_at,
    }
    await ensure_wallet_activity_tables_safe()
    await db_execute(
        "INSERT INTO withdrawals (id, user_id, email, method, currency, network, destination_platform, "
        "address, bank_details, amount, fee, status, tx_hash, admin_note, created_at, processed_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
        withdrawal_rec["id"],
        withdrawal_rec["user_id"],
        withdrawal_rec["email"],
        withdrawal_rec["method"],
        withdrawal_rec["currency"],
        withdrawal_rec["network"],
        withdrawal_rec["destination_platform"],
        withdrawal_rec["address"],
        withdrawal_rec["bank_details"],
        withdrawal_rec["amount"],
        withdrawal_rec["fee"],
        withdrawal_rec["status"],
        withdrawal_rec["tx_hash"],
        withdrawal_rec["admin_note"],
        withdrawal_rec["created_at"],
        withdrawal_rec["processed_at"],
    )

    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "wallet_activity",
                "target_user_id": fresh_user["user_id"],
                "kind": "withdrawal",
                "record": withdrawal_rec,
            }
        )
    )

    asyncio.create_task(
        send_mobile_notification_to_user(
            user_id=fresh_user["user_id"],
            title="AuraX",
            body=(
                f"تم تحويل مبلغ {amt:g} {cur} عبر {net_val} بنجاح"
                if w_status == "completed"
                else f"تم استلام طلب سحب بمبلغ {amt:g} {cur} إلى {dest_platform} ({net_val})"
            ),
            ntype="withdraw",
            url="/wallet",
        )
    )

    pub = public_user({**fresh_user, "balances": packed})
    return {
        "status": w_status,
        "withdrawal": withdrawal_rec,
        "method": withdrawal_rec["method"],
        "currency": cur,
        "network": net_val,
        "destination_platform": dest_platform,
        "address": addr,
        "amount": amt,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.post("/wallet/demo-refill")
async def demo_refill(user: dict = Depends(get_current_user)):
    fresh_user = await get_user_by_id(user["user_id"]) or user
    if fresh_user.get("frozen"):
        raise HTTPException(status_code=403, detail="الحساب مجمّد")
    require_kyc_verified(fresh_user)
    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    trading_credit = dict(wallet_state["trading_credit"])
    spot["USDT"] = round(float(spot.get("USDT", 0) or 0) + 10000, 8)
    trading_credit["USDT"] = round(float(trading_credit.get("USDT", 0) or 0) + 10000, 8)
    packed = _pack_wallet_state(
        spot,
        futures,
        raw_withdrawable=wallet_state["raw_withdrawable"],
        trading_credit=trading_credit,
        spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
        fiat=wallet_state["fiat"],
        prediction=wallet_state["prediction"],
    )
    await update_user_fields(fresh_user["user_id"], {"balances": packed})
    pub = public_user(await get_user_by_id(fresh_user["user_id"]))
    return {
        "status": "ok",
        "usdt": pub["balances"].get("USDT", 0),
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.post("/orders")
async def create_order(body: OrderIn, user: dict = Depends(get_current_user)):
    fresh_user = await get_user_by_id(user["user_id"]) or user
    if fresh_user.get("frozen"):
        raise HTTPException(status_code=403, detail="الحساب مجمّد")
    require_kyc_verified(fresh_user)
    if body.amount is None or float(body.amount) <= 0:
        raise HTTPException(status_code=400, detail="المبلغ يجب أن يكون أكبر من صفر")

    qty = float(body.amount)
    base_sym = (body.symbol or body.pair.split("/")[0]).strip().upper()
    quote_sym = body.pair.split("/")[1].upper() if "/" in body.pair else "USDT"
    is_sar_quote = quote_sym == "SAR"
    rate = await get_sar_rate()

    live_merged = get_cached_exchange_prices()
    markets = await fetch_markets(allow_network=False)
    coin = next((m for m in markets if m["symbol"].upper() == base_sym), None)
    explicit_price = (
        body.price
        if (body.price and float(body.price) > 0)
        else (body.entry_price if (body.entry_price and float(body.entry_price) > 0) else None)
    )
    is_mkt_ord = (body.order_type or "market").strip().lower() in ("market", "chase_limit")
    if is_mkt_ord and has_active_price_override(base_sym) and base_sym in live_merged and float(live_merged[base_sym].get("price") or 0) > 0:
        raw_usd = float(live_merged[base_sym]["price"])
        price = round(raw_usd * rate, 4) if is_sar_quote else raw_usd
    elif explicit_price is not None:
        price = float(explicit_price)
    elif base_sym in live_merged and float(live_merged[base_sym].get("price") or 0) > 0:
        raw_usd = float(live_merged[base_sym]["price"])
        price = round(raw_usd * rate, 4) if is_sar_quote else raw_usd
    elif coin and float(coin.get("current_price") or 0) > 0:
        raw_usd = float(coin["current_price"])
        price = round(raw_usd * rate, 4) if is_sar_quote else raw_usd
    else:
        markets_net = await fetch_markets(allow_network=True)
        coin_net = next((m for m in markets_net if m["symbol"].upper() == base_sym), None)
        if coin_net and float(coin_net.get("current_price") or 0) > 0:
            raw_usd = float(coin_net["current_price"])
            price = round(raw_usd * rate, 4) if is_sar_quote else raw_usd
        else:
            price = 0.0
    if price <= 0:
        raise HTTPException(status_code=400, detail="سعر غير صالح")

    wallet_state = _normalize_wallet_state(fresh_user.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    raw_withdrawable = dict(wallet_state["raw_withdrawable"])
    trading_credit = dict(wallet_state["trading_credit"])
    spot_cost_basis = {k: dict(v) for k, v in wallet_state["spot_cost_basis"].items()}
    spot_pnl_log = list(wallet_state.get("spot_pnl_log") or [])
    realized_spot_pnl_usd = 0.0

    cost = round(price * qty, 8)
    norm_side = normalize_side(body.side)
    lev = max(1, int(body.leverage or 1))
    market_type = (body.market or "spot").strip().lower()
    order_type_norm = (body.order_type or "market").strip().lower()
    margin_mode = normalize_margin_mode(body.margin_mode)
    sl_val = float(body.stop_loss) if (body.stop_loss and float(body.stop_loss) > 0) else None
    tp_val = float(body.take_profit) if (body.take_profit and float(body.take_profit) > 0) else None

    realized_spot_profit = 0.0

    if market_type == "spot":
        quote_bal = float(spot.get(quote_sym, 0.0) or 0.0)
        coin_bal = float(spot.get(base_sym, 0.0) or 0.0)
        if norm_side == "long":
            if quote_bal + 1e-9 < cost:
                raise HTTPException(status_code=400, detail=f"رصيد {quote_sym} الفوري غير كافٍ")
            spot[quote_sym] = round(max(0.0, quote_bal - cost), 8)
            spot[base_sym] = round(coin_bal + qty, 8)

            cost_usd = (cost / rate) if is_sar_quote else cost
            prev_basis = spot_cost_basis.get(base_sym) or {"qty": 0.0, "cost_usdt": 0.0}
            spot_cost_basis[base_sym] = {
                "qty": round(float(prev_basis.get("qty", 0.0)) + qty, 8),
                "cost_usdt": round(float(prev_basis.get("cost_usdt", 0.0)) + cost_usd, 8),
            }
        else:
            if coin_bal + 1e-9 < qty:
                raise HTTPException(status_code=400, detail=f"رصيد {base_sym} الفوري غير كافٍ")
            spot[base_sym] = round(max(0.0, coin_bal - qty), 8)
            spot[quote_sym] = round(quote_bal + cost, 8)

            prev_basis = spot_cost_basis.get(base_sym) or {"qty": 0.0, "cost_usdt": 0.0}
            prev_q = float(prev_basis.get("qty", 0.0))
            prev_c = float(prev_basis.get("cost_usdt", 0.0))
            if prev_q > 1e-8:
                matched_qty = min(qty, prev_q)
                avg_cost_usd = prev_c / prev_q
                cost_of_sold_usd = avg_cost_usd * matched_qty
                proceeds_usd = ((price * matched_qty) / rate) if is_sar_quote else (price * matched_qty)
                pnl_usd = proceeds_usd - cost_of_sold_usd

                rem_q = round(max(0.0, prev_q - matched_qty), 8)
                rem_c = round(max(0.0, prev_c - cost_of_sold_usd), 8)
                if rem_q <= 1e-8:
                    spot_cost_basis.pop(base_sym, None)
                else:
                    spot_cost_basis[base_sym] = {"qty": rem_q, "cost_usdt": rem_c}

                realized_spot_pnl_usd = round(pnl_usd, 6)
                sell_price_usd = (price / rate) if is_sar_quote else price
                pnl_pct_spot = round((pnl_usd / cost_of_sold_usd) * 100.0, 2) if cost_of_sold_usd > 1e-8 else 0.0
                spot_pnl_log.append({
                    "id": f"spnl_{uuid.uuid4().hex[:8]}",
                    "symbol": base_sym,
                    "qty": round(matched_qty, 8),
                    "avg_cost_usdt": round(avg_cost_usd, 8),
                    "sell_price_usdt": round(sell_price_usd, 8),
                    "cost_usdt": round(cost_of_sold_usd, 6),
                    "pnl_usdt": realized_spot_pnl_usd,
                    "pnl_pct": pnl_pct_spot,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                })
                spot_pnl_log = spot_pnl_log[-150:]
                pnl_quote = round(pnl_usd * rate, 8) if is_sar_quote else round(pnl_usd, 8)
                if pnl_quote > 0:
                    realized_spot_profit = pnl_quote
                    raw_withdrawable[quote_sym] = round(
                        float(raw_withdrawable.get(quote_sym, 0.0) or 0.0) + realized_spot_profit, 8
                    )
                elif pnl_quote < 0:
                    loss_abs = abs(pnl_quote)
                    tc = float(trading_credit.get(quote_sym, 0.0) or 0.0)
                    if tc >= loss_abs:
                        trading_credit[quote_sym] = round(tc - loss_abs, 8)
                    else:
                        overflow = round(loss_abs - tc, 8)
                        trading_credit[quote_sym] = 0.0
                        raw_withdrawable[quote_sym] = round(
                            max(0.0, float(raw_withdrawable.get(quote_sym, 0.0) or 0.0) - overflow), 8
                        )

        reserved_margin = 0.0
        order_status = "filled"
    else:
        if order_type_norm in ("trigger", "stop", "trailing_stop", "trailing") and body.trigger_price and float(body.trigger_price) > 0:
            price = float(body.trigger_price)
            cost = round(price * qty, 8)
        margin = round(cost / lev, 8)
        fut_quote_bal = float(futures.get(quote_sym, 0.0) or 0.0)
        if fut_quote_bal + 1e-9 < margin:
            raise HTTPException(status_code=400, detail=f"هامش {quote_sym} في العقود غير كافٍ")
        futures[quote_sym] = round(max(0.0, fut_quote_bal - margin), 8)
        reserved_margin = margin
        if order_type_norm in ("market", "chase_limit"):
            order_status = "filled"
        else:
            order_status = "open"

    packed = _pack_wallet_state(
        spot,
        futures,
        raw_withdrawable=raw_withdrawable,
        trading_credit=trading_credit,
        spot_cost_basis=spot_cost_basis,
        fiat=wallet_state["fiat"],
        prediction=wallet_state["prediction"],
        spot_pnl_log=spot_pnl_log,
    )
    await update_user_fields(fresh_user["user_id"], {"balances": packed})
    pub = public_user(await get_user_by_id(fresh_user["user_id"]))

    raw_tp_targets = [t.model_dump() for t in body.tp_targets] if body.tp_targets else None
    profit_lock_enabled = bool(body.auto_lock_profits or raw_tp_targets or body.profit_lock_steps)
    tp_targets = (
        normalize_tp_targets(
            raw_targets=raw_tp_targets,
            entry_price=price,
            side=norm_side,
            steps_pct=body.profit_lock_steps,
            step_gap_pct=body.profit_lock_gap_pct,
        )
        if profit_lock_enabled
        else []
    )

    trig_val = float(body.trigger_price) if (body.trigger_price and float(body.trigger_price) > 0) else None
    cb_val = float(body.callback_rate) if (body.callback_rate and float(body.callback_rate) > 0) else None
    now_iso_ord = datetime.now(timezone.utc).isoformat()
    order = {
        "id": f"ord_{uuid.uuid4().hex[:10]}",
        "user_id": fresh_user["user_id"],
        "pair": f"{base_sym}/{quote_sym}",
        "market": market_type,
        "side": norm_side,
        "order_type": order_type_norm,
        "price": round(price, 8),
        "amount": qty,
        "leverage": lev,
        "margin_mode": margin_mode,
        "reserved_margin": reserved_margin,
        "stop_loss": sl_val,
        "take_profit": tp_val,
        "trigger_price": trig_val,
        "callback_rate": cb_val,
        "status": order_status,
        "created_at": now_iso_ord,
    }
    await db_execute(
        "INSERT INTO orders (id, user_id, pair, market, side, order_type, price, amount, "
        "leverage, margin_mode, reserved_margin, stop_loss, take_profit, trigger_price, callback_rate, status, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)",
        order["id"],
        order["user_id"],
        order["pair"],
        order["market"],
        order["side"],
        order["order_type"],
        order["price"],
        order["amount"],
        order["leverage"],
        order["margin_mode"],
        order["reserved_margin"],
        order["stop_loss"],
        order["take_profit"],
        order["trigger_price"],
        order["callback_rate"],
        order["status"],
        order["created_at"],
    )
    position = None
    if market_type == "futures" and order_status == "filled":
        pmargin = round((price * qty) / lev, 8)
        cross_free_after = max(0.0, float(futures.get(quote_sym, 0.0) or 0.0))
        if margin_mode == "cross":
            existing_cross = await db_fetch(
                "SELECT * FROM positions WHERE user_id = $1 AND status = 'open' AND margin_mode = 'cross'",
                fresh_user["user_id"],
            )
            other_m = 0.0
            other_upnl = 0.0
            other_maint = 0.0
            for ep in existing_cross:
                ep_pair = str(ep.get("pair") or "BTC/USDT")
                ep_q = ep_pair.split("/")[1].upper() if "/" in ep_pair else "USDT"
                if ep_q != quote_sym:
                    continue
                ep_base = str(ep.get("symbol") or ep_pair.split("/")[0]).upper()
                ep_entry = float(ep.get("entry_price") or 0.0)
                ep_qty = float(ep.get("amount") or 0.0)
                ep_lev = max(1, int(ep.get("leverage") or 1))
                ep_margin = float(ep.get("margin") or ((ep_entry * ep_qty) / ep_lev))
                ep_usd = float((live_merged.get(ep_base) or {}).get("price") or 0.0)
                ep_mark = (ep_usd * rate if is_sar_quote else ep_usd) if ep_usd > 0 else ep_entry
                other_m += ep_margin
                other_upnl += calc_unrealized_pnl(ep_entry, ep_mark, ep_qty, ep.get("side"))
                other_maint += ep_mark * ep_qty * get_mmr_for_leverage(ep_lev)
            liq_p = calc_liq_price(
                price,
                lev,
                norm_side,
                "cross",
                margin=pmargin,
                qty=qty,
                cross_available_wallet=cross_free_after,
                other_cross_margin=other_m,
                other_cross_upnl=other_upnl,
                other_cross_maint=other_maint,
            )
        else:
            liq_p = calc_liq_price(price, lev, norm_side, "isolated", margin=pmargin, qty=qty)

        init_margin_hist = [
            {
                "action": "open",
                "delta": pmargin,
                "margin_after": pmargin,
                "liq_price": liq_p,
                "leverage": lev,
                "mode": margin_mode,
                "note": "الهامش المبدئي عند فتح الصفقة",
                "created_at": now_iso_ord,
            }
        ]
        position = {
            "id": f"pos_{uuid.uuid4().hex[:10]}",
            "user_id": fresh_user["user_id"],
            "pair": f"{base_sym}/{quote_sym}",
            "symbol": base_sym,
            "side": norm_side,
            "entry_price": round(price, 8),
            "amount": qty,
            "initial_amount": qty,
            "leverage": lev,
            "margin_mode": margin_mode,
            "liq_price": liq_p,
            "stop_loss": sl_val,
            "take_profit": tp_val,
            "margin": pmargin,
            "initial_margin": pmargin,
            "margin_history": init_margin_hist,
            "profit_lock_enabled": profit_lock_enabled,
            "tp_targets": tp_targets,
            "status": "open",
            "pnl": 0.0,
            "realized_pnl": 0.0,
            "opened_at": now_iso_ord,
        }
        await db_execute(
            "INSERT INTO positions (id, user_id, pair, symbol, side, entry_price, amount, initial_amount, "
            "leverage, margin_mode, liq_price, stop_loss, take_profit, margin, initial_margin, "
            "margin_history, profit_lock_enabled, tp_targets, status, pnl, realized_pnl, opened_at) "
            "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)",
            position["id"],
            position["user_id"],
            position["pair"],
            position["symbol"],
            position["side"],
            position["entry_price"],
            position["amount"],
            position["initial_amount"],
            position["leverage"],
            position["margin_mode"],
            position["liq_price"],
            position["stop_loss"],
            position["take_profit"],
            position["margin"],
            position["initial_margin"],
            position["margin_history"],
            position["profit_lock_enabled"],
            position["tp_targets"],
            position["status"],
            position["pnl"],
            position["realized_pnl"],
            position["opened_at"],
        )
        await log_capital_flow(
            user_id=fresh_user["user_id"],
            pair=f"{base_sym}/{quote_sym}",
            currency=quote_sym,
            flow_type="open_margin",
            amount=-pmargin,
            note=f"حجز هامش فتح صفقة {'طويل' if norm_side == 'long' else 'قصير'} {lev}x ({'متبادل' if margin_mode == 'cross' else 'معزول'})",
        )
    return {
        "status": order_status,
        "order": order,
        "position": position,
        "realized_profit": realized_spot_profit,
        "realized_spot_pnl_usd": realized_spot_pnl_usd,
        "spot_cost_basis": pub.get("spot_cost_basis", {}),
        "spot_pnl_log": pub.get("spot_pnl_log", []),
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
        "usdt_balance": pub["balances"].get("USDT", 0),
        "sar_balance": pub["balances"].get("SAR", 0),
    }


@api_router.get("/orders/open")
async def list_open_orders(user: dict = Depends(get_current_user)):
    return await db_fetch(
        "SELECT * FROM orders WHERE user_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 100",
        user["user_id"],
    )


@api_router.delete("/orders/{order_id}")
async def cancel_order(order_id: str, user: dict = Depends(get_current_user)):
    require_kyc_verified(user)
    ord_row = await db_fetchrow(
        "SELECT * FROM orders WHERE id = $1 AND user_id = $2 AND status = 'open'",
        order_id,
        user["user_id"],
    )
    if not ord_row:
        raise HTTPException(status_code=404, detail="الأمر المعلق غير موجود")
    pair_str = str(ord_row.get("pair") or "BTC/USDT")
    quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
    reserved = float(ord_row.get("reserved_margin") or 0.0)
    if reserved <= 0 and (ord_row.get("market") or "").lower() == "futures":
        lev = max(1, int(ord_row.get("leverage") or 1))
        reserved = round((float(ord_row.get("price") or 0) * float(ord_row.get("amount") or 0)) / lev, 8)

    u = await get_user_by_id(user["user_id"]) or user
    wallet_state = _normalize_wallet_state(u.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    if reserved > 0:
        futures[quote_sym] = round(float(futures.get(quote_sym, 0.0) or 0.0) + reserved, 8)
        await update_user_fields(
            user["user_id"],
            {
                "balances": _pack_wallet_state(
                    spot,
                    futures,
                    raw_withdrawable=wallet_state["raw_withdrawable"],
                    trading_credit=wallet_state["trading_credit"],
                    spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
                    fiat=wallet_state["fiat"],
                    prediction=wallet_state["prediction"],
                )
            },
        )

    await db_execute("UPDATE orders SET status = 'cancelled' WHERE id = $1", order_id)
    pub = public_user(await get_user_by_id(user["user_id"]))
    return {
        "status": "cancelled",
        "order_id": order_id,
        "refunded_margin": reserved,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.get("/futures/trades")
async def list_futures_trades(user: dict = Depends(get_current_user)):
    return await db_fetch(
        "SELECT * FROM futures_trades WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200",
        user["user_id"],
    )


@api_router.patch("/positions/{position_id}/tpsl")
async def update_position_tpsl(
    position_id: str,
    body: PositionTpSlIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    pos = await db_fetchrow(
        "SELECT id FROM positions WHERE id = $1 AND user_id = $2 AND status = 'open'",
        position_id,
        user["user_id"],
    )
    if not pos:
        raise HTTPException(status_code=404, detail="المركز غير موجود")
    sl_val = float(body.stop_loss) if (body.stop_loss and float(body.stop_loss) > 0) else None
    tp_val = float(body.take_profit) if (body.take_profit and float(body.take_profit) > 0) else None
    await db_execute(
        "UPDATE positions SET stop_loss = $1, take_profit = $2 WHERE id = $3",
        sl_val,
        tp_val,
        position_id,
    )
    return {"status": "ok", "position_id": position_id, "stop_loss": sl_val, "take_profit": tp_val}


@api_router.patch("/positions/{position_id}/profit-lock")
async def update_position_profit_lock(
    position_id: str,
    body: PositionProfitLockIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    pos = await db_fetchrow(
        "SELECT * FROM positions WHERE id = $1 AND user_id = $2 AND status = 'open'",
        position_id,
        user["user_id"],
    )
    if not pos:
        raise HTTPException(status_code=404, detail="المركز غير موجود")

    if not body.enabled:
        await db_execute(
            "UPDATE positions SET profit_lock_enabled = FALSE, tp_targets = '[]'::jsonb WHERE id = $1",
            position_id,
        )
        return {"status": "disabled", "position_id": position_id, "tp_targets": []}

    raw_list = [t.model_dump() for t in body.targets] if body.targets else None
    targets = normalize_tp_targets(
        raw_targets=raw_list,
        entry_price=float(pos["entry_price"] or 0.0),
        side=pos["side"],
        steps_pct=body.steps_pct,
        step_gap_pct=body.step_gap_pct,
    )
    if not targets:
        raise HTTPException(status_code=400, detail="النسب المسموحة لحجز الأرباح هي 25 و50 و75 و100 فقط")

    await db_execute(
        "UPDATE positions SET profit_lock_enabled = TRUE, tp_targets = $1 WHERE id = $2",
        targets,
        position_id,
    )
    return {"status": "enabled", "position_id": position_id, "tp_targets": targets}


@api_router.post("/positions/{position_id}/lock-profit")
async def lock_profit_now(
    position_id: str,
    body: LockProfitNowIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    pct = float(body.pct)
    if pct not in ALLOWED_PROFIT_LOCK_PCTS:
        raise HTTPException(status_code=400, detail="النسبة المسموحة هي 25 أو 50 أو 75 أو 100 فقط")

    pos = await db_fetchrow(
        "SELECT * FROM positions WHERE id = $1 AND user_id = $2 AND status = 'open'",
        position_id,
        user["user_id"],
    )
    if not pos:
        raise HTTPException(status_code=404, detail="المركز غير موجود")

    pair_str = str(pos.get("pair") or "BTC/USDT")
    quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
    rate = await get_sar_rate()
    sym_up = (pos["symbol"] or "").upper()
    live_merged = get_cached_exchange_prices()
    markets = await fetch_markets(allow_network=False)
    coin = next((m for m in markets if m["symbol"].upper() == sym_up), None)
    if has_active_price_override(sym_up) and sym_up in live_merged and float(live_merged[sym_up].get("price") or 0) > 0:
        raw_usd = float(live_merged[sym_up]["price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    elif body.close_price and float(body.close_price) > 0:
        close_price = float(body.close_price)
    elif sym_up in live_merged and float(live_merged[sym_up].get("price") or 0) > 0:
        raw_usd = float(live_merged[sym_up]["price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    elif coin and float(coin.get("current_price") or 0) > 0:
        raw_usd = float(coin["current_price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    else:
        close_price = float(pos["entry_price"])

    settled = await _settle_position_close(
        pos,
        close_price=close_price,
        close_pct=pct,
        reason="profit_lock_manual",
        basis="initial",
    )
    pub = public_user(await get_user_by_id(user["user_id"]))
    return {
        **settled,
        "locked_pct": pct,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.get("/positions")
async def list_positions(user: dict = Depends(get_current_user)):
    rows = await db_fetch(
        "SELECT * FROM positions WHERE user_id = $1 AND status = 'open' ORDER BY opened_at DESC LIMIT 100",
        user["user_id"],
    )
    if not rows:
        return []
    fresh_u = await get_user_by_id(user["user_id"]) or user
    ws = _normalize_wallet_state(fresh_u.get("balances"))
    live_merged = get_cached_exchange_prices()
    mark_map = {
        sym: float(t.get("price") or 0.0)
        for sym, t in live_merged.items()
        if float(t.get("price") or 0.0) > 0
    }
    if not mark_map:
        for m in await fetch_markets(allow_network=False):
            if float(m.get("current_price") or 0.0) > 0:
                mark_map[str(m.get("symbol") or "").upper()] = float(m["current_price"])
    rate = await get_sar_rate()
    metrics = compute_cross_pool_metrics(rows, ws["futures"], mark_map, sar_rate=rate)
    enriched = []
    for r in rows:
        item = dict(r)
        m = metrics.get(str(item.get("id") or ""))
        if m:
            item["mark_price"] = m["mark_price"]
            item["liq_price"] = m["liq_price"]
            item["unrealized_pnl"] = m["unrealized_pnl"]
            item["unrealized_pnl_pct"] = m["unrealized_pnl_pct"]
            item["margin_ratio"] = m["margin_ratio"]
            item["maintenance_margin"] = m["maintenance_margin"]
        if not isinstance(item.get("margin_history"), list):
            item["margin_history"] = []
        enriched.append(item)
    return enriched


@api_router.get("/futures/capital-flow")
async def list_futures_capital_flow(user: dict = Depends(get_current_user)):
    return await db_fetch(
        "SELECT * FROM futures_capital_flow WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200",
        user["user_id"],
    )


@api_router.post("/positions/{position_id}/adjust-margin")
async def adjust_position_margin(
    position_id: str,
    body: AdjustMarginIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    pos = await db_fetchrow(
        "SELECT * FROM positions WHERE id = $1 AND user_id = $2 AND status = 'open'",
        position_id,
        user["user_id"],
    )
    if not pos:
        raise HTTPException(status_code=404, detail="المركز غير موجود")
    mode = normalize_margin_mode(pos.get("margin_mode"))
    if mode != "isolated":
        raise HTTPException(status_code=400, detail="تعديل الهامش اليدوي متاح لوضع الهامش المعزول فقط")

    amt = float(body.amount or 0.0)
    action = (body.action or "add").strip().lower()
    if amt <= 0 or action not in ("add", "reduce"):
        raise HTTPException(status_code=400, detail="أدخل مبلغاً صحيحاً ونوع عملية صالحاً")

    pair_str = str(pos.get("pair") or "BTC/USDT")
    quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
    fresh_u = await get_user_by_id(user["user_id"]) or user
    ws = _normalize_wallet_state(fresh_u.get("balances"))
    spot = dict(ws["spot"])
    futures = dict(ws["futures"])
    cur_margin = float(pos.get("margin") or 0.0)
    entry = float(pos.get("entry_price") or 0.0)
    qty = float(pos.get("amount") or 0.0)
    lev = max(1, int(pos.get("leverage") or 1))
    min_margin = max(0.01, (entry * qty) * get_mmr_for_leverage(lev) * 1.25)

    if action == "add":
        avail_fut = float(futures.get(quote_sym, 0.0) or 0.0)
        if amt > avail_fut + 1e-9:
            raise HTTPException(status_code=400, detail=f"الرصيد المتاح في العقود ({quote_sym}) غير كافٍ")
        futures[quote_sym] = round(max(0.0, avail_fut - amt), 8)
        new_margin = round(cur_margin + amt, 8)
        delta_signed = amt
        note_txt = f"إضافة هامش معزول بمبلغ {amt:g} {quote_sym}"
    else:
        if cur_margin - amt < min_margin:
            max_reducible = max(0.0, cur_margin - min_margin)
            raise HTTPException(
                status_code=400,
                detail=f"لا يمكن تقليل الهامش دون الحد الأدنى للصيانة. الحد الأقصى للتقليل: {max_reducible:.4f} {quote_sym}",
            )
        futures[quote_sym] = round(float(futures.get(quote_sym, 0.0) or 0.0) + amt, 8)
        new_margin = round(cur_margin - amt, 8)
        delta_signed = -amt
        note_txt = f"تقليل هامش معزول بمبلغ {amt:g} {quote_sym}"

    new_liq = calc_liq_price(entry, lev, pos.get("side"), "isolated", margin=new_margin, qty=qty)
    now_iso = datetime.now(timezone.utc).isoformat()
    hist = list(pos.get("margin_history") or []) if isinstance(pos.get("margin_history"), list) else []
    hist.append(
        {
            "action": "add_margin" if action == "add" else "reduce_margin",
            "delta": delta_signed,
            "margin_after": new_margin,
            "liq_price": new_liq,
            "leverage": lev,
            "mode": "isolated",
            "note": note_txt,
            "created_at": now_iso,
        }
    )

    await update_user_fields(
        fresh_u["user_id"],
        {
            "balances": _pack_wallet_state(
                spot,
                futures,
                raw_withdrawable=ws["raw_withdrawable"],
                trading_credit=ws["trading_credit"],
                spot_cost_basis=ws["spot_cost_basis"],
        spot_pnl_log=ws.get("spot_pnl_log"),
                fiat=ws["fiat"],
                prediction=ws["prediction"],
            )
        },
    )
    await db_execute(
        "UPDATE positions SET margin = $1, liq_price = $2, margin_history = $3 WHERE id = $4",
        new_margin,
        new_liq,
        hist,
        position_id,
    )
    await log_capital_flow(
        user_id=fresh_u["user_id"],
        pair=pair_str,
        currency=quote_sym,
        flow_type="margin_add" if action == "add" else "margin_reduce",
        amount=-delta_signed,
        note=note_txt,
    )
    pub = public_user(await get_user_by_id(fresh_u["user_id"]))
    return {
        "status": "ok",
        "position_id": position_id,
        "margin": new_margin,
        "liq_price": new_liq,
        "margin_history": hist,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
    }


@api_router.patch("/positions/switch-margin-mode")
async def switch_positions_margin_mode(
    body: SwitchMarginModeIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    new_mode = normalize_margin_mode(body.margin_mode)
    sym_filter = (body.symbol or "").strip().upper()
    if body.apply_all or not sym_filter:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open'",
            user["user_id"],
        )
    else:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open' AND UPPER(COALESCE(symbol, '')) = $2",
            user["user_id"],
            sym_filter,
        )

    fresh_u = await get_user_by_id(user["user_id"]) or user
    ws = _normalize_wallet_state(fresh_u.get("balances"))
    live_merged = get_cached_exchange_prices()
    mark_map = {s: float(t.get("price") or 0) for s, t in live_merged.items() if float(t.get("price") or 0) > 0}
    rate = await get_sar_rate()

    now_iso = datetime.now(timezone.utc).isoformat()
    updated_count = 0
    for r in rows:
        if normalize_margin_mode(r.get("margin_mode")) == new_mode:
            continue
        r["margin_mode"] = new_mode
        updated_count += 1
        entry = float(r.get("entry_price") or 0.0)
        qty = float(r.get("amount") or 0.0)
        lev = max(1, int(r.get("leverage") or 1))
        margin = float(r.get("margin") or ((entry * qty) / lev))
        new_liq = calc_liq_price(entry, lev, r.get("side"), new_mode, margin=margin, qty=qty)
        hist = list(r.get("margin_history") or []) if isinstance(r.get("margin_history"), list) else []
        hist.append(
            {
                "action": "switch_mode",
                "delta": 0.0,
                "margin_after": margin,
                "liq_price": new_liq,
                "leverage": lev,
                "mode": new_mode,
                "note": f"تحويل وضع الهامش إلى {'متبادل' if new_mode == 'cross' else 'معزول'}",
                "created_at": now_iso,
            }
        )
        await db_execute(
            "UPDATE positions SET margin_mode = $1, liq_price = $2, margin_history = $3 WHERE id = $4",
            new_mode,
            new_liq,
            hist,
            r["id"],
        )

    # Recompute cross liq prices across all user's open positions
    all_open = await db_fetch(
        "SELECT * FROM positions WHERE user_id = $1 AND status = 'open'",
        user["user_id"],
    )
    if all_open:
        metrics = compute_cross_pool_metrics(all_open, ws["futures"], mark_map, sar_rate=rate)
        for p in all_open:
            m = metrics.get(str(p["id"]))
            if m:
                await db_execute(
                    "UPDATE positions SET liq_price = $1 WHERE id = $2",
                    m["liq_price"],
                    p["id"],
                )

    return {"status": "ok", "margin_mode": new_mode, "updated_count": updated_count}


@api_router.patch("/positions/adjust-leverage")
async def adjust_positions_leverage(
    body: AdjustLeverageIn,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    new_lev = max(1, min(200, int(body.leverage or 20)))
    sym_filter = (body.symbol or "").strip().upper()
    if body.apply_all or not sym_filter:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open'",
            user["user_id"],
        )
    else:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open' AND UPPER(COALESCE(symbol, '')) = $2",
            user["user_id"],
            sym_filter,
        )
    if not rows:
        return {"status": "ok", "leverage": new_lev, "updated_count": 0}

    fresh_u = await get_user_by_id(user["user_id"]) or user
    ws = _normalize_wallet_state(fresh_u.get("balances"))
    spot = dict(ws["spot"])
    futures = dict(ws["futures"])
    now_iso = datetime.now(timezone.utc).isoformat()
    updated_count = 0

    for r in rows:
        old_lev = max(1, int(r.get("leverage") or 1))
        if old_lev == new_lev:
            continue
        pair_str = str(r.get("pair") or "BTC/USDT")
        quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
        entry = float(r.get("entry_price") or 0.0)
        qty = float(r.get("amount") or 0.0)
        old_margin = float(r.get("margin") or ((entry * qty) / old_lev))
        req_margin = round((entry * qty) / new_lev, 8)
        diff = round(req_margin - old_margin, 8)

        if diff > 0:
            avail = float(futures.get(quote_sym, 0.0) or 0.0)
            if diff > avail + 1e-9:
                raise HTTPException(
                    status_code=400,
                    detail=f"الرصيد المتاح غير كافٍ لتقليل الرافعة على {pair_str} (مطلوب {diff:.2f} {quote_sym})",
                )
            futures[quote_sym] = round(max(0.0, avail - diff), 8)
        elif diff < 0:
            futures[quote_sym] = round(float(futures.get(quote_sym, 0.0) or 0.0) + abs(diff), 8)

        new_liq = calc_liq_price(entry, new_lev, r.get("side"), r.get("margin_mode"), margin=req_margin, qty=qty)
        hist = list(r.get("margin_history") or []) if isinstance(r.get("margin_history"), list) else []
        hist.append(
            {
                "action": "leverage_change",
                "delta": diff,
                "margin_after": req_margin,
                "liq_price": new_liq,
                "leverage": new_lev,
                "mode": normalize_margin_mode(r.get("margin_mode")),
                "note": f"تعديل الرافعة من {old_lev}X إلى {new_lev}X",
                "created_at": now_iso,
            }
        )
        await db_execute(
            "UPDATE positions SET leverage = $1, margin = $2, liq_price = $3, margin_history = $4 WHERE id = $5",
            new_lev,
            req_margin,
            new_liq,
            hist,
            r["id"],
        )
        updated_count += 1

    await update_user_fields(
        fresh_u["user_id"],
        {
            "balances": _pack_wallet_state(
                spot,
                futures,
                raw_withdrawable=ws["raw_withdrawable"],
                trading_credit=ws["trading_credit"],
                spot_cost_basis=ws["spot_cost_basis"],
        spot_pnl_log=ws.get("spot_pnl_log"),
                fiat=ws["fiat"],
                prediction=ws["prediction"],
            )
        },
    )
    pub = public_user(await get_user_by_id(fresh_u["user_id"]))
    return {
        "status": "ok",
        "leverage": new_lev,
        "updated_count": updated_count,
        "balances": pub["balances"],
        "futures_balances": pub["futures_balances"],
    }


@api_router.post("/positions/close-all")
async def close_all_positions(
    body: Optional[CloseAllPositionsIn] = None,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    sym_filter = (body.symbol if body and body.symbol else "").strip().upper()
    if sym_filter:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open' AND UPPER(COALESCE(symbol, '')) = $2",
            user["user_id"],
            sym_filter,
        )
    else:
        rows = await db_fetch(
            "SELECT * FROM positions WHERE user_id = $1 AND status = 'open'",
            user["user_id"],
        )
    if not rows:
        return {"status": "ok", "closed_count": 0, "total_pnl": 0.0}

    live_merged = get_cached_exchange_prices()
    markets = await fetch_markets(allow_network=False)
    rate = await get_sar_rate()
    closed_count = 0
    total_pnl = 0.0

    for pos in rows:
        pair_str = str(pos.get("pair") or "BTC/USDT")
        quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
        sym_up = (pos.get("symbol") or pair_str.split("/")[0]).upper()
        coin = next((m for m in markets if m["symbol"].upper() == sym_up), None)
        if sym_up in live_merged and float(live_merged[sym_up].get("price") or 0) > 0:
            raw_usd = float(live_merged[sym_up]["price"])
            close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
        elif coin and float(coin.get("current_price") or 0) > 0:
            raw_usd = float(coin["current_price"])
            close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
        else:
            close_price = float(pos.get("entry_price") or 0)
        settled = await _settle_position_close(pos, close_price, close_pct=100.0, reason="close_all", basis="remaining")
        if settled.get("status") != "skipped":
            closed_count += 1
            total_pnl += float(settled.get("pnl") or 0.0)

    pub = public_user(await get_user_by_id(user["user_id"]))
    return {
        "status": "ok",
        "closed_count": closed_count,
        "total_pnl": round(total_pnl, 8),
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
    }


@api_router.get("/positions/history")
async def positions_history(user: dict = Depends(get_current_user)):
    return await db_fetch(
        "SELECT * FROM positions WHERE user_id = $1 AND status = 'closed' ORDER BY closed_at DESC LIMIT 100",
        user["user_id"],
    )


async def _settle_position_close(
    pos: dict,
    close_price: float,
    close_pct: float = 100.0,
    reason: str = "manual_close",
    basis: str = "remaining",
) -> dict:
    position_id = pos["id"]
    user_id = pos["user_id"]
    pair_str = str(pos.get("pair") or "BTC/USDT")
    quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"

    u = await get_user_by_id(user_id)
    cross_avail_wallet = 0.0
    if u:
        ws_pre = _normalize_wallet_state(u.get("balances"))
        cross_avail_wallet = float(ws_pre["futures"].get(quote_sym, 0.0) or 0.0)

    calc = compute_close_settlement(
        pos=pos,
        close_price=close_price,
        close_pct=close_pct,
        reason=reason,
        basis=basis,
        cross_available_wallet=cross_avail_wallet,
    )
    if calc["skipped"]:
        return {
            "status": "skipped",
            "close_pct": 0.0,
            "pnl": 0.0,
            "returned": 0.0,
            "withdrawable_profit_added": 0.0,
            "close_price": round(close_price, 8),
            "remaining_amount": float(pos.get("amount") or 0.0),
            "remaining_margin": float(pos.get("margin") or 0.0),
        }

    withdrawable_profit_added = 0.0
    if u:
        wallet_state = _normalize_wallet_state(u.get("balances"))
        spot = dict(wallet_state["spot"])
        futures = dict(wallet_state["futures"])
        raw_withdrawable = dict(wallet_state["raw_withdrawable"])
        trading_credit = dict(wallet_state["trading_credit"])

        pnl_val = round(float(calc["final_pnl"] or 0.0), 8)
        closed_margin = round(float(calc["closed_margin"] or 0.0), 8)
        overflow_loss = round(float(calc.get("cross_overflow_loss") or 0.0), 8)

        if pnl_val > 0:
            futures[quote_sym] = round(max(0.0, float(futures.get(quote_sym, 0.0) or 0.0) + closed_margin), 8)
            spot[quote_sym] = round(max(0.0, float(spot.get(quote_sym, 0.0) or 0.0) + pnl_val), 8)
            raw_withdrawable[quote_sym] = round(
                max(0.0, float(raw_withdrawable.get(quote_sym, 0.0) or 0.0) + pnl_val), 8
            )
            withdrawable_profit_added = pnl_val
        else:
            if overflow_loss > 0:
                futures[quote_sym] = round(max(0.0, float(futures.get(quote_sym, 0.0) or 0.0) - overflow_loss), 8)
            else:
                futures[quote_sym] = round(max(0.0, float(futures.get(quote_sym, 0.0) or 0.0) + calc["returned"]), 8)

            loss_abs = abs(pnl_val)
            if loss_abs > 0:
                tc = float(trading_credit.get(quote_sym, 0.0) or 0.0)
                if tc >= loss_abs:
                    trading_credit[quote_sym] = round(tc - loss_abs, 8)
                else:
                    overflow = round(loss_abs - tc, 8)
                    trading_credit[quote_sym] = 0.0
                    raw_withdrawable[quote_sym] = round(
                        max(0.0, float(raw_withdrawable.get(quote_sym, 0.0) or 0.0) - overflow), 8
                    )

        await update_user_fields(
            user_id,
            {
                "balances": _pack_wallet_state(
                    spot,
                    futures,
                    raw_withdrawable=raw_withdrawable,
                    trading_credit=trading_credit,
                    spot_cost_basis=wallet_state["spot_cost_basis"],
        spot_pnl_log=wallet_state.get("spot_pnl_log"),
                    fiat=wallet_state["fiat"],
                    prediction=wallet_state["prediction"],
                )
            },
        )

    now_iso = calc["settled_at"]
    prev_realized = float(pos.get("realized_pnl") or 0.0)
    new_realized = round(prev_realized + calc["final_pnl"], 8)
    m_hist = list(pos.get("margin_history") or []) if isinstance(pos.get("margin_history"), list) else []
    m_hist.append(
        {
            "action": "liquidation" if reason == "liquidation" else ("partial_close" if not calc["is_full_close"] else "close"),
            "delta": -calc["closed_margin"],
            "margin_after": calc["remaining_margin"],
            "liq_price": float(pos.get("liq_price") or 0.0),
            "leverage": max(1, int(pos.get("leverage") or 1)),
            "mode": normalize_margin_mode(pos.get("margin_mode")),
            "note": "تصفية تلقائية" if reason == "liquidation" else f"إغلاق {calc['effective_close_pct']:g}% عند {close_price:g}",
            "created_at": now_iso,
        }
    )

    if calc["is_full_close"]:
        await db_execute(
            "UPDATE positions SET status = 'closed', amount = 0, margin = 0, close_price = $1, "
            "pnl = $2, realized_pnl = $3, margin_history = $4, closed_at = $5 WHERE id = $6",
            round(close_price, 8),
            round(calc["final_pnl"], 8),
            new_realized,
            m_hist,
            now_iso,
            position_id,
        )
    else:
        await db_execute(
            "UPDATE positions SET amount = $1, margin = $2, realized_pnl = $3, margin_history = $4 WHERE id = $5",
            calc["remaining_qty"],
            calc["remaining_margin"],
            new_realized,
            m_hist,
            position_id,
        )

    await db_execute(
        "INSERT INTO futures_trades (id, user_id, position_id, pair, symbol, side, margin_mode, "
        "leverage, entry_price, exit_price, closed_qty, margin_released, margin, pnl, pnl_pct, "
        "liq_price, opened_at, margin_history, fee, close_pct, reason, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)",
        f"ftrd_{uuid.uuid4().hex[:10]}",
        user_id,
        position_id,
        pair_str,
        pos.get("symbol"),
        normalize_side(pos.get("side")),
        normalize_margin_mode(pos.get("margin_mode")),
        max(1, int(pos.get("leverage") or 1)),
        round(float(pos.get("entry_price") or 0.0), 8),
        round(close_price, 8),
        calc["closed_qty"],
        calc["closed_margin"],
        calc["closed_margin"],
        round(calc["final_pnl"], 8),
        round(float(calc.get("pnl_pct") or 0.0), 2),
        round(float(pos.get("liq_price") or 0.0), 8),
        pos.get("opened_at") or now_iso,
        m_hist,
        0.0,
        calc["effective_close_pct"],
        reason,
        now_iso,
    )

    if calc["returned"] > 0:
        await log_capital_flow(
            user_id=user_id,
            pair=pair_str,
            currency=quote_sym,
            flow_type="close_margin_release",
            amount=calc["closed_margin"],
            note=f"تحرير هامش إغلاق صفقة ({calc['effective_close_pct']:g}%)",
        )
    await log_capital_flow(
        user_id=user_id,
        pair=pair_str,
        currency=quote_sym,
        flow_type="liquidation" if reason == "liquidation" else "realized_pnl",
        amount=round(calc["final_pnl"], 8),
        note="تصفية تلقائية للصفقة" if reason == "liquidation" else f"ربح/خسارة محققة ({calc['pnl_pct']:+.2f}%)",
    )

    return {
        "status": "closed" if calc["is_full_close"] else "partially_closed",
        "close_pct": calc["effective_close_pct"],
        "pnl": round(calc["final_pnl"], 8),
        "returned": calc["returned"],
        "withdrawable_profit_added": withdrawable_profit_added,
        "close_price": round(close_price, 8),
        "remaining_amount": calc["remaining_qty"],
        "remaining_margin": calc["remaining_margin"],
    }


@api_router.post("/positions/{position_id}/close")
async def close_position(
    position_id: str,
    body: Optional[ClosePositionIn] = None,
    user: dict = Depends(get_current_user),
):
    require_kyc_verified(user)
    pos = await db_fetchrow(
        "SELECT * FROM positions WHERE id = $1 AND user_id = $2 AND status = 'open'",
        position_id,
        user["user_id"],
    )
    if not pos:
        raise HTTPException(status_code=404, detail="المركز غير موجود")
    pair_str = str(pos.get("pair") or "BTC/USDT")
    quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
    rate = await get_sar_rate()
    sym_up = (pos["symbol"] or "").upper()
    live_merged = get_cached_exchange_prices()
    markets = await fetch_markets(allow_network=False)
    coin = next((m for m in markets if m["symbol"].upper() == sym_up), None)
    if has_active_price_override(sym_up) and sym_up in live_merged and float(live_merged[sym_up].get("price") or 0) > 0:
        raw_usd = float(live_merged[sym_up]["price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    elif body and body.close_price and float(body.close_price) > 0:
        close_price = float(body.close_price)
    elif sym_up in live_merged and float(live_merged[sym_up].get("price") or 0) > 0:
        raw_usd = float(live_merged[sym_up]["price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    elif coin and float(coin.get("current_price") or 0) > 0:
        raw_usd = float(coin["current_price"])
        close_price = round(raw_usd * rate, 4) if quote_sym == "SAR" else raw_usd
    else:
        close_price = float(pos["entry_price"])

    close_pct = float(body.close_pct) if (body and body.close_pct is not None) else 100.0
    reason = "partial_close" if close_pct < 99.99 else "manual_close"
    settled = await _settle_position_close(pos, close_price, close_pct=close_pct, reason=reason, basis="remaining")

    pub = public_user(await get_user_by_id(user["user_id"]))
    return {
        **settled,
        "balances": pub["balances"],
        "spot_balances": pub["spot_balances"],
        "futures_balances": pub["futures_balances"],
        "withdrawable_balances": pub["withdrawable_balances"],
        "trading_balances": pub["trading_balances"],
        "usdt_balance": pub["balances"].get("USDT", 0),
        "sar_balance": pub["balances"].get("SAR", 0),
    }


async def futures_engine_watcher():
    while True:
        await asyncio.sleep(2.5)
        try:
            live_merged = get_cached_exchange_prices()
            price_usd_map = {
                sym: float(t.get("price") or 0)
                for sym, t in live_merged.items()
                if float(t.get("price") or 0) > 0
            }
            if not price_usd_map:
                markets = await fetch_markets(allow_network=True)
                price_usd_map = {
                    str(m.get("symbol") or "").upper(): float(m.get("current_price") or 0)
                    for m in (markets or [])
                    if float(m.get("current_price") or 0) > 0
                }
            if not price_usd_map:
                continue

            rate = await get_sar_rate()

            # 1. Fill triggered limit orders
            open_ords = await db_fetch(
                "SELECT * FROM orders WHERE status = 'open' AND market = 'futures' LIMIT 200"
            )
            for o in open_ords:
                pair_str = str(o.get("pair") or "BTC/USDT")
                base_sym = pair_str.split("/")[0].upper()
                quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
                mkt_usd = price_usd_map.get(base_sym)
                if not mkt_usd:
                    continue
                mkt_price = round(mkt_usd * rate, 4) if quote_sym == "SAR" else mkt_usd
                target = float(o.get("trigger_price") or o.get("price") or 0)
                side = normalize_side(o.get("side"))
                otype = str(o.get("order_type") or "limit").lower()
                if otype in ("trigger", "stop", "trailing_stop", "trailing"):
                    triggered = (side == "long" and mkt_price >= target) or (side == "short" and mkt_price <= target)
                else:
                    triggered = (side == "long" and mkt_price <= target) or (side == "short" and mkt_price >= target)
                if not triggered:
                    continue

                qty = float(o.get("amount") or 0)
                lev = max(1, int(o.get("leverage") or 1))
                margin_mode = normalize_margin_mode(o.get("margin_mode"))
                reserved = float(o.get("reserved_margin") or ((target * qty) / lev))
                cross_free = 0.0
                if margin_mode == "cross":
                    u_ord = await get_user_by_id(o["user_id"])
                    if u_ord:
                        cross_free = max(0.0, float(_normalize_wallet_state(u_ord.get("balances"))["futures"].get(quote_sym, 0.0) or 0.0))
                liq_p = calc_liq_price(
                    mkt_price,
                    lev,
                    side,
                    margin_mode,
                    margin=reserved,
                    qty=qty,
                    cross_available_wallet=cross_free,
                )
                pos_id = f"pos_{uuid.uuid4().hex[:10]}"
                now_iso = datetime.now(timezone.utc).isoformat()
                init_hist = [
                    {
                        "action": "open",
                        "delta": round(reserved, 8),
                        "margin_after": round(reserved, 8),
                        "liq_price": liq_p,
                        "leverage": lev,
                        "mode": margin_mode,
                        "note": "تنفيذ تلقائي لطلب معلق",
                        "created_at": now_iso,
                    }
                ]

                await db_execute("UPDATE orders SET status = 'filled' WHERE id = $1 AND status = 'open'", o["id"])
                await db_execute(
                    "INSERT INTO positions (id, user_id, pair, symbol, side, entry_price, amount, initial_amount, "
                    "leverage, margin_mode, liq_price, stop_loss, take_profit, margin, initial_margin, "
                    "margin_history, profit_lock_enabled, tp_targets, status, pnl, realized_pnl, opened_at) "
                    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,FALSE,'[]'::jsonb,'open',0,0,$17)",
                    pos_id,
                    o["user_id"],
                    pair_str,
                    base_sym,
                    side,
                    round(mkt_price, 8),
                    qty,
                    qty,
                    lev,
                    margin_mode,
                    liq_p,
                    o.get("stop_loss"),
                    o.get("take_profit"),
                    round(reserved, 8),
                    round(reserved, 8),
                    init_hist,
                    now_iso,
                )
                await log_capital_flow(
                    user_id=o["user_id"],
                    pair=pair_str,
                    currency=quote_sym,
                    flow_type="open_margin",
                    amount=-round(reserved, 8),
                    note=f"تنفيذ طلب معلق {'طويل' if side == 'long' else 'قصير'} {lev}x ({'متبادل' if margin_mode == 'cross' else 'معزول'})",
                )

            # 2. Check Liquidation (REAL Cross Pool & Isolated) / Partial Profit Lock / SL / TP
            open_pos = await db_fetch("SELECT * FROM positions WHERE status = 'open' LIMIT 300")
            # Precompute live metrics per user so Cross margin shares wallet + uPNL accurately
            pos_by_user: Dict[str, List[dict]] = {}
            for _p in open_pos:
                pos_by_user.setdefault(_p["user_id"], []).append(_p)
            live_metrics_all: Dict[str, Dict[str, Any]] = {}
            for uid, u_positions in pos_by_user.items():
                u_row = await get_user_by_id(uid)
                if not u_row:
                    continue
                ws_u = _normalize_wallet_state(u_row.get("balances"))
                live_metrics_all.update(compute_cross_pool_metrics(u_positions, ws_u["futures"], price_usd_map, sar_rate=rate))

            liquidated_cross_users = set()
            for pos in open_pos:
                pair_str = str(pos.get("pair") or "BTC/USDT")
                base_sym = str(pos.get("symbol") or pair_str.split("/")[0]).upper()
                quote_sym = pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"
                mkt_usd = price_usd_map.get(base_sym)
                if not mkt_usd:
                    continue
                mkt_price = round(mkt_usd * rate, 4) if quote_sym == "SAR" else mkt_usd

                side = normalize_side(pos.get("side"))
                p_mode = normalize_margin_mode(pos.get("margin_mode"))
                pm = live_metrics_all.get(str(pos.get("id") or "")) or {}
                liq_price = float(pm.get("liq_price") if pm else (pos.get("liq_price") or 0))
                margin_ratio = float(pm.get("margin_ratio") or 0.0)
                sl = float(pos.get("stop_loss") or 0)
                tp = float(pos.get("take_profit") or 0)

                is_liq = False
                if p_mode == "cross":
                    if (pos["user_id"], quote_sym) in liquidated_cross_users or margin_ratio >= 100.0:
                        is_liq = True
                        liquidated_cross_users.add((pos["user_id"], quote_sym))
                else:
                    if liq_price > 0 and (
                        (side == "long" and mkt_price <= liq_price)
                        or (side == "short" and mkt_price >= liq_price)
                    ):
                        is_liq = True

                if is_liq:
                    pos["liq_price"] = liq_price
                    res = await _settle_position_close(pos, mkt_price, close_pct=100.0, reason="liquidation")
                    await ws_manager.broadcast(
                        {
                            "type": "push_notification",
                            "target_user_id": pos["user_id"],
                            "title": "AuraX Futures",
                            "body": f"تصفية تلقائية لصفقة {base_sym}/{quote_sym} عند {mkt_price}",
                            "url": "/futures",
                            "ntype": "market",
                            "pnl": res.get("pnl", 0),
                        }
                    )
                    continue

                tp_targets = pos.get("tp_targets") if isinstance(pos.get("tp_targets"), list) else []
                has_pending_lock = bool(pos.get("profit_lock_enabled")) and any(
                    not (t or {}).get("triggered") for t in tp_targets
                )

                if has_pending_lock:
                    targets_changed = False
                    updated_targets = []
                    current_pos = dict(pos)
                    for t in tp_targets:
                        t_item = dict(t or {})
                        if t_item.get("triggered"):
                            updated_targets.append(t_item)
                            continue
                        t_pct = float(t_item.get("pct") or 0.0)
                        t_price = float(t_item.get("price") or 0.0)
                        if t_pct in ALLOWED_PROFIT_LOCK_PCTS and is_target_triggered(t_price, mkt_price, side):
                            res = await _settle_position_close(
                                current_pos,
                                close_price=mkt_price,
                                close_pct=t_pct,
                                reason="profit_lock_auto",
                                basis="initial",
                            )
                            t_item["triggered"] = True
                            t_item["triggered_at"] = datetime.now(timezone.utc).isoformat()
                            targets_changed = True
                            updated_targets.append(t_item)
                            await ws_manager.broadcast(
                                {
                                    "type": "push_notification",
                                    "target_user_id": current_pos["user_id"],
                                    "title": "AuraX Futures",
                                    "body": f"تم حجز {t_pct:g}% من أرباح {base_sym}/{quote_sym} عند {mkt_price}",
                                    "url": "/futures",
                                    "ntype": "market",
                                    "pnl": res.get("pnl", 0),
                                }
                            )
                            refreshed = await db_fetchrow("SELECT * FROM positions WHERE id = $1", current_pos["id"])
                            if not refreshed or refreshed.get("status") != "open":
                                current_pos = None
                                break
                            current_pos = refreshed
                        else:
                            updated_targets.append(t_item)

                    if targets_changed and current_pos and current_pos.get("status") == "open":
                        await db_execute(
                            "UPDATE positions SET tp_targets = $1 WHERE id = $2",
                            updated_targets,
                            current_pos["id"],
                        )
                    continue

                reason = None
                if sl > 0 and (
                    (side == "long" and mkt_price <= sl)
                    or (side == "short" and mkt_price >= sl)
                ):
                    reason = "stop_loss"
                elif tp > 0 and (
                    (side == "long" and mkt_price >= tp)
                    or (side == "short" and mkt_price <= tp)
                ):
                    reason = "take_profit"

                if reason:
                    res = await _settle_position_close(pos, mkt_price, close_pct=100.0, reason=reason)
                    label_map = {
                        "stop_loss": "تفعيل وقف الخسارة (SL)",
                        "take_profit": "تفعيل جني الأرباح (TP)",
                    }
                    await ws_manager.broadcast(
                        {
                            "type": "push_notification",
                            "target_user_id": pos["user_id"],
                            "title": "AuraX Futures",
                            "body": f"{label_map.get(reason, reason)} لصفقة {base_sym}/{quote_sym} عند {mkt_price}",
                            "url": "/futures",
                            "ntype": "market",
                            "pnl": res.get("pnl", 0),
                        }
                    )
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning(f"futures_engine_watcher tick error: {exc}")


@api_router.get("/orders")
async def list_orders(user: dict = Depends(get_current_user)):
    return await db_fetch(
        "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200",
        user["user_id"],
    )


# ================================================================== VERIFICATION FEES (CRYPTO + SAR)
def effective_config(user: dict, s: dict) -> dict:
    return {
        "fee_amount": user.get("verification_fee_amount") if user.get("verification_fee_amount") is not None else s["verification_fee_amount"],
        "currency": user.get("verification_currency") or s["verification_currency"],
        "message": user.get("verification_message") or s["verification_message"],
        "wallet_addresses": user.get("wallet_addresses") or s["wallet_addresses"],
        "networks": s["networks"],
    }


def effective_sar_config(user: dict, s: dict) -> dict:
    ref_by = (user.get("referred_by") or "").strip().upper()
    sub_cfg = {}
    if ref_by and isinstance(s.get("sub_admin_sar_configs"), dict):
        sub_cfg = s["sub_admin_sar_configs"].get(ref_by) or {}

    base_fee = s.get("sar_fee_amount") if s.get("sar_fee_amount") is not None else round(float(s.get("verification_fee_amount") or 50.0) * USD_TO_SAR_RATE, 2)
    if sub_cfg.get("sar_fee_amount") is not None:
        base_fee = sub_cfg.get("sar_fee_amount")
    if user.get("bank_release_fee_amount") is not None:
        base_fee = user.get("bank_release_fee_amount")
    elif user.get("sar_fee_amount") is not None:
        base_fee = user.get("sar_fee_amount")

    base_msg = s.get("sar_message") or DEFAULT_SAR_MESSAGE
    if sub_cfg.get("sar_message"):
        base_msg = sub_cfg.get("sar_message")
    if user.get("bank_release_fee_message"):
        base_msg = user.get("bank_release_fee_message")
    elif user.get("sar_message"):
        base_msg = user.get("sar_message")

    bank_details = {
        **(s.get("sar_bank_details") or DEFAULT_SAR_BANK_DETAILS),
        **(_clean_bank_details(sub_cfg.get("sar_bank_details"))),
        **(_clean_bank_details(user.get("sar_bank_details"))),
    }

    return {
        "sar_fee_amount": base_fee,
        "currency": "SAR",
        "sar_message": base_msg,
        "sar_bank_details": bank_details,
        "saudi_banks": SAUDI_BANKS,
        "usd_to_sar_rate": USD_TO_SAR_RATE,
    }


@api_router.get("/verification/config")
async def verification_config(user: dict = Depends(get_current_user)):
    s = await get_settings()
    cfg = effective_config(user, s)
    sar_cfg = effective_sar_config(user, s)
    if effective_kyc_status(user) != "verified":
        cfg["wallet_addresses"] = {}
        sar_cfg["sar_bank_details"] = {}
    sub = await db_fetchrow(
        "SELECT * FROM fee_submissions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
        user["user_id"],
    )
    cfg["submission"] = sub
    cfg["sar"] = sar_cfg
    cfg["currency_switch_enabled"] = bool(user.get("currency_switch_enabled", False))
    cfg["preferred_currency"] = (user.get("preferred_currency") or "USDT").strip().upper()
    return cfg


async def auto_verify_task(sub_id: str, user_id: str, delay: int):
    try:
        await asyncio.sleep(max(3, delay))
        await db_execute("UPDATE fee_submissions SET status = 'verified' WHERE id = $1", sub_id)
        await update_user_fields(user_id, {"fee_verified": True})
        await ws_manager.broadcast(
            {"type": "notification", "ntype": "system", "message": "تمت معالجة طلب تحقق جديد والموافقة عليه تلقائياً"}
        )
    except Exception as e:
        logger.error(f"auto_verify error {e}")


@api_router.post("/verification/submit")
async def submit_fee(body: SubmitFeeIn, user: dict = Depends(get_current_user)):
    rec = {
        "id": f"fee_{uuid.uuid4().hex[:10]}",
        "user_id": user["user_id"],
        "email": user["email"],
        "network": body.network,
        "txid": body.txid,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db_execute(
        "INSERT INTO fee_submissions (id, user_id, email, network, txid, status, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7)",
        rec["id"],
        rec["user_id"],
        rec["email"],
        rec["network"],
        rec["txid"],
        rec["status"],
        rec["created_at"],
    )
    s = await get_settings()
    auto = bool(s.get("auto_verify_enabled"))
    if auto:
        asyncio.create_task(auto_verify_task(rec["id"], user["user_id"], int(s.get("auto_verify_delay", 20))))
    return {"status": "pending", "submission": rec, "auto": auto}


# ================================================================== NOTIFICATIONS
@api_router.get("/notifications")
async def notifications():
    return await db_fetch("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 30")


@api_router.get("/notifications/vapid-public-key")
async def get_vapid_public_key():
    _ensure_ephemeral_vapid_if_missing()
    return {"public_key": VAPID_PUBLIC_KEY}


@api_router.post("/notifications/subscribe")
async def subscribe_push(body: PushSubscriptionIn, user: dict = Depends(get_current_user)):
    ep = (body.endpoint or "").strip()
    if not ep:
        raise HTTPException(status_code=400, detail="endpoint مطلوب")
    await db_execute(
        "INSERT INTO push_subscriptions (endpoint, user_id, keys, user_agent, updated_at) "
        "VALUES ($1,$2,$3,$4,$5) "
        "ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, keys = EXCLUDED.keys, "
        "user_agent = EXCLUDED.user_agent, updated_at = EXCLUDED.updated_at",
        ep,
        user["user_id"],
        body.keys or {},
        body.user_agent or "",
        datetime.now(timezone.utc).isoformat(),
    )
    return {"status": "subscribed"}


@api_router.post("/notifications/unsubscribe")
async def unsubscribe_push(body: PushUnsubscribeIn, user: dict = Depends(get_current_user)):
    ep = (body.endpoint or "").strip()
    if ep:
        await db_execute(
            "DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2",
            ep,
            user["user_id"],
        )
    return {"status": "unsubscribed"}


@api_router.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws_manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)
    except Exception:
        ws_manager.disconnect(ws)


# ================================================================== SUPPORT LIVE CHAT
@api_router.get("/support/messages")
async def get_my_support_messages(user: dict = Depends(get_current_user)):
    await ensure_support_table_safe()
    rows = await db_fetch(
        "SELECT * FROM support_messages WHERE user_id = $1 ORDER BY created_at ASC LIMIT 300",
        user["user_id"],
    )
    await db_execute(
        "UPDATE support_messages SET read_by_user = TRUE WHERE user_id = $1 AND sender_role = 'admin' AND read_by_user = FALSE",
        user["user_id"],
    )
    return rows


@api_router.post("/support/messages")
async def send_my_support_message(body: SupportMessageIn, user: dict = Depends(get_current_user)):
    await ensure_support_table_safe()
    msg_txt = (body.message or "").strip()
    if not msg_txt:
        raise HTTPException(status_code=400, detail="يرجى كتابة الرسالة أولاً")
    u = await ensure_user_referral_code(await get_user_by_id(user["user_id"]) or user)
    now_iso = datetime.now(timezone.utc).isoformat()
    rec = {
        "id": f"sup_{uuid.uuid4().hex[:12]}",
        "user_id": u["user_id"],
        "user_uid": u.get("uid") or "",
        "user_email": u.get("email") or "",
        "user_name": u.get("name") or "",
        "sender_role": "user",
        "sender_name": u.get("name") or u.get("email") or "مستخدم",
        "message": msg_txt[:2000],
        "read_by_admin": False,
        "read_by_user": True,
        "created_at": now_iso,
    }
    await db_execute(
        "INSERT INTO support_messages (id, user_id, user_uid, user_email, user_name, sender_role, sender_name, "
        "message, read_by_admin, read_by_user, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        rec["id"],
        rec["user_id"],
        rec["user_uid"],
        rec["user_email"],
        rec["user_name"],
        rec["sender_role"],
        rec["sender_name"],
        rec["message"],
        rec["read_by_admin"],
        rec["read_by_user"],
        rec["created_at"],
    )
    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "support_message",
                "user_id": u["user_id"],
                "sender_role": "user",
                "record": rec,
            }
        )
    )
    return rec


@api_router.get("/admin/support/conversations")
async def admin_support_conversations(admin: dict = Depends(get_admin_user)):
    await ensure_support_table_safe()
    if admin.get("role") == "admin":
        rows = await db_fetch(
            "SELECT * FROM support_messages ORDER BY created_at DESC LIMIT 2000"
        )
    else:
        ref_code = (admin.get("referral_code") or "").strip().upper()
        scoped = await db_fetch(
            "SELECT user_id FROM users WHERE UPPER(COALESCE(referred_by, '')) = $1",
            ref_code,
        )
        ids = [r["user_id"] for r in scoped]
        if not ids:
            return []
        rows = await db_fetch(
            "SELECT * FROM support_messages WHERE user_id = ANY($1::text[]) ORDER BY created_at DESC LIMIT 2000",
            ids,
        )

    conv_map: Dict[str, dict] = {}
    for r in rows:
        uid_key = r["user_id"]
        if uid_key not in conv_map:
            conv_map[uid_key] = {
                "user_id": uid_key,
                "user_uid": r.get("user_uid") or "",
                "user_email": r.get("user_email") or "",
                "user_name": r.get("user_name") or "",
                "last_message": r.get("message") or "",
                "last_sender_role": r.get("sender_role") or "user",
                "last_at": r.get("created_at") or "",
                "unread_count": 0,
                "total_count": 0,
            }
        conv_map[uid_key]["total_count"] += 1
        if r.get("sender_role") == "user" and not r.get("read_by_admin"):
            conv_map[uid_key]["unread_count"] += 1

    # Enrich missing UID/name from users table
    for cid, conv in conv_map.items():
        if not conv["user_uid"] or not conv["user_name"]:
            u_row = await get_user_by_id(cid)
            if u_row:
                u_row = await ensure_user_referral_code(u_row)
                conv["user_uid"] = u_row.get("uid") or conv["user_uid"]
                conv["user_name"] = u_row.get("name") or conv["user_name"]
                conv["user_email"] = u_row.get("email") or conv["user_email"]

    result = list(conv_map.values())
    result.sort(key=lambda x: (x["unread_count"] > 0, x["last_at"]), reverse=True)
    return result


@api_router.get("/admin/support/messages/{user_id}")
async def admin_get_support_messages(user_id: str, admin: dict = Depends(get_admin_user)):
    await ensure_support_table_safe()
    target_u = await get_user_by_id(user_id)
    if target_u and not await _user_in_sub_admin_scope(admin, target_u):
        raise HTTPException(status_code=403, detail="هذا المستخدم ليس ضمن إحالاتك")
    rows = await db_fetch(
        "SELECT * FROM support_messages WHERE user_id = $1 ORDER BY created_at ASC LIMIT 400",
        user_id,
    )
    await db_execute(
        "UPDATE support_messages SET read_by_admin = TRUE WHERE user_id = $1 AND sender_role = 'user' AND read_by_admin = FALSE",
        user_id,
    )
    return rows


@api_router.post("/admin/support/messages/{user_id}")
async def admin_reply_support_message(
    user_id: str,
    body: SupportMessageIn,
    admin: dict = Depends(get_admin_user),
):
    await ensure_support_table_safe()
    msg_txt = (body.message or "").strip()
    if not msg_txt:
        raise HTTPException(status_code=400, detail="يرجى كتابة الرد أولاً")
    target_u = await get_user_by_id(user_id)
    if not target_u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if not await _user_in_sub_admin_scope(admin, target_u):
        raise HTTPException(status_code=403, detail="هذا المستخدم ليس ضمن إحالاتك")
    target_u = await ensure_user_referral_code(target_u)
    now_iso = datetime.now(timezone.utc).isoformat()
    rec = {
        "id": f"sup_{uuid.uuid4().hex[:12]}",
        "user_id": target_u["user_id"],
        "user_uid": target_u.get("uid") or "",
        "user_email": target_u.get("email") or "",
        "user_name": target_u.get("name") or "",
        "sender_role": "admin",
        "sender_name": f"دعم {BRAND_NAME}",
        "message": msg_txt[:2000],
        "read_by_admin": True,
        "read_by_user": False,
        "created_at": now_iso,
    }
    await db_execute(
        "UPDATE support_messages SET read_by_admin = TRUE WHERE user_id = $1 AND sender_role = 'user' AND read_by_admin = FALSE",
        target_u["user_id"],
    )
    await db_execute(
        "INSERT INTO support_messages (id, user_id, user_uid, user_email, user_name, sender_role, sender_name, "
        "message, read_by_admin, read_by_user, created_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        rec["id"],
        rec["user_id"],
        rec["user_uid"],
        rec["user_email"],
        rec["user_name"],
        rec["sender_role"],
        rec["sender_name"],
        rec["message"],
        rec["read_by_admin"],
        rec["read_by_user"],
        rec["created_at"],
    )
    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "support_message",
                "target_user_id": target_u["user_id"],
                "user_id": target_u["user_id"],
                "sender_role": "admin",
                "record": rec,
            }
        )
    )
    asyncio.create_task(
        send_mobile_notification_to_user(
            user_id=target_u["user_id"],
            title=f"دعم {BRAND_NAME}",
            body=msg_txt[:140],
            ntype="system",
            url="/account",
        )
    )
    await log_admin(
        admin,
        "support_reply",
        target_u["user_id"],
        target_u.get("email"),
        {"message": msg_txt[:120]},
    )
    return rec


# ================================================================== ADMIN
@api_router.get("/admin/stats")
async def admin_stats(admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    if admin.get("role") == "admin":
        total_users = await db_scalar("SELECT count(*) FROM users")
        verified = await db_scalar("SELECT count(*) FROM users WHERE is_verified = TRUE")
        pending_fees = await db_scalar("SELECT count(*) FROM fee_submissions WHERE status = 'pending'")
        pending_withdrawals = await db_scalar("SELECT count(*) FROM withdrawals WHERE status = 'pending'") or 0
        pending_kyc = 0
        try:
            if await ensure_kyc_schema_safe():
                pending_kyc = await db_scalar("SELECT count(*) FROM kyc_submissions WHERE status = 'pending'") or 0
        except Exception:
            pending_kyc = 0
        unread_support = 0
        try:
            if await ensure_support_table_safe():
                unread_support = await db_scalar("SELECT count(*) FROM support_messages WHERE sender_role = 'user' AND read_by_admin = FALSE") or 0
        except Exception:
            unread_support = 0
        orders = await db_scalar("SELECT count(*) FROM orders")
        return {
            "total_users": total_users,
            "verified_users": verified,
            "pending_fees": pending_fees,
            "pending_withdrawals": pending_withdrawals,
            "pending_kyc": pending_kyc,
            "unread_support": unread_support,
            "total_orders": orders,
            "referral_code": admin.get("referral_code"),
            "is_super_admin": True,
            "mexc_payout_configured": bool(MEXC_API_KEY and MEXC_API_SECRET),
            "usd_to_sar_rate": USD_TO_SAR_RATE,
            "saudi_banks": SAUDI_BANKS,
            "settings": s,
        }

    ref_code = (admin.get("referral_code") or "").strip().upper()
    scoped_users = await db_fetch(
        "SELECT user_id, is_verified FROM users WHERE UPPER(COALESCE(referred_by, '')) = $1",
        ref_code,
    )
    ids = [r["user_id"] for r in scoped_users]
    total_users = len(scoped_users)
    verified = sum(1 for r in scoped_users if r.get("is_verified"))
    pending_fees = 0
    pending_withdrawals = 0
    unread_support = 0
    orders = 0
    if ids:
        pending_fees = (
            await db_scalar(
                "SELECT count(*) FROM fee_submissions WHERE status = 'pending' AND user_id = ANY($1::text[])",
                ids,
            )
            or 0
        )
        pending_withdrawals = (
            await db_scalar(
                "SELECT count(*) FROM withdrawals WHERE status = 'pending' AND user_id = ANY($1::text[])",
                ids,
            )
            or 0
        )
        try:
            if await ensure_support_table_safe():
                unread_support = (
                    await db_scalar(
                        "SELECT count(*) FROM support_messages WHERE sender_role = 'user' AND read_by_admin = FALSE AND user_id = ANY($1::text[])",
                        ids,
                    )
                    or 0
                )
        except Exception:
            unread_support = 0
        orders = (
            await db_scalar(
                "SELECT count(*) FROM orders WHERE user_id = ANY($1::text[])",
                ids,
            )
            or 0
        )
    sub_sar = (s.get("sub_admin_sar_configs") or {}).get(ref_code) or {}
    return {
        "total_users": total_users,
        "verified_users": verified,
        "pending_fees": pending_fees,
        "pending_withdrawals": pending_withdrawals,
        "unread_support": unread_support,
        "total_orders": orders,
        "referral_code": ref_code,
        "is_super_admin": False,
        "usd_to_sar_rate": USD_TO_SAR_RATE,
        "saudi_banks": SAUDI_BANKS,
        "settings": {
            "networks": s.get("networks") or DEFAULT_NETWORKS,
            "verification_fee_amount": s.get("verification_fee_amount"),
            "verification_currency": s.get("verification_currency"),
            "sar_fee_amount": sub_sar.get("sar_fee_amount") if sub_sar.get("sar_fee_amount") is not None else s.get("sar_fee_amount"),
            "sar_message": sub_sar.get("sar_message") or s.get("sar_message"),
            "sar_bank_details": sub_sar.get("sar_bank_details") or s.get("sar_bank_details"),
        },
    }


@api_router.get("/admin/users")
async def admin_users(admin: dict = Depends(get_admin_user)):
    if admin.get("role") == "admin":
        rows = await db_fetch("SELECT * FROM users ORDER BY created_at DESC LIMIT 1000")
    else:
        ref_code = (admin.get("referral_code") or "").strip().upper()
        rows = await db_fetch(
            "SELECT * FROM users WHERE UPPER(COALESCE(referred_by, '')) = $1 ORDER BY created_at DESC LIMIT 1000",
            ref_code,
        )
    enriched = []
    missing_uids_bg = []
    for r in rows:
        item = dict(r)
        item.pop("password_hash", None)
        if not str(item.get("uid") or "").strip():
            item["uid"] = fallback_uid_from_user_id(item.get("user_id") or "")
            missing_uids_bg.append(item["user_id"])
        ws = _normalize_wallet_state(item.get("balances"))
        item["kyc_status"] = effective_kyc_status(item)
        item["kyc_rejection_reason"] = str(item.get("kyc_rejection_reason") or "")
        item["balances"] = ws["combined"]
        item["spot_balances"] = ws["spot"]
        item["futures_balances"] = ws["futures"]
        item["fiat_balances"] = ws["fiat"]
        item["prediction_balances"] = ws["prediction"]
        if admin.get("role") == "admin":
            item["withdrawable_balances"] = ws["withdrawable"]
            item["trading_balances"] = ws["trading"]
            item["withdrawable_display_enabled"] = bool(item.get("withdrawable_display_enabled", False))
        else:
            item.pop("withdrawable_display_enabled", None)
        enriched.append(item)
    return enriched


@api_router.get("/admin/users/{user_id}")
async def admin_user_detail(user_id: str, admin: dict = Depends(get_admin_user)):
    u = await get_user_by_id(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if not await _user_in_sub_admin_scope(admin, u):
        raise HTTPException(status_code=403, detail="هذا المستخدم ليس ضمن إحالاتك")
    u = await ensure_user_referral_code(u)
    u.pop("password_hash", None)
    ws = _normalize_wallet_state(u.get("balances"))
    u["kyc_status"] = effective_kyc_status(u)
    u["kyc_rejection_reason"] = str(u.get("kyc_rejection_reason") or "")
    u["balances"] = ws["combined"]
    u["spot_balances"] = ws["spot"]
    u["futures_balances"] = ws["futures"]
    u["fiat_balances"] = ws["fiat"]
    u["prediction_balances"] = ws["prediction"]
    if admin.get("role") == "admin":
        u["withdrawable_balances"] = ws["withdrawable"]
        u["trading_balances"] = ws["trading"]
        u["withdrawable_display_enabled"] = bool(u.get("withdrawable_display_enabled", False))
    else:
        u.pop("withdrawable_display_enabled", None)
    s = await get_settings()
    u["effective_config"] = effective_config(u, s)
    u["effective_sar_config"] = effective_sar_config(u, s)
    return u


@api_router.patch("/admin/users/{user_id}")
async def admin_update_user(user_id: str, body: AdminUserUpdate, admin: dict = Depends(get_admin_user)):
    u = await get_user_by_id(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if not await _user_in_sub_admin_scope(admin, u):
        raise HTTPException(status_code=403, detail="هذا المستخدم ليس ضمن إحالاتك")

    sets = {}
    wallet_state = _normalize_wallet_state(u.get("balances"))
    spot = dict(wallet_state["spot"])
    futures = dict(wallet_state["futures"])
    fiat = dict(wallet_state["fiat"])
    prediction = dict(wallet_state["prediction"])
    raw_withdrawable = dict(wallet_state["raw_withdrawable"])
    trading_credit = dict(wallet_state["trading_credit"])
    spot_cost_basis = {k: dict(v) for k, v in wallet_state["spot_cost_basis"].items()}
    balances_changed = False

    if body.reset_all_balances:
        spot = {cur: 0.0 for cur in spot.keys()}
        futures = {cur: 0.0 for cur in futures.keys()}
        fiat = {}
        prediction = {}
        raw_withdrawable = {cur: 0.0 for cur in raw_withdrawable.keys()}
        trading_credit = {}
        spot_cost_basis = {}
        balances_changed = True
    if body.reset_balance_currency:
        cur = body.reset_balance_currency.strip().upper()
        if cur:
            spot[cur] = 0.0
            futures[cur] = 0.0
            fiat.pop(cur, None)
            prediction.pop(cur, None)
            raw_withdrawable[cur] = 0.0
            trading_credit.pop(cur, None)
            spot_cost_basis.pop(cur, None)
            balances_changed = True
    if body.withdrawable_display_enabled is not None:
        await require_super_admin(admin)

    if body.add_balance_currency and body.add_balance_amount is not None:
        cur = body.add_balance_currency.strip().upper()
        delta = float(body.add_balance_amount)
        b_type = (body.add_balance_type or "trading").strip().lower()
        target_wallet = (body.add_balance_wallet or "spot").strip().lower()
        if b_type == "withdrawable":
            await require_super_admin(admin)
        if admin.get("role") != "admin":
            b_type = "trading"
            target_wallet = "spot"
        if target_wallet == "futures":
            futures[cur] = round(max(0.0, float(futures.get(cur, 0) or 0) + delta), 8)
        else:
            spot[cur] = round(max(0.0, float(spot.get(cur, 0) or 0) + delta), 8)

        if b_type == "withdrawable":
            raw_withdrawable[cur] = round(max(0.0, float(raw_withdrawable.get(cur, 0) or 0) + delta), 8)
        else:
            if delta > 0:
                trading_credit[cur] = round(max(0.0, float(trading_credit.get(cur, 0) or 0) + delta), 8)
        balances_changed = True
    set_balance_credit_cur = None
    set_balance_credit_amt = 0.0
    if body.set_balance_currency and body.set_balance_amount is not None:
        cur = body.set_balance_currency.strip().upper()
        prev_spot_val = float(spot.get(cur, 0.0) or 0.0)
        next_spot_val = round(max(0.0, float(body.set_balance_amount)), 8)
        if next_spot_val > prev_spot_val + 1e-8:
            set_balance_credit_cur = cur
            set_balance_credit_amt = round(next_spot_val - prev_spot_val, 8)
        spot[cur] = next_spot_val
        balances_changed = True
    if body.set_withdrawable_currency and body.set_withdrawable_amount is not None:
        await require_super_admin(admin)
        cur = body.set_withdrawable_currency.strip().upper()
        raw_withdrawable[cur] = round(max(0.0, float(body.set_withdrawable_amount)), 8)
        balances_changed = True
    if balances_changed:
        sets["balances"] = _pack_wallet_state(
            spot,
            futures,
            raw_withdrawable=raw_withdrawable,
            trading_credit=trading_credit,
            spot_cost_basis=spot_cost_basis,
            fiat=fiat,
            prediction=prediction,
            spot_pnl_log=wallet_state.get("spot_pnl_log"),
        )

    for f in [
        "verification_fee_amount",
        "verification_currency",
        "verification_message",
        "wallet_addresses",
        "sar_fee_amount",
        "sar_message",
        "sar_bank_details",
        "bank_release_fee_amount",
        "bank_release_fee_message",
        "frozen",
        "is_verified",
        "fee_verified",
        "withdrawal_fee_enabled",
        "release_fee_enabled",
        "bank_release_fee_enabled",
        "bank_withdrawal_fee_enabled",
        "sar_release_fee_enabled",
        "currency_switch_enabled",
        "withdrawable_display_enabled",
    ]:
        val = getattr(body, f)
        if val is not None:
            if f == "wallet_addresses" and isinstance(val, dict):
                sets[f] = {
                    str(k).strip().upper(): str(v).strip()
                    for k, v in val.items()
                    if str(k).strip() and str(v).strip()
                }
            elif f == "sar_bank_details" and isinstance(val, dict):
                sets[f] = _clean_bank_details(val)
            else:
                sets[f] = val

    if "withdrawal_fee_enabled" in sets and "release_fee_enabled" not in sets:
        sets["release_fee_enabled"] = sets["withdrawal_fee_enabled"]
    elif "release_fee_enabled" in sets and "withdrawal_fee_enabled" not in sets:
        sets["withdrawal_fee_enabled"] = sets["release_fee_enabled"]

    bank_flag = None
    for bk in ("bank_release_fee_enabled", "bank_withdrawal_fee_enabled", "sar_release_fee_enabled"):
        if bk in sets:
            bank_flag = sets[bk]
            break
    if bank_flag is not None:
        sets["bank_release_fee_enabled"] = bank_flag
        sets["bank_withdrawal_fee_enabled"] = bank_flag
        sets["sar_release_fee_enabled"] = bank_flag

    if "bank_release_fee_amount" in sets and "sar_fee_amount" not in sets:
        sets["sar_fee_amount"] = sets["bank_release_fee_amount"]
    elif "sar_fee_amount" in sets and "bank_release_fee_amount" not in sets:
        sets["bank_release_fee_amount"] = sets["sar_fee_amount"]

    if "bank_release_fee_message" in sets and "sar_message" not in sets:
        sets["sar_message"] = sets["bank_release_fee_message"]
    elif "sar_message" in sets and "bank_release_fee_message" not in sets:
        sets["bank_release_fee_message"] = sets["sar_message"]

    if body.generate_referral:
        sets["referral_code"] = generate_referral_code(u.get("name") or u.get("email") or "")

    if body.sub_admin_enabled is not None:
        await require_super_admin(admin)
        if u.get("role") == "admin":
            raise HTTPException(status_code=400, detail="لا يمكن تعديل صلاحية الأدمن الرئيسي")
        new_role = "sub_admin" if body.sub_admin_enabled else "user"
        sets["role"] = new_role
        if new_role == "sub_admin" and not (u.get("referral_code") or sets.get("referral_code")):
            sets["referral_code"] = generate_referral_code(u.get("name") or u.get("email") or "")

    if body.kyc_status is not None:
        await require_super_admin(admin)
        await ensure_kyc_schema_safe()
        k_st = str(body.kyc_status).strip().lower()
        if k_st not in ("unverified", "pending", "verified", "rejected"):
            raise HTTPException(status_code=400, detail="حالة التحقق من الهوية غير صالحة")
        sets["kyc_status"] = k_st
        sets["kyc_rejection_reason"] = str(body.kyc_rejection_reason or "").strip() if k_st == "rejected" else ""
        if k_st == "verified":
            sets["is_verified"] = True
        asyncio.create_task(
            ws_manager.broadcast(
                {
                    "type": "kyc_status_updated",
                    "target_user_id": user_id,
                    "kyc_status": k_st,
                    "kyc_rejection_reason": sets["kyc_rejection_reason"],
                }
            )
        )
        if k_st == "verified":
            asyncio.create_task(
                send_mobile_notification_to_user(
                    user_id=user_id,
                    title=f"التحقق من الهوية — {BRAND_NAME}",
                    body="تم تفعيل التحقق من هويتك بنجاح! يمكنك الآن التداول والإيداع والسحب بحرية كاملة.",
                    ntype="system",
                    url="/account",
                )
            )

    if body.role is not None:
        await require_super_admin(admin)
        if body.role not in ("user", "sub_admin", "admin"):
            raise HTTPException(status_code=400, detail="صلاحية غير صالحة")
        sets["role"] = body.role
        if body.role == "sub_admin" and not (u.get("referral_code") or sets.get("referral_code")):
            sets["referral_code"] = generate_referral_code(u.get("name") or u.get("email") or "")

    if sets:
        await update_user_fields(user_id, sets)

    sub_count = 0
    credit_cur = None
    credit_amt = 0.0
    if (
        body.add_balance_currency
        and body.add_balance_amount is not None
        and float(body.add_balance_amount) > 0
    ):
        credit_cur = body.add_balance_currency.strip().upper()
        credit_amt = round(float(body.add_balance_amount), 8)
    elif set_balance_credit_cur and set_balance_credit_amt > 0:
        credit_cur = set_balance_credit_cur
        credit_amt = set_balance_credit_amt

    credit_added = bool(credit_cur and credit_amt > 0)
    u2 = await ensure_user_referral_code(await get_user_by_id(user_id))
    deposit_rec = None
    if credit_added:
        try:
            await ensure_wallet_activity_tables_safe()
            s_doc = await get_settings()
            cur_dep = credit_cur
            net_dep = (
                "BANK_TRANSFER"
                if cur_dep == "SAR"
                else (body.add_balance_network or "BEP20").strip().upper()
            )
            dep_addr = resolve_user_deposit_address(u2, s_doc, net_dep)
            dep_txid = generate_unique_txid(net_dep)
            dep_now = datetime.now(timezone.utc).isoformat()
            deposit_rec = {
                "id": f"dep_{uuid.uuid4().hex[:10]}",
                "user_id": user_id,
                "email": u2.get("email") or "",
                "currency": cur_dep,
                "network": net_dep,
                "address": dep_addr,
                "amount": credit_amt,
                "tx_hash": dep_txid,
                "status": "completed",
                "created_at": dep_now,
            }
            await db_execute(
                "INSERT INTO deposits (id, user_id, email, currency, network, address, amount, tx_hash, status, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
                deposit_rec["id"],
                deposit_rec["user_id"],
                deposit_rec["email"],
                deposit_rec["currency"],
                deposit_rec["network"],
                deposit_rec["address"],
                deposit_rec["amount"],
                deposit_rec["tx_hash"],
                deposit_rec["status"],
                deposit_rec["created_at"],
            )
            asyncio.create_task(
                ws_manager.broadcast(
                    {
                        "type": "wallet_activity",
                        "target_user_id": user_id,
                        "kind": "deposit",
                        "record": deposit_rec,
                    }
                )
            )
        except Exception as exc:
            logger.warning(f"Failed recording deposit row: {exc}")

        try:
            rows = await db_fetch(
                "SELECT count(*) AS cnt FROM push_subscriptions WHERE user_id = $1",
                user_id,
            )
            sub_count = int((rows[0] or {}).get("cnt") or 0) if rows else 0
        except Exception:
            sub_count = 0
        schedule_balance_credit_notifications(
            user_id=user_id,
            added_amount=credit_amt,
            currency=credit_cur,
        )
    u2.pop("password_hash", None)
    await log_admin(
        admin,
        "update_user",
        user_id,
        u2.get("email"),
        {k: str(v)[:120] for k, v in sets.items()},
    )
    payload_out = public_user(u2, include_sensitive_wallets=True)
    if admin.get("role") != "admin":
        payload_out.pop("withdrawable_balances", None)
        payload_out.pop("trading_balances", None)
        payload_out.pop("withdrawable_display_enabled", None)
    payload_out["credit_notification_target_user_id"] = user_id
    payload_out["credit_notification_subscriptions_count"] = sub_count
    if deposit_rec:
        payload_out["deposit"] = deposit_rec

    if credit_added and u2.get("email"):
        cur_added = body.add_balance_currency.strip().upper()
        spot_after = float((payload_out.get("spot_balances") or {}).get(cur_added, 0) or 0)
        asyncio.create_task(
            send_deposit_confirmation_email(
                to_email=u2["email"],
                username=u2.get("name") or "",
                added_amount=float(body.add_balance_amount),
                currency=cur_added,
                spot_balance=spot_after,
            )
        )

    return payload_out


@api_router.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: str, admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    u = await get_user_by_id(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if u.get("role") == "admin" or u["user_id"] == admin["user_id"]:
        raise HTTPException(status_code=400, detail="لا يمكن حذف حساب الأدمن الرئيسي")

    target_email = (u.get("email") or "").strip().lower()
    target_name = u.get("name") or ""
    now_iso = datetime.now(timezone.utc).isoformat()

    pool = await get_pool()
    async with pool.acquire() as c:
        async with c.transaction():
            await c.execute("DELETE FROM user_sessions WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM push_subscriptions WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM orders WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM positions WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM futures_trades WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM futures_capital_flow WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM deposits WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM withdrawals WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM fee_submissions WHERE user_id = $1", user_id)
            await c.execute("DELETE FROM support_messages WHERE user_id = $1", user_id)
            try:
                await c.execute("DELETE FROM kyc_submissions WHERE user_id = $1", user_id)
            except Exception:
                pass
            if target_email:
                await c.execute("DELETE FROM verification_codes WHERE LOWER(email) = $1", target_email)
                await c.execute(
                    "INSERT INTO deleted_accounts (email, deleted_at, deleted_by) VALUES ($1,$2,$3) "
                    "ON CONFLICT (email) DO UPDATE SET deleted_at = EXCLUDED.deleted_at, deleted_by = EXCLUDED.deleted_by",
                    target_email,
                    now_iso,
                    admin.get("email") or "",
                )
            await c.execute("DELETE FROM users WHERE user_id = $1", user_id)

    await log_admin(
        admin,
        "delete_user",
        user_id,
        target_email,
        {"name": target_name, "email": target_email, "deleted_at": now_iso},
    )

    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "account_deleted",
                "target_user_id": user_id,
                "email": target_email,
                "message": "تم حذف حسابك من قبل الإدارة",
            }
        )
    )
    if target_email:
        asyncio.create_task(delete_supabase_auth_user_by_email(target_email))

    return {"status": "deleted", "user_id": user_id, "email": target_email}


@api_router.get("/admin/withdrawals")
async def admin_list_withdrawals(admin: dict = Depends(get_admin_user)):
    if admin.get("role") == "admin":
        return await db_fetch("SELECT * FROM withdrawals ORDER BY created_at DESC LIMIT 500")
    ref_code = (admin.get("referral_code") or "").strip().upper()
    rows = await db_fetch(
        "SELECT user_id FROM users WHERE UPPER(COALESCE(referred_by, '')) = $1",
        ref_code,
    )
    ids = [r["user_id"] for r in rows]
    if not ids:
        return []
    return await db_fetch(
        "SELECT * FROM withdrawals WHERE user_id = ANY($1::text[]) ORDER BY created_at DESC LIMIT 500",
        ids,
    )


@api_router.patch("/admin/withdrawals/{withdrawal_id}")
async def admin_process_withdrawal(
    withdrawal_id: str,
    body: AdminWithdrawalActionIn,
    admin: dict = Depends(get_admin_user),
):
    rec = await db_fetchrow("SELECT * FROM withdrawals WHERE id = $1", withdrawal_id)
    if not rec:
        raise HTTPException(status_code=404, detail="طلب السحب غير موجود")

    target_u = await get_user_by_id(rec["user_id"])
    if not target_u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if not await _user_in_sub_admin_scope(admin, target_u):
        raise HTTPException(status_code=403, detail="هذا الطلب ليس ضمن مستخدمي إحالتك")

    if rec.get("status") in ("completed", "rejected", "cancelled"):
        raise HTTPException(status_code=400, detail="تمت معالجة هذا الطلب مسبقاً")

    now_iso = datetime.now(timezone.utc).isoformat()
    tx_hash = (body.tx_hash or "").strip()
    admin_note = (body.admin_note or "").strip()

    if body.execute_mexc:
        await require_super_admin(admin)
        if rec.get("method") == "bank_transfer":
            raise HTTPException(status_code=400, detail="الإرسال التلقائي عبر MEXC متاح للسحوبات الرقمية فقط")
        try:
            mexc_res = await execute_mexc_withdraw(
                coin=rec["currency"],
                network=rec["network"],
                address=rec["address"],
                amount=float(rec["amount"] or 0.0),
            )
            tx_hash = mexc_res.get("tx_id") or tx_hash
            admin_note = admin_note or "تم الإرسال تلقائياً عبر MEXC API"
            new_status = "completed"
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    else:
        new_status = (body.status or "").strip().lower()
        if new_status == "approved":
            new_status = "completed"
        if new_status not in ("completed", "rejected"):
            raise HTTPException(status_code=400, detail="الحالة يجب أن تكون completed أو rejected")

    if new_status == "rejected":
        cur = str(rec.get("currency") or "USDT").strip().upper()
        amt = float(rec.get("amount") or 0.0)
        ws = _normalize_wallet_state(target_u.get("balances"))
        spot = dict(ws["spot"])
        futures = dict(ws["futures"])
        raw_withdrawable = dict(ws["raw_withdrawable"])
        spot[cur] = round(float(spot.get(cur, 0.0) or 0.0) + amt, 8)
        raw_withdrawable[cur] = round(float(raw_withdrawable.get(cur, 0.0) or 0.0) + amt, 8)
        await update_user_fields(
            target_u["user_id"],
            {
                "balances": _pack_wallet_state(
                    spot,
                    futures,
                    raw_withdrawable=raw_withdrawable,
                    trading_credit=ws["trading_credit"],
                    spot_cost_basis=ws["spot_cost_basis"],
        spot_pnl_log=ws.get("spot_pnl_log"),
                    fiat=ws["fiat"],
                    prediction=ws["prediction"],
                )
            },
        )

    if new_status == "completed" and not tx_hash:
        tx_hash = generate_unique_txid(rec.get("network") or "BEP20")

    await db_execute(
        "UPDATE withdrawals SET status = $1, tx_hash = $2, admin_note = $3, processed_at = $4 WHERE id = $5",
        new_status,
        tx_hash,
        admin_note,
        now_iso,
        withdrawal_id,
    )

    msg = (
        f"تم تأكيد وإرسال سحب أرباحك بمبلغ {rec['amount']:g} {rec['currency']} عبر {rec['network']}"
        if new_status == "completed"
        else f"تم رفض طلب السحب ({rec['amount']:g} {rec['currency']}) وإعادة المبلغ إلى رصيد أرباحك القابل للسحب"
    )
    asyncio.create_task(
        send_mobile_notification_to_user(
            user_id=rec["user_id"],
            title="AuraX",
            body=msg,
            ntype="withdraw",
            url="/wallet",
        )
    )

    await log_admin(
        admin,
        f"withdrawal_{new_status}",
        rec.get("user_id"),
        rec.get("email"),
        {
            "withdrawal_id": withdrawal_id,
            "amount": rec.get("amount"),
            "currency": rec.get("currency"),
            "network": rec.get("network"),
            "tx_hash": tx_hash,
        },
    )

    updated_rec = await db_fetchrow("SELECT * FROM withdrawals WHERE id = $1", withdrawal_id)
    if updated_rec:
        asyncio.create_task(
            ws_manager.broadcast(
                {
                    "type": "wallet_activity",
                    "target_user_id": rec["user_id"],
                    "kind": "withdrawal",
                    "record": updated_rec,
                }
            )
        )
    return {"status": new_status, "withdrawal": updated_rec}


@api_router.get("/admin/my-wallets")
async def admin_get_my_wallets(admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    ref_code = _sub_admin_ref_key(admin)
    if not ref_code:
        return {"referral_code": None, "wallet_addresses": {}}
    all_sub_wallets = dict(s.get("sub_admin_wallet_addresses") or {})
    return {
        "referral_code": ref_code,
        "wallet_addresses": dict(all_sub_wallets.get(ref_code) or {}),
    }


@api_router.put("/admin/my-wallets")
async def admin_put_my_wallets(body: SubAdminWalletsIn, admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    ref_code = _sub_admin_ref_key(admin)
    if not ref_code:
        raise HTTPException(status_code=400, detail="كود الإحالة غير متوفر لحسابك")
    cleaned = {
        str(k).strip().upper(): str(v).strip()
        for k, v in (body.wallet_addresses or {}).items()
        if str(k).strip() and str(v).strip()
    }
    all_sub_wallets = dict(s.get("sub_admin_wallet_addresses") or {})
    if cleaned:
        all_sub_wallets[ref_code] = cleaned
    else:
        all_sub_wallets.pop(ref_code, None)
    await db_execute(
        "UPDATE settings SET sub_admin_wallet_addresses = $1 WHERE id = 'global'",
        all_sub_wallets,
    )
    await log_admin(
        admin,
        "update_sub_admin_wallets",
        admin.get("user_id"),
        admin.get("email"),
        {"referral_code": ref_code, "networks": list(cleaned.keys())},
    )
    return {"referral_code": ref_code, "wallet_addresses": cleaned}


@api_router.get("/admin/my-sar-config")
async def admin_get_my_sar_config(admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    ref_code = _sub_admin_ref_key(admin)
    all_sub_sar = dict(s.get("sub_admin_sar_configs") or {})
    cur = dict(all_sub_sar.get(ref_code) or {}) if ref_code else {}
    return {
        "referral_code": ref_code,
        "sar_fee_amount": cur.get("sar_fee_amount") if cur.get("sar_fee_amount") is not None else s.get("sar_fee_amount"),
        "sar_message": cur.get("sar_message") if cur.get("sar_message") is not None else s.get("sar_message"),
        "sar_bank_details": cur.get("sar_bank_details") if cur.get("sar_bank_details") is not None else s.get("sar_bank_details"),
        "saudi_banks": SAUDI_BANKS,
    }


@api_router.put("/admin/my-sar-config")
async def admin_put_my_sar_config(body: SubAdminSarConfigIn, admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    ref_code = _sub_admin_ref_key(admin)
    if not ref_code:
        raise HTTPException(status_code=400, detail="كود الإحالة غير متوفر لحسابك")
    all_sub_sar = dict(s.get("sub_admin_sar_configs") or {})
    existing = dict(all_sub_sar.get(ref_code) or {})
    if body.sar_fee_amount is not None:
        existing["sar_fee_amount"] = float(body.sar_fee_amount)
    if body.sar_message is not None:
        existing["sar_message"] = str(body.sar_message)
    if body.sar_bank_details is not None:
        existing["sar_bank_details"] = _clean_bank_details(body.sar_bank_details)
    all_sub_sar[ref_code] = existing
    await db_execute(
        "UPDATE settings SET sub_admin_sar_configs = $1 WHERE id = 'global'",
        all_sub_sar,
    )
    await log_admin(
        admin,
        "update_sub_admin_sar_config",
        admin.get("user_id"),
        admin.get("email"),
        {"referral_code": ref_code, "bank": (existing.get("sar_bank_details") or {}).get("bank_name")},
    )
    return {"referral_code": ref_code, **existing, "saudi_banks": SAUDI_BANKS}


@api_router.get("/admin/settings")
async def admin_get_settings(admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    return await get_settings()


@api_router.get("/community")
async def public_community_config():
    s = await get_settings()
    enabled = bool(s.get("community_enabled", False))
    if not enabled:
        return {"enabled": False, "channels": []}
    visible_channels = [
        c for c in (s.get("community_channels") or [])
        if str(c.get("handle") or "").strip()
    ]
    return {"enabled": True, "channels": visible_channels}


@api_router.put("/admin/settings")
async def admin_put_settings(body: SettingsUpdate, admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    await get_settings()
    raw_sets = {k: v for k, v in body.model_dump().items() if v is not None}
    if "sar_bank_details" in raw_sets and isinstance(raw_sets["sar_bank_details"], dict):
        raw_sets["sar_bank_details"] = _clean_bank_details(raw_sets["sar_bank_details"])
    if "community_channels" in raw_sets:
        raw_sets["community_channels"] = _clean_community_channels(raw_sets["community_channels"])
    if "community_enabled" in raw_sets:
        raw_sets["community_enabled"] = bool(raw_sets["community_enabled"])
    if raw_sets:
        cols = list(raw_sets.keys())
        set_clause = ", ".join(f"{c} = ${i + 1}" for i, c in enumerate(cols))
        await db_execute(f"UPDATE settings SET {set_clause} WHERE id = 'global'", *raw_sets.values())
        await log_admin(admin, "update_settings", None, None, {k: str(v)[:120] for k, v in raw_sets.items()})
    updated = await get_settings()
    if "community_enabled" in raw_sets or "community_channels" in raw_sets:
        is_en = bool(updated.get("community_enabled", False))
        pub_chs = [c for c in (updated.get("community_channels") or []) if str(c.get("handle") or "").strip()] if is_en else []
        asyncio.create_task(
            ws_manager.broadcast(
                {
                    "type": "community_settings_updated",
                    "enabled": is_en,
                    "channels": pub_chs,
                }
            )
        )
    return updated


@api_router.get("/admin/fee-submissions")
async def admin_fee_subs(admin: dict = Depends(get_admin_user)):
    if admin.get("role") == "admin":
        return await db_fetch("SELECT * FROM fee_submissions ORDER BY created_at DESC LIMIT 500")
    ref_code = (admin.get("referral_code") or "").strip().upper()
    rows = await db_fetch("SELECT user_id FROM users WHERE UPPER(COALESCE(referred_by, '')) = $1", ref_code)
    ids = [r["user_id"] for r in rows]
    if not ids:
        return []
    return await db_fetch(
        "SELECT * FROM fee_submissions WHERE user_id = ANY($1::text[]) ORDER BY created_at DESC LIMIT 500",
        ids,
    )


@api_router.patch("/admin/fee-submissions/{sub_id}")
async def admin_update_fee(sub_id: str, status: str, admin: dict = Depends(get_admin_user)):
    clean_status = (status or "").strip().lower()
    if clean_status not in ("pending", "verified", "rejected"):
        raise HTTPException(status_code=400, detail="حالة الطلب غير صالحة")
    sub = await db_fetchrow("SELECT * FROM fee_submissions WHERE id = $1", sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    target_u = await get_user_by_id(sub["user_id"])
    if not target_u or not await _user_in_sub_admin_scope(admin, target_u):
        raise HTTPException(status_code=403, detail="هذا الطلب ليس ضمن إحالاتك")
    await db_execute("UPDATE fee_submissions SET status = $1 WHERE id = $2", clean_status, sub_id)
    if clean_status == "verified":
        await update_user_fields(sub["user_id"], {"fee_verified": True})
    await log_admin(admin, f"fee_{clean_status}", sub.get("user_id"), sub.get("email"), {"txid": sub.get("txid")})
    return {"status": "ok"}


@api_router.get("/admin/logs")
async def admin_get_logs(admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    return await db_fetch("SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT 500")


@api_router.post("/admin/notifications")
async def admin_broadcast(body: BroadcastIn, admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    rec = {
        "id": f"ntf_{uuid.uuid4().hex[:10]}",
        "ntype": body.ntype,
        "message": body.message,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db_execute(
        "INSERT INTO notifications (id, ntype, message, created_at) VALUES ($1,$2,$3,$4)",
        rec["id"],
        rec["ntype"],
        rec["message"],
        rec["created_at"],
    )
    await ws_manager.broadcast({"type": "notification", "ntype": rec["ntype"], "message": rec["message"]})
    await log_admin(admin, "broadcast", None, None, {"ntype": body.ntype, "message": body.message[:120]})
    return rec




# ================================================================== IDENTITY VERIFICATION (KYC - SUPER ADMIN ONLY)
@api_router.get("/kyc/status")
async def get_my_kyc_status(user: dict = Depends(get_current_user)):
    await ensure_kyc_schema_safe()
    fresh_u = await get_user_by_id(user["user_id"]) or user
    st = effective_kyc_status(fresh_u)
    sub = await db_fetchrow(
        "SELECT id, country, doc_type, status, rejection_reason, created_at, reviewed_at "
        "FROM kyc_submissions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
        fresh_u["user_id"],
    )
    return {
        "kyc_status": st,
        "kyc_verified": st == "verified",
        "kyc_rejection_reason": str(fresh_u.get("kyc_rejection_reason") or (sub or {}).get("rejection_reason") or ""),
        "submission": sub,
    }


@api_router.post("/kyc/submit")
async def submit_my_kyc(body: KycSubmitIn, user: dict = Depends(get_current_user)):
    await ensure_kyc_schema_safe()
    fresh_u = await ensure_user_referral_code(await get_user_by_id(user["user_id"]) or user)
    cur_st = effective_kyc_status(fresh_u)
    if cur_st == "verified":
        return {"status": "verified", "kyc_status": "verified", "user": public_user(fresh_u)}

    country = str(body.country or "").strip()
    doc_type = str(body.doc_type or "").strip().lower()
    front_img = str(body.front_image or "").strip()
    back_img = str(body.back_image or "").strip()
    selfie_img = str(body.selfie_image or "").strip()

    if not country:
        raise HTTPException(status_code=400, detail="يرجى اختيار الدولة")
    if doc_type not in ("id_card", "driver_license", "passport"):
        raise HTTPException(status_code=400, detail="يرجى اختيار نوع وثيقة صالح")
    if not front_img or not front_img.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="يرجى تصوير الواجهة الأمامية للوثيقة")
    if doc_type == "id_card" and (not back_img or not back_img.startswith("data:image/")):
        raise HTTPException(status_code=400, detail="يرجى تصوير الواجهة الخلفية لبطاقة الهوية")
    if not selfie_img or not selfie_img.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="يرجى التقاط صورة سيلفي للوجه")

    for label, img_val in (("الأمامية", front_img), ("الخلفية", back_img), ("السيلفي", selfie_img)):
        if img_val and len(img_val) > 5_500_000:
            raise HTTPException(status_code=400, detail=f"حجم الصورة {label} كبير جداً، حاول إعادة التصوير")

    now_iso = datetime.now(timezone.utc).isoformat()
    sub_id = f"kyc_{uuid.uuid4().hex[:12]}"
    await db_execute(
        "INSERT INTO kyc_submissions (id, user_id, user_uid, user_email, user_name, country, doc_type, "
        "front_image, back_image, selfie_image, status, rejection_reason, reviewed_by, created_at, reviewed_at) "
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending','','',$11,NULL)",
        sub_id,
        fresh_u["user_id"],
        str(fresh_u.get("uid") or ""),
        str(fresh_u.get("email") or ""),
        str(fresh_u.get("name") or ""),
        country[:100],
        doc_type,
        front_img,
        back_img if doc_type == "id_card" else "",
        selfie_img,
        now_iso,
    )
    await update_user_fields(
        fresh_u["user_id"],
        {"kyc_status": "pending", "kyc_rejection_reason": ""},
    )
    updated_u = await get_user_by_id(fresh_u["user_id"])
    pub = public_user(updated_u)

    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "kyc_submission_new",
                "submission_id": sub_id,
                "user_id": fresh_u["user_id"],
                "email": fresh_u.get("email") or "",
                "country": country,
                "doc_type": doc_type,
                "created_at": now_iso,
            }
        )
    )
    return {
        "status": "pending",
        "kyc_status": "pending",
        "submission_id": sub_id,
        "user": pub,
    }


@api_router.get("/admin/kyc/submissions")
async def admin_list_kyc_submissions(status: str = "all", admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    await ensure_kyc_schema_safe()
    clean_st = (status or "all").strip().lower()
    if clean_st in ("pending", "verified", "rejected"):
        rows = await db_fetch(
            "SELECT id, user_id, user_uid, user_email, user_name, country, doc_type, status, "
            "rejection_reason, reviewed_by, created_at, reviewed_at, "
            "(LENGTH(COALESCE(back_image, '')) > 0) AS has_back_image "
            "FROM kyc_submissions WHERE status = $1 ORDER BY created_at DESC LIMIT 300",
            clean_st,
        )
    else:
        rows = await db_fetch(
            "SELECT id, user_id, user_uid, user_email, user_name, country, doc_type, status, "
            "rejection_reason, reviewed_by, created_at, reviewed_at, "
            "(LENGTH(COALESCE(back_image, '')) > 0) AS has_back_image "
            "FROM kyc_submissions ORDER BY (CASE WHEN status = 'pending' THEN 0 ELSE 1 END), created_at DESC LIMIT 300"
        )
    return rows


@api_router.get("/admin/kyc/submissions/{sub_id}")
async def admin_get_kyc_submission_detail(sub_id: str, admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    await ensure_kyc_schema_safe()
    rec = await db_fetchrow("SELECT * FROM kyc_submissions WHERE id = $1", sub_id)
    if not rec:
        raise HTTPException(status_code=404, detail="طلب التحقق غير موجود")
    return rec


@api_router.patch("/admin/kyc/submissions/{sub_id}")
async def admin_review_kyc_submission(
    sub_id: str,
    body: AdminKycReviewIn,
    admin: dict = Depends(get_admin_user),
):
    await require_super_admin(admin)
    await ensure_kyc_schema_safe()
    rec = await db_fetchrow("SELECT * FROM kyc_submissions WHERE id = $1", sub_id)
    if not rec:
        raise HTTPException(status_code=404, detail="طلب التحقق غير موجود")

    decision = str(body.status or "").strip().lower()
    if decision not in ("verified", "rejected"):
        raise HTTPException(status_code=400, detail="القرار يجب أن يكون verified أو rejected")
    reason = str(body.rejection_reason or "").strip()[:300]
    now_iso = datetime.now(timezone.utc).isoformat()

    await db_execute(
        "UPDATE kyc_submissions SET status = $1, rejection_reason = $2, reviewed_by = $3, reviewed_at = $4 WHERE id = $5",
        decision,
        reason if decision == "rejected" else "",
        admin.get("email") or admin.get("user_id") or "admin",
        now_iso,
        sub_id,
    )

    user_patch = {
        "kyc_status": decision,
        "kyc_rejection_reason": reason if decision == "rejected" else "",
    }
    if decision == "verified":
        user_patch["is_verified"] = True
    await update_user_fields(rec["user_id"], user_patch)

    await log_admin(
        admin,
        f"kyc_{decision}",
        rec.get("user_id"),
        rec.get("user_email"),
        {"submission_id": sub_id, "doc_type": rec.get("doc_type"), "country": rec.get("country"), "reason": reason},
    )

    notify_msg = (
        "تم التحقق من هويتك بنجاح! يمكنك الآن التداول والإيداع والسحب بحرية كاملة."
        if decision == "verified"
        else f"تم رفض طلب التحقق من الهوية.{f' السبب: {reason}' if reason else ' يرجى إعادة التصوير بوضوح والمحاولة مجدداً.'}"
    )
    asyncio.create_task(
        send_mobile_notification_to_user(
            user_id=rec["user_id"],
            title=f"التحقق من الهوية — {BRAND_NAME}",
            body=notify_msg,
            ntype="system",
            url="/account",
        )
    )
    asyncio.create_task(
        ws_manager.broadcast(
            {
                "type": "kyc_status_updated",
                "target_user_id": rec["user_id"],
                "kyc_status": decision,
                "kyc_rejection_reason": reason if decision == "rejected" else "",
            }
        )
    )

    updated = await db_fetchrow(
        "SELECT id, user_id, user_uid, user_email, user_name, country, doc_type, status, "
        "rejection_reason, reviewed_by, created_at, reviewed_at FROM kyc_submissions WHERE id = $1",
        sub_id,
    )
    return {"status": decision, "submission": updated}


# ================================================================== SUPER-ADMIN MARKET / CANDLE / LIQUIDITY CONTROL
_MARKET_OV_TBL_READY = False


async def ensure_market_overrides_table_safe() -> bool:
    global _MARKET_OV_TBL_READY
    if _MARKET_OV_TBL_READY:
        return True
    try:
        pool = await get_pool()
        async with pool.acquire() as c:
            await c.execute(
                """
                CREATE TABLE IF NOT EXISTS market_overrides (
                    symbol TEXT PRIMARY KEY,
                    config JSONB DEFAULT '{}'::jsonb,
                    updated_at TEXT
                )
                """
            )
        _MARKET_OV_TBL_READY = True
        return True
    except Exception as e:
        logger.warning(f"market_overrides table ensure warning: {e}")
        return False


async def _persist_market_override(symbol: str):
    try:
        if not await ensure_market_overrides_table_safe():
            return
        sym = symbol.strip().upper()
        rec = export_override_record(sym)
        if not rec:
            await db_execute("DELETE FROM market_overrides WHERE symbol = $1", sym)
            return
        await db_execute(
            """
            INSERT INTO market_overrides (symbol, config, updated_at)
            VALUES ($1, $2, $3)
            ON CONFLICT (symbol) DO UPDATE SET config = EXCLUDED.config, updated_at = EXCLUDED.updated_at
            """,
            sym,
            rec,
            rec.get("updated_at") or datetime.now(timezone.utc).isoformat(),
        )
    except Exception as e:
        logger.warning(f"persist market override warning ({symbol}): {e}")


async def _load_persisted_market_overrides():
    try:
        if not await ensure_market_overrides_table_safe():
            return
        rows = await db_fetch("SELECT symbol, config FROM market_overrides")
        if rows:
            load_overrides_from_records(rows)
    except Exception as e:
        logger.warning(f"load market overrides warning: {e}")


@api_router.get("/admin/market-control/list")
async def admin_market_control_list(q: str = "", admin: dict = Depends(get_admin_user)):
    await require_super_admin(admin)
    live_map = get_cached_exchange_prices()
    if not live_map:
        await sync_live_tickers(force=True)
        live_map = get_cached_exchange_prices()

    active_overrides = get_all_overrides_snapshot()
    term = (q or "").strip().upper()
    coins = []
    for sym, t in live_map.items():
        if term and term not in sym:
            continue
        real_p = get_real_global_price(sym) or float(t.get("price") or 0)
        real_v = get_real_global_volume(sym) or float(t.get("volume") or 0)
        ov = active_overrides.get(sym)
        coins.append({
            "symbol": sym,
            "pair": f"{sym}/USDT",
            "real_price": real_p,
            "effective_price": float(t.get("price") or real_p),
            "change24h": float(t.get("change24h") or 0),
            "real_liquidity_usd": real_v,
            "effective_liquidity_usd": float(t.get("volume") or real_v),
            "high": float(t.get("high") or real_p),
            "low": float(t.get("low") or real_p),
            "image": t.get("image") or "",
            "override": ov,
        })

    coins.sort(
        key=lambda x: (
            0 if x["override"] else 1,
            -float(x["effective_liquidity_usd"] or 0),
        )
    )
    return {
        "active_overrides": list(active_overrides.values()),
        "coins": coins[:120],
        "total_coins": len(live_map),
    }


@api_router.get("/admin/market-control/coin/{symbol}")
async def admin_market_control_coin(
    symbol: str,
    interval: str = "5m",
    admin: dict = Depends(get_admin_user),
):
    await require_super_admin(admin)
    sym = symbol.strip().upper().replace("/USDT", "").replace("USDT", "")
    live_map = get_cached_exchange_prices()
    if sym not in live_map:
        await sync_live_tickers(force=True)
        live_map = get_cached_exchange_prices()

    kl_task = fetch_symbol_klines(sym, interval=interval, limit=48)
    info_task = fetch_symbol_coin_info(sym)
    kl_data, info_data = await asyncio.gather(kl_task, info_task, return_exceptions=True)

    candles = (kl_data.get("candles") if isinstance(kl_data, dict) else []) or []
    ticker_info = (kl_data.get("ticker") if isinstance(kl_data, dict) else {}) or {}
    coin_info = info_data if isinstance(info_data, dict) else {}

    ov = get_coin_override_snapshot(sym)
    t_live = live_map.get(sym) or {}
    real_p = get_real_global_price(sym) or float(ticker_info.get("price") or 0)
    eff_p = float(ov.get("effective_price") or t_live.get("price") or real_p)
    real_v = get_real_global_volume(sym) or float(ticker_info.get("quoteVolume") or 0)
    eff_v = float(ov.get("effective_liquidity_usd") or t_live.get("volume") or real_v)

    # Calculate real live users exposure on this symbol (Spot holders + Futures open positions)
    open_pos_rows = await db_fetch(
        "SELECT id, user_id, pair, symbol, side, amount, margin, leverage, entry_price, margin_mode "
        "FROM positions WHERE status = 'open' AND UPPER(symbol) = $1 LIMIT 300",
        sym,
    )
    rate = await get_sar_rate()
    fut_long_count = 0
    fut_short_count = 0
    fut_total_margin = 0.0
    fut_total_pnl = 0.0
    for p in open_pos_rows or []:
        side_norm = normalize_side(p.get("side"))
        if side_norm == "long":
            fut_long_count += 1
        else:
            fut_short_count += 1
        pair_str = str(p.get("pair") or f"{sym}/USDT")
        is_sar_p = pair_str.endswith("/SAR")
        mark_q = round(eff_p * rate, 4) if is_sar_p else eff_p
        entry_q = float(p.get("entry_price") or 0)
        amt_q = float(p.get("amount") or 0)
        m_q = float(p.get("margin") or 0)
        pnl_q = calc_unrealized_pnl(side_norm, entry_q, mark_q, amt_q)
        fut_total_margin += (m_q / rate) if is_sar_p else m_q
        fut_total_pnl += (pnl_q / rate) if is_sar_p else pnl_q

    # Scan users for Spot holdings of this coin
    user_bal_rows = await db_fetch("SELECT user_id, balances FROM users WHERE role = 'user' LIMIT 1000")
    spot_holders = 0
    spot_total_qty = 0.0
    for ur in user_bal_rows or []:
        ws = _normalize_wallet_state(ur.get("balances"))
        q = float(ws["spot"].get(sym, 0.0) or 0.0)
        if q > 1e-8:
            spot_holders += 1
            spot_total_qty += q

    return {
        "symbol": sym,
        "pair": f"{sym}/USDT",
        "name": coin_info.get("name") or sym,
        "image": coin_info.get("image") or t_live.get("image") or "",
        "real_price": real_p,
        "effective_price": eff_p,
        "change24h": float(t_live.get("change24h") or ticker_info.get("change24h") or 0),
        "high24h": float(t_live.get("high") or ticker_info.get("high") or eff_p),
        "low24h": float(t_live.get("low") or ticker_info.get("low") or eff_p),
        "real_liquidity_usd": real_v,
        "effective_liquidity_usd": eff_v,
        "market_cap": coin_info.get("market_cap"),
        "rank": coin_info.get("rank"),
        "circulating_supply": coin_info.get("circulating_supply"),
        "override": ov,
        "candles": candles[-48:],
        "exposure": {
            "spot_holders": spot_holders,
            "spot_total_qty": round(spot_total_qty, 6),
            "spot_total_usd": round(spot_total_qty * eff_p, 2),
            "futures_open_count": len(open_pos_rows or []),
            "futures_long_count": fut_long_count,
            "futures_short_count": fut_short_count,
            "futures_total_margin_usd": round(fut_total_margin, 2),
            "futures_live_pnl_usd": round(fut_total_pnl, 2),
        },
    }


@api_router.post("/admin/market-control/apply")
async def admin_market_control_apply(
    body: MarketControlApplyIn,
    admin: dict = Depends(get_admin_user),
):
    await require_super_admin(admin)
    sym = body.symbol.strip().upper().replace("/USDT", "").replace("USDT", "")
    if not sym:
        raise HTTPException(status_code=400, detail="رمز العملة مطلوب")
    if get_real_global_price(sym) <= 0:
        await sync_live_tickers(force=True)
    if get_real_global_price(sym) <= 0:
        raise HTTPException(status_code=404, detail=f"تعذر جلب السعر الحي للعملة {sym}")

    snap = set_coin_override(
        symbol=sym,
        mode=body.mode,
        pct=body.pct,
        target_price=body.target_price,
        duration_sec=body.duration_sec,
        custom_liquidity_usd=body.custom_liquidity_usd,
        liquidity_mult=body.liquidity_mult,
        reset_liquidity=body.reset_liquidity,
        updated_by=admin.get("email") or admin.get("user_id") or "admin",
    )
    _CACHE.pop("markets", None)
    await _persist_market_override(sym)
    await log_admin(
        admin,
        "market_control_apply",
        None,
        sym,
        {
            "mode": body.mode,
            "pct": body.pct,
            "target_price": body.target_price,
            "duration_sec": body.duration_sec,
            "custom_liquidity_usd": body.custom_liquidity_usd,
            "liquidity_mult": body.liquidity_mult,
            "effective_price": snap.get("effective_price"),
        },
    )
    try:
        await ws_manager.broadcast({
            "type": "market_override_update",
            "symbol": sym,
            "override": snap,
            "overrides": get_all_overrides_snapshot(),
        })
    except Exception:
        pass
    return {"status": "ok", "override": snap, "overrides": get_all_overrides_snapshot()}


@api_router.post("/admin/market-control/return")
async def admin_market_control_return(
    body: MarketControlReturnIn,
    admin: dict = Depends(get_admin_user),
):
    await require_super_admin(admin)
    sym = body.symbol.strip().upper().replace("/USDT", "").replace("USDT", "")
    snap = return_coin_to_normal(
        symbol=sym,
        duration_sec=body.duration_sec,
        updated_by=admin.get("email") or admin.get("user_id") or "admin",
    )
    _CACHE.pop("markets", None)
    await _persist_market_override(sym)
    await log_admin(
        admin,
        "market_control_return",
        None,
        sym,
        {"duration_sec": body.duration_sec, "real_price": snap.get("real_price")},
    )
    try:
        await ws_manager.broadcast({
            "type": "market_override_update",
            "symbol": sym,
            "override": snap,
            "overrides": get_all_overrides_snapshot(),
        })
    except Exception:
        pass
    return {"status": "ok", "override": snap, "overrides": get_all_overrides_snapshot()}


@api_router.delete("/admin/market-control/{symbol}")
async def admin_market_control_reset(
    symbol: str,
    admin: dict = Depends(get_admin_user),
):
    await require_super_admin(admin)
    sym = symbol.strip().upper().replace("/USDT", "").replace("USDT", "")
    snap = clear_coin_override(sym, keep_trail=True)
    _CACHE.pop("markets", None)
    await _persist_market_override(sym)
    await log_admin(admin, "market_control_reset", None, sym, {})
    try:
        await ws_manager.broadcast({
            "type": "market_override_update",
            "symbol": sym,
            "override": snap,
            "overrides": get_all_overrides_snapshot(),
        })
    except Exception:
        pass
    return {"status": "ok", "override": snap, "overrides": get_all_overrides_snapshot()}


# ================================================================== STARTUP
@api_router.get("/")
async def root():
    return {"message": "AuraX API", "status": "ok", "db": "supabase-postgres"}


@api_router.get("/download/platform")
async def download_platform():
    path = ROOT_DIR.parent / "aurax-full-platform.zip"
    if not path.exists():
        raise HTTPException(status_code=404, detail="الملف غير متوفر")
    return FileResponse(str(path), media_type="application/zip", filename="aurax-full-platform.zip")


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  uid TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  name TEXT DEFAULT '',
  password_hash TEXT,
  role TEXT DEFAULT 'user',
  referral_code TEXT UNIQUE,
  referred_by TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  kyc_status TEXT DEFAULT 'unverified',
  kyc_rejection_reason TEXT DEFAULT '', 
  frozen BOOLEAN DEFAULT FALSE,
  fee_verified BOOLEAN DEFAULT FALSE,
  withdrawal_fee_enabled BOOLEAN DEFAULT FALSE,
  release_fee_enabled BOOLEAN DEFAULT FALSE,
  bank_release_fee_enabled BOOLEAN DEFAULT FALSE,
  bank_withdrawal_fee_enabled BOOLEAN DEFAULT FALSE,
  sar_release_fee_enabled BOOLEAN DEFAULT FALSE,
  bank_release_fee_amount DOUBLE PRECISION,
  bank_release_fee_message TEXT,
  currency_switch_enabled BOOLEAN DEFAULT FALSE,
  withdrawable_display_enabled BOOLEAN DEFAULT FALSE,
  preferred_currency TEXT DEFAULT 'USDT',
  picture TEXT,
  auth_provider TEXT DEFAULT 'password',
  balances JSONB DEFAULT '{}'::jsonb,
  verification_fee_amount DOUBLE PRECISION,
  verification_currency TEXT,
  verification_message TEXT,
  wallet_addresses JSONB,
  sar_fee_amount DOUBLE PRECISION,
  sar_message TEXT,
  sar_bank_details JSONB DEFAULT '{}'::jsonb,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS user_sessions (
  session_token TEXT PRIMARY KEY,
  user_id TEXT,
  expires_at TEXT,
  last_active_at TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions(user_id);
CREATE TABLE IF NOT EXISTS verification_codes (
  email TEXT,
  code TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS verification_codes_email_idx ON verification_codes(email);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  pair TEXT,
  market TEXT,
  side TEXT,
  order_type TEXT,
  price DOUBLE PRECISION,
  amount DOUBLE PRECISION,
  leverage INTEGER,
  margin_mode TEXT DEFAULT 'cross',
  reserved_margin DOUBLE PRECISION DEFAULT 0,
  stop_loss DOUBLE PRECISION,
  take_profit DOUBLE PRECISION,
  trigger_price DOUBLE PRECISION,
  callback_rate DOUBLE PRECISION,
  status TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id);
CREATE TABLE IF NOT EXISTS positions (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  pair TEXT,
  symbol TEXT,
  side TEXT,
  entry_price DOUBLE PRECISION,
  amount DOUBLE PRECISION,
  initial_amount DOUBLE PRECISION,
  leverage INTEGER,
  margin_mode TEXT DEFAULT 'cross',
  liq_price DOUBLE PRECISION,
  stop_loss DOUBLE PRECISION,
  take_profit DOUBLE PRECISION,
  margin DOUBLE PRECISION,
  initial_margin DOUBLE PRECISION,
  margin_history JSONB DEFAULT '[]'::jsonb,
  profit_lock_enabled BOOLEAN DEFAULT FALSE,
  tp_targets JSONB DEFAULT '[]'::jsonb,
  status TEXT,
  pnl DOUBLE PRECISION,
  realized_pnl DOUBLE PRECISION DEFAULT 0,
  close_price DOUBLE PRECISION,
  opened_at TEXT,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS positions_user_idx ON positions(user_id);
CREATE TABLE IF NOT EXISTS futures_trades (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  position_id TEXT,
  pair TEXT,
  symbol TEXT,
  side TEXT,
  margin_mode TEXT,
  leverage INTEGER,
  entry_price DOUBLE PRECISION,
  exit_price DOUBLE PRECISION,
  closed_qty DOUBLE PRECISION,
  margin_released DOUBLE PRECISION,
  margin DOUBLE PRECISION DEFAULT 0,
  pnl DOUBLE PRECISION,
  pnl_pct DOUBLE PRECISION DEFAULT 0,
  liq_price DOUBLE PRECISION DEFAULT 0,
  opened_at TEXT,
  margin_history JSONB DEFAULT '[]'::jsonb,
  fee DOUBLE PRECISION DEFAULT 0,
  close_pct DOUBLE PRECISION,
  reason TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS futures_trades_user_idx ON futures_trades(user_id);
CREATE TABLE IF NOT EXISTS futures_capital_flow (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pair TEXT DEFAULT '',
  currency TEXT DEFAULT 'USDT',
  flow_type TEXT DEFAULT '',
  amount DOUBLE PRECISION DEFAULT 0,
  note TEXT DEFAULT '',
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS futures_capital_flow_user_idx ON futures_capital_flow(user_id);
CREATE TABLE IF NOT EXISTS deposits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT DEFAULT '',
  currency TEXT DEFAULT 'USDT',
  network TEXT DEFAULT 'BEP20',
  address TEXT DEFAULT '',
  amount DOUBLE PRECISION DEFAULT 0,
  tx_hash TEXT DEFAULT '',
  status TEXT DEFAULT 'completed',
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS deposits_user_idx ON deposits(user_id);
CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT DEFAULT '',
  method TEXT DEFAULT 'crypto',
  currency TEXT DEFAULT 'USDT',
  network TEXT DEFAULT 'TRC20',
  destination_platform TEXT DEFAULT '',
  address TEXT DEFAULT '',
  bank_details JSONB DEFAULT '{}'::jsonb,
  amount DOUBLE PRECISION DEFAULT 0,
  fee DOUBLE PRECISION DEFAULT 0.01,
  status TEXT DEFAULT 'pending',
  tx_hash TEXT DEFAULT '',
  admin_note TEXT DEFAULT '',
  created_at TEXT,
  processed_at TEXT
);
CREATE INDEX IF NOT EXISTS withdrawals_user_idx ON withdrawals(user_id);
CREATE TABLE IF NOT EXISTS fee_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  email TEXT,
  network TEXT,
  txid TEXT,
  status TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS fee_submissions_user_idx ON fee_submissions(user_id);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  ntype TEXT,
  message TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  keys JSONB DEFAULT '{}'::jsonb,
  user_agent TEXT DEFAULT '',
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);
CREATE TABLE IF NOT EXISTS deleted_accounts (
  email TEXT PRIMARY KEY,
  deleted_at TEXT,
  deleted_by TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS admin_logs (
  id TEXT PRIMARY KEY,
  admin_email TEXT,
  action TEXT,
  target_user_id TEXT,
  target_email TEXT,
  details JSONB,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  verification_fee_amount DOUBLE PRECISION,
  verification_currency TEXT,
  verification_message TEXT,
  wallet_addresses JSONB,
  sub_admin_wallet_addresses JSONB DEFAULT '{}'::jsonb,
  sar_fee_amount DOUBLE PRECISION,
  sar_message TEXT,
  sar_bank_details JSONB DEFAULT '{}'::jsonb,
  sub_admin_sar_configs JSONB DEFAULT '{}'::jsonb,
  networks JSONB,
  auto_verify_enabled BOOLEAN DEFAULT FALSE,
  auto_verify_delay INTEGER DEFAULT 20,
  community_enabled BOOLEAN DEFAULT FALSE,
  community_channels JSONB
);
CREATE TABLE IF NOT EXISTS support_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_uid TEXT DEFAULT '',
  user_email TEXT DEFAULT '',
  user_name TEXT DEFAULT '',
  sender_role TEXT NOT NULL,
  sender_name TEXT DEFAULT '',
  message TEXT NOT NULL,
  read_by_admin BOOLEAN DEFAULT FALSE,
  read_by_user BOOLEAN DEFAULT TRUE,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS support_messages_user_idx ON support_messages(user_id);
"""


async def ensure_schema():
    pool = await get_pool()
    async with pool.acquire() as c:
        await c.execute(SCHEMA_SQL)
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawal_fee_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS release_fee_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_release_fee_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_withdrawal_fee_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS sar_release_fee_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_release_fee_amount DOUBLE PRECISION")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_release_fee_message TEXT")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS currency_switch_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawable_display_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_currency TEXT DEFAULT 'USDT'")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by TEXT")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS sar_fee_amount DOUBLE PRECISION")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS sar_message TEXT")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS sar_bank_details JSONB DEFAULT '{}'::jsonb")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS sub_admin_wallet_addresses JSONB DEFAULT '{}'::jsonb")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS sar_fee_amount DOUBLE PRECISION")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS sar_message TEXT")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS sar_bank_details JSONB DEFAULT '{}'::jsonb")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS sub_admin_sar_configs JSONB DEFAULT '{}'::jsonb")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS community_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE settings ADD COLUMN IF NOT EXISTS community_channels JSONB")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS margin_mode TEXT DEFAULT 'cross'")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS reserved_margin DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS stop_loss DOUBLE PRECISION")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS take_profit DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS initial_amount DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS initial_margin DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS profit_lock_enabled BOOLEAN DEFAULT FALSE")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS tp_targets JSONB DEFAULT '[]'::jsonb")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS margin_mode TEXT DEFAULT 'cross'")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS liq_price DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS stop_loss DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS take_profit DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS realized_pnl DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS destination_platform TEXT DEFAULT ''")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS bank_details JSONB DEFAULT '{}'::jsonb")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS tx_hash TEXT DEFAULT ''")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS admin_note TEXT DEFAULT ''")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS fee DOUBLE PRECISION DEFAULT 0.01")
        await c.execute("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS processed_at TEXT")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS trigger_price DOUBLE PRECISION")
        await c.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS callback_rate DOUBLE PRECISION")
        await c.execute("ALTER TABLE positions ADD COLUMN IF NOT EXISTS margin_history JSONB DEFAULT '[]'::jsonb")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS margin DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS pnl_pct DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS liq_price DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS opened_at TEXT")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS margin_history JSONB DEFAULT '[]'::jsonb")
        await c.execute("ALTER TABLE futures_trades ADD COLUMN IF NOT EXISTS fee DOUBLE PRECISION DEFAULT 0")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS uid TEXT")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'unverified'")
        await c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_rejection_reason TEXT DEFAULT ''")
        await c.execute(
            """
            CREATE TABLE IF NOT EXISTS kyc_submissions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL,
              user_uid TEXT DEFAULT '',
              user_email TEXT DEFAULT '',
              user_name TEXT DEFAULT '',
              country TEXT NOT NULL,
              doc_type TEXT NOT NULL,
              front_image TEXT NOT NULL,
              back_image TEXT DEFAULT '',
              selfie_image TEXT NOT NULL,
              status TEXT DEFAULT 'pending',
              rejection_reason TEXT DEFAULT '',
              reviewed_by TEXT DEFAULT '',
              created_at TEXT,
              reviewed_at TEXT
            )
            """
        )
        try:
            await c.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS users_uid_idx ON users(uid) WHERE uid IS NOT NULL AND uid <> ''"
            )
        except Exception as idx_err:
            logger.warning(f"users_uid_idx ensure_schema warning: {idx_err}")
        await c.execute("ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS last_active_at TEXT")
        await c.execute("ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS created_at TEXT")
    global _UID_COL_READY, _SUPPORT_TBL_READY, _KYC_SCHEMA_READY, _SESSIONS_COL_READY, _COMMUNITY_COL_READY
    _UID_COL_READY = True
    _SUPPORT_TBL_READY = True
    _KYC_SCHEMA_READY = True
    _SESSIONS_COL_READY = True
    _COMMUNITY_COL_READY = True


_SIM_TASK: Optional[asyncio.Task] = None
_FUTURES_TASK: Optional[asyncio.Task] = None


@app.on_event("startup")
async def startup():
    global _SIM_TASK, _FUTURES_TASK
    try:
        start_mexc_live_sync(ws_manager)
    except Exception as exc:
        logger.warning(f"MEXC live sync startup warning: {exc}")
    try:
        await ensure_schema()
        await _load_persisted_market_overrides()
        await get_settings()
        admin_email = os.environ.get("ADMIN_EMAIL", "admin@aurax.io").lower()
        admin_pw = os.environ.get("ADMIN_PASSWORD", "admin123")
        existing = await get_user_by_email(admin_email)
        if not existing:
            admin_uid = await generate_unique_uid()
            await db_execute(
                "INSERT INTO users (user_id, uid, email, name, password_hash, role, referral_code, "
                "is_verified, frozen, balances, auth_provider, created_at) "
                "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
                f"user_{uuid.uuid4().hex[:12]}",
                admin_uid,
                admin_email,
                "AuraX Admin",
                hash_password(admin_pw),
                "admin",
                generate_referral_code("AuraX Admin"),
                True,
                False,
                _pack_wallet_state({"USDT": 0, "SAR": 0}, {"USDT": 0, "SAR": 0}),
                "password",
                datetime.now(timezone.utc).isoformat(),
            )
            logger.info("Admin seeded")
        else:
            patch_admin = {}
            if not verify_password(admin_pw, existing.get("password_hash") or ""):
                patch_admin["password_hash"] = hash_password(admin_pw)
                patch_admin["role"] = "admin"
            if not (existing.get("referral_code") or "").strip():
                patch_admin["referral_code"] = generate_referral_code(existing.get("name") or admin_email)
            if patch_admin:
                await update_user_fields(existing["user_id"], patch_admin)
        # Backfill permanent unique 8-digit UIDs in background so startup NEVER blocks!
        async def _bg_backfill_uids():
            try:
                if not await ensure_uid_column_safe():
                    return
                missing_uid_rows = await db_fetch(
                    "SELECT user_id FROM users WHERE uid IS NULL OR TRIM(uid) = '' LIMIT 500"
                )
                for mr in missing_uid_rows:
                    try:
                        new_uid = await generate_unique_uid(mr["user_id"])
                        await update_user_fields(mr["user_id"], {"uid": new_uid})
                    except Exception:
                        pass
            except Exception as bg_err:
                logger.warning(f"Background UID backfill warning: {bg_err}")

        asyncio.create_task(_bg_backfill_uids())
        count = await db_scalar("SELECT count(*) FROM notifications")
        if not count:
            seeds = [
                {"ntype": "system", "message": "مرحباً بك في منصة AuraX للتداول الرقمي."},
                {"ntype": "deposit", "message": "إيداع ناجح بقيمة 10,000 USDT عبر شبكة TRC20."},
                {"ntype": "market", "message": "إدراج جديد: تم إضافة زوج تداول SOL/USDT."},
                {"ntype": "withdraw", "message": "تمت الموافقة على سحب 5,500 USDT عبر شبكة BEP20."},
            ]
            for s in seeds:
                await db_execute(
                    "INSERT INTO notifications (id, ntype, message, created_at) VALUES ($1,$2,$3,$4)",
                    f"ntf_{uuid.uuid4().hex[:10]}",
                    s["ntype"],
                    s["message"],
                    datetime.now(timezone.utc).isoformat(),
                )
        if _SIM_TASK is None or _SIM_TASK.done():
            _SIM_TASK = asyncio.create_task(sim_events())
        if _FUTURES_TASK is None or _FUTURES_TASK.done():
            _FUTURES_TASK = asyncio.create_task(futures_engine_watcher())
    except Exception as e:
        print(f"Startup bypassed network error gracefully: {e}")


@app.on_event("shutdown")
async def shutdown():
    global _POOL, _SIM_TASK, _FUTURES_TASK
    stop_mexc_live_sync()
    for task in (_SIM_TASK, _FUTURES_TASK):
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    _SIM_TASK = None
    _FUTURES_TASK = None
    if _POOL is not None:
        await _POOL.close()
        _POOL = None


app.include_router(api_router)

raw_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()]
allow_all_origins = not raw_origins or raw_origins == ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=not allow_all_origins,
    allow_origins=["*"] if allow_all_origins else raw_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=86400,
)
