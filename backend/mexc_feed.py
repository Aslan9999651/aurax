import asyncio
import json
import logging
import re
import time
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from html import unescape
from typing import Any, Dict, List, Optional, Set, Tuple

import httpx
from fastapi import APIRouter

logger = logging.getLogger("aurax.mexc_feed")

# ==============================================================================
# CONFIGURATION & CONSTANTS
# ==============================================================================
TICKER_SYNC_INTERVAL = 2.5       # Ultra-fast MEXC + Binance ticker sync every 2.5s
CONTENT_SYNC_INTERVAL = 15.0     # MEXC announcements, events, new listings & Arabic news every 15s
KLINE_SYNC_INTERVAL = 90.0       # Refresh real 24h hourly sparkline curves every 90s
MEXC_WEB_SYMBOLS_TTL = 45.0      # Refresh MEXC web symbolsV2 (real listing openTime & icons) every 45s

MEXC_REST_BASE = "https://api.mexc.com"
MEXC_WEB_BASE = "https://www.mexc.com"
MEXC_FUTURES_BASE = "https://contract.mexc.com"
BINANCE_REST_BASES = [
    "https://data-api.binance.vision/api/v3",
    "https://api.binance.com/api/v3",
]

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Linux; Android 14; SM-S928B) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/126.0.0.0 Mobile Safari/537.36"
    ),
    "Accept": "application/json, text/html, application/xhtml+xml, application/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "ar,ar-SA;q=0.9,en-US;q=0.8,en;q=0.7",
    "Referer": "https://www.mexc.com/ar-AE/",
    "Origin": "https://www.mexc.com",
}

PRIORITY_COINS = [
    "BTC", "ETH", "XAUT", "PAXG", "ZEC", "SOL", "KAS", "BNB", "XRP", "DOGE",
    "ADA", "TRX", "AVAX", "LINK", "DOT", "MATIC", "SHIB", "LTC", "UNI", "PEPE",
    "APT", "NEAR", "STRK", "INJ", "TRB", "USDC", "SUI", "TON", "ARB", "OP",
    "FET", "RENDER", "WLD", "TAO", "AAVE", "ATOM", "FIL", "HBAR", "ETC", "BCH",
]

SPARKLINE_COINS = ["BTC", "ETH", "XAUT", "PAXG", "ZEC", "SOL", "INJ", "KAS", "BNB", "XRP"]

KNOWN_COIN_LOGOS = {
    "BTC": "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
    "ETH": "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
    "XAUT": "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
    "PAXG": "https://assets.coingecko.com/coins/images/9519/small/paxg.png",
    "ZEC": "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png",
    "SOL": "https://assets.coingecko.com/coins/images/4128/small/solana.png",
    "KAS": "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png",
    "BNB": "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
    "XRP": "https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png",
    "DOGE": "https://assets.coingecko.com/coins/images/5/small/dogecoin.png",
    "USDC": "https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png",
    "TRB": "https://assets.coingecko.com/coins/images/9644/small/Blk_icon_current.png",
    "STRK": "https://assets.coingecko.com/coins/images/26433/small/starknet.png",
    "INJ": "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png",
    "ADA": "https://assets.coingecko.com/coins/images/975/small/cardano.png",
    "AVAX": "https://assets.coingecko.com/coins/images/12559/small/Avalanche_Circle_RedWhite_Trans.png",
    "LINK": "https://assets.coingecko.com/coins/images/877/small/chainlink-new-logo.png",
    "PEPE": "https://assets.coingecko.com/coins/images/29850/small/pepe-token.jpeg",
    "SUI": "https://assets.coingecko.com/coins/images/26375/small/sui-ocean-square.png",
    "TRX": "https://assets.coingecko.com/coins/images/1094/small/tron-logo.png",
    "LTC": "https://assets.coingecko.com/coins/images/2/small/litecoin.png",
    "DOT": "https://assets.coingecko.com/coins/images/12171/small/polkadot.png",
    "SHIB": "https://assets.coingecko.com/coins/images/11939/small/shiba.png",
    "UNI": "https://assets.coingecko.com/coins/images/12504/small/uniswap-logo.png",
    "APT": "https://assets.coingecko.com/coins/images/26455/small/aptos_round.png",
    "NEAR": "https://assets.coingecko.com/coins/images/10365/small/near.jpg",
    "TON": "https://assets.coingecko.com/coins/images/17980/small/ton_symbol.png",
    "ARB": "https://assets.coingecko.com/coins/images/16547/small/photo_2023-03-29_21.47.00.jpeg",
    "OP": "https://assets.coingecko.com/coins/images/25244/small/Optimism.png",
    "FET": "https://assets.coingecko.com/coins/images/5681/small/Fetch.jpg",
    "RENDER": "https://assets.coingecko.com/coins/images/11636/small/rndr.png",
    "TAO": "https://assets.coingecko.com/coins/images/28452/small/ARUsPeNQ_400x400.jpeg",
    "WLD": "https://assets.coingecko.com/coins/images/31069/small/worldcoin.jpeg",
    "AAVE": "https://assets.coingecko.com/coins/images/12645/small/aave-token-round.png",
    "ATOM": "https://assets.coingecko.com/coins/images/1481/small/cosmos_hub.png",
    "FIL": "https://assets.coingecko.com/coins/images/12817/small/filecoin.png",
    "HBAR": "https://assets.coingecko.com/coins/images/3688/small/hbar.png",
    "ETC": "https://assets.coingecko.com/coins/images/453/small/ethereum-classic-logo.png",
    "BCH": "https://assets.coingecko.com/coins/images/780/small/bitcoin-cash-circle.png",
}

FALLBACK_TICKERS = [
    {
        "id": "fb-tk-1",
        "textAr": "تحديث مباشر: مزامنة لحظية لأسعار وإدراجات وأخبار MEXC و Binance",
        "textEn": "Live Sync: Real-time MEXC & Binance prices, new listings, and market news",
        "target": "/markets",
    },
    {
        "id": "fb-tk-2",
        "textAr": "نشاط حاملي البيتكوين طويلي الأجل يسجل مستويات قياسية مع متابعة لسيولة السوق",
        "textEn": "Long-term BTC holder activity reaches elevated levels amid strong liquidity",
        "target": "/futures?symbol=BTC",
    },
]

FALLBACK_LISTINGS = [
    {"id": "fb-lst-1", "symbol": "TRB", "pair": "TRB/USDT", "price": 0.0, "change24h": 0.0, "chg": "0.00%", "isUp": True, "image": KNOWN_COIN_LOGOS["TRB"], "target": "/spot?symbol=TRB"},
    {"id": "fb-lst-2", "symbol": "INJ", "pair": "INJ/USDT", "price": 0.0, "change24h": 0.54, "chg": "+0.54%", "isUp": True, "image": KNOWN_COIN_LOGOS["INJ"], "target": "/spot?symbol=INJ"},
    {"id": "fb-lst-3", "symbol": "KAS", "pair": "KAS/USDT", "price": 0.0, "change24h": 1.15, "chg": "+1.15%", "isUp": True, "image": KNOWN_COIN_LOGOS["KAS"], "target": "/spot?symbol=KAS"},
]

FALLBACK_EVENTS = [
    {
        "id": "fb-evt-1",
        "titleAr": "اكتشف المزيد من الأحداث وحملات صفر رسوم على العقود الفورية والآجلة",
        "titleEn": "Discover more events & zero-fee Spot and Futures campaigns",
        "summaryAr": "متابعة فورية لأحدث الفعاليات ومسابقات التداول وإدراجات M-Day و Airdrop+ على MEXC.",
        "summaryEn": "Track the latest MEXC trading competitions, M-Day & Airdrop+ events live.",
        "source": "MEXC Events",
        "timeAr": "مباشر",
        "timeEn": "Live",
        "pair": "BTC",
        "target": "/markets",
    },
]

FALLBACK_ARTICLES = [
    {
        "id": "fb-art-1",
        "category": "news",
        "tag": "الأحدث",
        "source": "MEXC News",
        "timeAr": "مباشر",
        "timeEn": "Live",
        "badgeAr": "أخبار AI",
        "badgeEn": "AI NEWS",
        "titleAr": "التقرير اليومي المباشر من MEXC لحركة الأسواق والسيولة",
        "titleEn": "MEXC Daily Live Market Liquidity & Momentum Report",
        "summaryAr": "متابعة لحظية لأبرز تحركات بيتكوين وإيثيريوم والذهب الرقمي XAUT وأحدث الإدراجات.",
        "summaryEn": "Real-time overview of BTC, ETH, XAUT, and newly listed MEXC tokens.",
        "pair": "BTC",
        "target": "/futures?symbol=BTC",
        "url": "",
    },
]

# ==============================================================================
# IN-MEMORY LIVE STATE
# ==============================================================================
_STATE: Dict[str, Any] = {
    "spot_tickers": {},          # Merged MEXC + Binance Spot {SYM: {...}}
    "mexc_spot": {},             # Raw MEXC Spot {SYM: {...}}
    "mexc_futures": {},          # Raw MEXC Futures {SYM: {...}}
    "binance_spot": {},          # Raw Binance Spot {SYM: {...}}
    "mexc_web_meta": {},         # {SYM: {openTime, icon, fullName, hot, zone}} from MEXC web symbolsV2
    "mexc_web_meta_ts": 0.0,
    "known_spot_set": set(),     # Tracks brand-new pairs the instant MEXC lists them!
    "live_new_detected": [],     # Symbols detected live since server boot (highest priority)
    "announced_listings": [],    # Symbols extracted directly from MEXC listing announcements
    "kline_history": {},         # {SYM: [24 real hourly prices]}
    "kline_ts": 0.0,
    "listings": list(FALLBACK_LISTINGS),
    "announcements": [],
    "events": list(FALLBACK_EVENTS),
    "articles": list(FALLBACK_ARTICLES),
    "tickers": list(FALLBACK_TICKERS),
    "highlights_24h": [],
    "hot_search": ["ZEC", "STRK", "BTC", "ETH", "SOL", "XAUT", "KAS", "INJ"],
    "sentiment": {"bullish_pct": 65, "label_ar": "معنويات صاعدة", "label_en": "Bullish Sentiment"},
    "last_ticker_ts": 0.0,
    "last_content_ts": 0.0,
    "updated_at": "",
    "seen_alert_keys": set(),
}

_TICKER_TASK: Optional[asyncio.Task] = None
_CONTENT_TASK: Optional[asyncio.Task] = None
_KLINE_TASK: Optional[asyncio.Task] = None
_WS_MANAGER: Any = None
_LOCK_TICKER = asyncio.Lock()
_LOCK_CONTENT = asyncio.Lock()


# ==============================================================================
# HELPERS
# ==============================================================================
def _strip_html(raw: str) -> str:
    clean = re.sub(r"<[^>]+>", " ", unescape(raw or ""))
    return re.sub(r"\s+", " ", clean).strip()


def _has_arabic(text: str) -> bool:
    return bool(re.search(r"[\u0600-\u06FF]", text or ""))


def _now_sa_str() -> str:
    return datetime.now(timezone(timedelta(hours=3))).strftime("%m-%d %H:%M")


def _relative_time_labels(ts_epoch: Optional[float]) -> Tuple[str, str]:
    if not ts_epoch or ts_epoch <= 0:
        return "مباشر", "Live"
    if ts_epoch > 1e12:
        ts_epoch = ts_epoch / 1000.0
    diff = max(0, int(time.time() - ts_epoch))
    if diff < 90:
        return "الآن", "Just now"
    if diff < 3600:
        mins = diff // 60
        return f"منذ {mins} د", f"{mins}m ago"
    if diff < 86400:
        hrs = diff // 3600
        return f"منذ {hrs} س", f"{hrs}h ago"
    days = diff // 86400
    return f"منذ {days} ي", f"{days}d ago"


def _detect_coin_pair(text: str) -> str:
    up = (text or "").upper()
    if any(k in up for k in ("XAUT", "GOLD", "XAU", "الذهب")):
        return "XAUT"
    if any(k in up for k in ("INJECTIVE", " INJ ", "(INJ)", "INJ/")):
        return "INJ"
    if any(k in up for k in ("ETHEREUM", " ETH ", "(ETH)", "ETH/", "إيثيريوم", "ايثيريوم")):
        return "ETH"
    if any(k in up for k in ("SOLANA", " SOL ", "(SOL)", "SOL/", "سولانا")):
        return "SOL"
    if any(k in up for k in ("ZCASH", " ZEC ", "(ZEC)", "ZEC/")):
        return "ZEC"
    if any(k in up for k in ("KASPA", " KAS ", "(KAS)", "KAS/")):
        return "KAS"
    if any(k in up for k in ("STARKNET", " STRK ", "(STRK)", "STRK/")):
        return "STRK"
    if any(k in up for k in ("RIPPLE", " XRP ", "(XRP)", "XRP/")):
        return "XRP"
    if any(k in up for k in ("BINANCE", " BNB ", "(BNB)", "BNB/")):
        return "BNB"
    if any(k in up for k in ("DOGECOIN", " DOGE ", "(DOGE)", "DOGE/")):
        return "DOGE"
    if any(k in up for k in ("BITCOIN", " BTC ", "(BTC)", "BTC/", "بيتكوين")):
        return "BTC"
    m = re.search(r"\b([A-Z0-9]{2,8})[/\-_]USDT\b", up)
    if m:
        return m.group(1)
    m2 = re.search(r"\(([A-Z0-9]{2,8})\)", up)
    if m2 and m2.group(1) not in ("USD", "USDT", "UTC", "NEW", "VIP", "ETF", "SEC", "FED"):
        return m2.group(1)
    return "BTC"


def _extract_listed_symbol(title: str) -> Optional[str]:
    if not title:
        return None
    up = title.upper()
    m1 = re.search(r"\b([A-Z0-9]{2,10})[/\-_]USDT\b", up)
    if m1 and m1.group(1) not in ("USDT", "USDC", "USD"):
        return m1.group(1)
    m2 = re.search(r"\(([A-Z0-9]{2,10})\)", up)
    if m2 and m2.group(1) not in ("USDT", "USDC", "USD", "UTC", "NEW", "VIP", "MEXC"):
        return m2.group(1)
    return None


def _logo_for(sym: str) -> str:
    clean = str(sym or "").strip().upper()
    meta = _STATE["mexc_web_meta"].get(clean)
    if meta and meta.get("icon"):
        return meta["icon"]
    if clean in KNOWN_COIN_LOGOS:
        return KNOWN_COIN_LOGOS[clean]
    return f"https://bin.bnbstatic.com/static/assets/logos/{clean}.png"


def _format_mexc_icon(raw_icon: str) -> str:
    ic = str(raw_icon or "").strip()
    if not ic:
        return ""
    if ic.startswith("http://") or ic.startswith("https://"):
        return ic
    if ic.startswith("/"):
        return f"https://www.mexc.com{ic}"
    return f"https://www.mexc.com/api/file/download/{ic}"


def _parse_rss_or_atom(xml_text: str, source_name: str, limit: int = 12) -> List[dict]:
    items = []
    if not xml_text or "<" not in xml_text:
        return items
    try:
        root = ET.fromstring(xml_text)
    except Exception:
        return items

    for el in root.iter():
        tag = el.tag.split("}")[-1].lower()
        if tag not in ("item", "entry"):
            continue
        title = ""
        summary = ""
        pub_date = ""
        link = ""
        for child in el:
            ctag = child.tag.split("}")[-1].lower()
            txt = "".join(child.itertext()).strip()
            if ctag == "title" and not title:
                title = _strip_html(txt)
            elif ctag in ("description", "summary", "content") and not summary:
                summary = _strip_html(txt)[:240]
            elif ctag in ("pubdate", "published", "updated") and not pub_date:
                pub_date = txt
            elif ctag == "link" and not link:
                link = child.attrib.get("href") or txt

        ts_epoch = 0.0
        if pub_date:
            cleaned_dt = re.sub(r"\s+", " ", pub_date.strip())
            for fmt in (
                "%a, %d %b %Y %H:%M:%S %z",
                "%a, %d %b %Y %H:%M:%S GMT",
                "%Y-%m-%dT%H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%SZ",
                "%Y-%m-%d %H:%M:%S",
            ):
                try:
                    dt = datetime.strptime(cleaned_dt[:31].strip(), fmt)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    ts_epoch = dt.timestamp()
                    break
                except Exception:
                    continue

        if title:
            t_ar, t_en = _relative_time_labels(ts_epoch)
            items.append({
                "title": title,
                "summary": summary or f"تحديث مباشر من {source_name}.",
                "source": source_name,
                "timeAr": t_ar,
                "timeEn": t_en,
                "ts": ts_epoch or time.time(),
                "url": link,
            })
        if len(items) >= limit:
            break
    return items


# ==============================================================================
# 1. REAL MEXC WEB METADATA (EXACT OPEN TIME FOR NEW LISTINGS + REAL LOGOS)
# ==============================================================================
async def _refresh_mexc_web_symbols(client: httpx.AsyncClient) -> Dict[str, dict]:
    now = time.time()
    if _STATE["mexc_web_meta"] and (now - _STATE["mexc_web_meta_ts"]) < MEXC_WEB_SYMBOLS_TTL:
        return _STATE["mexc_web_meta"]

    urls = [
        f"{MEXC_WEB_BASE}/api/platform/spot/market-v2/web/symbolsV2",
        f"{MEXC_WEB_BASE}/api/platform/spot/market-v2/web/symbols",
    ]
    for url in urls:
        try:
            r = await client.get(url, timeout=7.0)
            if r.status_code != 200:
                continue
            payload = r.json()
            data = payload.get("data") if isinstance(payload, dict) else None
            raw_symbols = None
            if isinstance(data, dict):
                raw_symbols = data.get("symbols") or data.get("USDT") or list(data.values())
            elif isinstance(data, list):
                raw_symbols = data
            if not raw_symbols:
                continue

            entries = raw_symbols.values() if isinstance(raw_symbols, dict) else raw_symbols
            meta: Dict[str, dict] = {}
            for item in entries:
                if not isinstance(item, dict):
                    continue
                quote = str(item.get("mn") or item.get("market") or item.get("quoteAsset") or "").upper()
                base = str(item.get("vn") or item.get("currency") or item.get("baseAsset") or "").upper()
                if not base:
                    pair_str = str(item.get("s") or item.get("symbol") or "").upper()
                    if pair_str.endswith("_USDT"):
                        base, quote = pair_str[:-5], "USDT"
                    elif pair_str.endswith("USDT"):
                        base, quote = pair_str[:-4], "USDT"
                if quote and quote != "USDT":
                    continue
                if not base:
                    continue
                # MEXC openTime (ot) in milliseconds — real listing timestamp!
                ot = int(item.get("ot") or item.get("openTime") or item.get("ct") or 0)
                icon_url = _format_mexc_icon(item.get("in") or item.get("icon") or "")
                meta[base] = {
                    "symbol": base,
                    "fullName": str(item.get("fn") or item.get("fullName") or base),
                    "openTime": ot,
                    "icon": icon_url,
                    "hot": bool(item.get("hot") or item.get("isHot")),
                    "zeroFee": bool(item.get("zf") or item.get("zeroFee")),
                    "zone": str(item.get("zn") or item.get("zone") or ""),
                }
            if meta:
                _STATE["mexc_web_meta"] = meta
                _STATE["mexc_web_meta_ts"] = now
                return meta
        except Exception as exc:
            logger.debug(f"MEXC web symbols fetch error ({url}): {exc}")
    return _STATE["mexc_web_meta"]


# ==============================================================================
# 2. REAL 24H HOURLY KLINES FOR CRISP MEXC-STYLE SPARKLINES
# ==============================================================================
async def sync_sparkline_klines(force: bool = False):
    now = time.time()
    if not force and _STATE["kline_history"] and (now - _STATE["kline_ts"]) < KLINE_SYNC_INTERVAL:
        return

    async def _fetch_one(client: httpx.AsyncClient, sym: str):
        pair = f"{sym}USDT"
        # Try MEXC klines first (supports XAUT, ZEC, KAS, BTC, ETH, SOL, INJ, etc.)
        try:
            r = await client.get(
                f"{MEXC_REST_BASE}/api/v3/klines",
                params={"symbol": pair, "interval": "60m", "limit": 24},
                timeout=5.0,
            )
            if r.status_code == 200:
                arr = r.json()
                if isinstance(arr, list) and len(arr) >= 6:
                    closes = [float(k[4]) for k in arr if isinstance(k, list) and len(k) > 4 and float(k[4]) > 0]
                    if len(closes) >= 6:
                        return sym, closes
        except Exception:
            pass

        # Fallback to Binance klines
        for base in BINANCE_REST_BASES:
            try:
                r = await client.get(
                    f"{base}/klines",
                    params={"symbol": pair, "interval": "1h", "limit": 24},
                    timeout=5.0,
                )
                if r.status_code == 200:
                    arr = r.json()
                    if isinstance(arr, list) and len(arr) >= 6:
                        closes = [float(k[4]) for k in arr if isinstance(k, list) and len(k) > 4 and float(k[4]) > 0]
                        if len(closes) >= 6:
                            return sym, closes
            except Exception:
                continue
        return sym, None

    try:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            res = await asyncio.gather(*[_fetch_one(client, s) for s in SPARKLINE_COINS], return_exceptions=True)
        updated = False
        for item in res:
            if isinstance(item, tuple) and item[1]:
                _STATE["kline_history"][item[0]] = item[1]
                updated = True
        if updated:
            _STATE["kline_ts"] = time.time()
    except Exception as exc:
        logger.debug(f"sync_sparkline_klines error: {exc}")


# ==============================================================================
# 3. LIVE TICKERS SYNC (MEXC SPOT + MEXC FUTURES + BINANCE SPOT)
# ==============================================================================
async def _fetch_mexc_spot_tickers(client: httpx.AsyncClient) -> Dict[str, dict]:
    try:
        r = await client.get(f"{MEXC_REST_BASE}/api/v3/ticker/24hr", timeout=6.0)
        if r.status_code != 200:
            return {}
        raw = r.json()
        if not isinstance(raw, list):
            return {}
        out: Dict[str, dict] = {}
        for item in raw:
            pair = str(item.get("symbol") or "").upper()
            if not pair.endswith("USDT"):
                continue
            sym = pair[:-4]
            price = float(item.get("lastPrice") or 0)
            if price <= 0:
                continue
            open_p = float(item.get("openPrice") or 0)
            raw_pct = float(item.get("priceChangePercent") or 0)
            if open_p > 0:
                pct = ((price - open_p) / open_p) * 100.0
            else:
                pct = raw_pct * 100.0 if abs(raw_pct) < 1.0 and raw_pct != 0 else raw_pct
            out[sym] = {
                "symbol": sym,
                "pair": f"{sym}/USDT",
                "price": price,
                "open": open_p or price,
                "high": float(item.get("highPrice") or price),
                "low": float(item.get("lowPrice") or price),
                "change24h": round(pct, 2),
                "volume": float(item.get("quoteVolume") or 0),
                "source": "mexc",
                "image": _logo_for(sym),
            }
        return out
    except Exception as exc:
        logger.debug(f"MEXC spot ticker fetch failed: {exc}")
        return {}


async def _fetch_mexc_futures_tickers(client: httpx.AsyncClient) -> Dict[str, dict]:
    try:
        r = await client.get(f"{MEXC_FUTURES_BASE}/api/v1/contract/ticker", timeout=6.0)
        if r.status_code != 200:
            return {}
        payload = r.json()
        raw = payload.get("data") if isinstance(payload, dict) else []
        if not isinstance(raw, list):
            return {}
        out: Dict[str, dict] = {}
        for item in raw:
            contract = str(item.get("symbol") or "").upper()
            if not contract.endswith("_USDT"):
                continue
            sym = contract.replace("_USDT", "")
            price = float(item.get("lastPrice") or 0)
            if price <= 0:
                continue
            rise_rate = float(item.get("riseFallRate") or 0)
            pct = round(rise_rate * 100.0, 2)
            out[sym] = {
                "symbol": sym,
                "pair": f"{sym}/USDT",
                "price": price,
                "high": float(item.get("high24Price") or price),
                "low": float(item.get("lower24Price") or price),
                "change24h": pct,
                "volume": float(item.get("amount24") or item.get("volume24") or 0),
                "funding_rate": float(item.get("fundingRate") or 0),
                "source": "mexc_futures",
                "image": _logo_for(sym),
            }
        return out
    except Exception as exc:
        logger.debug(f"MEXC futures ticker fetch failed: {exc}")
        return {}


async def _fetch_binance_spot_tickers(client: httpx.AsyncClient) -> Dict[str, dict]:
    for base in BINANCE_REST_BASES:
        try:
            r = await client.get(f"{base}/ticker/24hr", timeout=6.0)
            if r.status_code != 200:
                continue
            raw = r.json()
            if not isinstance(raw, list):
                continue
            out: Dict[str, dict] = {}
            for item in raw:
                pair = str(item.get("symbol") or "").upper()
                if not pair.endswith("USDT"):
                    continue
                sym = pair[:-4]
                price = float(item.get("lastPrice") or 0)
                if price <= 0:
                    continue
                out[sym] = {
                    "symbol": sym,
                    "pair": f"{sym}/USDT",
                    "price": price,
                    "open": float(item.get("openPrice") or price),
                    "high": float(item.get("highPrice") or price),
                    "low": float(item.get("lowPrice") or price),
                    "change24h": round(float(item.get("priceChangePercent") or 0), 2),
                    "volume": float(item.get("quoteVolume") or 0),
                    "source": "binance",
                    "image": _logo_for(sym),
                }
            return out
        except Exception:
            continue
    return {}


async def sync_live_tickers(force: bool = False) -> Dict[str, Any]:
    now = time.time()
    if not force and _STATE["spot_tickers"] and (now - _STATE["last_ticker_ts"]) < (TICKER_SYNC_INTERVAL - 0.3):
        return _STATE["spot_tickers"]

    async with _LOCK_TICKER:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            mexc_spot, mexc_fut, binance_spot, _ = await asyncio.gather(
                _fetch_mexc_spot_tickers(client),
                _fetch_mexc_futures_tickers(client),
                _fetch_binance_spot_tickers(client),
                _refresh_mexc_web_symbols(client),
                return_exceptions=True,
            )

        newly_listed_right_now: List[str] = []
        if isinstance(mexc_spot, dict) and mexc_spot:
            prev_known: Set[str] = _STATE["known_spot_set"]
            cur_set = set(mexc_spot.keys())
            if prev_known:
                diff = [s for s in (cur_set - prev_known) if float(mexc_spot[s].get("price") or 0) > 0]
                if diff:
                    newly_listed_right_now = diff[:5]
                    _STATE["live_new_detected"] = (diff + _STATE["live_new_detected"])[:15]
            _STATE["known_spot_set"] = cur_set
            _STATE["mexc_spot"] = mexc_spot

        if isinstance(mexc_fut, dict) and mexc_fut:
            _STATE["mexc_futures"] = mexc_fut
        if isinstance(binance_spot, dict) and binance_spot:
            _STATE["binance_spot"] = binance_spot

        # Merge MEXC Spot FIRST (authoritative for MEXC prices & exclusive coins like XAUT/KAS/ZEC/new listings)
        # and enrich with Binance for any coin missing on MEXC or higher volume reference.
        merged: Dict[str, dict] = {}
        for sym, item in _STATE["mexc_spot"].items():
            merged[sym] = {
                **item,
                "image": _logo_for(sym),
            }
        for sym, item in _STATE["binance_spot"].items():
            if sym not in merged:
                merged[sym] = {
                    **item,
                    "image": _logo_for(sym),
                }
            else:
                # Keep MEXC live price primary so it matches MEXC app prices 1:1, mark dual-linked
                merged[sym]["source"] = "mexc+binance"
                merged[sym]["volume"] = max(float(merged[sym].get("volume") or 0), float(item.get("volume") or 0))

        # Attach real 24h kline curve (24 points) + latest live price as final point
        klines = _STATE["kline_history"]
        for sym, arr in klines.items():
            if sym in merged and arr:
                p = float(merged[sym].get("price") or 0)
                merged[sym]["history"] = (arr[-23:] + [p]) if p > 0 else list(arr[-24:])

        # Live sentiment from top 12 MEXC/Binance leaders
        basket = [
            merged[s]
            for s in ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "SUI", "ZEC", "INJ")
            if s in merged
        ]
        if basket:
            avg_chg = sum(float(c.get("change24h") or 0) for c in basket) / len(basket)
            green_ratio = sum(1 for c in basket if float(c.get("change24h") or 0) >= 0) / len(basket)
            bull_pct = max(12, min(94, round(35 + green_ratio * 35 + avg_chg * 3.5)))
            _STATE["sentiment"] = {
                "bullish_pct": bull_pct,
                "label_ar": "معنويات صاعدة" if bull_pct >= 50 else "معنويات هابطة",
                "label_en": "Bullish Sentiment" if bull_pct >= 50 else "Bearish Sentiment",
            }

        # Dynamic hot search coins from MEXC web hot flag + top movers
        web_hot = [s for s, m in _STATE["mexc_web_meta"].items() if m.get("hot") and s in merged]
        top_movers = sorted(
            [v for v in merged.values() if float(v.get("volume") or 0) > 2_000_000],
            key=lambda x: abs(float(x.get("change24h") or 0)),
            reverse=True,
        )[:6]
        hot_pool = ["ZEC", "STRK", "BTC", "ETH", "XAUT", "SOL"] + web_hot[:6] + [x["symbol"] for x in top_movers]
        seen_hot: Set[str] = set()
        _STATE["hot_search"] = [h for h in hot_pool if not (h in seen_hot or seen_hot.add(h))][:10]

        _STATE["spot_tickers"] = merged
        _STATE["listings"] = _build_live_listings()
        _STATE["last_ticker_ts"] = time.time()
        _STATE["updated_at"] = _now_sa_str()

        # Instant WebSocket broadcast of live MEXC ticker ticks + any brand-new listing!
        if _WS_MANAGER is not None and _WS_MANAGER.active:
            try:
                tick_payload = build_tickers_tick_payload()
                await _WS_MANAGER.broadcast({
                    "type": "mexc_tickers_tick",
                    "updated_at": _STATE["updated_at"],
                    "new_listings_detected": newly_listed_right_now,
                    "payload": tick_payload,
                })
            except Exception:
                pass

        return merged


# ==============================================================================
# 4. REAL MEXC NEW LISTINGS BUILDER (SORTED BY REAL OPEN TIME / ANNOUNCEMENTS)
# ==============================================================================
def _build_live_listings() -> List[dict]:
    mexc_spot = _STATE["mexc_spot"] or _STATE["spot_tickers"] or {}
    web_meta = _STATE["mexc_web_meta"] or {}

    ordered_syms: List[str] = []
    seen: Set[str] = set()

    def _add(sym: str):
        s = str(sym or "").strip().upper()
        if not s or s in seen or s in ("USDT", "USDC", "FDUSD", "USDE", "TUSD", "DAI"):
            return
        if s in mexc_spot and float(mexc_spot[s].get("price") or 0) > 0:
            seen.add(s)
            ordered_syms.append(s)

    # Priority 1: Brand-new symbols detected live on MEXC API while running
    for s in _STATE["live_new_detected"]:
        _add(s)

    # Priority 2: Real newest openTime (ot) directly from MEXC web symbolsV2
    if web_meta:
        dated = [
            (s, int(m.get("openTime") or 0))
            for s, m in web_meta.items()
            if int(m.get("openTime") or 0) > 0 and s in mexc_spot
        ]
        dated.sort(key=lambda x: x[1], reverse=True)
        for s, _ in dated[:12]:
            _add(s)

    # Priority 3: Symbols explicitly announced in MEXC's latest Listing Announcements
    for s in _STATE["announced_listings"]:
        _add(s)

    # Priority 4: High-momentum active MEXC coins with known logos (clean visual fallback)
    if len(ordered_syms) < 9:
        active_mexc = sorted(
            [
                v for v in mexc_spot.values()
                if v["symbol"] not in seen
                and float(v.get("volume") or 0) > 300_000
                and (v["symbol"] in KNOWN_COIN_LOGOS or web_meta.get(v["symbol"], {}).get("icon"))
            ],
            key=lambda x: float(x.get("change24h") or 0),
            reverse=True,
        )
        for item in active_mexc[:12]:
            _add(item["symbol"])
            if len(ordered_syms) >= 9:
                break

    listings: List[dict] = []
    for idx, sym in enumerate(ordered_syms[:9]):
        item = mexc_spot[sym]
        pct = float(item.get("change24h") or 0)
        listings.append({
            "id": f"mexc-lst-{sym}-{idx}",
            "symbol": sym,
            "pair": f"{sym}/USDT",
            "price": float(item.get("price") or 0),
            "change24h": round(pct, 2),
            "chg": f"+{pct:.2f}%" if pct > 0 else f"{pct:.2f}%",
            "isUp": pct >= 0,
            "image": _logo_for(sym),
            "target": f"/spot?symbol={sym}",
        })

    return listings or list(FALLBACK_LISTINGS)


# ==============================================================================
# 5. LIVE CONTENT SYNC (MEXC ANNOUNCEMENTS, EVENTS, LISTINGS & ARABIC NEWS)
# ==============================================================================
async def _fetch_mexc_announcements(client: httpx.AsyncClient) -> List[dict]:
    results: List[dict] = []
    endpoints = [
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=20&lang=ar-AE", "MEXC", True),
        ("https://www.mexc.com/help/announce/api/v1/section/360000547811/articles?per_page=15", "MEXC إدراجات", False),
        ("https://www.mexc.com/help/announce/api/v1/section/360000254192/articles?per_page=15", "MEXC أحداث", False),
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=15&lang=en-US", "MEXC", False),
        ("https://www.mexc.com/support/api/v1/announcements?page=1&limit=15", "MEXC", False),
    ]

    async def _get_one(url: str, source: str, is_ar_ep: bool):
        try:
            r = await client.get(url, timeout=6.0)
            if r.status_code != 200:
                return []
            data = r.json()
            raw_list = (
                (data.get("data") or {}).get("list")
                or (data.get("data") or {}).get("items")
                or (data.get("data") if isinstance(data.get("data"), list) else None)
                or data.get("articles")
                or []
            )
            out = []
            if isinstance(raw_list, list):
                for item in raw_list[:15]:
                    title = _strip_html(str((item or {}).get("title") or (item or {}).get("name") or ""))
                    if not title:
                        continue
                    summary = _strip_html(str((item or {}).get("summary") or (item or {}).get("body") or ""))[:220]
                    ts_val = (
                        (item or {}).get("publishTime")
                        or (item or {}).get("createTime")
                        or (item or {}).get("created_at")
                        or 0
                    )
                    ts_epoch = 0.0
                    if isinstance(ts_val, (int, float)) and ts_val > 0:
                        ts_epoch = float(ts_val) / 1000.0 if ts_val > 1e12 else float(ts_val)
                    elif isinstance(ts_val, str) and ts_val:
                        try:
                            ts_epoch = datetime.fromisoformat(ts_val.replace("Z", "+00:00")).timestamp()
                        except Exception:
                            ts_epoch = time.time()
                    t_ar, t_en = _relative_time_labels(ts_epoch or time.time())
                    out.append({
                        "title": title,
                        "summary": summary or "تحديث رسمي مباشر صادر عن منصة MEXC.",
                        "source": source,
                        "is_arabic": is_ar_ep or _has_arabic(title),
                        "timeAr": t_ar,
                        "timeEn": t_en,
                        "ts": ts_epoch or time.time(),
                        "url": str((item or {}).get("html_url") or (item or {}).get("url") or ""),
                    })
            return out
        except Exception:
            return []

    batches = await asyncio.gather(*[_get_one(u, s, a) for u, s, a in endpoints], return_exceptions=True)
    for b in batches:
        if isinstance(b, list):
            results.extend(b)
    return results


async def _fetch_live_arabic_crypto_news(client: httpx.AsyncClient) -> List[dict]:
    items: List[dict] = []

    async def _fetch_rss(url: str, source: str):
        try:
            r = await client.get(url, timeout=6.0)
            if r.status_code == 200 and r.text:
                parsed = _parse_rss_or_atom(r.text, source, limit=12)
                for p in parsed:
                    p["is_arabic"] = _has_arabic(p["title"])
                return parsed
        except Exception:
            pass
        return []

    async def _fetch_cryptocompare():
        try:
            r = await client.get(
                "https://min-api.cryptocompare.com/data/v2/news/?lang=EN",
                timeout=6.0,
            )
            if r.status_code != 200:
                return []
            raw = (r.json() or {}).get("Data") or []
            res = []
            for n in raw[:10]:
                title = _strip_html(str((n or {}).get("title") or ""))
                if not title:
                    continue
                body = _strip_html(str((n or {}).get("body") or ""))[:220]
                ts_epoch = float((n or {}).get("published_on") or time.time())
                t_ar, t_en = _relative_time_labels(ts_epoch)
                src = str(((n or {}).get("source_info") or {}).get("name") or (n or {}).get("source") or "CryptoNews")
                res.append({
                    "title": title,
                    "summary": body,
                    "source": src,
                    "is_arabic": False,
                    "timeAr": t_ar,
                    "timeEn": t_en,
                    "ts": ts_epoch,
                    "url": str((n or {}).get("url") or ""),
                })
            return res
        except Exception:
            return []

    batches = await asyncio.gather(
        _fetch_rss("https://ar.cointelegraph.com/rss", "Cointelegraph عربي"),
        _fetch_rss("https://sa.investing.com/rss/news_301.rss", "Investing عربي"),
        _fetch_rss("https://arabbitcoin.com/feed/", "أخبار الكريبتو"),
        _fetch_rss("https://blog.mexc.com/feed/", "MEXC Blog"),
        _fetch_cryptocompare(),
        return_exceptions=True,
    )
    for b in batches:
        if isinstance(b, list):
            items.extend(b)
    return items


async def sync_live_content(force: bool = False) -> Dict[str, Any]:
    now = time.time()
    if not force and _STATE["articles"] and (now - _STATE["last_content_ts"]) < (CONTENT_SYNC_INTERVAL - 1.0):
        return _STATE

    async with _LOCK_CONTENT:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            mexc_ann, news_items, _ = await asyncio.gather(
                _fetch_mexc_announcements(client),
                _fetch_live_arabic_crypto_news(client),
                _refresh_mexc_web_symbols(client),
                return_exceptions=True,
            )

        mexc_ann_list = mexc_ann if isinstance(mexc_ann, list) else []
        news_list = news_items if isinstance(news_items, list) else []

        # Extract newly listed symbols from MEXC announcements
        found_listed: List[str] = []
        for ann in mexc_ann_list:
            low = str(ann.get("title") or "").lower()
            if any(k in low for k in ("list", "initial", "kickstarter", "إدراج", "ادراج")):
                sym = _extract_listed_symbol(ann.get("title") or "")
                if sym and sym not in found_listed:
                    found_listed.append(sym)
        if found_listed:
            _STATE["announced_listings"] = found_listed[:15]

        listings = _build_live_listings()

        articles: List[dict] = []
        announcements: List[dict] = []
        events: List[dict] = []
        tickers_ar: List[dict] = []
        tickers_all: List[dict] = []
        seen_titles: Set[str] = set()
        new_push_items: List[str] = []

        def _add_article(raw_item: dict, default_cat: str, idx: int):
            title = _strip_html(str(raw_item.get("title") or ""))
            if not title:
                return
            key = title.lower()[:90]
            if key in seen_titles:
                return
            seen_titles.add(key)

            low = title.lower()
            is_event = any(k in low for k in ("event", "kickstarter", "m-day", "airdrop", "campaign", "reward", "zero fee", "حدث", "مكاف", "إيردروب", "مسابقة"))
            is_listing = any(k in low for k in ("will list", "new listing", "initial listing", "إدراج", "ادراج", "launchpad"))
            is_ann = default_cat == "announcements" or any(k in low for k in ("notice", "maintenance", "delist", "upgrade", "إعلان", "إشعار", "صيانة", "تحديث"))

            if is_event:
                cat = "events"
                badge_ar, badge_en = "الأحداث", "EVENT"
            elif is_listing or is_ann:
                cat = "announcements"
                badge_ar, badge_en = ("إدراج جديد", "LISTING") if is_listing else ("إعلان MEXC", "MEXC NOTICE")
            else:
                cat = default_cat
                badge_ar, badge_en = ("أخبار AI", "AI NEWS") if cat == "news" else ("ميدان", "SQUARE")

            pair = _detect_coin_pair(title + " " + str(raw_item.get("summary") or ""))
            tag = "الأحدث" if idx < 6 else ("ترند" if idx < 12 else "مميز")
            is_ar = bool(raw_item.get("is_arabic")) or _has_arabic(title)

            art_obj = {
                "id": f"feed-{uuid.uuid4().hex[:8]}",
                "category": cat,
                "tag": tag,
                "source": raw_item.get("source") or "MEXC",
                "is_arabic": is_ar,
                "timeAr": raw_item.get("timeAr") or "مباشر",
                "timeEn": raw_item.get("timeEn") or "Live",
                "ts": float(raw_item.get("ts") or time.time()),
                "badgeAr": badge_ar,
                "badgeEn": badge_en,
                "titleAr": title,
                "titleEn": title,
                "summaryAr": raw_item.get("summary") or title,
                "summaryEn": raw_item.get("summary") or title,
                "pair": pair,
                "target": f"/spot?symbol={pair}",
                "url": raw_item.get("url") or "",
            }

            articles.append(art_obj)
            if cat == "announcements" or is_listing:
                announcements.append(art_obj)
            if cat == "events":
                events.append(art_obj)

            tk_obj = {
                "id": f"tk-{art_obj['id']}",
                "textAr": title,
                "textEn": title,
                "target": art_obj["target"],
            }
            if is_ar:
                tickers_ar.append(tk_obj)
            tickers_all.append(tk_obj)

            if key not in _STATE["seen_alert_keys"]:
                _STATE["seen_alert_keys"].add(key)
                if len(_STATE["seen_alert_keys"]) > 500:
                    _STATE["seen_alert_keys"] = set(list(_STATE["seen_alert_keys"])[-300:])
                new_push_items.append(title)

        # Sort Arabic content first while preserving freshness
        combined_raw: List[Tuple[dict, str]] = []
        for x in news_list:
            combined_raw.append((x, "news"))
        for x in mexc_ann_list:
            combined_raw.append((x, "announcements"))

        combined_raw.sort(
            key=lambda p: (1 if (p[0].get("is_arabic") or _has_arabic(p[0].get("title") or "")) else 0, float(p[0].get("ts") or 0)),
            reverse=True,
        )
        for idx, (item, cat) in enumerate(combined_raw[:40]):
            _add_article(item, cat, idx)

        # Generate crisp live Arabic MEXC listing & momentum alerts so Events, Smart Picks & Breaking Bar are ALWAYS live & Arabic
        spot_map = _STATE["mexc_spot"] or _STATE["spot_tickers"] or {}
        if listings:
            top_l = listings[0]
            l_sym = top_l["symbol"]
            l_chg = top_l["chg"]
            evt_listing = {
                "id": f"mexc-live-evt-{l_sym}",
                "category": "events",
                "tag": "الأحدث",
                "source": "MEXC مباشر",
                "is_arabic": True,
                "timeAr": "مباشر",
                "timeEn": "Live",
                "ts": time.time(),
                "badgeAr": "إدراج MEXC",
                "badgeEn": "MEXC LISTING",
                "titleAr": f"إدراج متاح الآن على MEXC: زوج {l_sym}/USDT يتحرك بنسبة {l_chg}",
                "titleEn": f"Live on MEXC: {l_sym}/USDT trading now ({l_chg})",
                "summaryAr": f"تداول زوج {l_sym}/USDT مباشرة مع تحديث فوري للسعر والسيولة من منصة MEXC.",
                "summaryEn": f"Trade {l_sym}/USDT with real-time pricing and liquidity synced from MEXC.",
                "pair": l_sym,
                "target": f"/spot?symbol={l_sym}",
                "url": "",
            }
            events.insert(0, evt_listing)
            tickers_ar.insert(0, {
                "id": f"tk-live-{l_sym}",
                "textAr": evt_listing["titleAr"],
                "textEn": evt_listing["titleEn"],
                "target": evt_listing["target"],
            })

        if spot_map:
            movers = sorted(
                [v for v in spot_map.values() if float(v.get("volume") or 0) > 2_000_000],
                key=lambda x: abs(float(x.get("change24h") or 0)),
                reverse=True,
            )[:6]
            for idx, mv in enumerate(movers):
                sym = mv["symbol"]
                pct = float(mv.get("change24h") or 0)
                price = float(mv.get("price") or 0)
                vol = float(mv.get("volume") or 0)
                sign = "+" if pct >= 0 else ""
                title_ar = f"حركة قوية لعملة {sym} على MEXC بنسبة {sign}{pct:.2f}% عند سعر {price:g} USDT"
                art = {
                    "id": f"smart-{sym}-{idx}",
                    "category": "smart" if idx % 2 == 0 else "square",
                    "tag": "ترند" if idx < 3 else "مميز",
                    "source": "MEXC & Binance",
                    "is_arabic": True,
                    "timeAr": "مباشر",
                    "timeEn": "Live",
                    "ts": time.time(),
                    "badgeAr": "الاختيارات الذكية" if idx % 2 == 0 else "ميدان",
                    "badgeEn": "SMART PICKS" if idx % 2 == 0 else "SQUARE",
                    "titleAr": title_ar,
                    "titleEn": f"{sym}/USDT moves {sign}{pct:.2f}% at {price:g} (24h Vol: ${vol:,.0f})",
                    "summaryAr": f"حجم التداول خلال 24 ساعة بلغ {vol:,.0f} دولار على زوج {sym}/USDT.",
                    "summaryEn": f"24h trading volume reached ${vol:,.0f} on {sym}/USDT.",
                    "pair": sym,
                    "target": f"/spot?symbol={sym}",
                    "url": "",
                }
                articles.append(art)

        # Top 3 highlights for the "أبرز الأحداث خلال 24 ساعة" card (Arabic prioritized)
        ar_articles = [a for a in articles if a.get("is_arabic")]
        hl_source = ar_articles if len(ar_articles) >= 3 else articles
        highlights_24h = []
        for idx, art in enumerate(hl_source[:3], start=1):
            highlights_24h.append({
                "rank": idx,
                "id": art["id"],
                "titleAr": art["titleAr"],
                "titleEn": art["titleEn"],
                "pair": art["pair"],
                "image": _logo_for(art["pair"]),
                "target": art["target"],
            })

        _STATE["listings"] = listings
        _STATE["articles"] = articles or list(FALLBACK_ARTICLES)
        _STATE["announcements"] = announcements or articles[:10]
        _STATE["events"] = events or list(FALLBACK_EVENTS)
        _STATE["tickers"] = (tickers_ar[:15] or tickers_all[:15]) or list(FALLBACK_TICKERS)
        _STATE["highlights_24h"] = highlights_24h[:3]
        _STATE["last_content_ts"] = time.time()
        _STATE["updated_at"] = _now_sa_str()

        if new_push_items and _WS_MANAGER is not None and _WS_MANAGER.active:
            try:
                await _WS_MANAGER.broadcast({
                    "type": "mexc_live_update",
                    "updated_at": _STATE["updated_at"],
                    "breaking": new_push_items[0],
                    "payload": build_home_feed_payload(),
                })
            except Exception:
                pass

        return _STATE


def _select_top_tickers() -> Tuple[Dict[str, dict], Dict[str, dict]]:
    spot = _STATE["spot_tickers"] or {}
    fut = _STATE["mexc_futures"] or {}

    selected_spot: Dict[str, dict] = {}
    for sym in PRIORITY_COINS:
        if sym in spot:
            selected_spot[sym] = spot[sym]
    for lst in _STATE["listings"]:
        sym = lst.get("symbol")
        if sym and sym in spot:
            selected_spot[sym] = spot[sym]
    if len(selected_spot) < 85:
        top_by_vol = sorted(
            spot.values(),
            key=lambda x: float(x.get("volume") or 0),
            reverse=True,
        )
        for item in top_by_vol:
            if len(selected_spot) >= 85:
                break
            selected_spot[item["symbol"]] = item

    selected_futures: Dict[str, dict] = {}
    for sym in PRIORITY_COINS:
        if sym in fut:
            selected_futures[sym] = fut[sym]
    if len(selected_futures) < 55:
        for item in sorted(fut.values(), key=lambda x: float(x.get("volume") or 0), reverse=True):
            if len(selected_futures) >= 55:
                break
            selected_futures[item["symbol"]] = item

    return selected_spot, selected_futures


def build_tickers_tick_payload() -> Dict[str, Any]:
    selected_spot, selected_futures = _select_top_tickers()
    return {
        "updated_at": _STATE["updated_at"] or _now_sa_str(),
        "hot_search": _STATE["hot_search"],
        "sentiment": _STATE["sentiment"],
        "listings": _STATE["listings"],
        "spot_tickers": selected_spot,
        "futures_tickers": selected_futures,
    }


def build_home_feed_payload() -> Dict[str, Any]:
    selected_spot, selected_futures = _select_top_tickers()
    return {
        "updated_at": _STATE["updated_at"] or _now_sa_str(),
        "hot_search": _STATE["hot_search"],
        "sentiment": _STATE["sentiment"],
        "tickers": _STATE["tickers"],
        "listings": _STATE["listings"],
        "events": _STATE["events"],
        "announcements": _STATE["announcements"],
        "highlights_24h": _STATE["highlights_24h"],
        "articles": _STATE["articles"],
        "spot_tickers": selected_spot,
        "futures_tickers": selected_futures,
    }


def get_cached_exchange_prices() -> Dict[str, dict]:
    return _STATE["spot_tickers"] or {}


# ==============================================================================
# BACKGROUND LOOPS
# ==============================================================================
async def _kline_loop():
    while True:
        try:
            await sync_sparkline_klines(force=True)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.debug(f"kline loop error: {exc}")
        await asyncio.sleep(KLINE_SYNC_INTERVAL)


async def _ticker_loop():
    while True:
        try:
            await sync_live_tickers(force=True)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning(f"mexc ticker loop error: {exc}")
        await asyncio.sleep(TICKER_SYNC_INTERVAL)


async def _content_loop():
    await asyncio.sleep(1.0)
    while True:
        try:
            await sync_live_content(force=True)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning(f"mexc content loop error: {exc}")
        await asyncio.sleep(CONTENT_SYNC_INTERVAL)


def start_mexc_live_sync(ws_manager: Any = None):
    global _TICKER_TASK, _CONTENT_TASK, _KLINE_TASK, _WS_MANAGER
    _WS_MANAGER = ws_manager
    if _KLINE_TASK is None or _KLINE_TASK.done():
        _KLINE_TASK = asyncio.create_task(_kline_loop())
    if _TICKER_TASK is None or _TICKER_TASK.done():
        _TICKER_TASK = asyncio.create_task(_ticker_loop())
    if _CONTENT_TASK is None or _CONTENT_TASK.done():
        _CONTENT_TASK = asyncio.create_task(_content_loop())


def stop_mexc_live_sync():
    global _TICKER_TASK, _CONTENT_TASK, _KLINE_TASK
    for task in (_KLINE_TASK, _TICKER_TASK, _CONTENT_TASK):
        if task and not task.done():
            task.cancel()
    _KLINE_TASK = None
    _TICKER_TASK = None
    _CONTENT_TASK = None


# ==============================================================================
# FASTAPI ROUTER
# ==============================================================================
def create_mexc_router() -> APIRouter:
    router = APIRouter(prefix="/mexc", tags=["MEXC Live Feed"])

    @router.get("/home-feed")
    async def get_mexc_home_feed():
        if not _STATE["kline_history"]:
            await sync_sparkline_klines(force=True)
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        if not _STATE["last_content_ts"]:
            await sync_live_content(force=True)
        return build_home_feed_payload()

    @router.get("/tickers")
    async def get_mexc_live_tickers():
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        return build_tickers_tick_payload()

    @router.get("/listings")
    async def get_mexc_listings():
        if not _STATE["last_content_ts"]:
            await sync_live_content(force=True)
        return {"updated_at": _STATE["updated_at"], "listings": _STATE["listings"]}

    @router.get("/announcements")
    async def get_mexc_announcements():
        if not _STATE["last_content_ts"]:
            await sync_live_content(force=True)
        return {"updated_at": _STATE["updated_at"], "announcements": _STATE["announcements"]}

    @router.get("/events")
    async def get_mexc_events():
        if not _STATE["last_content_ts"]:
            await sync_live_content(force=True)
        return {"updated_at": _STATE["updated_at"], "events": _STATE["events"]}

    return router


router = create_mexc_router()
