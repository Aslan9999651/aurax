import time
import httpx
from fastapi import APIRouter

router = APIRouter()

_CACHE = {"ts": 0.0, "payload": None}
CACHE_TTL_SECONDS = 60.0


@router.get("/api/mexc/home-feed")
async def get_mexc_home_feed():
    now = time.time()
    if _CACHE["payload"] and (now - _CACHE["ts"]) < CACHE_TTL_SECONDS:
        return _CACHE["payload"]

    tickers = []
    listings = []
    articles = []

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "Accept": "application/json, text/plain, */*",
    }

    async with httpx.AsyncClient(timeout=8.0, headers=headers) as client:
        # 1) محاولة سحب الإعلانات / الأخبار من MEXC إن توفرت
        try:
            ann_resp = await client.get(
                "https://www.mexc.com/api/platform/support/v2/announcements",
                params={"page": 1, "limit": 8},
            )
            if ann_resp.status_code == 200:
                data_json = ann_resp.json()
                raw_items = (
                    data_json.get("data", {}).get("list")
                    or data_json.get("data", {}).get("items")
                    or data_json.get("data")
                    or []
                )
                if isinstance(raw_items, list):
                    for idx, item in enumerate(raw_items[:6]):
                        title = str(item.get("title") or item.get("name") or "").strip()
                        if not title:
                            continue
                        tickers.append({
                            "id": f"mexc-ann-tk-{idx}",
                            "textAr": f"MEXC: {title}",
                            "textEn": f"MEXC: {title}",
                            "target": "/markets",
                        })
                        articles.append({
                            "id": f"mexc-ann-{idx}",
                            "category": "notices" if "notice" in title.lower() or "إشعار" in title else "news",
                            "tag": "ترند" if idx < 2 else ("الأحدث" if idx < 4 else "مميز"),
                            "timeAr": "MEXC مباشر",
                            "timeEn": "MEXC Live",
                            "badgeAr": "MEXC إعلان",
                            "badgeEn": "MEXC NOTICE",
                            "titleAr": title,
                            "titleEn": title,
                            "summaryAr": str(item.get("summary") or "تحديث رسمي صادر عن منصة MEXC."),
                            "summaryEn": str(item.get("summary") or "Official update from MEXC."),
                            "pair": "BTC",
                            "target": "/markets",
                        })
        except Exception:
            pass

        # 2) سحب أحدث الأزواج الصاعدة والمدرجة من MEXC Ticker API
        try:
            t_resp = await client.get("https://api.mexc.com/api/v3/ticker/24hr")
            if t_resp.status_code == 200 and isinstance(t_resp.json(), list):
                usdt_pairs = [
                    x for x in t_resp.json()
                    if str(x.get("symbol", "")).endswith("USDT")
                    and float(x.get("lastPrice") or 0) > 0
                ]
                top_movers = sorted(
                    usdt_pairs,
                    key=lambda x: float(x.get("priceChangePercent") or 0),
                    reverse=True,
                )[:5]

                for idx, item in enumerate(top_movers[:3]):
                    sym = str(item["symbol"]).replace("USDT", "")
                    pct = float(item.get("priceChangePercent") or 0)
                    listings.append({
                        "id": f"mexc-lst-{idx}",
                        "pair": f"{sym}/USDT",
                        "chg": f"+{pct:.2f}%" if pct >= 0 else f"{pct:.2f}%",
                        "isUp": pct >= 0,
                        "target": f"/spot?symbol={sym}",
                    })

                for idx, item in enumerate(top_movers[:3]):
                    sym = str(item["symbol"]).replace("USDT", "")
                    pct = float(item.get("priceChangePercent") or 0)
                    price = float(item.get("lastPrice") or 0)
                    sign = "+" if pct >= 0 else ""
                    tickers.append({
                        "id": f"mexc-mkt-tk-{idx}",
                        "textAr": f"MEXC {sym}/USDT ({sign}{pct:.2f}%) — السعر {price:g}",
                        "textEn": f"MEXC {sym}/USDT ({sign}{pct:.2f}%) — Price {price:g}",
                        "target": f"/spot?symbol={sym}",
                    })
                    articles.append({
                        "id": f"mexc-lst-art-{idx}",
                        "category": "listings",
                        "tag": "الأحدث",
                        "timeAr": "مباشر",
                        "timeEn": "Live",
                        "badgeAr": "MEXC إدراج",
                        "badgeEn": "MEXC LISTING",
                        "titleAr": f"تحرك زوج {sym}/USDT على MEXC بنسبة {sign}{pct:.2f}%",
                        "titleEn": f"MEXC {sym}/USDT move at {sign}{pct:.2f}%",
                        "summaryAr": f"متابعة فورية لزوج {sym}/USDT وحجم التداول والسيولة.",
                        "summaryEn": f"Real-time tracking for {sym}/USDT volume and liquidity.",
                        "pair": sym if sym in {"BTC", "ETH", "SOL", "BNB", "XRP", "DOGE"} else "BTC",
                        "target": f"/spot?symbol={sym}",
                    })
        except Exception:
            pass

    payload = {
        "tickers": tickers or FALLBACK_MEXC_TICKERS,
        "listings": listings or FALLBACK_MEXC_LISTINGS,
        "articles": articles or FALLBACK_MEXC_ARTICLES,
    }
    _CACHE["ts"] = now
    _CACHE["payload"] = payload
    return payload
