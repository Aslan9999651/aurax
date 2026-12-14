import uuid
from typing import Optional
from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr


def generate_referral_code(seed: str = "") -> str:
    base = "".join(ch for ch in (seed or "").upper() if ch.isalnum())[:4]
    suffix = uuid.uuid4().hex[:5].upper()
    return f"AX{base}{suffix}"[:10]


async def ensure_user_referral_code(u: dict) -> dict:
    if not u:
        return u
    code = (u.get("referral_code") or "").strip().upper()
    if not code:
        for _ in range(10):
            candidate = generate_referral_code(u.get("name") or u.get("email") or "")
            taken = await db_fetchrow("SELECT user_id FROM users WHERE UPPER(COALESCE(referral_code, '')) = $1", candidate)
            if not taken:
                code = candidate
                break
        if not code:
            code = f"AX{uuid.uuid4().hex[:7].upper()}"
        await update_user_fields(u["user_id"], {"referral_code": code})
        u["referral_code"] = code
    else:
        u["referral_code"] = code
    return u


def public_user(u: dict) -> dict:
    role = u.get("role", "user")
    return {
        "user_id": u["user_id"],
        "email": u["email"],
        "name": u.get("name", ""),
        "role": role,
        "is_sub_admin": role == "sub_admin",
        "is_super_admin": role == "admin",
        "referral_code": u.get("referral_code"),
        "referred_by": u.get("referred_by"),
        "is_verified": bool(u.get("is_verified", False)),
        "frozen": bool(u.get("frozen", False)),
        "balances": u.get("balances") or {},
        "picture": u.get("picture"),
        "fee_verified": bool(u.get("fee_verified", False)),
        "withdrawal_fee_enabled": bool(u.get("withdrawal_fee_enabled", False)),
        "wallet_addresses": u.get("wallet_addresses") or {},
        "created_at": u.get("created_at"),
    }


USER_COLUMNS = {
    "email",
    "name",
    "password_hash",
    "role",
    "referral_code",
    "referred_by",
    "is_verified",
    "frozen",
    "fee_verified",
    "withdrawal_fee_enabled",
    "picture",
    "auth_provider",
    "balances",
    "verification_fee_amount",
    "verification_currency",
    "verification_message",
    "wallet_addresses",
    "created_at",
}


class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    ref_code: Optional[str] = None


class AdminUserUpdate(BaseModel):
    add_balance_currency: Optional[str] = None
    add_balance_amount: Optional[float] = None
    set_balance_currency: Optional[str] = None
    set_balance_amount: Optional[float] = None
    reset_balance_currency: Optional[str] = None
    reset_all_balances: Optional[bool] = None
    verification_fee_amount: Optional[float] = None
    verification_currency: Optional[str] = None
    verification_message: Optional[str] = None
    wallet_addresses: Optional[dict] = None
    frozen: Optional[bool] = None
    is_verified: Optional[bool] = None
    fee_verified: Optional[bool] = None
    withdrawal_fee_enabled: Optional[bool] = None
    role: Optional[str] = None
    sub_admin_enabled: Optional[bool] = None
    generate_referral: Optional[bool] = None


async def get_admin_user(request: Request) -> dict:
    u = await get_current_user(request)
    if u.get("role") not in ("admin", "sub_admin"):
        raise HTTPException(status_code=403, detail="صلاحيات الآدمن مطلوبة")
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


@api_router.get("/admin/stats")
async def admin_stats(admin: dict = Depends(get_admin_user)):
    s = await get_settings()
    if admin.get("role") == "admin":
        total_users = await db_scalar("SELECT count(*) FROM users")
        verified = await db_scalar("SELECT count(*) FROM users WHERE is_verified = TRUE")
        pending_fees = await db_scalar("SELECT count(*) FROM fee_submissions WHERE status = 'pending'")
        orders = await db_scalar("SELECT count(*) FROM orders")
        return {
            "total_users": total_users,
            "verified_users": verified,
            "pending_fees": pending_fees,
            "total_orders": orders,
            "referral_code": admin.get("referral_code"),
            "is_super_admin": True,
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
    orders = 0
    if ids:
        pending_fees = (
            await db_scalar(
                "SELECT count(*) FROM fee_submissions WHERE status = 'pending' AND user_id = ANY($1::text[])",
                ids,
            )
            or 0
        )
        orders = (
            await db_scalar(
                "SELECT count(*) FROM orders WHERE user_id = ANY($1::text[])",
                ids,
            )
            or 0
        )
    return {
        "total_users": total_users,
        "verified_users": verified,
        "pending_fees": pending_fees,
        "total_orders": orders,
        "referral_code": ref_code,
        "is_super_admin": False,
        "settings": s,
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
    for r in rows:
        item = dict(r)
        item.pop("password_hash", None)
        item = await ensure_user_referral_code(item)
        enriched.append(item)
    return enriched


@api_router.patch("/admin/users/{user_id}")
async def admin_update_user(user_id: str, body: AdminUserUpdate, admin: dict = Depends(get_admin_user)):
    u = await get_user_by_id(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    if not await _user_in_sub_admin_scope(admin, u):
        raise HTTPException(status_code=403, detail="هذا المستخدم ليس ضمن إحالاتك")

    sets = {}
    balances = dict(u.get("balances") or {})
    balances_changed = False
    if body.reset_all_balances:
        balances = {cur: 0.0 for cur in balances.keys()} if balances else {}
        balances_changed = True
    if body.reset_balance_currency:
        cur = body.reset_balance_currency.strip().upper()
        if cur:
            balances[cur] = 0.0
            balances_changed = True
    if body.add_balance_currency and body.add_balance_amount is not None:
        cur = body.add_balance_currency.strip().upper()
        balances[cur] = round(balances.get(cur, 0) + body.add_balance_amount, 8)
        balances_changed = True
    if body.set_balance_currency and body.set_balance_amount is not None:
        cur = body.set_balance_currency.strip().upper()
        balances[cur] = round(body.set_balance_amount, 8)
        balances_changed = True
    if balances_changed:
        sets["balances"] = balances

    for f in [
        "verification_fee_amount",
        "verification_currency",
        "verification_message",
        "wallet_addresses",
        "frozen",
        "is_verified",
        "fee_verified",
        "withdrawal_fee_enabled",
    ]:
        val = getattr(body, f)
        if val is not None:
            sets[f] = val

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

    if body.role is not None:
        await require_super_admin(admin)
        if body.role not in ("user", "sub_admin", "admin"):
            raise HTTPException(status_code=400, detail="صلاحية غير صالحة")
        sets["role"] = body.role
        if body.role == "sub_admin" and not (u.get("referral_code") or sets.get("referral_code")):
            sets["referral_code"] = generate_referral_code(u.get("name") or u.get("email") or "")

    if sets:
        await update_user_fields(user_id, sets)

    u2 = await ensure_user_referral_code(await get_user_by_id(user_id))
    u2.pop("password_hash", None)
    await log_admin(
        admin,
        "update_user",
        user_id,
        u2.get("email"),
        {k: str(v)[:120] for k, v in sets.items()},
    )
    return public_user(u2) | {
        "verification_fee_amount": u2.get("verification_fee_amount"),
        "verification_message": u2.get("verification_message"),
        "wallet_addresses": u2.get("wallet_addresses"),
        "withdrawal_fee_enabled": bool(u2.get("withdrawal_fee_enabled", False)),
    }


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
    sub = await db_fetchrow("SELECT * FROM fee_submissions WHERE id = $1", sub_id)
    if not sub:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    target_u = await get_user_by_id(sub["user_id"])
    if not target_u or not await _user_in_sub_admin_scope(admin, target_u):
        raise HTTPException(status_code=403, detail="هذا الطلب ليس ضمن إحالاتك")
    await db_execute("UPDATE fee_submissions SET status = $1 WHERE id = $2", status, sub_id)
    if status == "verified":
        await update_user_fields(sub["user_id"], {"fee_verified": True})
    await log_admin(admin, f"fee_{status}", sub.get("user_id"), sub.get("email"), {"txid": sub.get("txid")})
    return {"status": "ok"}
