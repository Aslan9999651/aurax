import asyncio
import json
import logging
import re
import time
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from html import unescape
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

import httpx
from fastapi import APIRouter

logger = logging.getLogger("aurax.mexc_feed")

# ==============================================================================
# CONFIGURATION & CONSTANTS
# ==============================================================================
TICKER_SYNC_INTERVAL = 4.0       # Live MEXC + Binance ticker sync every 4s
CONTENT_SYNC_INTERVAL = 15.0     # News, announcements, events & new listings every 15s
EXCHANGE_INFO_TTL = 180.0        # Refresh MEXC exchangeInfo every 3 min

MEXC_REST_BASE = "https://api.mexc.com"
MEXC_FUTURES_BASE = "https://contract.mexc.com"
BINANCE_REST_BASES = [
    "https://data-api.binance.vision/api/v3",
    "https://api.binance.com/api/v3",
]

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/html, application/xhtml+xml, application/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "ar,en-US;q=0.9,en;q=0.8",
    "Referer": "https://www.mexc.com/",
}

PRIORITY_COINS = [
    "BTC", "ETH", "XAUT", "PAXG", "ZEC", "SOL", "KAS", "BNB", "XRP", "DOGE",
    "ADA", "TRX", "AVAX", "LINK", "DOT", "MATIC", "SHIB", "LTC", "UNI", "PEPE",
    "APT", "NEAR", "STRK", "INJ", "TRB", "USDC", "SUI", "TON", "ARB", "OP",
    "FET", "RENDER", "WLD", "TAO", "AAVE", "ATOM", "FIL", "HBAR", "ETC", "BCH",
]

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
}

FALLBACK_TICKERS = [
    {
        "id": "fb-tk-1",
        "textAr": "تحديث مباشر: ربط لحظي بأسعار وإدراجات وأخبار منصتي MEXC و Binance",
        "textEn": "Live Sync: Real-time MEXC & Binance prices, listings, and news",
        "target": "/markets",
    },
    {
        "id": "fb-tk-2",
        "textAr": "نشاط حاملي البيتكوين طويلي الأجل يسجل مستويات مرتفعة وسط متابعة لسيولة السوق",
        "textEn": "Long-term BTC holder activity hits elevated levels amid strong market liquidity",
        "target": "/futures?symbol=BTC",
    },
]

FALLBACK_LISTINGS = [
    {"id": "fb-lst-1", "symbol": "TRB", "pair": "TRB/USDT", "price": 0.0, "change24h": 0.0, "chg": "0.00%", "isUp": True, "target": "/spot?symbol=TRB"},
    {"id": "fb-lst-2", "symbol": "INJ", "pair": "INJ/USDT", "price": 0.0, "change24h": 0.54, "chg": "+0.54%", "isUp": True, "target": "/spot?symbol=INJ"},
    {"id": "fb-lst-3", "symbol": "KAS", "pair": "KAS/USDT", "price": 0.0, "change24h": 1.15, "chg": "+1.15%", "isUp": True, "target": "/spot?symbol=KAS"},
]

FALLBACK_EVENTS = [
    {
        "id": "fb-evt-1",
        "titleAr": "اكتشف المزيد من الأحداث وحملات صفر رسوم على التداول الفوري والعقود",
        "titleEn": "Discover more events & zero-fee Spot and Futures campaigns",
        "summaryAr": "تابع أحدث الفعاليات ومسابقات التداول وإدراجات Kickstarter و M-Day أولاً بأول.",
        "summaryEn": "Track the latest trading competitions, Kickstarter & M-Day events live.",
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
        "titleAr": "التقرير اليومي لحركة الأسواق والسيولة الفورية والعقود الآجلة",
        "titleEn": "Daily Market Liquidity & Spot/Futures Momentum Report",
        "summaryAr": "متابعة فورية لأبرز تحركات بيتكوين وإيثيريوم وأهم الإدراجات الجديدة.",
        "summaryEn": "Real-time overview of Bitcoin, Ethereum, and newly listed tokens.",
        "pair": "BTC",
        "target": "/futures?symbol=BTC",
        "url": "",
    },
]

# ==============================================================================
# IN-MEMORY LIVE STATE
# ==============================================================================
_STATE: Dict[str, Any] = {
    "spot_tickers": {},        # Merged MEXC + Binance Spot {SYM: {...}}
    "mexc_spot": {},           # Raw MEXC Spot {SYM: {...}}
    "mexc_futures": {},        # Raw MEXC Futures {SYM: {...}}
    "binance_spot": {},        # Raw Binance Spot {SYM: {...}}
    "price_history": {},       # {SYM: [last 18 prices]}
    "known_mexc_symbols": [],  # Ordered list of MEXC USDT symbols
    "exchange_info_ts": 0.0,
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
_WS_MANAGER: Any = None
_LOCK_TICKER = asyncio.Lock()
_LOCK_CONTENT = asyncio.Lock()


# ==============================================================================
# HELPERS
# ==============================================================================
def _strip_html(raw: str) -> str:
    clean = re.sub(r"<[^>]+>", " ", unescape(raw or ""))
    return re.sub(r"\s+", " ", clean).strip()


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
    if any(k in up for k in ("GOLD", "XAU", "الذهب")):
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
    m = re.search(r"\b([A-Z]{2,6})[/\-]USDT\b", up)
    if m:
        return m.group(1)
    return "BTC"


def _logo_for(sym: str) -> str:
    clean = str(sym or "").strip().upper()
    return KNOWN_COIN_LOGOS.get(clean, f"https://bin.bnbstatic.com/static/assets/logos/{clean}.png")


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
            for fmt in (
                "%a, %d %b %Y %H:%M:%S %z",
                "%a, %d %b %Y %H:%M:%S GMT",
                "%Y-%m-%dT%H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%SZ",
            ):
                try:
                    dt = datetime.strptime(pub_date[:31].strip(), fmt)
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
# 1. LIVE TICKERS SYNC (MEXC SPOT + MEXC FUTURES + BINANCE SPOT)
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
            raw_pct = float(item.get("priceChangePercent") or 0)
            # MEXC v3 /ticker/24hr returns decimal ratio (e.g. 0.025 = 2.5%) on some endpoints
            # or percentage on others; detect accurately using openPrice when available.
            open_p = float(item.get("openPrice") or 0)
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


async def _refresh_mexc_exchange_info(client: httpx.AsyncClient) -> List[str]:
    now = time.time()
    if _STATE["known_mexc_symbols"] and (now - _STATE["exchange_info_ts"]) < EXCHANGE_INFO_TTL:
        return _STATE["known_mexc_symbols"]
    try:
        r = await client.get(f"{MEXC_REST_BASE}/api/v3/exchangeInfo", timeout=8.0)
        if r.status_code == 200:
            data = r.json()
            symbols = [
                str(s.get("baseAsset") or "").upper()
                for s in (data.get("symbols") or [])
                if str(s.get("quoteAsset") or "").upper() == "USDT"
                and str(s.get("status") or "") in ("1", "ENABLED", "TRADING")
            ]
            if symbols:
                _STATE["known_mexc_symbols"] = symbols
                _STATE["exchange_info_ts"] = now
    except Exception as exc:
        logger.debug(f"MEXC exchangeInfo error: {exc}")
    return _STATE["known_mexc_symbols"]


async def sync_live_tickers(force: bool = False) -> Dict[str, Any]:
    now = time.time()
    if not force and _STATE["spot_tickers"] and (now - _STATE["last_ticker_ts"]) < (TICKER_SYNC_INTERVAL - 0.5):
        return _STATE["spot_tickers"]

    async with _LOCK_TICKER:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            mexc_spot, mexc_fut, binance_spot = await asyncio.gather(
                _fetch_mexc_spot_tickers(client),
                _fetch_mexc_futures_tickers(client),
                _fetch_binance_spot_tickers(client),
                return_exceptions=True,
            )

        if isinstance(mexc_spot, dict) and mexc_spot:
            _STATE["mexc_spot"] = mexc_spot
        if isinstance(mexc_fut, dict) and mexc_fut:
            _STATE["mexc_futures"] = mexc_fut
        if isinstance(binance_spot, dict) and binance_spot:
            _STATE["binance_spot"] = binance_spot

        # Merge: MEXC Spot base + Binance high-liquidity overlay (keeping MEXC-exclusive coins intact)
        merged: Dict[str, dict] = {}
        for sym, item in _STATE["mexc_spot"].items():
            merged[sym] = dict(item)
        for sym, item in _STATE["binance_spot"].items():
            if sym in merged:
                merged[sym] = {
                    **merged[sym],
                    "price": item["price"],
                    "change24h": item["change24h"],
                    "high": item["high"],
                    "low": item["low"],
                    "volume": max(float(merged[sym].get("volume") or 0), float(item.get("volume") or 0)),
                    "source": "binance+mexc",
                }
            else:
                merged[sym] = dict(item)

        # Update rolling mini-history for sparklines
        hist = _STATE["price_history"]
        for sym in set(PRIORITY_COINS) | set(list(merged.keys())[:120]):
            t = merged.get(sym)
            if not t:
                continue
            p = float(t.get("price") or 0)
            if p > 0:
                arr = hist.get(sym) or []
                if not arr:
                    op = float(t.get("open") or p)
                    arr = [op, (op + p) / 2.0, p] if op > 0 else [p]
                else:
                    arr = (arr + [p])[-18:]
                hist[sym] = arr
                t["history"] = arr

        # Compute live market sentiment from top basket
        basket = [merged[s] for s in ("BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "SUI") if s in merged]
        if basket:
            avg_chg = sum(float(c.get("change24h") or 0) for c in basket) / len(basket)
            bull_pct = max(8, min(96, round(52 + avg_chg * 6.0)))
            _STATE["sentiment"] = {
                "bullish_pct": bull_pct,
                "label_ar": "معنويات صاعدة" if bull_pct >= 50 else "معنويات هابطة",
                "label_en": "Bullish Sentiment" if bull_pct >= 50 else "Bearish Sentiment",
            }

        # Update hot search coins dynamically from top movers + staples
        top_vol = sorted(
            [v for v in merged.values() if float(v.get("volume") or 0) > 1_000_000],
            key=lambda x: abs(float(x.get("change24h") or 0)),
            reverse=True,
        )[:6]
        hot = ["ZEC", "STRK", "BTC", "ETH", "XAUT", "SOL"] + [x["symbol"] for x in top_vol]
        seen_hot: Set[str] = set()
        _STATE["hot_search"] = [h for h in hot if not (h in seen_hot or seen_hot.add(h))][:10]

        _STATE["spot_tickers"] = merged
        _STATE["last_ticker_ts"] = time.time()
        _STATE["updated_at"] = _now_sa_str()
        return merged


# ==============================================================================
# 2. LIVE CONTENT SYNC (MEXC ANNOUNCEMENTS, NEW LISTINGS, EVENTS, BINANCE & NEWS)
# ==============================================================================
async def _fetch_mexc_announcements(client: httpx.AsyncClient) -> List[dict]:
    results: List[dict] = []
    endpoints = [
        # MEXC Support / Announcements APIs (Arabic & English)
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=20&lang=ar-AE", "MEXC"),
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=20&lang=en-US", "MEXC"),
        ("https://www.mexc.com/support/api/v1/announcements?page=1&limit=20", "MEXC"),
        ("https://www.mexc.com/help/announce/api/v1/section/360000547811/articles?per_page=15", "MEXC Listings"),
        ("https://www.mexc.com/help/announce/api/v1/section/360000254192/articles?per_page=15", "MEXC Events"),
    ]

    async def _get_one(url: str, source: str):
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
                        "summary": summary or "إعلان رسمي صادر مباشرة من منصة MEXC.",
                        "source": source,
                        "timeAr": t_ar,
                        "timeEn": t_en,
                        "ts": ts_epoch or time.time(),
                        "url": str((item or {}).get("html_url") or (item or {}).get("url") or ""),
                    })
            return out
        except Exception:
            return []

    batches = await asyncio.gather(*[_get_one(u, s) for u, s in endpoints], return_exceptions=True)
    for b in batches:
        if isinstance(b, list):
            results.extend(b)
    return results


async def _fetch_binance_announcements(client: httpx.AsyncClient) -> List[dict]:
    urls = [
        "https://www.binance.com/bapi/composite/v1/public/cms/article/list/query?type=1&pageNo=1&pageSize=12",
        "https://www.binance.com/bapi/composite/v1/public/cms/article/catalog/list/query?catalogId=48&pageNo=1&pageSize=10",
    ]
    out: List[dict] = []
    for url in urls:
        try:
            r = await client.get(url, timeout=6.0)
            if r.status_code != 200:
                continue
            data = r.json()
            catalogs = (data.get("data") or {}).get("catalogs") or []
            articles_raw = (data.get("data") or {}).get("articles") or []
            for cat in catalogs:
                articles_raw.extend((cat or {}).get("articles") or [])
            for art in articles_raw[:12]:
                title = _strip_html(str((art or {}).get("title") or ""))
                if not title:
                    continue
                rel = float((art or {}).get("releaseDate") or 0)
                ts_epoch = rel / 1000.0 if rel > 1e12 else (rel or time.time())
                t_ar, t_en = _relative_time_labels(ts_epoch)
                code = str((art or {}).get("code") or "")
                out.append({
                    "title": title,
                    "summary": "إعلان وتحديث مباشر من منصة Binance.",
                    "source": "Binance",
                    "timeAr": t_ar,
                    "timeEn": t_en,
                    "ts": ts_epoch,
                    "url": f"https://www.binance.com/en/support/announcement/{code}" if code else "",
                })
            if out:
                break
        except Exception:
            continue
    return out


async def _fetch_live_crypto_news(client: httpx.AsyncClient) -> List[dict]:
    items: List[dict] = []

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
            for n in raw[:15]:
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
                    "timeAr": t_ar,
                    "timeEn": t_en,
                    "ts": ts_epoch,
                    "url": str((n or {}).get("url") or ""),
                })
            return res
        except Exception:
            return []

    async def _fetch_rss(url: str, source: str):
        try:
            r = await client.get(url, timeout=6.0)
            if r.status_code == 200 and r.text:
                return _parse_rss_or_atom(r.text, source, limit=10)
        except Exception:
            pass
        return []

    batches = await asyncio.gather(
        _fetch_rss("https://ar.cointelegraph.com/rss", "Cointelegraph عربي"),
        _fetch_rss("https://blog.mexc.com/feed/", "MEXC Blog"),
        _fetch_rss("https://www.mexc.com/announcements/rss", "MEXC"),
        _fetch_cryptocompare(),
        return_exceptions=True,
    )
    for b in batches:
        if isinstance(b, list):
            items.extend(b)
    return items


def _build_live_listings(mexc_spot: Dict[str, dict], known_symbols: List[str]) -> List[dict]:
    listings: List[dict] = []
    # 1. Take newest listed symbols from MEXC exchangeInfo (usually appended at end of symbol list)
    newest_candidates: List[dict] = []
    if known_symbols:
        for sym in reversed(known_symbols[-40:]):
            t = mexc_spot.get(sym)
            if t and float(t.get("price") or 0) > 0:
                newest_candidates.append(t)
            if len(newest_candidates) >= 9:
                break

    # 2. Supplement with top active MEXC movers if needed
    if len(newest_candidates) < 9:
        seen = {x["symbol"] for x in newest_candidates}
        movers = sorted(
            [v for v in mexc_spot.values() if v["symbol"] not in seen and float(v.get("volume") or 0) > 50_000],
            key=lambda x: float(x.get("change24h") or 0),
            reverse=True,
        )
        newest_candidates.extend(movers[: 9 - len(newest_candidates)])

    for idx, item in enumerate(newest_candidates[:9]):
        sym = item["symbol"]
        pct = float(item.get("change24h") or 0)
        listings.append({
            "id": f"mexc-lst-{sym}-{idx}",
            "symbol": sym,
            "pair": f"{sym}/USDT",
            "price": float(item.get("price") or 0),
            "change24h": round(pct, 2),
            "chg": f"+{pct:.2f}%" if pct > 0 else f"{pct:.2f}%",
            "isUp": pct >= 0,
            "image": item.get("image") or _logo_for(sym),
            "target": f"/spot?symbol={sym}",
        })
    return listings or list(FALLBACK_LISTINGS)


async def sync_live_content(force: bool = False) -> Dict[str, Any]:
    now = time.time()
    if not force and _STATE["articles"] and (now - _STATE["last_content_ts"]) < (CONTENT_SYNC_INTERVAL - 1.0):
        return _STATE

    async with _LOCK_CONTENT:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            mexc_ann, binance_ann, news_items, known_syms = await asyncio.gather(
                _fetch_mexc_announcements(client),
                _fetch_binance_announcements(client),
                _fetch_live_crypto_news(client),
                _refresh_mexc_exchange_info(client),
                return_exceptions=True,
            )

        mexc_ann_list = mexc_ann if isinstance(mexc_ann, list) else []
        binance_ann_list = binance_ann if isinstance(binance_ann, list) else []
        news_list = news_items if isinstance(news_items, list) else []
        syms_list = known_syms if isinstance(known_syms, list) else _STATE["known_mexc_symbols"]

        # Build live listings from MEXC Spot + exchangeInfo
        listings = _build_live_listings(_STATE["mexc_spot"] or _STATE["spot_tickers"], syms_list)

        articles: List[dict] = []
        announcements: List[dict] = []
        events: List[dict] = []
        tickers: List[dict] = []
        seen_titles: Set[str] = set()
        new_push_items: List[str] = []

        def _classify_and_add(raw_item: dict, default_cat: str, idx: int):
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
                badge_ar, badge_en = ("إدراج جديد", "LISTING") if is_listing else ("إعلان", "NOTICE")
            else:
                cat = default_cat
                badge_ar, badge_en = ("أخبار AI", "AI NEWS") if cat == "news" else ("ميدان", "SQUARE")

            pair = _detect_coin_pair(title + " " + str(raw_item.get("summary") or ""))
            tag = "الأحدث" if idx < 5 else ("ترند" if idx < 10 else "مميز")
            art_obj = {
                "id": f"feed-{uuid.uuid4().hex[:8]}",
                "category": cat,
                "tag": tag,
                "source": raw_item.get("source") or "MEXC",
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

            tickers.append({
                "id": f"tk-{art_obj['id']}",
                "textAr": title,
                "textEn": title,
                "target": art_obj["target"],
            })

            if key not in _STATE["seen_alert_keys"]:
                _STATE["seen_alert_keys"].add(key)
                if len(_STATE["seen_alert_keys"]) > 500:
                    _STATE["seen_alert_keys"] = set(list(_STATE["seen_alert_keys"])[-300:])
                new_push_items.append(title)

        # Interleave Arabic news, MEXC official announcements, Binance announcements, and global news
        combined_raw: List[Tuple[dict, str]] = []
        for x in news_list:
            combined_raw.append((x, "news"))
        for x in mexc_ann_list:
            combined_raw.append((x, "announcements"))
        for x in binance_ann_list:
            combined_raw.append((x, "announcements"))

        # Sort newest first
        combined_raw.sort(key=lambda pair: float((pair[0] or {}).get("ts") or 0), reverse=True)
        for idx, (item, cat) in enumerate(combined_raw[:45]):
            _classify_and_add(item, cat, idx)

        # Also add live market movers as smart picks / square items so all tabs are always rich & live
        spot_map = _STATE["spot_tickers"] or _STATE["mexc_spot"]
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
                title = (
                    f"{sym} يسجل حركة {sign}{pct:.2f}% عند سعر {price:g} USDT "
                    f"بحجم تداول {vol:,.0f} دولار"
                )
                art = {
                    "id": f"smart-{sym}-{idx}",
                    "category": "smart" if idx % 2 == 0 else "square",
                    "tag": "ترند" if idx < 3 else "مميز",
                    "source": "MEXC & Binance Live",
                    "timeAr": "مباشر",
                    "timeEn": "Live",
                    "ts": time.time(),
                    "badgeAr": "الاختيارات الذكية" if idx % 2 == 0 else "ميدان",
                    "badgeEn": "SMART PICKS" if idx % 2 == 0 else "SQUARE",
                    "titleAr": title,
                    "titleEn": f"{sym}/USDT moves {sign}{pct:.2f}% at {price:g} (24h Vol: ${vol:,.0f})",
                    "summaryAr": f"رصد لحظي للسيولة والزخم على زوج {sym}/USDT عبر MEXC و Binance.",
                    "summaryEn": f"Live liquidity and momentum signal on {sym}/USDT across MEXC & Binance.",
                    "pair": sym,
                    "target": f"/spot?symbol={sym}",
                    "url": "",
                }
                articles.append(art)

        # Top 3 highlights for the "أبرز الأحداث خلال 24 ساعة" card
        highlights_24h = []
        for idx, art in enumerate(articles[:3], start=1):
            highlights_24h.append({
                "rank": idx,
                "id": art["id"],
                "titleAr": art["titleAr"],
                "titleEn": art["titleEn"],
                "pair": art["pair"],
                "image": _logo_for(art["pair"]),
                "target": art["target"],
            })
        if len(highlights_24h) < 3:
            highlights_24h.append({
                "rank": len(highlights_24h) + 1,
                "id": "hl-mexc-daily",
                "titleAr": "التقرير اليومي من MEXC & Binance",
                "titleEn": "Daily Market Report from MEXC & Binance",
                "pair": "BTC",
                "image": _logo_for("BTC"),
                "target": "/markets",
            })

        _STATE["listings"] = listings
        _STATE["articles"] = articles or list(FALLBACK_ARTICLES)
        _STATE["announcements"] = announcements or articles[:8]
        _STATE["events"] = events or list(FALLBACK_EVENTS)
        _STATE["tickers"] = tickers[:20] or list(FALLBACK_TICKERS)
        _STATE["highlights_24h"] = highlights_24h[:3]
        _STATE["last_content_ts"] = time.time()
        _STATE["updated_at"] = _now_sa_str()

        # Instant WebSocket broadcast when fresh MEXC/market news or listings arrive
        if new_push_items and _WS_MANAGER is not None:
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


def build_home_feed_payload() -> Dict[str, Any]:
    spot = _STATE["spot_tickers"] or {}
    fut = _STATE["mexc_futures"] or {}

    # Send priority + top 80 spot & futures coins so payload stays super fast (<40KB)
    selected_spot: Dict[str, dict] = {}
    for sym in PRIORITY_COINS:
        if sym in spot:
            selected_spot[sym] = spot[sym]
    for lst in _STATE["listings"]:
        sym = lst.get("symbol")
        if sym and sym in spot:
            selected_spot[sym] = spot[sym]
    if len(selected_spot) < 80:
        top_by_vol = sorted(
            spot.values(),
            key=lambda x: float(x.get("volume") or 0),
            reverse=True,
        )
        for item in top_by_vol:
            if len(selected_spot) >= 80:
                break
            selected_spot[item["symbol"]] = item

    selected_futures: Dict[str, dict] = {}
    for sym in PRIORITY_COINS:
        if sym in fut:
            selected_futures[sym] = fut[sym]
    if len(selected_futures) < 50:
        for item in sorted(fut.values(), key=lambda x: float(x.get("volume") or 0), reverse=True):
            if len(selected_futures) >= 50:
                break
            selected_futures[item["symbol"]] = item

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
    """Used by server.py to enrich /api/crypto/markets with merged MEXC + Binance live prices."""
    return _STATE["spot_tickers"] or {}


# ==============================================================================
# BACKGROUND LOOPS
# ==============================================================================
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
    # Give ticker loop 1 second head start so listings have live prices immediately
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
    global _TICKER_TASK, _CONTENT_TASK, _WS_MANAGER
    _WS_MANAGER = ws_manager
    if _TICKER_TASK is None or _TICKER_TASK.done():
        _TICKER_TASK = asyncio.create_task(_ticker_loop())
    if _CONTENT_TASK is None or _CONTENT_TASK.done():
        _CONTENT_TASK = asyncio.create_task(_content_loop())


def stop_mexc_live_sync():
    global _TICKER_TASK, _CONTENT_TASK
    for task in (_TICKER_TASK, _CONTENT_TASK):
        if task and not task.done():
            task.cancel()
    _TICKER_TASK = None
    _CONTENT_TASK = None


# ==============================================================================
# FASTAPI ROUTER
# ==============================================================================
def create_mexc_router() -> APIRouter:
    router = APIRouter(prefix="/mexc", tags=["MEXC Live Feed"])

    @router.get("/home-feed")
    async def get_mexc_home_feed():
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        if not _STATE["last_content_ts"]:
            await sync_live_content(force=True)
        return build_home_feed_payload()

    @router.get("/tickers")
    async def get_mexc_live_tickers():
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        payload = build_home_feed_payload()
        return {
            "updated_at": payload["updated_at"],
            "sentiment": payload["sentiment"],
            "hot_search": payload["hot_search"],
            "listings": payload["listings"],
            "spot_tickers": payload["spot_tickers"],
            "futures_tickers": payload["futures_tickers"],
        }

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


# Backwards compatibility if imported directly as `router`
router = create_mexc_router()
