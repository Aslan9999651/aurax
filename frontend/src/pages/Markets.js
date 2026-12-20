import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ScanLine,
  SlidersHorizontal,
  Star,
  ArrowUpDown,
  RefreshCw,
} from "lucide-react";
import { useCrypto, fmtNum } from "../context/CryptoContext";

const TOP_PILL_TABS = ["المفضلات", "العملات الرقمية", "التمويل التقليدي", "Alpha", "توقع"];
const SUB_MARKET_TABS = ["التداول الفوري", "USDⓢ-M", "COIN-M", "الخيارات"];
const FILTER_CHIPS = ["الكل", "bStocks", "tCommodities", "Solana", "WA", "Layer 1", "Meme", "DeFi"];

const CATS = {
  "Layer 1": ["BTC", "ETH", "SOL", "ADA", "AVAX", "NEAR", "APT", "TRX", "DOT", "SUI"],
  Meme: ["DOGE", "SHIB", "PEPE", "FLOKI", "BONK", "WIF"],
  DeFi: ["UNI", "LINK", "AAVE", "CRV", "MKR", "SUSHI"],
  Solana: ["SOL", "JUP", "RAY", "BONK", "WIF"],
  bStocks: ["COIN", "MSTR", "HOOD", "NVDA", "AAPL", "TSLA"],
  tCommodities: ["PAXG", "XAU", "XAG"],
  WA: ["TON", "NOT", "DOGS", "HMSTR"],
};

const TRADFI_ITEMS = [
  {
    id: "tradfi-nvda",
    symbol: "NVDA",
    name: "NVIDIA Corp",
    category: "stocks",
    price: 141.22,
    volume: 34690000000,
    chg: 2.5,
  },
  {
    id: "tradfi-mu",
    symbol: "MU",
    name: "Micron Technology",
    category: "stocks",
    price: 806.37,
    volume: 45540000000,
    chg: -6.21,
  },
  {
    id: "tradfi-aapl",
    symbol: "AAPL",
    name: "Apple Inc",
    category: "stocks",
    price: 337.76,
    volume: 23730000000,
    chg: 2.74,
  },
  {
    id: "tradfi-tsla",
    symbol: "TSLA",
    name: "Tesla Motors",
    category: "stocks",
    price: 393.33,
    volume: 14620000000,
    chg: 4.6,
  },
  {
    id: "tradfi-msft",
    symbol: "MSFT",
    name: "Microsoft Corp",
    category: "stocks",
    price: 452.15,
    volume: 12700000000,
    chg: 2.94,
  },
  {
    id: "tradfi-avgo",
    symbol: "AVGO",
    name: "Broadcom Inc",
    category: "stocks",
    price: 391.05,
    volume: 12550000000,
    chg: 0.51,
  },
  {
    id: "tradfi-amd",
    symbol: "AMD",
    name: "Advanced Micro Devices",
    category: "stocks",
    price: 512.84,
    volume: 12450000000,
    chg: 1.11,
  },
  {
    id: "tradfi-spy",
    symbol: "SPY",
    name: "SPDR S&P 500 ETF Trust",
    category: "etf",
    price: 604.12,
    volume: 19800000000,
    chg: 0.78,
  },
  {
    id: "tradfi-qqq",
    symbol: "QQQ",
    name: "Invesco QQQ Trust",
    category: "etf",
    price: 521.85,
    volume: 15200000000,
    chg: 1.32,
  },
];

const PRIORITY_COINS = [
  "BTC", "ETH", "BNB", "SOL", "XRP", "DOGE", "ADA", "TRX", "AVAX", "LINK",
  "DOT", "MATIC", "POL", "LTC", "BCH", "NEAR", "UNI", "ATOM", "APT", "SUI",
  "PEPE", "SHIB", "ARB", "OP", "FIL", "ETC", "XLM", "HBAR", "INJ", "TIA",
];

const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

const getMarketPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const formatCommaNum = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "0";
  return num
    .toLocaleString("en-US", {
      minimumFractionDigits: num < 1 ? 4 : num < 10 ? 3 : 2,
      maximumFractionDigits: num < 1 ? 4 : num < 10 ? 3 : 2,
    })
    .replace(".", ",");
};

async function fetchMarketSnapshot() {
  for (const base of MARKET_REST_BASES) {
    try {
      const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json)) return json;
      }
    } catch {
      // try next base
    }
  }
  return [];
}

export default function Markets() {
  const { markets = [], preferredCurrency, isSar, convertVal, fmtVal } = useCrypto();
  const [q, setQ] = useState("");
  const [topTab, setTopTab] = useState("العملات الرقمية");
  const [subTab, setSubTab] = useState("التداول الفوري");
  const [chip, setChip] = useState("الكل");
  const [tradfiSub, setTradfiSub] = useState("الأسهم");
  const [quoteFilter, setQuoteFilter] = useState("USDT");
  const [sortBy, setSortBy] = useState("default"); // default | volume | price | change
  const [sortDir, setSortDir] = useState("desc");
  const [streamMap, setStreamMap] = useState({});
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_favorites_v1") || "[]");
      return Array.isArray(saved) ? saved : ["BTC", "ETH", "SOL", "BNB"];
    } catch {
      return ["BTC", "ETH", "SOL", "BNB"];
    }
  });

  const pendingTickersRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectRef = useRef(null);
  const mountedRef = useRef(true);
  const nav = useNavigate();

  const toggleFav = (e, symUpper) => {
    e.stopPropagation();
    const clean = String(symUpper || "").toUpperCase();
    if (!clean) return;
    setFavorites((prev) => {
      const exists = prev.includes(clean);
      const next = exists ? prev.filter((item) => item !== clean) : [...prev, clean];
      try {
        localStorage.setItem("aurax_favorites_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
  };

  const flushTickers = useCallback(() => {
    rafRef.current = null;
    const batch = pendingTickersRef.current;
    const symbols = Object.keys(batch);
    if (!symbols.length) return;
    pendingTickersRef.current = {};

    setStreamMap((prev) => {
      const next = { ...prev };
      for (const sym of symbols) {
        const tick = batch[sym];
        const prevItem = next[sym];
        const base = sym.replace(/USDT$/, "");
        const price = Number(tick.c ?? prevItem?.live_price ?? 0);
        const openPrice = Number(tick.o ?? prevItem?.openPrice ?? price);
        const high = Number(tick.h ?? prevItem?.high_24h ?? price);
        const low = Number(tick.l ?? prevItem?.low_24h ?? price);
        const quoteVolume = Number(tick.q ?? prevItem?.total_volume ?? 0);
        const pctChange =
          openPrice > 0
            ? ((price - openPrice) / openPrice) * 100
            : Number(prevItem?.price_change_percentage_24h ?? 0);

        next[sym] = {
          id: prevItem?.id || base.toLowerCase(),
          symbol: base.toLowerCase(),
          pair: sym,
          name: prevItem?.name || base,
          image: prevItem?.image || "",
          live_price: price > 0 ? price : prevItem?.live_price || 0,
          current_price: price > 0 ? price : prevItem?.current_price || 0,
          openPrice,
          high_24h: high,
          low_24h: low,
          total_volume: quoteVolume,
          price_change_percentage_24h: pctChange,
        };
      }
      return next;
    });
  }, []);

  const loadInitial = useCallback(async () => {
    setLoadingFeed(true);
    const metaBySymbol = {};
    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (sym) {
        metaBySymbol[`${sym}USDT`] = m;
      }
    });

    const list = await fetchMarketSnapshot();
    if (!mountedRef.current) return;
    if (!list.length) {
      setLoadingFeed(false);
      return;
    }

    const built = {};
    for (const item of list) {
      const pair = String(item?.symbol || "").toUpperCase();
      if (!pair.endsWith("USDT")) continue;
      const base = pair.replace(/USDT$/, "");
      const price = Number(item.lastPrice || 0);
      if (!Number.isFinite(price) || price <= 0) continue;
      const meta = metaBySymbol[pair];

      built[pair] = {
        id: meta?.id || base.toLowerCase(),
        symbol: base.toLowerCase(),
        pair,
        name: meta?.name || base,
        image: meta?.image || "",
        live_price: price,
        current_price: price,
        openPrice: Number(item.openPrice || price),
        high_24h: Number(item.highPrice || price),
        low_24h: Number(item.lowPrice || price),
        total_volume: Number(item.quoteVolume || 0),
        price_change_percentage_24h: Number(item.priceChangePercent || 0),
      };
    }
    setStreamMap(built);
    setLoadingFeed(false);
  }, [markets]);

  useEffect(() => {
    mountedRef.current = true;

    const connectWs = () => {
      if (!mountedRef.current) return;
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
      wsRef.current = ws;

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const parsed = JSON.parse(event.data);
          const arr = Array.isArray(parsed?.data) ? parsed.data : [];
          for (const t of arr) {
            if (t?.s && String(t.s).endsWith("USDT")) {
              pendingTickersRef.current[String(t.s).toUpperCase()] = t;
            }
          }
          if (!rafRef.current) {
            rafRef.current = window.requestAnimationFrame(flushTickers);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        reconnectRef.current = window.setTimeout(connectWs, 2000);
      };
    };

    loadInitial();
    connectWs();

    return () => {
      mountedRef.current = false;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [flushTickers, loadInitial]);

  const combinedMarkets = useMemo(() => {
    const merged = new Map();

    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (!sym) return;
      const pair = `${sym}USDT`;
      merged.set(pair, {
        ...m,
        symbol: sym.toLowerCase(),
        pair,
      });
    });

    Object.entries(streamMap).forEach(([pair, bItem]) => {
      const existing = merged.get(pair);
      merged.set(pair, {
        ...(existing || {}),
        ...bItem,
        name: existing?.name || bItem.name,
        image: existing?.image || bItem.image,
      });
    });

    return Array.from(merged.values()).sort((a, b) => {
      const sa = String(a?.symbol || "").toUpperCase();
      const sb = String(b?.symbol || "").toUpperCase();
      const ia = PRIORITY_COINS.indexOf(sa);
      const ib = PRIORITY_COINS.indexOf(sb);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return Number(b?.total_volume || 0) - Number(a?.total_volume || 0);
    });
  }, [markets, streamMap]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();

    if (topTab === "التمويل التقليدي") {
      let tfItems = TRADFI_ITEMS.filter((item) => {
        if (tradfiSub === "صناديق المؤشرات المتداولة (ETF)") {
          return item.category === "etf";
        }
        return true;
      }).map((item) => ({
        id: item.id,
        symbol: item.symbol.toLowerCase(),
        pair: item.symbol,
        name: item.name,
        image: "",
        live_price: item.price,
        current_price: item.price,
        total_volume: item.volume,
        price_change_percentage_24h: item.chg,
        isTradFi: true,
      }));

      if (term) {
        tfItems = tfItems.filter(
          (m) =>
            (m.symbol || "").toLowerCase().includes(term) ||
            (m.name || "").toLowerCase().includes(term)
        );
      }

      if (sortBy !== "default") {
        const dir = sortDir === "asc" ? 1 : -1;
        tfItems.sort((a, b) => {
          if (sortBy === "price") return (getMarketPrice(a) - getMarketPrice(b)) * dir;
          if (sortBy === "change")
            return (Number(a.price_change_percentage_24h || 0) - Number(b.price_change_percentage_24h || 0)) * dir;
          return (Number(a.total_volume || 0) - Number(b.total_volume || 0)) * dir;
        });
      }
      return tfItems;
    }

    let items = [...combinedMarkets];

    if (quoteFilter === "USDT") {
      items = items.filter((m) => (m.symbol || "").toLowerCase() !== "usdt");
    }

    if (topTab === "Alpha") {
      items = items
        .filter((m) => getMarketPrice(m) > 0 && Number(m.price_change_percentage_24h || 0) > 0)
        .sort((a, b) => Number(b.price_change_percentage_24h || 0) - Number(a.price_change_percentage_24h || 0));
    } else if (topTab === "المفضلات") {
      const favSet = new Set(favorites.map((s) => s.toUpperCase()));
      items = items.filter((m) => favSet.has((m.symbol || "").toUpperCase()));
    } else if (topTab === "توقع") {
      items = items.filter((m) => Math.abs(Number(m.price_change_percentage_24h || 0)) >= 1.5);
    }

    if (CATS[chip]) {
      const allowed = CATS[chip];
      items = items.filter((m) => allowed.includes((m.symbol || "").toUpperCase()));
    }

    if (subTab === "COIN-M") {
      const coinMSet = new Set(["BTC", "ETH", "SOL", "BNB", "XRP", "ADA", "LINK", "DOT"]);
      items = items.filter((m) => coinMSet.has((m.symbol || "").toUpperCase()));
    }

    if (term) {
      items = items.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(term) ||
          (m.name || "").toLowerCase().includes(term)
      );
    }

    if (sortBy !== "default") {
      const dir = sortDir === "asc" ? 1 : -1;
      items.sort((a, b) => {
        if (sortBy === "price") return (getMarketPrice(a) - getMarketPrice(b)) * dir;
        if (sortBy === "change")
          return (Number(a.price_change_percentage_24h || 0) - Number(b.price_change_percentage_24h || 0)) * dir;
        return (Number(a.total_volume || 0) - Number(b.total_volume || 0)) * dir;
      });
    }

    return term ? items : items.slice(0, 500);
  }, [
    q,
    topTab,
    tradfiSub,
    combinedMarkets,
    quoteFilter,
    favorites,
    chip,
    subTab,
    sortBy,
    sortDir,
  ]);

  const openChart = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (m.isTradFi) {
      nav(`/chart?symbol=${sym}&market=tradfi`);
    } else if (subTab === "USDⓢ-M" || subTab === "COIN-M") {
      nav(`/futures?symbol=${sym}`);
    } else {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    }
  };

  const quoteCode = isSar ? "SAR" : quoteFilter;

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      <div className="max-w-[1200px] mx-auto px-3.5 pt-3 space-y-3">
        {/* Top Search */}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <Search
              size={16}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--ax-text3)] pointer-events-none"
            />
            <input
              data-testid="markets-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث عن جميع العملات والاتجاهات..."
              className="w-full h-10 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl pr-10 pl-9 text-xs text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[var(--ax-amber)] outline-none"
            />
            <ScanLine
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)] pointer-events-none"
            />
          </div>

          <button
            type="button"
            onClick={loadInitial}
            title="تحديث بيانات السوق"
            className="p-2.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
          >
            <RefreshCw size={14} className={loadingFeed ? "animate-spin" : ""} />
          </button>

          <span className="text-[11px] px-2.5 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] mono text-[var(--ax-amber)] font-bold shrink-0">
            {preferredCurrency}
          </span>
        </div>

        {/* Main Market Tabs */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
          {TOP_PILL_TABS.map((t) => {
            const active = topTab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTopTab(t)}
                data-testid={`market-tab-${t}`}
                className={`pb-1 whitespace-nowrap transition relative ${
                  active
                    ? "text-[var(--ax-text)] text-sm font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {t}
                {active && (
                  <span className="absolute -bottom-2 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Sub-mode Row */}
        {topTab === "التمويل التقليدي" ? (
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar text-xs font-bold py-0.5">
            {["الأسهم", "صناديق المؤشرات المتداولة (ETF)"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTradfiSub(s)}
                className={`px-2.5 py-1 rounded-lg transition whitespace-nowrap ${
                  tradfiSub === s
                    ? "bg-[var(--ax-s2)] text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-xs font-bold py-0.5">
            <div className="flex items-center gap-4 whitespace-nowrap">
              {SUB_MARKET_TABS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubTab(s)}
                  className={`transition ${
                    subTab === s
                      ? "text-[var(--ax-text)] font-extrabold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Filter Chips Row */}
        {topTab !== "التمويل التقليدي" && (
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-xs py-1">
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() => setQuoteFilter((prev) => (prev === "USDT" ? "ALL" : "USDT"))}
                className="inline-flex items-center gap-1 font-bold text-[var(--ax-text)] bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 py-1 rounded-lg"
              >
                <SlidersHorizontal size={12} />
                <span className="mono">{quoteCode} ▾</span>
              </button>

              {FILTER_CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChip(c)}
                  className={`px-2 py-1 rounded-lg font-bold transition ${
                    chip === c
                      ? "bg-[var(--ax-s2)] text-[var(--ax-text)]"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Column Sort Headers */}
        <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-2 pt-1 border-b border-[var(--ax-border)] pb-2">
          <button
            type="button"
            onClick={() => handleSort("volume")}
            className="inline-flex items-center gap-1 hover:text-[var(--ax-text)]"
          >
            <span>الاسم / الحجم ({list.length})</span>
            <ArrowUpDown size={11} />
          </button>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleSort("price")}
              className="inline-flex items-center gap-1 hover:text-[var(--ax-text)]"
            >
              <span>آخر سعر</span>
              <ArrowUpDown size={11} />
            </button>
            <button
              type="button"
              onClick={() => handleSort("change")}
              className="inline-flex items-center gap-1 hover:text-[var(--ax-text)]"
            >
              <span>التغير خلال 24 ساعة</span>
              <ArrowUpDown size={11} />
            </button>
          </div>
        </div>

        {/* Markets Rows */}
        <div className="divide-y divide-[var(--ax-border)]/70">
          {list.map((m, i) => {
            const chg = Number(m.price_change_percentage_24h || 0);
            const isUp = chg >= 0;
            const price = getMarketPrice(m);
            const sym = (m.symbol || "").toUpperCase();
            const displayPrice = isSar ? convertVal(price) : price;
            const levTag = i % 5 === 0 ? "10x" : "5x";
            const isFav = favorites.includes(sym);

            return (
              <div
                key={m.pair || m.id || sym || i}
                onClick={() => openChart(m)}
                className="py-3 px-2 flex items-center justify-between gap-2.5 hover:bg-[var(--ax-s1)] transition-colors cursor-pointer rounded-xl"
                data-testid={`market-row-${m.id || sym}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => toggleFav(e, sym)}
                    aria-label="المفضلة"
                    className="text-[var(--ax-text3)] hover:text-[var(--ax-amber)] shrink-0"
                  >
                    <Star
                      size={13}
                      className={isFav ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]" : ""}
                    />
                  </button>

                  {m.image ? (
                    <img
                      src={m.image}
                      alt={sym}
                      className="w-8 h-8 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center justify-center text-[10px] font-extrabold mono shrink-0">
                      {sym.slice(0, 2)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {!m.isTradFi && (
                        <span className="px-1.5 py-0.2 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono text-[var(--ax-text2)]">
                          {levTag}
                        </span>
                      )}
                      <span className="font-heading font-extrabold text-sm text-[var(--ax-text)] mono truncate">
                        {m.isTradFi ? sym : `${quoteCode} / ${sym}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)] flex items-center gap-1.5 mt-0.5 truncate">
                      <span className="mono">{fmtNum(m.total_volume)}</span>
                      <span>|</span>
                      <span className="truncate">{m.name}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-left">
                    <div className="font-mono font-extrabold text-sm text-[var(--ax-text)]">
                      {formatCommaNum(displayPrice)}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ax-text3)]">
                      {isSar ? `${fmtVal(price)}` : `$${fmtNum(price)}`}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (m.isTradFi) {
                        nav(`/chart?symbol=${sym}&market=tradfi`);
                      } else {
                        nav(`/spot?coin=${m.id || sym.toLowerCase()}&symbol=${sym}`);
                      }
                    }}
                    data-testid={`trade-btn-${m.id || sym}`}
                    className={`min-w-[72px] h-7 px-2 rounded-md font-mono text-xs font-extrabold flex items-center justify-center transition ${
                      isUp
                        ? "bg-[var(--ax-green)] text-white"
                        : "bg-[var(--ax-red)] text-white"
                    }`}
                  >
                    {isUp ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {!list.length && (
          <div className="text-center py-12 text-[var(--ax-text3)]">لا توجد نتائج</div>
        )}
      </div>
    </div>
  );
}
