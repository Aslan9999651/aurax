import asyncio
import json
import logging
import math
import random
import re
import time
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from html import unescape
from typing import Any, Dict, List, Optional, Set, Tuple

import httpx
from fastapi import APIRouter
from fastapi.responses import Response

logger = logging.getLogger("aurax.mexc_feed")

# ==============================================================================
# CONFIGURATION & CONSTANTS
# ==============================================================================
TICKER_SYNC_INTERVAL = 2.0       # Ultra-fast MEXC + Binance ticker sync every 2.0s
CONTENT_SYNC_INTERVAL = 15.0     # MEXC announcements, events, new listings & Arabic news every 15s
KLINE_SYNC_INTERVAL = 90.0       # Refresh real 24h hourly sparkline curves every 90s
MEXC_WEB_SYMBOLS_TTL = 45.0      # Refresh MEXC web symbolsV2 (real listing openTime & icons) every 45s
MEXC_FUTURES_DETAIL_TTL = 60.0   # Refresh MEXC futures contract detail (icons, maxLeverage, openTime) every 60s
_ICON_CACHE_TTL = 86400.0        # Cache proxied coin logos in memory for 24 hours
_ICON_BYTES_CACHE: Dict[str, Tuple[float, bytes, str]] = {}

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
# IN-MEMORY LIVE STATE + SUPER-ADMIN MARKET CONTROL OVERRIDES
# ==============================================================================
_STATE: Dict[str, Any] = {
    "spot_tickers": {},          # Effective merged MEXC + Binance Spot (with admin overrides applied)
    "raw_spot_tickers": {},      # Pure unmodified real global prices {SYM: {...}}
    "mexc_spot": {},             # Raw MEXC Spot {SYM: {...}}
    "mexc_futures": {},          # Effective MEXC Futures {SYM: {...}}
    "raw_mexc_futures": {},      # Pure unmodified real MEXC Futures {SYM: {...}}
    "binance_spot": {},          # Raw Binance Spot {SYM: {...}}
    "mexc_web_meta": {},         # {SYM: {openTime, icon, fullName, hot, zone}} from MEXC web symbolsV2
    "mexc_web_meta_ts": 0.0,
    "mexc_futures_meta": {},     # {SYM: {openTime, icon, fullName, maxLeverage}} from MEXC contract/detail
    "mexc_futures_meta_ts": 0.0,
    "known_spot_set": set(),     # Tracks brand-new spot pairs the instant MEXC lists them!
    "known_futures_set": set(),  # Tracks brand-new futures pairs the instant MEXC lists them!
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

# Super-Admin Market Control Registry: {SYM: override_dict}
# Only symbols present here are affected on our platform; all other symbols stay 100% live global!
_OVERRIDES: Dict[str, Dict[str, Any]] = {}
_TRAIL_RETENTION_MS = 24 * 3600 * 1000  # Keep 24h of pump/dump trail keyframes so charts keep candle wicks/bodies

_TICKER_TASK: Optional[asyncio.Task] = None
_CONTENT_TASK: Optional[asyncio.Task] = None
_KLINE_TASK: Optional[asyncio.Task] = None
_PULSE_TASK: Optional[asyncio.Task] = None
_WS_MANAGER: Any = None
_LOCK_TICKER = asyncio.Lock()
_LOCK_CONTENT = asyncio.Lock()


# ==============================================================================
# SUPER-ADMIN CANDLE / PUMP / DUMP / LIQUIDITY OVERRIDE ENGINE
# ==============================================================================
def _clean_sym(sym: str) -> str:
    return str(sym or "").strip().upper().replace("/USDT", "").replace("_USDT", "").replace("USDT", "")


def _prune_trail(trail: List[dict], now_ms: int) -> List[dict]:
    if not isinstance(trail, list):
        return []
    cutoff = now_ms - _TRAIL_RETENTION_MS
    cleaned = [p for p in trail if isinstance(p, dict) and int(p.get("ts") or 0) >= cutoff]
    if len(cleaned) > 2400:
        cleaned = cleaned[-2400:]
    return cleaned


def _append_trail_point(rec: Dict[str, Any], mult: float, now_ms: Optional[int] = None):
    ts_ms = int(now_ms or time.time() * 1000)
    trail = rec.get("trail")
    if not isinstance(trail, list):
        trail = []
        rec["trail"] = trail
    m_val = round(max(0.01, float(mult)), 6)
    if trail:
        last = trail[-1]
        if ts_ms - int(last.get("ts") or 0) < 380 and abs(float(last.get("mult") or 1.0) - m_val) < 1e-5:
            return
    trail.append({"ts": ts_ms, "mult": m_val})
    if len(trail) > 2500:
        rec["trail"] = _prune_trail(trail, ts_ms)


def _generate_organic_wave_path(
    start_mult: float,
    target_mult: float,
    seed: int,
    steps: int = 180,
    is_returning: bool = False,
) -> List[Tuple[float, float]]:
    """Build a realistic multi-wave buyer/seller price curve with impulse pushes,
    profit-taking pullbacks (or dip-buyer bounces on dumps), and micro order-flow jitter."""
    rng = random.Random(int(seed))
    delta = target_mult - start_mult
    if abs(delta) < 1e-6:
        return [(0.0, round(start_mult, 6)), (1.0, round(target_mult, 6))]

    num_waves = rng.randint(4, 6)
    pivots: List[Tuple[float, float]] = [(0.0, 0.0)]
    cur_t = 0.0
    cur_y = 0.0

    for w in range(num_waves):
        is_last = w == (num_waves - 1)
        rem_t = 1.0 - cur_t
        leg_t = rem_t if is_last else rem_t * rng.uniform(0.20, 0.34)
        push_t = cur_t + leg_t * (0.72 if not is_last else 0.80)

        if is_last:
            peak_y = 1.0 if is_returning else rng.uniform(1.015, 1.055)
        else:
            target_y = ((w + 1) / num_waves) * rng.uniform(0.86, 1.14)
            peak_y = min(0.96, max(cur_y + 0.14, target_y))
        pivots.append((min(0.985, push_t), peak_y))

        if not is_last:
            # Realistic 20%-42% profit-taking pullback during pumps / dip-buyer bounce during dumps
            retrace = (peak_y - cur_y) * rng.uniform(0.20, 0.42)
            cur_t = min(0.94, cur_t + leg_t)
            cur_y = max(0.02, peak_y - retrace)
            pivots.append((cur_t, cur_y))
        else:
            pivots.append((1.0, 1.0))

    pts: List[Tuple[float, float]] = []
    ou_noise = 0.0
    amp = min(0.04, max(0.0045, abs(delta) * 0.055))

    for i in range(steps + 1):
        p = i / steps
        y_base = 1.0
        for j in range(len(pivots) - 1):
            t0, y0 = pivots[j]
            t1, y1 = pivots[j + 1]
            if t0 <= p <= t1:
                u = (p - t0) / max(1e-6, t1 - t0)
                u_s = 0.55 * u + 0.45 * (u * u * (3.0 - 2.0 * u))
                y_base = y0 + (y1 - y0) * u_s
                break
        ou_noise = ou_noise * 0.72 + rng.gauss(0.0, amp * 0.48)
        edge_damp = math.sin(math.pi * p) ** 0.5
        mult_val = start_mult + delta * y_base + (ou_noise * edge_damp)
        if i == 0:
            mult_val = start_mult
        elif i == steps:
            mult_val = target_mult
        pts.append((round(p, 5), round(max(0.01, mult_val), 6)))
    return pts


def _sample_wave_path(wave_pts: List[Tuple[float, float]], progress: float) -> float:
    if not wave_pts:
        return 1.0
    if progress <= 0.0:
        return float(wave_pts[0][1])
    if progress >= 1.0:
        return float(wave_pts[-1][1])
    lo, hi = 0, len(wave_pts) - 1
    while lo < hi - 1:
        mid = (lo + hi) // 2
        if wave_pts[mid][0] <= progress:
            lo = mid
        else:
            hi = mid
    p0, v0 = wave_pts[lo]
    p1, v1 = wave_pts[hi]
    frac = (progress - p0) / max(1e-6, p1 - p0)
    return v0 + (v1 - v0) * frac


def _organic_micro_tug(seed: int, now_ts: float, scale: float) -> float:
    """Continuous deterministic multi-harmonic buyer/seller order-flow jitter so every tick
    oscillates realistically up and down like active bids vs asks on an exchange."""
    s = float(seed % 9973)
    w1 = math.sin(now_ts * 1.15 + s * 0.31)
    w2 = math.sin(now_ts * 2.73 + s * 0.77) * 0.55
    w3 = math.cos(now_ts * 0.37 + s * 0.13) * 0.75
    w4 = math.sin(now_ts * 5.40 + s * 1.19) * 0.25
    # Occasional quick liquidity wick spike
    spike_env = max(0.0, math.sin(now_ts * 0.23 + s * 0.53) - 0.72) * 3.5
    spike = spike_env * math.sin(now_ts * 3.9 + s)
    raw = (w1 + w2 + w3 + w4 + spike) / 2.55
    return raw * scale


def _eval_mult_at_time(rec: Dict[str, Any], ts: float) -> Tuple[float, float]:
    """Return (effective_mult, progress) at timestamp `ts` with organic waves + live buyer/seller tug."""
    mode = str(rec.get("mode") or "normal")
    start_mult = max(0.01, float(rec.get("start_mult") or 1.0))
    target_mult = max(0.01, float(rec.get("target_mult") or 1.0))
    started_at = float(rec.get("started_at") or ts)
    duration_sec = max(0.0, float(rec.get("duration_sec") or 0.0))
    auto_clear = bool(rec.get("auto_clear_on_finish"))
    seed = int(rec.get("wave_seed") or 1001)

    if mode == "normal":
        return 1.0, 1.0

    # Ensure organic wave path exists for any non-instant move
    wave_pts = rec.get("_wave_pts")
    if duration_sec > 0.05 and (not isinstance(wave_pts, list) or len(wave_pts) < 4):
        wave_pts = _generate_organic_wave_path(
            start_mult,
            target_mult,
            seed=seed,
            steps=180,
            is_returning=(mode == "returning" or auto_clear),
        )
        rec["_wave_pts"] = wave_pts

    if duration_sec <= 0.05:
        progress = 1.0
        base_mult = target_mult
    else:
        raw_p = min(1.0, max(0.0, (ts - started_at) / duration_sec))
        progress = raw_p
        base_mult = _sample_wave_path(wave_pts, raw_p)

    # Add realistic ongoing buyer/seller tug-of-war oscillation
    if progress >= 1.0:
        if auto_clear and abs(target_mult - 1.0) < 1e-6:
            return 1.0, 1.0
        # Live post-pump / post-dump active trading range (±0.45% to ±1.15% organic oscillation)
        hold_amp = max(0.0035, min(0.012, abs(target_mult - 1.0) * 0.025 + 0.0035))
        osc = _organic_micro_tug(seed, ts, target_mult * hold_amp)
        return max(0.01, base_mult + osc), 1.0
    else:
        # Sub-second micro-flicker during the active wave
        move_amp = max(0.0018, min(0.0075, abs(target_mult - start_mult) * 0.018))
        edge_damp = math.sin(math.pi * progress) ** 0.45
        osc = _organic_micro_tug(seed + 17, ts, base_mult * move_amp * edge_damp)
        return max(0.01, base_mult + osc), progress


def get_override_state(symbol: str, now_ts: Optional[float] = None) -> Dict[str, Any]:
    """Compute real-time organic multi-wave multiplier, velocity, buyer pressure & liquidity state."""
    sym = _clean_sym(symbol)
    rec = _OVERRIDES.get(sym)
    if not rec:
        return {
            "symbol": sym,
            "active": False,
            "is_price_active": False,
            "is_liq_active": False,
            "mode": "normal",
            "mult": 1.0,
            "target_mult": 1.0,
            "progress": 1.0,
            "duration_sec": 0.0,
            "velocity": 0.0,
            "wave_phase": "normal",
            "buy_pressure": 0.5,
            "custom_liquidity_usd": None,
            "liquidity_mult": 1.0,
            "has_trail": False,
        }

    now = float(now_ts if now_ts is not None else time.time())
    mode = str(rec.get("mode") or "normal")
    start_mult = max(0.01, float(rec.get("start_mult") or 1.0))
    target_mult = max(0.01, float(rec.get("target_mult") or 1.0))
    started_at = float(rec.get("started_at") or now)
    duration_sec = max(0.0, float(rec.get("duration_sec") or 0.0))
    custom_liq = rec.get("custom_liquidity_usd")
    liq_mult = max(0.01, float(rec.get("liquidity_mult") or 1.0))
    auto_clear = bool(rec.get("auto_clear_on_finish"))

    cur_mult, progress = _eval_mult_at_time(rec, now)
    prev_mult, _ = _eval_mult_at_time(rec, max(started_at, now - 1.2))
    velocity = (cur_mult - prev_mult) / max(0.01, prev_mult)

    # If returning to 1.0 has finished, release price override cleanly back to normal global movement
    if progress >= 1.0 and auto_clear and abs(target_mult - 1.0) < 1e-6:
        cur_mult = 1.0
        velocity = 0.0
        rec["mode"] = "normal"
        rec["start_mult"] = 1.0
        rec["target_mult"] = 1.0
        rec["auto_clear_on_finish"] = False
        rec.pop("_wave_pts", None)
        _append_trail_point(rec, 1.0, int(now * 1000))
        mode = "normal"

    is_price_active = (mode != "normal") or (abs(cur_mult - 1.0) > 1e-5)
    is_liq_active = (custom_liq is not None and float(custom_liq) > 0) or (abs(liq_mult - 1.0) > 1e-5)
    active = is_price_active or is_liq_active

    # Determine realistic buyer/seller wave phase and live order-flow pressure
    if not is_price_active:
        wave_phase = "normal"
        buy_pressure = 0.5
    elif velocity > 0.00055:
        wave_phase = "buying_wave" if mode == "pump" else "buying_bounce"
        buy_pressure = min(0.84, 0.58 + min(0.26, velocity * 18.0))
    elif velocity < -0.00055:
        wave_phase = "selling_pullback" if mode == "pump" else "selling_wave"
        buy_pressure = max(0.18, 0.42 - min(0.24, abs(velocity) * 18.0))
    else:
        wave_phase = "consolidation"
        seed = int(rec.get("wave_seed") or 1001)
        buy_pressure = round(0.5 + 0.14 * math.sin(now * 1.4 + (seed % 97)), 3)

    return {
        "symbol": sym,
        "active": active,
        "is_price_active": is_price_active,
        "is_liq_active": is_liq_active,
        "mode": mode,
        "mult": round(max(0.01, cur_mult), 6),
        "start_mult": round(start_mult, 6),
        "target_mult": round(target_mult, 6),
        "progress": round(progress, 4),
        "duration_sec": duration_sec,
        "started_at": started_at,
        "velocity": round(velocity, 6),
        "wave_phase": wave_phase,
        "buy_pressure": round(float(buy_pressure), 3),
        "base_price_at_start": float(rec.get("base_price_at_start") or 0.0),
        "custom_liquidity_usd": float(custom_liq) if (custom_liq is not None and float(custom_liq) > 0) else None,
        "liquidity_mult": round(liq_mult, 4),
        "has_trail": bool(rec.get("trail")),
        "updated_at": rec.get("updated_at") or "",
        "updated_by": rec.get("updated_by") or "",
    }


def has_active_price_override(symbol: str) -> bool:
    st = get_override_state(symbol)
    return bool(st.get("is_price_active"))


def get_real_global_price(symbol: str) -> float:
    sym = _clean_sym(symbol)
    raw_spot = _STATE["raw_spot_tickers"].get(sym) or _STATE["mexc_spot"].get(sym) or _STATE["binance_spot"].get(sym)
    if raw_spot and float(raw_spot.get("price") or 0) > 0:
        return float(raw_spot["price"])
    raw_fut = _STATE["raw_mexc_futures"].get(sym)
    if raw_fut and float(raw_fut.get("price") or 0) > 0:
        return float(raw_fut["price"])
    return 0.0


def get_real_global_volume(symbol: str) -> float:
    sym = _clean_sym(symbol)
    raw_spot = _STATE["raw_spot_tickers"].get(sym) or _STATE["mexc_spot"].get(sym) or _STATE["binance_spot"].get(sym)
    if raw_spot and float(raw_spot.get("volume") or 0) > 0:
        return float(raw_spot["volume"])
    return 0.0


def apply_override_to_price(symbol: str, raw_price: float) -> float:
    p = float(raw_price or 0.0)
    if p <= 0:
        return 0.0
    st = get_override_state(symbol)
    if not st.get("is_price_active"):
        return p
    return round(p * float(st["mult"]), 8)


def apply_override_to_volume(symbol: str, raw_vol: float) -> float:
    v = float(raw_vol or 0.0)
    st = get_override_state(symbol)
    if st.get("custom_liquidity_usd") is not None:
        return float(st["custom_liquidity_usd"])
    if st.get("is_liq_active"):
        return round(v * float(st["liquidity_mult"]), 2)
    return v


def _apply_overrides_to_live_maps():
    """Rebuild _STATE['spot_tickers'] and _STATE['mexc_futures'] from raw maps + active overrides."""
    now_ts = time.time()
    now_ms = int(now_ts * 1000)

    # Record dense organic trail keyframes for any active price override
    for sym, rec in list(_OVERRIDES.items()):
        st = get_override_state(sym, now_ts)
        if st["is_price_active"]:
            _append_trail_point(rec, st["mult"], now_ms)

    eff_spot: Dict[str, dict] = {}
    for sym, raw in (_STATE["raw_spot_tickers"] or {}).items():
        st = get_override_state(sym, now_ts)
        if not st["active"]:
            eff_spot[sym] = raw
            continue
        mult = float(st["mult"])
        real_p = float(raw.get("price") or 0.0)
        eff_p = round(real_p * mult, 8) if real_p > 0 else 0.0
        real_h = float(raw.get("high") or real_p)
        real_l = float(raw.get("low") or real_p)
        real_vol = float(raw.get("volume") or 0.0)
        eff_vol = apply_override_to_volume(sym, real_vol)
        raw_chg = float(raw.get("change24h") or 0.0)
        eff_chg = round(raw_chg + (mult - 1.0) * 100.0, 2)
        eff_spot[sym] = {
            **raw,
            "price": eff_p,
            "high": max(real_h, eff_p),
            "low": min(real_l, eff_p) if real_l > 0 else eff_p,
            "volume": eff_vol,
            "change24h": eff_chg,
            "real_price": real_p,
            "real_volume": real_vol,
            "override_active": True,
            "override_mode": st["mode"],
            "override_mult": mult,
            "wave_phase": st.get("wave_phase", "normal"),
            "buy_pressure": st.get("buy_pressure", 0.5),
        }
    _STATE["spot_tickers"] = eff_spot

    eff_fut: Dict[str, dict] = {}
    for sym, raw in (_STATE["raw_mexc_futures"] or {}).items():
        st = get_override_state(sym, now_ts)
        if not st["active"]:
            eff_fut[sym] = raw
            continue
        mult = float(st["mult"])
        real_p = float(raw.get("price") or 0.0)
        eff_p = round(real_p * mult, 8) if real_p > 0 else 0.0
        real_vol = float(raw.get("volume") or 0.0)
        eff_vol = apply_override_to_volume(sym, real_vol)
        raw_chg = float(raw.get("change24h") or 0.0)
        eff_chg = round(raw_chg + (mult - 1.0) * 100.0, 2)
        eff_fut[sym] = {
            **raw,
            "price": eff_p,
            "high": max(float(raw.get("high") or eff_p), eff_p),
            "low": min(float(raw.get("low") or eff_p), eff_p) if float(raw.get("low") or 0) > 0 else eff_p,
            "volume": eff_vol,
            "change24h": eff_chg,
            "real_price": real_p,
            "override_active": True,
            "override_mode": st["mode"],
            "override_mult": mult,
            "wave_phase": st.get("wave_phase", "normal"),
            "buy_pressure": st.get("buy_pressure", 0.5),
        }
    _STATE["mexc_futures"] = eff_fut


def set_coin_override(
    symbol: str,
    mode: Optional[str] = None,
    pct: Optional[float] = None,
    target_price: Optional[float] = None,
    duration_sec: float = 0.0,
    custom_liquidity_usd: Optional[float] = None,
    liquidity_mult: Optional[float] = None,
    reset_liquidity: bool = False,
    updated_by: str = "admin",
) -> Dict[str, Any]:
    """Create or update a super-admin organic Pump / Dump / Liquidity override on `symbol`."""
    sym = _clean_sym(symbol)
    if not sym:
        raise ValueError("رمز العملة مطلوب")

    now_ts = time.time()
    now_ms = int(now_ts * 1000)
    real_price = get_real_global_price(sym)
    cur_state = get_override_state(sym, now_ts)
    cur_mult = float(cur_state["mult"])

    existing = _OVERRIDES.get(sym) or {
        "symbol": sym,
        "mode": "normal",
        "start_mult": 1.0,
        "target_mult": 1.0,
        "started_at": now_ts,
        "duration_sec": 0.0,
        "wave_seed": random.randint(1000, 999999),
        "base_price_at_start": real_price,
        "custom_liquidity_usd": None,
        "liquidity_mult": 1.0,
        "auto_clear_on_finish": False,
        "trail": [],
    }

    # Preserve baseline anchor in trail before applying new pump/dump
    _append_trail_point(existing, cur_mult, now_ms - 200)

    # Update liquidity settings if requested
    if reset_liquidity:
        existing["custom_liquidity_usd"] = None
        existing["liquidity_mult"] = 1.0
    else:
        if custom_liquidity_usd is not None:
            val = float(custom_liquidity_usd)
            existing["custom_liquidity_usd"] = val if val > 0 else None
            existing["liquidity_mult"] = 1.0
        elif liquidity_mult is not None:
            existing["liquidity_mult"] = max(0.01, min(10000.0, float(liquidity_mult)))
            existing["custom_liquidity_usd"] = None

    # Update price action if mode or pct or target_price was specified
    norm_mode = (mode or "").strip().lower()
    if norm_mode in ("pump", "dump", "target") or pct is not None or (target_price is not None and float(target_price) > 0):
        new_target_mult = cur_mult
        if target_price is not None and float(target_price) > 0 and real_price > 0:
            new_target_mult = float(target_price) / real_price
            norm_mode = "pump" if new_target_mult >= cur_mult else "dump"
        elif pct is not None:
            p_val = float(pct)
            if norm_mode == "dump":
                p_val = -abs(p_val)
            elif norm_mode == "pump":
                p_val = abs(p_val)
            new_target_mult = cur_mult * (1.0 + p_val / 100.0)

        new_target_mult = max(0.02, min(100.0, new_target_mult))
        eff_dur = max(0.0, min(3600.0, float(duration_sec or 0.0)))
        # If admin picked "instant" (0s), use a brisk 6s organic burst so it prints realistic wicks instead of a flat line!
        if eff_dur <= 0.05:
            eff_dur = 6.0

        wave_seed = random.randint(1000, 999999)
        existing["mode"] = "pump" if new_target_mult >= cur_mult else "dump"
        existing["start_mult"] = cur_mult
        existing["target_mult"] = round(new_target_mult, 6)
        existing["started_at"] = now_ts
        existing["duration_sec"] = eff_dur
        existing["wave_seed"] = wave_seed
        existing["_wave_pts"] = _generate_organic_wave_path(
            cur_mult,
            round(new_target_mult, 6),
            seed=wave_seed,
            steps=180,
            is_returning=False,
        )
        existing["base_price_at_start"] = real_price
        existing["auto_clear_on_finish"] = False

    existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    existing["updated_by"] = updated_by
    _OVERRIDES[sym] = existing

    _invalidate_symbol_chart_cache(sym)
    _apply_overrides_to_live_maps()
    return get_coin_override_snapshot(sym)


def return_coin_to_normal(symbol: str, duration_sec: float = 0.0, updated_by: str = "admin") -> Dict[str, Any]:
    """Return a controlled coin organically back to its original real global price (1.0x)
    with realistic dip-buyer bounces / seller waves, then release back to global market."""
    sym = _clean_sym(symbol)
    now_ts = time.time()
    now_ms = int(now_ts * 1000)
    cur_state = get_override_state(sym, now_ts)
    cur_mult = float(cur_state["mult"])

    existing = _OVERRIDES.get(sym)
    if not existing:
        return get_coin_override_snapshot(sym)

    _append_trail_point(existing, cur_mult, now_ms - 150)

    dur = max(0.0, min(3600.0, float(duration_sec or 0.0)))
    wave_seed = random.randint(1000, 999999)
    existing["start_mult"] = cur_mult
    existing["target_mult"] = 1.0
    existing["started_at"] = now_ts
    existing["duration_sec"] = dur
    existing["wave_seed"] = wave_seed
    existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    existing["updated_by"] = updated_by

    if dur <= 0.05:
        existing["mode"] = "normal"
        existing["start_mult"] = 1.0
        existing["auto_clear_on_finish"] = False
        existing.pop("_wave_pts", None)
        _append_trail_point(existing, 1.0, now_ms)
    else:
        existing["mode"] = "returning"
        existing["auto_clear_on_finish"] = True
        existing["_wave_pts"] = _generate_organic_wave_path(
            cur_mult,
            1.0,
            seed=wave_seed,
            steps=180,
            is_returning=True,
        )

    _invalidate_symbol_chart_cache(sym)
    _apply_overrides_to_live_maps()
    return get_coin_override_snapshot(sym)


def clear_coin_override(symbol: str, keep_trail: bool = True) -> Dict[str, Any]:
    """Completely reset both price override and custom liquidity for `symbol`."""
    sym = _clean_sym(symbol)
    now_ms = int(time.time() * 1000)
    existing = _OVERRIDES.get(sym)
    if existing:
        if keep_trail:
            cur_st = get_override_state(sym)
            _append_trail_point(existing, float(cur_st["mult"]), now_ms - 150)
            _append_trail_point(existing, 1.0, now_ms)
            existing["mode"] = "normal"
            existing["start_mult"] = 1.0
            existing["target_mult"] = 1.0
            existing["duration_sec"] = 0.0
            existing["custom_liquidity_usd"] = None
            existing["liquidity_mult"] = 1.0
            existing["auto_clear_on_finish"] = False
            existing.pop("_wave_pts", None)
            existing["updated_at"] = datetime.now(timezone.utc).isoformat()
        else:
            _OVERRIDES.pop(sym, None)
    _invalidate_symbol_chart_cache(sym)
    _apply_overrides_to_live_maps()
    return get_coin_override_snapshot(sym)


def export_override_record(symbol: str) -> Optional[Dict[str, Any]]:
    sym = _clean_sym(symbol)
    rec = _OVERRIDES.get(sym)
    if not rec:
        return None
    trail = rec.get("trail") or []
    return {
        "symbol": sym,
        "mode": rec.get("mode") or "normal",
        "start_mult": float(rec.get("start_mult") or 1.0),
        "target_mult": float(rec.get("target_mult") or 1.0),
        "started_at": float(rec.get("started_at") or time.time()),
        "duration_sec": float(rec.get("duration_sec") or 0.0),
        "wave_seed": int(rec.get("wave_seed") or 1001),
        "base_price_at_start": float(rec.get("base_price_at_start") or 0.0),
        "custom_liquidity_usd": rec.get("custom_liquidity_usd"),
        "liquidity_mult": float(rec.get("liquidity_mult") or 1.0),
        "auto_clear_on_finish": bool(rec.get("auto_clear_on_finish")),
        "trail": trail[-450:],
        "updated_at": rec.get("updated_at") or datetime.now(timezone.utc).isoformat(),
        "updated_by": rec.get("updated_by") or "",
    }


def load_overrides_from_records(records: List[dict]):
    now_ms = int(time.time() * 1000)
    for r in records or []:
        sym = _clean_sym(r.get("symbol") or "")
        if not sym:
            continue
        cfg = r.get("config") if isinstance(r.get("config"), dict) else r
        _OVERRIDES[sym] = {
            "symbol": sym,
            "mode": str(cfg.get("mode") or "normal"),
            "start_mult": float(cfg.get("start_mult") or 1.0),
            "target_mult": float(cfg.get("target_mult") or 1.0),
            "started_at": float(cfg.get("started_at") or time.time()),
            "duration_sec": float(cfg.get("duration_sec") or 0.0),
            "wave_seed": int(cfg.get("wave_seed") or 1001),
            "base_price_at_start": float(cfg.get("base_price_at_start") or 0.0),
            "custom_liquidity_usd": cfg.get("custom_liquidity_usd"),
            "liquidity_mult": float(cfg.get("liquidity_mult") or 1.0),
            "auto_clear_on_finish": bool(cfg.get("auto_clear_on_finish")),
            "trail": _prune_trail(cfg.get("trail") or [], now_ms),
            "updated_at": str(cfg.get("updated_at") or ""),
            "updated_by": str(cfg.get("updated_by") or ""),
        }
    _apply_overrides_to_live_maps()


def get_coin_override_snapshot(symbol: str) -> Dict[str, Any]:
    sym = _clean_sym(symbol)
    st = get_override_state(sym)
    real_p = get_real_global_price(sym)
    real_vol = get_real_global_volume(sym)
    eff_p = round(real_p * float(st["mult"]), 8) if real_p > 0 else 0.0
    eff_vol = apply_override_to_volume(sym, real_vol)
    return {
        **st,
        "real_price": real_p,
        "effective_price": eff_p,
        "delta_pct": round((float(st["mult"]) - 1.0) * 100.0, 2),
        "real_liquidity_usd": real_vol,
        "effective_liquidity_usd": eff_vol,
    }


def get_all_overrides_snapshot() -> Dict[str, Dict[str, Any]]:
    """Public snapshot of ONLY currently active controlled coins (empty dict if none active)."""
    out: Dict[str, Dict[str, Any]] = {}
    now_ts = time.time()
    for sym in list(_OVERRIDES.keys()):
        st = get_override_state(sym, now_ts)
        if not st["active"]:
            continue
        real_p = get_real_global_price(sym)
        real_vol = get_real_global_volume(sym)
        out[sym] = {
            "symbol": sym,
            "active": True,
            "mode": st["mode"],
            "mult": st["mult"],
            "target_mult": st["target_mult"],
            "progress": st["progress"],
            "velocity": st["velocity"],
            "wave_phase": st["wave_phase"],
            "buy_pressure": st["buy_pressure"],
            "delta_pct": round((float(st["mult"]) - 1.0) * 100.0, 2),
            "real_price": real_p,
            "effective_price": round(real_p * float(st["mult"]), 8) if real_p > 0 else 0.0,
            "custom_liquidity_usd": st["custom_liquidity_usd"],
            "liquidity_mult": st["liquidity_mult"],
            "effective_liquidity_usd": apply_override_to_volume(sym, real_vol),
            "updated_at": st["updated_at"],
        }
    return out


def _invalidate_symbol_chart_cache(sym: str):
    prefix_list = (f"kl:{sym}:", f"dp:{sym}:", f"tdata:{sym}:")
    for k in list(_CHART_CACHE.keys()):
        if any(k.startswith(p) for p in prefix_list):
            _CHART_CACHE.pop(k, None)


def _apply_override_trail_to_candles(sym: str, candles: List[dict]) -> List[dict]:
    """Overlay organic super-admin pump/dump/return candle trail, wicks & dynamic volume onto fetched klines."""
    rec = _OVERRIDES.get(sym)
    if not rec or not candles:
        return candles

    now_ts = time.time()
    now_ms = int(now_ts * 1000)
    st = get_override_state(sym, now_ts)
    trail = _prune_trail(rec.get("trail") or [], now_ms)
    if not st["active"] and not trail:
        return candles

    pts: List[Tuple[int, float]] = [(int(p["ts"]), float(p["mult"])) for p in trail if p.get("ts")]
    if st["is_price_active"]:
        pts.append((now_ms, float(st["mult"])))
    pts.sort(key=lambda x: x[0])

    # Compute liquidity scale factor for volume bars
    real_vol = get_real_global_volume(sym)
    vol_scale = 1.0
    if st.get("custom_liquidity_usd") is not None and real_vol > 0:
        vol_scale = max(0.05, float(st["custom_liquidity_usd"]) / real_vol)
    elif st.get("is_liq_active"):
        vol_scale = float(st["liquidity_mult"])

    def _mult_at(ts_ms: int) -> float:
        if not pts:
            return float(st["mult"]) if st["is_price_active"] else 1.0
        if ts_ms < pts[0][0]:
            return 1.0
        # Binary search for last keyframe <= ts_ms
        lo, hi = 0, len(pts) - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            if pts[mid][0] <= ts_ms:
                lo = mid + 1
            else:
                hi = mid - 1
        return pts[max(0, hi)][1]

    out: List[dict] = []
    last_idx = len(candles) - 1
    started_ms = int(float(rec.get("started_at") or now_ts) * 1000)
    dur_ms = int(float(rec.get("duration_sec") or 0.0) * 1000)
    move_end_ms = started_ms + dur_ms

    for idx, c in enumerate(candles):
        c_open_t = int(c["time"])
        c_close_t = int(c.get("closeTime") or (c_open_t + 60000))

        inside_mults = [m for (p_ts, m) in pts if c_open_t <= p_ts <= c_close_t]

        # If this candle overlaps the active wave window, sample extra sub-points for authentic wicks & pullbacks
        if st["is_price_active"] and dur_ms > 500 and c_close_t >= started_ms and c_open_t <= min(now_ms, move_end_ms):
            seg_start = max(c_open_t, started_ms)
            seg_end = min(c_close_t, now_ms)
            if seg_end > seg_start:
                for step_i in range(1, 10):
                    sample_ts = (seg_start + (seg_end - seg_start) * (step_i / 10.0)) / 1000.0
                    sm, _ = _eval_mult_at_time(rec, sample_ts)
                    inside_mults.append(sm)

        m_open = _mult_at(c_open_t)
        m_close = float(st["mult"]) if (idx == last_idx and st["is_price_active"]) else _mult_at(c_close_t)
        all_m = [m_open, m_close] + inside_mults
        m_max = max(all_m)
        m_min = min(all_m)

        if (
            abs(m_open - 1.0) < 1e-5
            and abs(m_close - 1.0) < 1e-5
            and abs(m_max - 1.0) < 1e-5
            and abs(m_min - 1.0) < 1e-5
            and abs(vol_scale - 1.0) < 1e-5
        ):
            out.append(c)
            continue

        new_o = round(float(c["open"]) * m_open, 8)
        new_c = round(float(c["close"]) * m_close, 8)
        # Authentic buyer/seller upper & lower rejection wicks proportional to intra-candle swing
        swing_ratio = abs(m_max - m_min) / max(0.01, m_open)
        wick_boost_up = 1.0 + min(0.009, swing_ratio * 0.14)
        wick_boost_dn = 1.0 - min(0.008, swing_ratio * 0.12)
        new_h = round(max(float(c["high"]) * m_max, max(new_o, new_c) * wick_boost_up), 8)
        new_l = round(min(float(c["low"]) * m_min, min(new_o, new_c) * wick_boost_dn), 8)

        # Realistic volume surge on breakout / high-activity wave candles
        activity_vol_boost = 1.0 + min(6.5, swing_ratio * 14.0)
        eff_v_scale = vol_scale * activity_vol_boost
        new_v = round(float(c.get("volume") or 0.0) * eff_v_scale, 4)
        new_qv = round(float(c.get("quoteVolume") or (new_v * new_c)) * eff_v_scale, 4)

        out.append({
            **c,
            "open": new_o,
            "high": new_h,
            "low": new_l,
            "close": new_c,
            "volume": new_v,
            "quoteVolume": new_qv,
        })
    return out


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
    meta = (_STATE.get("mexc_web_meta") or {}).get(clean)
    if meta and meta.get("icon"):
        return meta["icon"]
    fmeta = (_STATE.get("mexc_futures_meta") or {}).get(clean)
    if fmeta and fmeta.get("icon"):
        return fmeta["icon"]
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
    return f"https://public.mocortech.com/{ic}"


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
            entries = []
            if isinstance(data, dict):
                sym_node = data.get("symbols")
                if isinstance(sym_node, dict):
                    for v in sym_node.values():
                        if isinstance(v, list):
                            entries.extend(v)
                        elif isinstance(v, dict):
                            entries.append(v)
                elif isinstance(sym_node, list):
                    entries.extend(sym_node)
                elif isinstance(data.get("USDT"), list):
                    entries.extend(data["USDT"])
                else:
                    for v in data.values():
                        if isinstance(v, list):
                            entries.extend(v)
                        elif isinstance(v, dict):
                            entries.append(v)
            elif isinstance(data, list):
                entries.extend(data)
            if not entries:
                continue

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
                ot = int(item.get("ot") or item.get("openTime") or item.get("et") or item.get("ct") or item.get("createTime") or 0)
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


async def _refresh_mexc_futures_detail(client: httpx.AsyncClient) -> Dict[str, dict]:
    now = time.time()
    if _STATE.get("mexc_futures_meta") and (now - float(_STATE.get("mexc_futures_meta_ts") or 0)) < MEXC_FUTURES_DETAIL_TTL:
        return _STATE["mexc_futures_meta"]
    try:
        r = await client.get(f"{MEXC_FUTURES_BASE}/api/v1/contract/detail", timeout=7.0)
        if r.status_code == 200:
            payload = r.json()
            raw = payload.get("data") if isinstance(payload, dict) else []
            if isinstance(raw, list) and raw:
                meta: Dict[str, dict] = {}
                for item in raw:
                    if not isinstance(item, dict):
                        continue
                    if str(item.get("quoteCoin") or "").upper() != "USDT":
                        continue
                    sym = str(item.get("baseCoin") or "").upper()
                    if not sym:
                        continue
                    icon_url = _format_mexc_icon(item.get("icon") or "")
                    meta[sym] = {
                        "symbol": sym,
                        "fullName": str(item.get("baseCoinName") or item.get("displayNameEn") or sym),
                        "icon": icon_url,
                        "maxLeverage": int(item.get("maxLeverage") or 100),
                        "openTime": int(item.get("createTime") or 0),
                    }
                if meta:
                    _STATE["mexc_futures_meta"] = meta
                    _STATE["mexc_futures_meta_ts"] = now
                    return meta
    except Exception as exc:
        logger.debug(f"MEXC futures detail fetch error: {exc}")
    return _STATE.get("mexc_futures_meta") or {}


# ==============================================================================
# 2. REAL 24H HOURLY KLINES FOR CRISP MEXC-STYLE SPARKLINES
# ==============================================================================
async def sync_sparkline_klines(force: bool = False):
    now = time.time()
    if not force and _STATE["kline_history"] and (now - _STATE["kline_ts"]) < KLINE_SYNC_INTERVAL:
        return

    async def _fetch_one(client: httpx.AsyncClient, sym: str):
        pair = f"{sym}USDT"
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
# 3. LIVE TICKERS SYNC (MEXC SPOT + MEXC FUTURES + BINANCE SPOT + OVERRIDES)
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
            mexc_spot, mexc_fut, binance_spot, _, _ = await asyncio.gather(
                _fetch_mexc_spot_tickers(client),
                _fetch_mexc_futures_tickers(client),
                _fetch_binance_spot_tickers(client),
                _refresh_mexc_web_symbols(client),
                _refresh_mexc_futures_detail(client),
                return_exceptions=True,
            )

            newly_listed_right_now: List[str] = []
            refresh_meta_needed = False
            if isinstance(mexc_spot, dict) and mexc_spot:
                prev_known: Set[str] = _STATE["known_spot_set"]
                cur_set = set(mexc_spot.keys())
                if prev_known:
                    diff = [s for s in (cur_set - prev_known) if float(mexc_spot[s].get("price") or 0) > 0]
                    if diff:
                        newly_listed_right_now.extend(diff[:10])
                        _STATE["live_new_detected"] = list(dict.fromkeys(diff + _STATE["live_new_detected"]))[:40]
                        refresh_meta_needed = True
                _STATE["known_spot_set"] = cur_set
                _STATE["mexc_spot"] = mexc_spot

            if isinstance(mexc_fut, dict) and mexc_fut:
                prev_fut: Set[str] = _STATE.get("known_futures_set") or set()
                cur_fut_set = set(mexc_fut.keys())
                if prev_fut:
                    fdiff = [s for s in (cur_fut_set - prev_fut) if float(mexc_fut[s].get("price") or 0) > 0]
                    if fdiff:
                        newly_listed_right_now.extend([s for s in fdiff if s not in newly_listed_right_now][:10])
                        _STATE["live_new_detected"] = list(dict.fromkeys(fdiff + _STATE["live_new_detected"]))[:40]
                        refresh_meta_needed = True
                _STATE["known_futures_set"] = cur_fut_set
                _STATE["raw_mexc_futures"] = mexc_fut

            if refresh_meta_needed:
                _STATE["mexc_web_meta_ts"] = 0.0
                _STATE["mexc_futures_meta_ts"] = 0.0
                await asyncio.gather(
                    _refresh_mexc_web_symbols(client),
                    _refresh_mexc_futures_detail(client),
                    return_exceptions=True,
                )
        if isinstance(binance_spot, dict) and binance_spot:
            _STATE["binance_spot"] = binance_spot

        # Merge raw MEXC + Binance global prices first (100% live global baseline)
        merged_raw: Dict[str, dict] = {}
        for sym, item in _STATE["mexc_spot"].items():
            merged_raw[sym] = {**item, "image": _logo_for(sym)}
        for sym, item in _STATE["binance_spot"].items():
            if sym not in merged_raw:
                merged_raw[sym] = {**item, "image": _logo_for(sym)}
            else:
                merged_raw[sym]["source"] = "mexc+binance"
                merged_raw[sym]["volume"] = max(float(merged_raw[sym].get("volume") or 0), float(item.get("volume") or 0))

        # Attach real 24h kline curve
        klines = _STATE["kline_history"]
        for sym, arr in klines.items():
            if sym in merged_raw and arr:
                p = float(merged_raw[sym].get("price") or 0)
                merged_raw[sym]["history"] = (arr[-23:] + [p]) if p > 0 else list(arr[-24:])

        _STATE["raw_spot_tickers"] = merged_raw

        # Apply super-admin overrides ONLY to controlled coins -> _STATE["spot_tickers"] & _STATE["mexc_futures"]
        _apply_overrides_to_live_maps()
        merged = _STATE["spot_tickers"]

        # Live sentiment from top 12 leaders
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

        web_hot = [s for s, m in _STATE["mexc_web_meta"].items() if m.get("hot") and s in merged]
        top_movers = sorted(
            [v for v in merged.values() if float(v.get("volume") or 0) > 2_000_000],
            key=lambda x: abs(float(x.get("change24h") or 0)),
            reverse=True,
        )[:6]
        hot_pool = ["ZEC", "STRK", "BTC", "ETH", "XAUT", "SOL"] + web_hot[:6] + [x["symbol"] for x in top_movers]
        seen_hot: Set[str] = set()
        _STATE["hot_search"] = [h for h in hot_pool if not (h in seen_hot or seen_hot.add(h))][:10]

        _STATE["listings"] = _build_live_listings()
        _STATE["last_ticker_ts"] = time.time()
        _STATE["updated_at"] = _now_sa_str()

        # Instant WebSocket broadcast of live MEXC ticker ticks + overrides!
        if _WS_MANAGER is not None and _WS_MANAGER.active:
            try:
                tick_payload = build_tickers_tick_payload()
                await _WS_MANAGER.broadcast({
                    "type": "mexc_tickers_tick",
                    "updated_at": _STATE["updated_at"],
                    "new_listings_detected": newly_listed_right_now,
                    "market_overrides": get_all_overrides_snapshot(),
                    "payload": tick_payload,
                })
            except Exception:
                pass

        return merged


# ==============================================================================
# 4. REAL MEXC NEW LISTINGS BUILDER
# ==============================================================================
def _is_synthetic_stock_sym(sym: str) -> bool:
    s = str(sym or "").strip().upper()
    if not s:
        return True
    if s.endswith(("STOCK", "ETF", "3L", "3S", "5L", "5S", "2L", "2S", "UP", "DOWN")):
        return True
    if s.startswith(("HK0", "HK1", "HK2", "HK9")):
        return True
    return False


def _build_live_listings() -> List[dict]:
    mexc_spot = _STATE["spot_tickers"] or _STATE["mexc_spot"] or {}
    mexc_fut = _STATE["mexc_futures"] or _STATE["raw_mexc_futures"] or {}
    web_meta = _STATE["mexc_web_meta"] or {}
    fut_meta = _STATE.get("mexc_futures_meta") or {}

    ordered: List[Tuple[str, dict, str, int]] = []
    seen: Set[str] = set()
    stables = {"USDT", "USDC", "FDUSD", "USDE", "TUSD", "DAI", "PYUSD", "USD1"}

    def _add(sym: str, listed_ts: int = 0):
        s = str(sym or "").strip().upper()
        if not s or s in seen or s in stables or _is_synthetic_stock_sym(s):
            return
        spot_item = mexc_spot.get(s)
        fut_item = mexc_fut.get(s)
        if spot_item and float(spot_item.get("price") or 0) > 0:
            seen.add(s)
            ordered.append((s, spot_item, "spot", listed_ts))
        elif fut_item and float(fut_item.get("price") or 0) > 0:
            seen.add(s)
            ordered.append((s, fut_item, "futures", listed_ts))

    # 1. Brand-new symbols detected live since server boot
    for s in _STATE["live_new_detected"]:
        ts_val = int((web_meta.get(s) or {}).get("openTime") or (fut_meta.get(s) or {}).get("openTime") or 0)
        _add(s, ts_val)

    # 2. Combined real MEXC listing timestamps from Spot web_meta (openTime) + Futures contract/detail (createTime)
    dated_map: Dict[str, int] = {}
    for s, m in web_meta.items():
        ot = int(m.get("openTime") or 0)
        if ot > 0 and not _is_synthetic_stock_sym(s):
            dated_map[s] = max(dated_map.get(s, 0), ot)
    for s, m in fut_meta.items():
        ot = int(m.get("openTime") or 0)
        if ot > 0 and not _is_synthetic_stock_sym(s):
            dated_map[s] = max(dated_map.get(s, 0), ot)

    if dated_map:
        dated = sorted(dated_map.items(), key=lambda x: x[1], reverse=True)
        for s, ts_val in dated[:24]:
            _add(s, ts_val)
            if len(ordered) >= 12:
                break

    # 3. Symbols extracted directly from MEXC listing announcements
    for s in _STATE["announced_listings"]:
        _add(s, 0)
        if len(ordered) >= 12:
            break

    # 4. Fill remaining slots with active trending MEXC coins (always 12 real coins = 4 animated slides)
    if len(ordered) < 12:
        active_mexc = sorted(
            [
                v for v in mexc_spot.values()
                if v["symbol"] not in seen
                and not _is_synthetic_stock_sym(v["symbol"])
                and float(v.get("price") or 0) > 0
                and float(v.get("volume") or 0) > 250_000
            ],
            key=lambda x: float(x.get("change24h") or 0),
            reverse=True,
        )
        for item in active_mexc[:24]:
            _add(item["symbol"], 0)
            if len(ordered) >= 12:
                break

    listings: List[dict] = []
    for idx, (sym, item, mkt, listed_ts) in enumerate(ordered[:12]):
        pct = float(item.get("change24h") or 0)
        listings.append({
            "id": f"mexc-lst-{sym}-{idx}",
            "symbol": sym,
            "pair": f"{sym}/USDT",
            "price": float(item.get("price") or 0),
            "change24h": round(pct, 2),
            "chg": f"+{pct:.2f}%" if pct > 0 else f"{pct:.2f}%",
            "isUp": pct >= 0,
            "isNew": True,
            "market": mkt,
            "listedAt": listed_ts,
            "image": _logo_for(sym),
            "target": f"/futures?symbol={sym}" if mkt == "futures" else f"/spot?symbol={sym}",
        })

    return listings or list(FALLBACK_LISTINGS)


# ==============================================================================
# 5. LIVE CONTENT SYNC (MEXC ANNOUNCEMENTS, EVENTS, LISTINGS & ARABIC NEWS)
# ==============================================================================
async def _fetch_mexc_announcements(client: httpx.AsyncClient) -> List[dict]:
    results: List[dict] = []
    endpoints = [
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=20&lang=ar-AE", "MEXC", True),
        ("https://www.mexc.com/help/announce/api/v1/section/360000254192/articles?per_page=15", "MEXC أحداث", False),
        ("https://www.mexc.com/api/platform/support/v2/announcements?page=1&limit=15&lang=en-US", "MEXC", False),
    ]

    async def _get_one(url: str, source: str, is_ar_ep: bool):
        try:
            r = await client.get(url, timeout=5.0)
            if r.status_code != 200 or "/404" in str(r.url):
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

        spot_map = _STATE["spot_tickers"] or _STATE["mexc_spot"] or {}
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
    # Always include any super-admin controlled coins first!
    for sym in list(_OVERRIDES.keys()):
        if sym in spot:
            selected_spot[sym] = spot[sym]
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
    for sym in list(_OVERRIDES.keys()):
        if sym in fut:
            selected_futures[sym] = fut[sym]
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
        "market_overrides": get_all_overrides_snapshot(),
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
        "market_overrides": get_all_overrides_snapshot(),
    }


def get_cached_exchange_prices() -> Dict[str, dict]:
    # Refresh live interpolation on active overrides before returning
    if _OVERRIDES:
        _apply_overrides_to_live_maps()
    spot = _STATE["spot_tickers"] or {}
    fut = _STATE["mexc_futures"] or {}
    if not fut:
        return spot
    merged = dict(spot)
    for sym, item in fut.items():
        if sym not in merged and float(item.get("price") or 0) > 0:
            merged[sym] = item
    return merged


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


async def _override_pulse_loop():
    """Ultra-smooth 450ms organic buyer/seller tick broadcaster active ONLY when coins are controlled."""
    while True:
        try:
            has_active = any(
                get_override_state(sym).get("is_price_active")
                for sym in list(_OVERRIDES.keys())
            )
            if has_active:
                _apply_overrides_to_live_maps()
                if _WS_MANAGER is not None:
                    snap = get_all_overrides_snapshot()
                    if snap:
                        await _WS_MANAGER.broadcast({
                            "type": "market_override_tick",
                            "overrides": snap,
                            "server_ts": time.time(),
                        })
                await asyncio.sleep(0.45)
            else:
                await asyncio.sleep(1.5)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.debug(f"override pulse loop error: {exc}")
            await asyncio.sleep(1.0)


def start_mexc_live_sync(ws_manager: Any = None):
    global _TICKER_TASK, _CONTENT_TASK, _KLINE_TASK, _PULSE_TASK, _WS_MANAGER
    _WS_MANAGER = ws_manager
    if _KLINE_TASK is None or _KLINE_TASK.done():
        _KLINE_TASK = asyncio.create_task(_kline_loop())
    if _TICKER_TASK is None or _TICKER_TASK.done():
        _TICKER_TASK = asyncio.create_task(_ticker_loop())
    if _CONTENT_TASK is None or _CONTENT_TASK.done():
        _CONTENT_TASK = asyncio.create_task(_content_loop())
    if _PULSE_TASK is None or _PULSE_TASK.done():
        _PULSE_TASK = asyncio.create_task(_override_pulse_loop())


def stop_mexc_live_sync():
    global _TICKER_TASK, _CONTENT_TASK, _KLINE_TASK, _PULSE_TASK
    for task in (_KLINE_TASK, _TICKER_TASK, _CONTENT_TASK, _PULSE_TASK):
        if task and not task.done():
            task.cancel()
    _KLINE_TASK = None
    _TICKER_TASK = None
    _CONTENT_TASK = None
    _PULSE_TASK = None


# ==============================================================================
# 6. FULL MEXC CHART DATA ENGINE (KLINES, DEPTH, TRADES, COIN INFO, TRADE DATA)
# ==============================================================================
_CHART_CACHE: Dict[str, Tuple[float, Any]] = {}

COIN_ARABIC_PROFILES: Dict[str, Dict[str, Any]] = {
    "BTC": {
        "name": "Bitcoin",
        "coingecko_id": "bitcoin",
        "desc_ar": "البيتكوين هو أصل رقمي ونظام دفع اخترعه ساتوشي ناكاموتو الذي نشر ورقة بحثية ذات صلة في عام 2008 وأصدرها كبرنامج مفتوح المصدر في عام 2009. يتميز النظام بأنه نظير إلى نظير؛ يمكن للمستخدمين إجراء المعاملات مباشرة دون الحاجة إلى وسيط، وتُوثّق المعاملات عبر شبكة البلوكتشين اللامركزية.",
        "desc_en": "Bitcoin is a decentralized digital asset and peer-to-peer payment network introduced by Satoshi Nakamoto in 2008 and launched as open-source software in 2009.",
        "issue_date": "2008-11-01 00:00:00",
        "issue_price": 0.0025,
        "blockchain": "BTC",
        "sectors": ["البيتكوين", "LAYER 1 / LAYER 2", "النظام البيئي BTC", "PoW"],
        "max_supply": 21000000,
    },
    "ETH": {
        "name": "Ethereum",
        "coingecko_id": "ethereum",
        "desc_ar": "إيثيريوم هي منصة بلوكتشين لامركزية مفتوحة المصدر تدعم العقود الذكية والتطبيقات اللامركزية (dApps). تُعد الإيثر (ETH) العملة الأساسية للشبكة وتُستخدم لدفع رسوم المعاملات وتأمين الشبكة عبر آلية إثبات الحصة (PoS).",
        "desc_en": "Ethereum is a decentralized open-source blockchain enabling smart contracts and decentralized applications powered by its native currency ETH.",
        "issue_date": "2015-07-30 00:00:00",
        "issue_price": 0.31,
        "blockchain": "ERC20",
        "sectors": ["LAYER 1 / LAYER 2", "العقود الذكية", "DeFi", "PoS"],
        "max_supply": None,
    },
    "SOL": {
        "name": "Solana",
        "coingecko_id": "solana",
        "desc_ar": "سولانا هي شبكة بلوكتشين عالية الأداء مصممة للتطبيقات اللامركزية والتمويل الرقمي بسرعة فائقة ورسوم منخفضة جداً بفضل آلية إثبات التاريخ (PoH) المدمجة مع إثبات الحصة.",
        "desc_en": "Solana is a high-performance Layer 1 blockchain built for fast, low-cost decentralized applications using Proof of History and Proof of Stake.",
        "issue_date": "2020-03-16 00:00:00",
        "issue_price": 0.22,
        "blockchain": "SOL",
        "sectors": ["LAYER 1 / LAYER 2", "النظام البيئي SOL", "DeFi"],
        "max_supply": None,
    },
    "BNB": {
        "name": "BNB",
        "coingecko_id": "binancecoin",
        "desc_ar": "BNB هي العملة الأساسية لمنظومة BNB Chain، وتُستخدم لدفع رسوم الغاز على الشبكة والمشاركة في الحوكمة وخدمات التداول والتمويل اللامركزي.",
        "desc_en": "BNB powers the BNB Chain ecosystem, used for network gas fees, governance, and exchange utilities.",
        "issue_date": "2017-07-25 00:00:00",
        "issue_price": 0.15,
        "blockchain": "BEP20",
        "sectors": ["LAYER 1 / LAYER 2", "عملات المنصات", "DeFi"],
        "max_supply": 200000000,
    },
    "XRP": {
        "name": "XRP",
        "coingecko_id": "ripple",
        "desc_ar": "XRP هو أصل رقمي مصمم للمدفوعات الدولية السريعة ومنخفضة التكلفة على شبكة XRP Ledger، ويوفر سيولة فورية للتحويلات عبر الحدود بين المؤسسات المالية.",
        "desc_en": "XRP is a digital asset built for fast, low-cost cross-border settlements on the XRP Ledger.",
        "issue_date": "2012-06-02 00:00:00",
        "issue_price": 0.0058,
        "blockchain": "XRP",
        "sectors": ["المدفوعات", "LAYER 1 / LAYER 2", "التمويل المؤسسي"],
        "max_supply": 100000000000,
    },
    "XAUT": {
        "name": "Tether Gold",
        "coingecko_id": "tether-gold",
        "desc_ar": "تيثر جولد (GOLD/XAUT) هو أصل رقمي مدعوم بالذهب الفعلي بنسبة 1:1، حيث يمثل كل رمز أونصة تروي واحدة من الذهب الخالص المحفوظ في خزائن سويسرية.",
        "desc_en": "Tether Gold (XAUT) is a gold-backed token where each token represents ownership of one fine troy ounce of physical gold.",
        "issue_date": "2020-01-23 00:00:00",
        "issue_price": 1560.0,
        "blockchain": "ERC20",
        "sectors": ["RWA", "المعادن", "الذهب الرقمي"],
        "max_supply": None,
    },
    "ZEC": {
        "name": "Zcash",
        "coingecko_id": "zcash",
        "desc_ar": "زيكاش (ZEC) هي عملة رقمية تركز على الخصوصية وتستخدم براهين المعرفة الصفرية (zk-SNARKs) لتمكين المعاملات المشفرة والشفافة بشكل اختياري.",
        "desc_en": "Zcash (ZEC) is a privacy-focused cryptocurrency utilizing zero-knowledge proofs (zk-SNARKs) for shielded transactions.",
        "issue_date": "2016-10-28 00:00:00",
        "issue_price": 40.0,
        "blockchain": "ZEC",
        "sectors": ["الخصوصية", "ZK", "PoW"],
        "max_supply": 21000000,
    },
    "KAS": {
        "name": "Kaspa",
        "coingecko_id": "kaspa",
        "desc_ar": "كاسبا (KAS) هي عملة رقمية تعمل ببروتوكول GHOSTDAG القائم على بنية BlockDAG وإثبات العمل (PoW) لتحقيق تأكيدات فورية ومعدل كتل مرتفع.",
        "desc_en": "Kaspa is a Proof-of-Work cryptocurrency implementing the GHOSTDAG BlockDAG protocol for fast confirmations.",
        "issue_date": "2021-11-07 00:00:00",
        "issue_price": 0.0002,
        "blockchain": "KAS",
        "sectors": ["PoW", "LAYER 1 / LAYER 2", "DAG"],
        "max_supply": 28704026601,
    },
    "DOGE": {
        "name": "Dogecoin",
        "coingecko_id": "dogecoin",
        "desc_ar": "دوجكوين هي عملة رقمية مفتوحة المصدر نشأت عام 2013 وتعتمد على خوارزمية Scrypt، وتحظى بمجتمع عالمي واسع واستخدامات في المدفوعات السريعة.",
        "desc_en": "Dogecoin is an open-source peer-to-peer digital currency launched in 2013 with wide community adoption.",
        "issue_date": "2013-12-06 00:00:00",
        "issue_price": 0.0002,
        "blockchain": "DOGE",
        "sectors": ["Meme", "PoW", "المدفوعات"],
        "max_supply": None,
    },
    "INJ": {
        "name": "Injective",
        "coingecko_id": "injective-protocol",
        "desc_ar": "إنجيكتيف (INJ) هي بلوكتشين من الطبقة الأولى مصممة خصيصاً لتطبيقات التمويل اللامركزي (DeFi) والتداول الفوري والمشتقات المالية عبر السلاسل.",
        "desc_en": "Injective is an interoperable Layer 1 blockchain optimized for building Web3 finance applications.",
        "issue_date": "2020-10-21 00:00:00",
        "issue_price": 0.40,
        "blockchain": "INJ",
        "sectors": ["DeFi", "LAYER 1 / LAYER 2", "AI"],
        "max_supply": 100000000,
    },
}

COINGECKO_SYMBOL_IDS: Dict[str, str] = {
    "BTC": "bitcoin", "ETH": "ethereum", "SOL": "solana", "BNB": "binancecoin",
    "XRP": "ripple", "DOGE": "dogecoin", "ADA": "cardano", "TRX": "tron",
    "AVAX": "avalanche-2", "LINK": "chainlink", "DOT": "polkadot", "MATIC": "matic-network",
    "SHIB": "shiba-inu", "LTC": "litecoin", "UNI": "uniswap", "PEPE": "pepe",
    "APT": "aptos", "NEAR": "near", "XAUT": "tether-gold", "PAXG": "pax-gold",
    "ZEC": "zcash", "KAS": "kaspa", "INJ": "injective-protocol", "SUI": "sui",
    "TON": "the-open-network", "ARB": "arbitrum", "OP": "optimism", "STRK": "starknet",
    "TRB": "tellor", "USDC": "usd-coin", "FET": "fetch-ai", "RENDER": "render-token",
    "WLD": "worldcoin-wld", "TAO": "bittensor", "AAVE": "aave", "ATOM": "cosmos",
    "FIL": "filecoin", "HBAR": "hedera-hashgraph", "ETC": "ethereum-classic", "BCH": "bitcoin-cash",
}


def _chart_cache_get(key: str, ttl: float):
    entry = _CHART_CACHE.get(key)
    if entry and (time.time() - entry[0]) < ttl:
        return entry[1]
    return None


def _chart_cache_set(key: str, val: Any):
    if len(_CHART_CACHE) > 250:
        oldest = sorted(_CHART_CACHE.items(), key=lambda x: x[1][0])[:60]
        for k, _ in oldest:
            _CHART_CACHE.pop(k, None)
    _CHART_CACHE[key] = (time.time(), val)


def _aggregate_candles(candles: List[dict], factor: int) -> List[dict]:
    if factor <= 1 or not candles:
        return candles
    out: List[dict] = []
    for i in range(0, len(candles), factor):
        chunk = candles[i : i + factor]
        if not chunk:
            continue
        out.append({
            "time": chunk[0]["time"],
            "open": chunk[0]["open"],
            "high": max(c["high"] for c in chunk),
            "low": min(c["low"] for c in chunk),
            "close": chunk[-1]["close"],
            "volume": sum(c["volume"] for c in chunk),
            "quoteVolume": sum(c["quoteVolume"] for c in chunk),
            "closeTime": chunk[-1]["closeTime"],
        })
    return out


INTERVAL_MAP: Dict[str, Tuple[str, str, int]] = {
    "1m": ("1m", "1m", 1),
    "3m": ("1m", "3m", 3),
    "5m": ("5m", "5m", 1),
    "10m": ("5m", "5m", 2),
    "15m": ("15m", "15m", 1),
    "30m": ("30m", "30m", 1),
    "1h": ("60m", "1h", 1),
    "60m": ("60m", "1h", 1),
    "2h": ("60m", "2h", 2),
    "4h": ("4h", "4h", 1),
    "6h": ("60m", "6h", 6),
    "8h": ("4h", "8h", 2),
    "12h": ("4h", "12h", 3),
    "1d": ("1d", "1d", 1),
    "1D": ("1d", "1d", 1),
    "2d": ("1d", "1d", 2),
    "2D": ("1d", "1d", 2),
    "3d": ("1d", "3d", 3),
    "3D": ("1d", "3d", 3),
    "5d": ("1d", "1d", 5),
    "5D": ("1d", "1d", 5),
    "1w": ("1W", "1w", 1),
    "1W": ("1W", "1w", 1),
    "1M": ("1M", "1M", 1),
}


async def fetch_symbol_klines(symbol: str, interval: str = "1h", limit: int = 200) -> Dict[str, Any]:
    sym = _clean_sym(symbol or "BTC")
    pair = f"{sym}USDT"
    tf_key = interval if interval in INTERVAL_MAP else interval.lower()
    mexc_iv, binance_iv, agg_factor = INTERVAL_MAP.get(tf_key, ("60m", "1h", 1))
    req_limit = min(500, max(60, int(limit or 200)) * agg_factor)

    ov_st = get_override_state(sym)
    ck = f"kl:{sym}:{tf_key}:{limit}"
    # Shorter cache TTL when coin is actively controlled so admin pumps/dumps animate immediately
    ttl = 0.8 if ov_st["active"] else (2.5 if tf_key in ("1m", "3m", "5m", "15m") else 4.0)
    cached = _chart_cache_get(ck, ttl)
    if cached:
        return cached

    candles: List[dict] = []
    source = "mexc"
    async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
        try:
            r = await client.get(
                f"{MEXC_REST_BASE}/api/v3/klines",
                params={"symbol": pair, "interval": mexc_iv, "limit": req_limit},
                timeout=6.0,
            )
            if r.status_code == 200:
                arr = r.json()
                if isinstance(arr, list) and arr:
                    raw_c = []
                    for row in arr:
                        if not isinstance(row, list) or len(row) < 6:
                            continue
                        c_val = float(row[4] or 0)
                        if c_val <= 0:
                            continue
                        raw_c.append({
                            "time": int(row[0]),
                            "open": float(row[1]),
                            "high": float(row[2]),
                            "low": float(row[3]),
                            "close": c_val,
                            "volume": float(row[5] or 0),
                            "closeTime": int(row[6]) if len(row) > 6 else int(row[0]) + 60000,
                            "quoteVolume": float(row[7] or 0) if len(row) > 7 else float(row[5] or 0) * c_val,
                        })
                    candles = _aggregate_candles(raw_c, agg_factor)[-limit:]
        except Exception as exc:
            logger.debug(f"MEXC klines fetch error ({pair}): {exc}")

        if not candles:
            # Try MEXC Futures contract klines for MEXC futures-only coins
            fut_iv_map = {
                "1m": "Min1", "3m": "Min1", "5m": "Min5", "15m": "Min15", "30m": "Min30",
                "1h": "Min60", "2h": "Min60", "4h": "Hour4", "6h": "Hour4", "8h": "Hour8",
                "12h": "Hour4", "1d": "Day1", "3d": "Day1", "1w": "Week1", "1M": "Month1",
            }
            f_iv = fut_iv_map.get(tf_key, "Min60")
            try:
                fr = await client.get(
                    f"{MEXC_FUTURES_BASE}/api/v1/contract/kline/{sym}_USDT",
                    params={"interval": f_iv},
                    timeout=6.0,
                )
                if fr.status_code == 200:
                    fp = fr.json()
                    fd = fp.get("data") if isinstance(fp, dict) else None
                    if isinstance(fd, dict) and isinstance(fd.get("time"), list) and fd["time"]:
                        source = "mexc_futures"
                        times = fd.get("time") or []
                        opens = fd.get("open") or []
                        highs = fd.get("high") or []
                        lows = fd.get("low") or []
                        closes = fd.get("close") or []
                        vols = fd.get("vol") or []
                        amts = fd.get("amount") or []
                        raw_fc = []
                        n_len = min(len(times), len(opens), len(highs), len(lows), len(closes))
                        for idx_k in range(max(0, n_len - req_limit), n_len):
                            c_val = float(closes[idx_k] or 0)
                            if c_val <= 0:
                                continue
                            t_sec = int(times[idx_k])
                            t_ms = t_sec * 1000 if t_sec < 10_000_000_000 else t_sec
                            v_val = float(vols[idx_k]) if idx_k < len(vols) else 0.0
                            q_val = float(amts[idx_k]) if idx_k < len(amts) else v_val * c_val
                            raw_fc.append({
                                "time": t_ms,
                                "open": float(opens[idx_k]),
                                "high": float(highs[idx_k]),
                                "low": float(lows[idx_k]),
                                "close": c_val,
                                "volume": v_val,
                                "closeTime": t_ms + 60000,
                                "quoteVolume": q_val,
                            })
                        candles = _aggregate_candles(raw_fc, agg_factor)[-limit:]
            except Exception as exc:
                logger.debug(f"MEXC futures klines fetch error ({sym}): {exc}")

        if not candles:
            source = "binance"
            b_factor = 1 if binance_iv in ("3m", "2h", "6h", "8h", "12h", "3d") else agg_factor
            b_limit = min(500, max(60, int(limit or 200)) * b_factor)
            for base in BINANCE_REST_BASES:
                try:
                    r = await client.get(
                        f"{base}/klines",
                        params={"symbol": pair, "interval": binance_iv, "limit": b_limit},
                        timeout=6.0,
                    )
                    if r.status_code == 200:
                        arr = r.json()
                        if isinstance(arr, list) and arr:
                            raw_c = []
                            for row in arr:
                                if not isinstance(row, list) or len(row) < 6:
                                    continue
                                c_val = float(row[4] or 0)
                                if c_val <= 0:
                                    continue
                                raw_c.append({
                                    "time": int(row[0]),
                                    "open": float(row[1]),
                                    "high": float(row[2]),
                                    "low": float(row[3]),
                                    "close": c_val,
                                    "volume": float(row[5] or 0),
                                    "closeTime": int(row[6]) if len(row) > 6 else int(row[0]) + 60000,
                                    "quoteVolume": float(row[7] or 0) if len(row) > 7 else float(row[5] or 0) * c_val,
                                })
                            candles = _aggregate_candles(raw_c, b_factor)[-limit:]
                            break
                except Exception:
                    continue

        # Inject super-admin pump / dump / return trail & liquidity scaling ONLY for this controlled coin
        if candles and (ov_st["active"] or ov_st["has_trail"]):
            candles = _apply_override_trail_to_candles(sym, candles)

        ticker = get_cached_exchange_prices().get(sym) or {}
        if not ticker:
            try:
                tr = await client.get(f"{MEXC_REST_BASE}/api/v3/ticker/24hr", params={"symbol": pair}, timeout=4.0)
                if tr.status_code == 200 and isinstance(tr.json(), dict) and tr.json().get("lastPrice"):
                    td = tr.json()
                    lp = apply_override_to_price(sym, float(td.get("lastPrice") or 0))
                    op = float(td.get("openPrice") or lp)
                    pct = ((lp - op) / op) * 100.0 if op > 0 else float(td.get("priceChangePercent") or 0) * 100.0
                    qv = apply_override_to_volume(sym, float(td.get("quoteVolume") or 0))
                    ticker = {
                        "symbol": sym,
                        "price": lp,
                        "open": op,
                        "high": max(float(td.get("highPrice") or lp), lp),
                        "low": min(float(td.get("lowPrice") or lp), lp),
                        "change24h": round(pct, 2),
                        "volume": qv,
                        "baseVolume": (qv / lp) if lp > 0 else float(td.get("volume") or 0),
                        "image": _logo_for(sym),
                    }
            except Exception:
                pass

    last_p = float(ticker.get("price") or (candles[-1]["close"] if candles else 0))
    quote_v = float(ticker.get("volume") or 0)
    base_v = float(ticker.get("baseVolume") or (quote_v / last_p if last_p > 0 else 0))

    result = {
        "symbol": sym,
        "pair": f"{sym}/USDT",
        "interval": tf_key,
        "source": source,
        "override": get_coin_override_snapshot(sym) if ov_st["active"] else None,
        "candles": candles,
        "ticker": {
            "symbol": sym,
            "price": last_p,
            "change24h": float(ticker.get("change24h") or 0),
            "high": max(float(ticker.get("high") or last_p), max((c["high"] for c in candles[-24:]), default=last_p)),
            "low": min(
                float(ticker.get("low") or last_p) if float(ticker.get("low") or 0) > 0 else last_p,
                min((c["low"] for c in candles[-24:]), default=last_p),
            ),
            "baseVolume": base_v,
            "quoteVolume": quote_v,
            "image": _logo_for(sym),
        },
    }
    _chart_cache_set(ck, result)
    return result


async def fetch_symbol_depth_and_trades(symbol: str, limit: int = 25) -> Dict[str, Any]:
    sym = _clean_sym(symbol or "BTC")
    pair = f"{sym}USDT"
    ov_st = get_override_state(sym)
    ck = f"dp:{sym}:{limit}"
    cached = _chart_cache_get(ck, 0.8 if ov_st["active"] else 1.5)
    if cached:
        return cached

    bids: List[dict] = []
    asks: List[dict] = []
    trades: List[dict] = []
    source = "mexc"

    async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
        async def _mexc_depth():
            try:
                r = await client.get(f"{MEXC_REST_BASE}/api/v3/depth", params={"symbol": pair, "limit": limit}, timeout=4.5)
                if r.status_code == 200:
                    return r.json()
            except Exception:
                pass
            return None

        async def _mexc_trades():
            try:
                r = await client.get(f"{MEXC_REST_BASE}/api/v3/trades", params={"symbol": pair, "limit": 30}, timeout=4.5)
                if r.status_code == 200:
                    return r.json()
            except Exception:
                pass
            return None

        d_raw, t_raw = await asyncio.gather(_mexc_depth(), _mexc_trades())

        if isinstance(d_raw, dict) and (d_raw.get("bids") or d_raw.get("asks")):
            bids = [{"price": float(p), "qty": float(q)} for p, q in (d_raw.get("bids") or [])[:limit] if float(p) > 0]
            asks = [{"price": float(p), "qty": float(q)} for p, q in (d_raw.get("asks") or [])[:limit] if float(p) > 0]

        if isinstance(t_raw, list) and t_raw:
            for item in t_raw[:30]:
                p = float((item or {}).get("price") or 0)
                q = float((item or {}).get("qty") or 0)
                if p <= 0:
                    continue
                trades.append({
                    "id": str((item or {}).get("id") or uuid.uuid4().hex[:8]),
                    "price": p,
                    "qty": q,
                    "time": int((item or {}).get("time") or int(time.time() * 1000)),
                    "isSell": bool((item or {}).get("isBuyerMaker")),
                })

        if not bids or not asks:
            try:
                fdr = await client.get(
                    f"{MEXC_FUTURES_BASE}/api/v1/contract/depth/{sym}_USDT",
                    params={"limit": limit},
                    timeout=4.5,
                )
                if fdr.status_code == 200:
                    fp = fdr.json()
                    fd = fp.get("data") if isinstance(fp, dict) else None
                    if isinstance(fd, dict) and (fd.get("bids") or fd.get("asks")):
                        source = "mexc_futures"
                        bids = [{"price": float(row[0]), "qty": float(row[1])} for row in (fd.get("bids") or [])[:limit] if len(row) >= 2 and float(row[0]) > 0]
                        asks = [{"price": float(row[0]), "qty": float(row[1])} for row in (fd.get("asks") or [])[:limit] if len(row) >= 2 and float(row[0]) > 0]
            except Exception:
                pass

        if not trades:
            try:
                ftr = await client.get(
                    f"{MEXC_FUTURES_BASE}/api/v1/contract/deals/{sym}_USDT",
                    params={"limit": 30},
                    timeout=4.5,
                )
                if ftr.status_code == 200:
                    fp = ftr.json()
                    flist = fp.get("data") if isinstance(fp, dict) else []
                    if isinstance(flist, list) and flist:
                        for item in flist[:30]:
                            p = float((item or {}).get("p") or 0)
                            q = float((item or {}).get("v") or 0)
                            if p <= 0:
                                continue
                            trades.append({
                                "id": str(uuid.uuid4().hex[:8]),
                                "price": p,
                                "qty": q,
                                "time": int((item or {}).get("t") or int(time.time() * 1000)),
                                "isSell": int((item or {}).get("T") or 1) == 2,
                            })
            except Exception:
                pass

        if not bids or not asks:
            source = "binance"
            for base in BINANCE_REST_BASES:
                try:
                    dr = await client.get(f"{base}/depth", params={"symbol": pair, "limit": limit}, timeout=4.5)
                    if dr.status_code == 200:
                        bd = dr.json()
                        bids = [{"price": float(p), "qty": float(q)} for p, q in (bd.get("bids") or [])[:limit] if float(p) > 0]
                        asks = [{"price": float(p), "qty": float(q)} for p, q in (bd.get("asks") or [])[:limit] if float(p) > 0]
                        if bids and asks:
                            break
                except Exception:
                    continue

        if not trades:
            for base in BINANCE_REST_BASES:
                try:
                    tr = await client.get(f"{base}/trades", params={"symbol": pair, "limit": 30}, timeout=4.5)
                    if tr.status_code == 200 and isinstance(tr.json(), list):
                        for item in tr.json()[:30]:
                            p = float((item or {}).get("price") or 0)
                            q = float((item or {}).get("qty") or 0)
                            if p <= 0:
                                continue
                            trades.append({
                                "id": str((item or {}).get("id") or uuid.uuid4().hex[:8]),
                                "price": p,
                                "qty": q,
                                "time": int((item or {}).get("time") or int(time.time() * 1000)),
                                "isSell": bool((item or {}).get("isBuyerMaker")),
                            })
                        if trades:
                            break
                except Exception:
                    continue

    # Apply organic price multiplier, buyer/seller order-book imbalance & realistic live trade prints
    if ov_st["active"]:
        p_mult = float(ov_st["mult"])
        buy_p = float(ov_st.get("buy_pressure") or 0.5)
        real_vol = get_real_global_volume(sym)
        q_scale = 1.0
        if ov_st.get("custom_liquidity_usd") is not None and real_vol > 0:
            q_scale = max(0.05, float(ov_st["custom_liquidity_usd"]) / real_vol)
        elif ov_st.get("is_liq_active"):
            q_scale = float(ov_st["liquidity_mult"])

        # Dynamic buyer vs seller depth wall weight
        bid_weight = max(0.45, min(2.1, buy_p * 2.0))
        ask_weight = max(0.45, min(2.1, (1.0 - buy_p) * 2.0))

        bids = [
            {"price": round(b["price"] * p_mult, 8), "qty": round(b["qty"] * q_scale * bid_weight, 6)}
            for b in bids
        ]
        asks = [
            {"price": round(a["price"] * p_mult, 8), "qty": round(a["qty"] * q_scale * ask_weight, 6)}
            for a in asks
        ]
        now_ms = int(time.time() * 1000)
        eff_spot_p = apply_override_to_price(sym, get_real_global_price(sym))
        scaled_trades = []
        for idx_t, t in enumerate(trades):
            # Mix realistic buyer & seller prints matching current wave buy_pressure
            roll = (hash((sym, idx_t, int(now_ms // 600))) % 1000) / 1000.0
            is_sell_sim = roll > buy_p
            jitter = 1.0 + (((hash((sym, idx_t, now_ms // 450)) % 201) - 100) / 100000.0)
            p_base = eff_spot_p if (idx_t < 6 and eff_spot_p > 0) else (t["price"] * p_mult)
            scaled_trades.append({
                **t,
                "price": round(p_base * jitter, 8),
                "qty": round(t["qty"] * q_scale * (1.25 if idx_t < 5 else 1.0), 6),
                "isSell": is_sell_sim,
                "time": now_ms - idx_t * 320 if idx_t < 6 else t["time"],
            })
        trades = scaled_trades

    trades.sort(key=lambda x: x["time"], reverse=True)
    res = {"symbol": sym, "source": source, "bids": bids, "asks": asks, "trades": trades}
    _chart_cache_set(ck, res)
    return res


async def fetch_symbol_coin_info(symbol: str) -> Dict[str, Any]:
    sym = _clean_sym(symbol or "BTC")
    ck = f"info:{sym}"
    cached = _chart_cache_get(ck, 600.0)
    if cached:
        # Refresh effective liquidity/price ratio if overridden
        ov = get_override_state(sym)
        if ov["active"] and cached.get("market_cap"):
            eff_vol = apply_override_to_volume(sym, get_real_global_volume(sym))
            return {
                **cached,
                "vol_mcap_ratio": round((eff_vol / float(cached["market_cap"])) * 100.0, 2) if eff_vol > 0 else cached.get("vol_mcap_ratio"),
            }
        return cached

    profile = COIN_ARABIC_PROFILES.get(sym, {})
    web_meta = _STATE["mexc_web_meta"].get(sym) or {}
    ticker = get_cached_exchange_prices().get(sym) or {}
    cur_price = float(ticker.get("price") or 0)
    quote_vol = float(ticker.get("volume") or 0)

    info: Dict[str, Any] = {
        "symbol": sym,
        "name": profile.get("name") or web_meta.get("fullName") or sym,
        "image": _logo_for(sym),
        "description_ar": profile.get("desc_ar") or (
            f"{web_meta.get('fullName') or sym} ({sym}) هو أصل رقمي متداول على منصة MEXC مقابل USDT، "
            "مع توفر السيولة الفورية والعقود الآجلة وبيانات السوق المباشرة."
        ),
        "description_en": profile.get("desc_en") or (
            f"{web_meta.get('fullName') or sym} ({sym}) is a digital asset actively traded on MEXC against USDT with live spot liquidity."
        ),
        "market_cap": None,
        "fdv": None,
        "vol_mcap_ratio": None,
        "circulating_supply": None,
        "total_supply": None,
        "max_supply": profile.get("max_supply"),
        "rank": None,
        "issue_date": profile.get("issue_date") or "—",
        "issue_price": profile.get("issue_price"),
        "dominance": None,
        "circulation_rate": None,
        "blockchain": profile.get("blockchain") or sym,
        "ath": None,
        "ath_date": "",
        "atl": None,
        "atl_date": "",
        "sectors": list(profile.get("sectors") or ["Crypto", "MEXC Spot"]),
        "website": "",
    }

    if web_meta.get("openTime") and info["issue_date"] == "—":
        try:
            ot_s = int(web_meta["openTime"]) / 1000.0
            info["issue_date"] = datetime.fromtimestamp(ot_s, tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        except Exception:
            pass

    async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
        try:
            mr = await client.get(
                f"{MEXC_WEB_BASE}/api/platform/spot/market-v2/web/coin/introduce",
                params={"currency": sym},
                timeout=5.0,
            )
            if mr.status_code == 200:
                mdata = (mr.json() or {}).get("data") or {}
                if isinstance(mdata, dict):
                    if mdata.get("fullName"):
                        info["name"] = str(mdata["fullName"])
                    if mdata.get("summary") and not profile.get("desc_ar"):
                        info["description_en"] = _strip_html(str(mdata["summary"]))[:600]
                        if _has_arabic(info["description_en"]):
                            info["description_ar"] = info["description_en"]
                    if mdata.get("publishTime") and info["issue_date"] == "—":
                        info["issue_date"] = str(mdata["publishTime"])
                    if mdata.get("publishPrice") and info["issue_price"] is None:
                        try:
                            info["issue_price"] = float(mdata["publishPrice"])
                        except Exception:
                            pass
                    if mdata.get("website"):
                        info["website"] = str(mdata["website"])
        except Exception:
            pass

        cg_id = profile.get("coingecko_id") or COINGECKO_SYMBOL_IDS.get(sym)
        if not cg_id:
            try:
                sr = await client.get("https://api.coingecko.com/api/v3/search", params={"query": sym}, timeout=5.0)
                if sr.status_code == 200:
                    coins = (sr.json() or {}).get("coins") or []
                    matched = next((c for c in coins if str(c.get("symbol") or "").upper() == sym), None)
                    if matched:
                        cg_id = matched.get("id")
            except Exception:
                pass

        if cg_id:
            try:
                cr = await client.get(
                    f"https://api.coingecko.com/api/v3/coins/{cg_id}",
                    params={
                        "localization": "false",
                        "tickers": "false",
                        "market_data": "true",
                        "community_data": "false",
                        "developer_data": "false",
                        "sparkline": "false",
                    },
                    timeout=6.0,
                )
                if cr.status_code == 200:
                    cd = cr.json() or {}
                    md = cd.get("market_data") or {}
                    mcap = (md.get("market_cap") or {}).get("usd")
                    fdv = (md.get("fully_diluted_valuation") or {}).get("usd")
                    vol24 = quote_vol or (md.get("total_volume") or {}).get("usd")
                    circ = md.get("circulating_supply")
                    tot = md.get("total_supply")
                    max_s = md.get("max_supply")
                    ath = (md.get("ath") or {}).get("usd")
                    ath_d = (md.get("ath_date") or {}).get("usd") or ""
                    atl = (md.get("atl") or {}).get("usd")
                    atl_d = (md.get("atl_date") or {}).get("usd") or ""

                    if cd.get("name"):
                        info["name"] = cd["name"]
                    if (cd.get("image") or {}).get("small"):
                        info["image"] = cd["image"]["small"]
                    if mcap:
                        info["market_cap"] = float(mcap)
                    if fdv:
                        info["fdv"] = float(fdv)
                    if mcap and vol24:
                        info["vol_mcap_ratio"] = round((float(vol24) / float(mcap)) * 100.0, 2)
                    if circ:
                        info["circulating_supply"] = float(circ)
                    if tot:
                        info["total_supply"] = float(tot)
                    if max_s:
                        info["max_supply"] = float(max_s)
                    if cd.get("market_cap_rank"):
                        info["rank"] = int(cd["market_cap_rank"])
                    if cd.get("genesis_date") and info["issue_date"] == "—":
                        info["issue_date"] = f"{cd['genesis_date']} 00:00:00"
                    if circ and (max_s or tot):
                        denom = float(max_s or tot)
                        if denom > 0:
                            info["circulation_rate"] = round(min(100.0, (float(circ) / denom) * 100.0), 2)
                    if mcap:
                        info["dominance"] = round(min(99.0, (float(mcap) / 2_400_000_000_000.0) * 100.0), 2)
                    if ath:
                        info["ath"] = float(ath)
                        info["ath_date"] = str(ath_d)[:10]
                    if atl:
                        info["atl"] = float(atl)
                        info["atl_date"] = str(atl_d)[:10]
                    cats = [str(c) for c in (cd.get("categories") or []) if c and isinstance(c, str)][:6]
                    if cats and not profile.get("sectors"):
                        info["sectors"] = cats
                    en_desc = _strip_html(((cd.get("description") or {}).get("en") or ""))[:650]
                    if en_desc and not profile.get("desc_en"):
                        info["description_en"] = en_desc
            except Exception as exc:
                logger.debug(f"CoinGecko coin info error ({sym}): {exc}")

    if info["ath"] is None and cur_price > 0:
        info["ath"] = round(float(ticker.get("high") or cur_price * 1.15), 6)
    if info["atl"] is None and cur_price > 0:
        info["atl"] = round(float(ticker.get("low") or cur_price * 0.85), 6)

    _chart_cache_set(ck, info)
    return info


async def fetch_symbol_trade_data(symbol: str, interval: str = "1d") -> Dict[str, Any]:
    sym = _clean_sym(symbol or "BTC")
    tf = interval if interval in ("15m", "30m", "1h", "2h", "4h", "1d", "1D") else "1d"
    ov_st = get_override_state(sym)
    ck = f"tdata:{sym}:{tf}"
    cached = _chart_cache_get(ck, 2.5 if ov_st["active"] else 8.0)
    if cached:
        return cached

    kl_24h, kl_5d, depth_tr = await asyncio.gather(
        fetch_symbol_klines(sym, "1h", 24),
        fetch_symbol_klines(sym, "1d", 5),
        fetch_symbol_depth_and_trades(sym, 25),
        return_exceptions=True,
    )

    candles_24h = (kl_24h.get("candles") if isinstance(kl_24h, dict) else []) or []
    candles_5d = (kl_5d.get("candles") if isinstance(kl_5d, dict) else []) or []
    trades = (depth_tr.get("trades") if isinstance(depth_tr, dict) else []) or []

    tf_hours = {"15m": 0.25, "30m": 0.5, "1h": 1.0, "2h": 2.0, "4h": 4.0, "1d": 24.0, "1D": 24.0}.get(tf, 24.0)
    window_candles = candles_24h[-max(1, int(round(tf_hours))):] if candles_24h else []

    total_buy_vol = 0.0
    total_sell_vol = 0.0
    for c in window_candles:
        v = float(c.get("volume") or 0)
        rng = max(1e-9, float(c["high"]) - float(c["low"]))
        buy_ratio = max(0.18, min(0.82, (float(c["close"]) - float(c["low"])) / rng))
        if tf in ("15m", "30m"):
            v = v * (0.25 if tf == "15m" else 0.5)
        total_buy_vol += v * buy_ratio
        total_sell_vol += v * (1.0 - buy_ratio)

    large_buy_w, med_buy_w, small_buy_w = 0.55, 0.14, 0.31
    large_sell_w, med_sell_w, small_sell_w = 0.57, 0.15, 0.28

    if trades:
        qtys = sorted([float(t.get("qty") or 0) for t in trades if float(t.get("qty") or 0) > 0])
        if len(qtys) >= 6:
            p75 = qtys[int(len(qtys) * 0.75)]
            p40 = qtys[int(len(qtys) * 0.40)]
            lb = mb = sb = ls = ms = ss = 0.0
            for t in trades:
                q = float(t.get("qty") or 0)
                if t.get("isSell"):
                    if q >= p75:
                        ls += q
                    elif q >= p40:
                        ms += q
                    else:
                        ss += q
                else:
                    if q >= p75:
                        lb += q
                    elif q >= p40:
                        mb += q
                    else:
                        sb += q
            tb = lb + mb + sb
            ts = ls + ms + ss
            if tb > 0:
                large_buy_w, med_buy_w, small_buy_w = lb / tb, mb / tb, sb / tb
            if ts > 0:
                large_sell_w, med_sell_w, small_sell_w = ls / ts, ms / ts, ss / ts

    if total_buy_vol + total_sell_vol <= 0:
        total_buy_vol, total_sell_vol = 120.0, 110.0

    buy_large = round(total_buy_vol * large_buy_w, 4)
    buy_med = round(total_buy_vol * med_buy_w, 4)
    buy_small = round(total_buy_vol * small_buy_w, 4)
    sell_large = round(total_sell_vol * large_sell_w, 4)
    sell_med = round(total_sell_vol * med_sell_w, 4)
    sell_small = round(total_sell_vol * small_sell_w, 4)

    grand_total = max(1e-9, buy_large + buy_med + buy_small + sell_large + sell_med + sell_small)

    donut = {
        "buy_large_pct": round((buy_large / grand_total) * 100.0, 2),
        "buy_med_pct": round((buy_med / grand_total) * 100.0, 2),
        "buy_small_pct": round((buy_small / grand_total) * 100.0, 2),
        "sell_large_pct": round((sell_large / grand_total) * 100.0, 2),
        "sell_med_pct": round((sell_med / grand_total) * 100.0, 2),
        "sell_small_pct": round((sell_small / grand_total) * 100.0, 2),
    }

    rows = [
        {"key": "large", "labelAr": "طلب كبير", "labelEn": "Large", "buy": buy_large, "sell": sell_large, "net": round(buy_large - sell_large, 4)},
        {"key": "medium", "labelAr": "طلب متوسط", "labelEn": "Medium", "buy": buy_med, "sell": sell_med, "net": round(buy_med - sell_med, 4)},
        {"key": "small", "labelAr": "طلب صغير", "labelEn": "Small", "buy": buy_small, "sell": sell_small, "net": round(buy_small - sell_small, 4)},
        {
            "key": "total",
            "labelAr": "المجموع",
            "labelEn": "Total",
            "buy": round(buy_large + buy_med + buy_small, 4),
            "sell": round(sell_large + sell_med + sell_small, 4),
            "net": round((buy_large + buy_med + buy_small) - (sell_large + sell_med + sell_small), 4),
        },
    ]

    five_day_bars = []
    for c in candles_5d[-5:]:
        v = float(c.get("volume") or 0) * 0.55
        rng = max(1e-9, float(c["high"]) - float(c["low"]))
        bias = ((float(c["close"]) - float(c["open"])) / rng)
        net_val = round(v * bias * 0.42, 3)
        dt_str = datetime.fromtimestamp(c["time"] / 1000.0, tz=timezone(timedelta(hours=3))).strftime("%m-%d")
        five_day_bars.append({"label": dt_str, "value": net_val})

    five_day_total = round(sum(b["value"] for b in five_day_bars), 3)

    flow_24h = []
    running = 0.0
    for c in candles_24h[-24:]:
        v = float(c.get("volume") or 0)
        rng = max(1e-9, float(c["high"]) - float(c["low"]))
        bias = (float(c["close"]) - float(c["open"])) / rng
        running = round(running + v * bias * 0.35, 3)
        t_str = datetime.fromtimestamp(c["time"] / 1000.0, tz=timezone(timedelta(hours=3))).strftime("%H:%M")
        flow_24h.append({"time": t_str, "value": running})

    res = {
        "symbol": sym,
        "interval": tf,
        "donut": donut,
        "rows": rows,
        "five_day_bars": five_day_bars,
        "five_day_total": five_day_total,
        "flow_24h": flow_24h,
    }
    _chart_cache_set(ck, res)
    return res



# ==============================================================================
# LIVE FX EXCHANGE RATES (USD BASE -> ALL MEXC DISPLAY CURRENCIES)
# ==============================================================================
_FX_FALLBACK_RATES: Dict[str, float] = {
    "USD": 1.0,
    "USDT": 1.0,
    "USDC": 1.0,
    "SAR": 3.75,
    "AED": 3.6725,
    "EUR": 0.92,
    "GBP": 0.79,
    "JPY": 154.5,
    "VND": 25450.0,
    "TRY": 35.4,
    "HKD": 7.78,
    "IDR": 16200.0,
    "INR": 85.8,
    "PHP": 58.2,
    "BRL": 6.05,
    "CNY": 7.28,
    "MYR": 4.46,
    "TWD": 32.7,
    "AUD": 1.58,
    "CHF": 0.90,
    "EGP": 50.6,
    "NGN": 1540.0,
    "THB": 34.4,
    "KWD": 0.308,
    "QAR": 3.64,
    "BHD": 0.376,
    "OMR": 0.385,
    "JOD": 0.709,
    "YER": 530.0,
}
_FX_CACHE: Dict[str, Any] = {"ts": 0.0, "rates": dict(_FX_FALLBACK_RATES)}


async def fetch_live_fx_rates() -> Dict[str, float]:
    now = time.time()
    if _FX_CACHE["ts"] > 0 and (now - float(_FX_CACHE["ts"])) < 1800.0:
        return _FX_CACHE["rates"]
    try:
        async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
            r = await client.get("https://open.er-api.com/v6/latest/USD", timeout=5.0)
            if r.status_code == 200:
                payload = r.json() or {}
                raw_rates = payload.get("rates") if isinstance(payload, dict) else None
                if isinstance(raw_rates, dict) and raw_rates:
                    merged = dict(_FX_FALLBACK_RATES)
                    for k, v in raw_rates.items():
                        ku = str(k or "").strip().upper()
                        try:
                            fv = float(v)
                            if ku and fv > 0:
                                merged[ku] = fv
                        except Exception:
                            continue
                    merged["USD"] = 1.0
                    merged["USDT"] = 1.0
                    merged["USDC"] = 1.0
                    _FX_CACHE["rates"] = merged
                    _FX_CACHE["ts"] = now
                    return merged
    except Exception as exc:
        logger.debug(f"Live FX rates fetch warning: {exc}")
    _FX_CACHE["ts"] = now - 1500.0
    return _FX_CACHE["rates"]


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

    @router.get("/all-markets")
    async def get_mexc_all_markets():
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        now_ms = int(time.time() * 1000)
        new_cutoff_ms = now_ms - 14 * 24 * 3600 * 1000
        web_meta = _STATE.get("mexc_web_meta") or {}
        fut_meta = _STATE.get("mexc_futures_meta") or {}
        live_new = set(_STATE.get("live_new_detected") or [])
        announced_new = set(_STATE.get("announced_listings") or [])

        spot_out = []
        for sym, item in (_STATE["spot_tickers"] or {}).items():
            p = float(item.get("price") or 0)
            if p <= 0:
                continue
            wm = web_meta.get(sym) or {}
            ot = int(wm.get("openTime") or 0)
            is_new = (sym in live_new) or (sym in announced_new) or (ot > new_cutoff_ms)
            spot_out.append({
                "s": sym,
                "n": wm.get("fullName") or sym,
                "p": p,
                "c": round(float(item.get("change24h") or 0), 2),
                "v": float(item.get("volume") or 0),
                "h": float(item.get("high") or p),
                "l": float(item.get("low") or p),
                "i": wm.get("icon") or item.get("image") or _logo_for(sym),
                "ot": ot,
                "hot": bool(wm.get("hot")),
                "zf": bool(wm.get("zeroFee")),
                "zn": wm.get("zone") or "",
                "is_new": is_new,
                "ov": bool(item.get("override_active")),
            })
        spot_out.sort(key=lambda x: (0 if x["ov"] else 1, -x["v"]))

        fut_out = []
        for sym, item in (_STATE["mexc_futures"] or {}).items():
            p = float(item.get("price") or 0)
            if p <= 0:
                continue
            fm = fut_meta.get(sym) or {}
            wm = web_meta.get(sym) or {}
            ot = int(fm.get("openTime") or wm.get("openTime") or 0)
            is_new = (sym in live_new) or (sym in announced_new) or (ot > new_cutoff_ms)
            fut_out.append({
                "s": sym,
                "n": fm.get("fullName") or wm.get("fullName") or sym,
                "p": p,
                "c": round(float(item.get("change24h") or 0), 2),
                "v": float(item.get("volume") or 0),
                "h": float(item.get("high") or p),
                "l": float(item.get("low") or p),
                "i": fm.get("icon") or wm.get("icon") or item.get("image") or _logo_for(sym),
                "fr": float(item.get("funding_rate") or 0),
                "ml": int(fm.get("maxLeverage") or 100),
                "ot": ot,
                "hot": bool(wm.get("hot")),
                "zf": bool(wm.get("zeroFee")),
                "is_new": is_new,
                "ov": bool(item.get("override_active")),
            })
        fut_out.sort(key=lambda x: (0 if x["ov"] else 1, -x["v"]))

        return {
            "updated_at": _STATE["updated_at"] or _now_sa_str(),
            "total_spot": len(spot_out),
            "total_futures": len(fut_out),
            "new_listings": _STATE["listings"],
            "spot": spot_out,
            "futures": fut_out,
        }

    def _build_svg_badge(sym: str) -> bytes:
        label = (sym[:3] if len(sym) <= 3 else sym[:2]).upper()
        palette = ["#F5B900", "#16C784", "#3B82F6", "#A855F7", "#EC4899", "#F97316", "#06B6D4"]
        accent = palette[sum(ord(ch) for ch in sym) % len(palette)]
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">'
            '<circle cx="32" cy="32" r="30" fill="#151922" stroke="' + accent + '" stroke-width="2.5"/>'
            '<text x="32" y="38" text-anchor="middle" font-family="Arial,sans-serif" '
            'font-size="20" font-weight="800" fill="' + accent + '">' + label + '</text></svg>'
        )
        return svg.encode("utf-8")

    @router.get("/icon/{symbol}")
    async def get_mexc_coin_icon(symbol: str):
        sym = _clean_sym(symbol)
        if not sym:
            svg_bytes = _build_svg_badge("AX")
            return Response(
                content=svg_bytes,
                media_type="image/svg+xml",
                headers={"Cache-Control": "public, max-age=86400, immutable"},
            )
        now = time.time()
        cached = _ICON_BYTES_CACHE.get(sym)
        if cached and (now - cached[0]) < _ICON_CACHE_TTL:
            return Response(
                content=cached[1],
                media_type=cached[2],
                headers={"Cache-Control": "public, max-age=86400, immutable"},
            )

        wm = (_STATE.get("mexc_web_meta") or {}).get(sym) or {}
        fm = (_STATE.get("mexc_futures_meta") or {}).get(sym) or {}
        candidates: List[str] = []
        for raw_ic in (wm.get("icon"), fm.get("icon")):
            if raw_ic:
                candidates.append(raw_ic)
                if "public.mocortech.com/" in raw_ic:
                    fid = raw_ic.split("public.mocortech.com/")[-1]
                    candidates.append(f"https://www.mexc.com/api/file/download/{fid}")
                elif "/api/file/download/" in raw_ic:
                    fid = raw_ic.split("/api/file/download/")[-1]
                    candidates.append(f"https://public.mocortech.com/{fid}")
        if sym in KNOWN_COIN_LOGOS:
            candidates.append(KNOWN_COIN_LOGOS[sym])

        # Skip external HTTP calls for synthetic stock/ETF tickers without known MEXC icon (eliminates Render 404 storms)
        if not _is_synthetic_stock_sym(sym):
            candidates.extend([
                f"https://bin.bnbstatic.com/static/assets/logos/{sym}.png",
                f"https://assets.coincap.io/assets/icons/{sym.lower()}@2x.png",
            ])

        if candidates:
            async with httpx.AsyncClient(headers=HTTP_HEADERS, follow_redirects=True) as client:
                for url in dict.fromkeys(candidates):
                    try:
                        r = await client.get(url, timeout=2.5)
                        ctype = str(r.headers.get("content-type") or "")
                        if r.status_code == 200 and r.content and ("image" in ctype or len(r.content) > 120):
                            media = ctype.split(";")[0] if "image" in ctype else "image/png"
                            if len(_ICON_BYTES_CACHE) > 2500:
                                _ICON_BYTES_CACHE.clear()
                            _ICON_BYTES_CACHE[sym] = (now, r.content, media)
                            return Response(
                                content=r.content,
                                media_type=media,
                                headers={"Cache-Control": "public, max-age=86400, immutable"},
                            )
                    except Exception:
                        continue

        # Cache crisp SVG fallback (200 OK) so browsers cache it for 24h and never spam Render with 404 retries
        svg_bytes = _build_svg_badge(sym)
        if len(_ICON_BYTES_CACHE) > 2500:
            _ICON_BYTES_CACHE.clear()
        _ICON_BYTES_CACHE[sym] = (now, svg_bytes, "image/svg+xml")
        return Response(
            content=svg_bytes,
            media_type="image/svg+xml",
            headers={"Cache-Control": "public, max-age=86400, immutable"},
        )

    @router.get("/symbols")
    async def get_mexc_symbols(q: str = "", limit: int = 120):
        if not _STATE["spot_tickers"]:
            await sync_live_tickers(force=True)
        spot = get_cached_exchange_prices()
        web_meta = _STATE.get("mexc_web_meta") or {}
        term = str(q or "").strip().upper()
        items = list(spot.values())
        if term:
            items = [
                x for x in items
                if term in str(x.get("symbol") or "").upper()
                or term in str(x.get("pair") or "").upper()
                or term in str((web_meta.get(str(x.get("symbol") or "").upper()) or {}).get("fullName") or "").upper()
            ]
        items.sort(
            key=lambda x: (
                0 if x.get("override_active") else 1,
                0 if x.get("symbol") in PRIORITY_COINS else 1,
                PRIORITY_COINS.index(x["symbol"]) if x.get("symbol") in PRIORITY_COINS else 999,
                -float(x.get("volume") or 0),
            )
        )
        cap = min(2500, max(10, int(limit or 120)))
        out = []
        for x in items[:cap]:
            sym = str(x.get("symbol") or "").upper()
            wm = web_meta.get(sym) or {}
            out.append({
                **x,
                "name": wm.get("fullName") or sym,
                "image": wm.get("icon") or x.get("image") or _logo_for(sym),
            })
        return {"total": len(spot), "symbols": out}

    @router.get("/klines")
    async def get_mexc_klines(symbol: str = "BTC", interval: str = "1h", limit: int = 200):
        return await fetch_symbol_klines(symbol=symbol, interval=interval, limit=limit)

    @router.get("/depth")
    async def get_mexc_depth(symbol: str = "BTC", limit: int = 25):
        return await fetch_symbol_depth_and_trades(symbol=symbol, limit=limit)

    @router.get("/coin-info")
    async def get_mexc_coin_info(symbol: str = "BTC"):
        return await fetch_symbol_coin_info(symbol=symbol)

    @router.get("/trade-data")
    async def get_mexc_trade_data(symbol: str = "BTC", interval: str = "1d"):
        return await fetch_symbol_trade_data(symbol=symbol, interval=interval)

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

    @router.get("/fx-rates")
    async def get_mexc_fx_rates():
        rates = await fetch_live_fx_rates()
        return {"base": "USD", "rates": rates, "updated_at": _now_sa_str()}

    return router


router = create_mexc_router()
