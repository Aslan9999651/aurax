import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, MexcCurrencySheet, StableCoinIcon } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import {
  Search,
  User,
  Gift,
  Headphones,
  MessageSquare,
  Wallet,
  ArrowLeftRight,
  Coins,
  Percent,
  Award,
  Flame,
  TrendingUp,
  Users,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Bell,
  Star,
  X,
  ExternalLink,
  RefreshCw,
  Ticket,
  Box,
  Compass,
  Zap,
  SlidersHorizontal,
  Send,
  ShieldCheck,
  Clock,
} from "lucide-react";

const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];
const BINANCE_WS_URL = "wss://stream.binance.com:9443/stream?streams=!miniTicker@arr";

const API_BASE = String(
  process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || ""
).replace(/\/$/, "");
const MEXC_FEED_ENDPOINT = `${API_BASE}/api/mexc/home-feed`;
const MEXC_TICKERS_ENDPOINT = `${API_BASE}/api/mexc/tickers`;

function getBackendWsUrl() {
  try {
    if (API_BASE) {
      return `${API_BASE.replace(/^http/i, "ws")}/api/ws`;
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/api/ws`;
  } catch {
    return "";
  }
}

const KNOWN_COIN_IMAGES = {
  BTC: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
  ETH: "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
  XAUT: "https://assets.coingecko.com/coins/images/10481/small/Tether_Gold.png",
  PAXG: "https://assets.coingecko.com/coins/images/9519/small/paxg.png",
  ZEC: "https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png",
  SOL: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
  KAS: "https://assets.coingecko.com/coins/images/25751/small/kaspa-icon-exchanges.png",
  BNB: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
  XRP: "https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png",
  DOGE: "https://assets.coingecko.com/coins/images/5/small/dogecoin.png",
  USDC: "https://assets.coingecko.com/coins/images/6319/small/USD_Coin_icon.png",
  TRB: "https://assets.coingecko.com/coins/images/9644/small/Blk_icon_current.png",
  STRK: "https://assets.coingecko.com/coins/images/26433/small/starknet.png",
  INJ: "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png",
  ADA: "https://assets.coingecko.com/coins/images/975/small/cardano.png",
  AVAX: "https://assets.coingecko.com/coins/images/12559/small/Avalanche_Circle_RedWhite_Trans.png",
  LINK: "https://assets.coingecko.com/coins/images/877/small/chainlink-new-logo.png",
  SUI: "https://assets.coingecko.com/coins/images/26375/small/sui-ocean-square.png",
  PEPE: "https://assets.coingecko.com/coins/images/29850/small/pepe-token.jpeg",
  TRX: "https://assets.coingecko.com/coins/images/1094/small/tron-logo.png",
  LTC: "https://assets.coingecko.com/coins/images/2/small/litecoin.png",
  DOT: "https://assets.coingecko.com/coins/images/12171/small/polkadot.png",
  NEAR: "https://assets.coingecko.com/coins/images/10365/small/near.jpg",
  APT: "https://assets.coingecko.com/coins/images/26455/small/aptos_round.png",
  UNI: "https://assets.coingecko.com/coins/images/12504/small/uniswap-logo.png",
  TON: "https://assets.coingecko.com/coins/images/17980/small/ton_symbol.png",
  ARB: "https://assets.coingecko.com/coins/images/16547/small/photo_2023-03-29_21.47.00.jpeg",
  OP: "https://assets.coingecko.com/coins/images/25244/small/Optimism.png",
  FET: "https://assets.coingecko.com/coins/images/5681/small/Fetch.jpg",
  RENDER: "https://assets.coingecko.com/coins/images/11636/small/rndr.png",
  TAO: "https://assets.coingecko.com/coins/images/28452/small/ARUsPeNQ_400x400.jpeg",
  WLD: "https://assets.coingecko.com/coins/images/31069/small/worldcoin.jpeg",
};

const DISPLAY_PAIR_LABELS = {
  XAUT: "GOLD(XAUT)",
  PAXG: "GOLD(XAU)",
};

const HOT_FLAME_COINS = new Set(["BTC", "ETH", "XAUT", "PAXG", "ZEC", "SOL", "KAS", "INJ"]);

const DEFAULT_WIDGETS = {
  sentiment: true,
  events: true,
  promos: true,
  markets: true,
  news: true,
};

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function CoinAvatar({ symbol, image, sizeClass = "w-7 h-7" }) {
  const cleanSym = String(symbol || "CO").toUpperCase();
  const pxSize = sizeClass.includes("w-9")
    ? 36
    : sizeClass.includes("w-8")
    ? 32
    : sizeClass.includes("w-6")
    ? 24
    : sizeClass.includes("w-5")
    ? 20
    : sizeClass.includes("w-4")
    ? 16
    : 28;
  const extraClass = sizeClass
    .split(/\s+/)
    .filter((cls) => cls && !/^[wh]-\d+$/.test(cls))
    .join(" ");
  return (
    <StableCoinIcon
      symbol={cleanSym}
      image={image || KNOWN_COIN_IMAGES[cleanSym] || ""}
      size={pxSize}
      className={extraClass}
    />
  );
}

function formatPrice(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1000) {
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (n >= 10) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00");
  if (n >= 0.01) return n.toFixed(5).replace(/0+$/, "");
  return n.toFixed(6);
}

function formatSignedPct(val) {
  const n = Number(val || 0);
  const safe = Number.isFinite(n) ? n : 0;
  if (Math.abs(safe) < 0.005) return "0.00%";
  const sign = safe > 0 ? "+" : "-";
  return `${sign}${Math.abs(safe).toFixed(2)}%`;
}

function buildSmoothWavePath(history = [], changePct = 0, width = 76, height = 22) {
  const validPts = Array.isArray(history)
    ? history.map(Number).filter((v) => Number.isFinite(v) && v > 0)
    : [];
  const pct = Number(changePct || 0);

  let series = validPts.length >= 6 ? validPts.slice(-24) : [];
  if (series.length < 6) {
    const base = validPts.length ? validPts[validPts.length - 1] : 100;
    const dir = pct >= 0 ? 1 : -1;
    const amp = Math.max(0.4, Math.min(4.5, Math.abs(pct) || 0.8));
    const offsets = [
      -0.85, -0.55, -0.72, -0.35, -0.48, -0.18,
      -0.30, 0.05, -0.12, 0.22, 0.10, 0.38,
      0.24, 0.55, 0.42, 0.78, 0.65, 1.0,
    ];
    series = offsets.map((k) => base * (1 + (dir * amp * k) / 100));
  }

  const minV = Math.min(...series);
  const maxV = Math.max(...series);
  const span = maxV - minV;

  const coords = series.map((v, i) => {
    const x = (i / Math.max(1, series.length - 1)) * width;
    const norm = span > 1e-12 ? (v - minV) / span : 0.5;
    const y = height - 3 - norm * (height - 6);
    return [x, y];
  });

  if (coords.length < 2) return "";
  let d = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
  for (let i = 1; i < coords.length - 1; i += 1) {
    const cx = coords[i][0];
    const cy = coords[i][1];
    const mx = (coords[i][0] + coords[i + 1][0]) / 2;
    const my = (coords[i][1] + coords[i + 1][1]) / 2;
    d += ` Q${cx.toFixed(1)},${cy.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
  }
  const last = coords[coords.length - 1];
  d += ` L${last[0].toFixed(1)},${last[1].toFixed(1)}`;
  return d;
}

function SparkWave({ history, changePct, width = 76, height = 22 }) {
  const pct = Number(changePct || 0);
  const strokeColor =
    Math.abs(pct) < 0.005
      ? "var(--ax-text3)"
      : pct > 0
      ? "var(--ax-green, #16C784)"
      : "var(--ax-red, #EA3943)";
  const d = useMemo(
    () => buildSmoothWavePath(history, pct, width, height),
    [history, pct, width, height]
  );

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ transition: "stroke 240ms ease" }}
      />
    </svg>
  );
}

function SentimentGauge({ pct = 71, isEn = false }) {
  const [animatedPct, setAnimatedPct] = useState(pct);
  const animatedPctRef = useRef(pct);

  useEffect(() => {
    const target = Math.max(5, Math.min(98, Math.round(Number(pct) || 50)));
    let rafId = null;
    const startVal = animatedPctRef.current;
    const delta = target - startVal;
    const duration = 420;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + delta * eased);
      animatedPctRef.current = nextVal;
      setAnimatedPct(nextVal);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pct]);

  const isBull = animatedPct >= 50;
  const accent = isBull ? "var(--ax-green, #16C784)" : "var(--ax-red, #EA3943)";
  const labelText = isBull
    ? isEn
      ? "Bullish Sentiment"
      : "معنويات صاعدة"
    : isEn
    ? "Bearish Sentiment"
    : "معنويات هابطة";

  const r = 42;
  const cx = 56;
  const cy = 50;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - animatedPct / 100);

  return (
    <div className="flex flex-col items-center justify-center shrink-0 select-none">
      <div className="relative w-[112px] h-[58px] flex items-end justify-center">
        <svg width="112" height="58" viewBox="0 0 112 58" className="overflow-visible">
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="var(--ax-border)"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={accent}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            style={{
              strokeDashoffset: dashOffset,
              stroke: accent,
              transition: "stroke-dashoffset 320ms ease, stroke 240ms ease",
            }}
          />
        </svg>
        <span
          dir="ltr"
          style={{ color: accent }}
          className="absolute inset-x-0 bottom-2 text-center text-base font-extrabold mono leading-none"
        >
          {animatedPct}%
        </span>
      </div>
      <span className="text-[11px] font-bold text-[var(--ax-text3)] -mt-1 leading-tight">
        {labelText}
      </span>
    </div>
  );
}

const FALLBACK_TICKERS = [
  {
    id: "tk-init-1",
    textAr: "نشاط حاملي البيتكوين طويلي الأجل يسجل مستويات قياسية مع متابعة فورية لسيولة MEXC و Binance",
    textEn: "Long-term BTC holder activity hits elevated levels with live MEXC & Binance sync",
    target: "/futures?symbol=BTC",
  },
];

const FALLBACK_LISTINGS = [
  { id: "lst-1", symbol: "TRB", pair: "TRB/USDT", chg: "0.00%", isUp: true, target: "/spot?symbol=TRB" },
  { id: "lst-2", symbol: "INJ", pair: "INJ/USDT", chg: "+0.54%", isUp: true, target: "/spot?symbol=INJ" },
  { id: "lst-3", symbol: "KAS", pair: "KAS/USDT", chg: "+1.15%", isUp: true, target: "/spot?symbol=KAS" },
];

export default function Home() {
  const { markets = [], mexcNewListings = [], assetUnit = "USDT", sarRate = 3.75, convertVal, fmtFiat, fmtAssetUnit } = useCrypto();
  const { user, refresh, isEn } = useAuth();
  const navigate = useNavigate();

  const kycStatus = useMemo(() => {
    if (!user) return "guest";
    if (user.role === "admin") return "verified";
    return String(user.kyc_status || "unverified").toLowerCase();
  }, [user]);
  const isKycLocked = Boolean(user && kycStatus !== "verified");

  const newsSectionRef = useRef(null);
  const userIdRef = useRef(user?.user_id || "");
  userIdRef.current = user?.user_id || "";

  // Core UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [hideBalance, setHideBalance] = useState(false);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [quickPage, setQuickPage] = useState(0);
  const [listingPage, setListingPage] = useState(0);
  const [listingPaused, setListingPaused] = useState(false);
  const listingTouchStartXRef = useRef(0);
  const [hotIdx, setHotIdx] = useState(0);
  const [tickerBarIdx, setTickerBarIdx] = useState(0);
  const [eventIdx, setEventIdx] = useState(0);
  const [showBreakingBar, setShowBreakingBar] = useState(true);

  // Market table tabs
  const [marketCategory, setMarketCategory] = useState("trending");
  const [marketMode, setMarketMode] = useState("spot");
  const [showAllRows, setShowAllRows] = useState(false);
  const [favorites, setFavorites] = useState(() =>
    loadJsonStorage("aurax_home_favs", ["BTC", "ETH", "XAUT", "SOL", "ZEC", "KAS"])
  );

  // News & Feed tabs
  const [feedTab, setFeedTab] = useState("news");
  const [newsFilter, setNewsFilter] = useState("الأحدث");
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [hasNewAlertDot, setHasNewAlertDot] = useState(false);

  // Widget customizer
  const [widgetModalOpen, setWidgetModalOpen] = useState(false);
  const [widgets, setWidgets] = useState(() =>
    loadJsonStorage("aurax_home_widgets", DEFAULT_WIDGETS)
  );

  // Live flash direction map { SYM: 'up' | 'down' }
  const [flashMap, setFlashMap] = useState({});
  const prevPricesRef = useRef({});
  const flashClearTimersRef = useRef({});

  // Live data maps (Binance WS + MEXC Spot/Futures WS + Live Feed)
  const [binanceMap, setBinanceMap] = useState({});
  const [mexcSpotMap, setMexcSpotMap] = useState({});
  const [mexcFuturesMap, setMexcFuturesMap] = useState({});
  const [mexcFeed, setMexcFeed] = useState({
    updated_at: "",
    hot_search: ["ZEC", "STRK", "BTC", "ETH", "SOL", "XAUT"],
    sentiment: null,
    tickers: FALLBACK_TICKERS,
    listings: FALLBACK_LISTINGS,
    events: [],
    announcements: [],
    highlights_24h: [],
    articles: [],
  });

  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const binanceWsRef = useRef(null);
  const backendWsRef = useRef(null);
  const reconnectBinanceRef = useRef(null);
  const reconnectBackendRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    try {
      localStorage.setItem("aurax_home_favs", JSON.stringify(favorites));
    } catch {
      // ignore storage errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem("aurax_home_widgets", JSON.stringify(widgets));
    } catch {
      // ignore storage errors
    }
  }, [widgets]);

  const triggerPriceFlashes = useCallback((priceUpdates) => {
    if (!priceUpdates || !mountedRef.current) return;
    const changes = {};
    for (const [sym, nextP] of Object.entries(priceUpdates)) {
      const p = Number(nextP || 0);
      if (!Number.isFinite(p) || p <= 0) continue;
      const oldP = prevPricesRef.current[sym];
      if (oldP && Math.abs(p - oldP) / oldP > 0.00005) {
        changes[sym] = p > oldP ? "up" : "down";
      }
      prevPricesRef.current[sym] = p;
    }
    const keys = Object.keys(changes);
    if (!keys.length) return;

    setFlashMap((prev) => ({ ...prev, ...changes }));
    keys.forEach((sym) => {
      if (flashClearTimersRef.current[sym]) {
        window.clearTimeout(flashClearTimersRef.current[sym]);
      }
      flashClearTimersRef.current[sym] = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setFlashMap((prev) => {
          if (!prev[sym]) return prev;
          const copy = { ...prev };
          delete copy[sym];
          return copy;
        });
      }, 550);
    });
  }, []);

  const toggleFavorite = useCallback((sym, e) => {
    if (e) e.stopPropagation();
    const clean = String(sym || "").toUpperCase();
    if (!clean) return;
    setFavorites((prev) =>
      prev.includes(clean) ? prev.filter((x) => x !== clean) : [clean, ...prev]
    );
  }, []);

  const applyFeedPayload = useCallback(
    (data) => {
      if (!data || typeof data !== "object" || !mountedRef.current) return;
      if (data.spot_tickers && typeof data.spot_tickers === "object") {
        const flashInput = {};
        Object.entries(data.spot_tickers).forEach(([s, item]) => {
          if (item?.price) flashInput[s] = item.price;
        });
        triggerPriceFlashes(flashInput);
        setMexcSpotMap((prev) => ({ ...prev, ...data.spot_tickers }));
      }
      if (data.futures_tickers && typeof data.futures_tickers === "object") {
        setMexcFuturesMap((prev) => ({ ...prev, ...data.futures_tickers }));
      }
      setMexcFeed((prev) => ({
        updated_at: data.updated_at || prev.updated_at,
        hot_search:
          Array.isArray(data.hot_search) && data.hot_search.length
            ? data.hot_search
            : prev.hot_search,
        sentiment: data.sentiment || prev.sentiment,
        tickers:
          Array.isArray(data.tickers) && data.tickers.length ? data.tickers : prev.tickers,
        listings:
          Array.isArray(data.listings) && data.listings.length ? data.listings : prev.listings,
        events: Array.isArray(data.events) ? data.events : prev.events,
        announcements: Array.isArray(data.announcements)
          ? data.announcements
          : prev.announcements,
        highlights_24h: Array.isArray(data.highlights_24h)
          ? data.highlights_24h
          : prev.highlights_24h,
        articles:
          Array.isArray(data.articles) && data.articles.length ? data.articles : prev.articles,
      }));
    },
    [triggerPriceFlashes]
  );

  const flushBinanceTickers = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

    const flashInput = {};
    setBinanceMap((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const t = batch[pair];
        const sym = pair.replace(/USDT$/, "");
        const old = next[sym] || {};
        const price = Number(t.c ?? old.price ?? 0);
        const openPrice = Number(t.o ?? old.openPrice ?? price);
        const pct =
          openPrice > 0
            ? ((price - openPrice) / openPrice) * 100
            : Number(t.P ?? old.change24h ?? 0);
        const vol = Number(t.q ?? old.volume ?? 0);
        if (price > 0) flashInput[sym] = price;

        next[sym] = {
          symbol: sym,
          price: price > 0 ? price : old.price || 0,
          openPrice,
          change24h: pct,
          volume: vol > 0 ? vol : old.volume || 0,
        };
      }
      return next;
    });
    triggerPriceFlashes(flashInput);
  }, [triggerPriceFlashes]);

  const syncBinanceRest = useCallback(async () => {
    for (const base of BINANCE_REST_BASES) {
      try {
        const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
        if (!res.ok) continue;
        const arr = await res.json();
        if (!mountedRef.current || !Array.isArray(arr)) return;
        const map = {};
        for (const item of arr) {
          const pair = String(item?.symbol || "").toUpperCase();
          if (!pair.endsWith("USDT")) continue;
          const sym = pair.replace(/USDT$/, "");
          const price = Number(item.lastPrice || 0);
          const openPrice = Number(item.openPrice || price);
          if (!Number.isFinite(price) || price <= 0) continue;
          map[sym] = {
            symbol: sym,
            price,
            openPrice,
            change24h: Number(item.priceChangePercent || 0),
            volume: Number(item.quoteVolume || 0),
          };
        }
        setBinanceMap(map);
        return;
      } catch {
        // try fallback base
      }
    }
  }, []);

  const syncMexcFullFeed = useCallback(async () => {
    try {
      const res = await fetch(MEXC_FEED_ENDPOINT, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      applyFeedPayload(data);
    } catch {
      // keep previous feed
    }
  }, [applyFeedPayload]);

  const syncMexcFastTickers = useCallback(async () => {
    try {
      const res = await fetch(MEXC_TICKERS_ENDPOINT, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      applyFeedPayload(data);
    } catch {
      // ignore transient network errors
    }
  }, [applyFeedPayload]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([syncBinanceRest(), syncMexcFullFeed()]);
    if (mountedRef.current) setRefreshing(false);
  }, [syncBinanceRest, syncMexcFullFeed]);

  // Live sockets & polling lifecycle
  useEffect(() => {
    mountedRef.current = true;
    const flashTimers = flashClearTimersRef.current;
    refreshAll();

    const fastTickTimer = window.setInterval(syncMexcFastTickers, 10000);
    const fullFeedTimer = window.setInterval(syncMexcFullFeed, 35000);

    const connectBinanceWs = () => {
      if (!mountedRef.current) return;
      try {
        const ws = new WebSocket(BINANCE_WS_URL);
        binanceWsRef.current = ws;

        ws.onmessage = (evt) => {
          if (!mountedRef.current) return;
          try {
            const parsed = JSON.parse(evt.data);
            const arr = Array.isArray(parsed?.data) ? parsed.data : [];
            for (const t of arr) {
              if (t?.s && String(t.s).endsWith("USDT")) {
                pendingRef.current[String(t.s).toUpperCase()] = t;
              }
            }
            if (!rafRef.current) {
              rafRef.current = window.requestAnimationFrame(flushBinanceTickers);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (!mountedRef.current) return;
          reconnectBinanceRef.current = window.setTimeout(connectBinanceWs, 2500);
        };
      } catch {
        reconnectBinanceRef.current = window.setTimeout(connectBinanceWs, 4000);
      }
    };

    const connectBackendWs = () => {
      const wsUrl = getBackendWsUrl();
      if (!mountedRef.current || !wsUrl) return;
      try {
        const ws = new WebSocket(wsUrl);
        backendWsRef.current = ws;

        ws.onmessage = (evt) => {
          if (!mountedRef.current) return;
          try {
            const msg = JSON.parse(evt.data);
            if (msg?.type === "mexc_tickers_tick" && msg.payload) {
              applyFeedPayload(msg.payload);
              if (Array.isArray(msg.new_listings_detected) && msg.new_listings_detected.length) {
                setHasNewAlertDot(true);
              }
            } else if (msg?.type === "mexc_live_update" && msg.payload) {
              applyFeedPayload(msg.payload);
              setHasNewAlertDot(true);
            } else if (
              msg?.type === "kyc_status_updated" &&
              userIdRef.current &&
              msg.target_user_id === userIdRef.current &&
              typeof refresh === "function"
            ) {
              refresh();
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (!mountedRef.current) return;
          reconnectBackendRef.current = window.setTimeout(connectBackendWs, 3000);
        };
      } catch {
        reconnectBackendRef.current = window.setTimeout(connectBackendWs, 4000);
      }
    };

    connectBinanceWs();
    connectBackendWs();

    return () => {
      mountedRef.current = false;
      window.clearInterval(fastTickTimer);
      window.clearInterval(fullFeedTimer);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectBinanceRef.current) window.clearTimeout(reconnectBinanceRef.current);
      if (reconnectBackendRef.current) window.clearTimeout(reconnectBackendRef.current);
      Object.values(flashTimers).forEach((id) => window.clearTimeout(id));
      if (binanceWsRef.current) {
        binanceWsRef.current.onclose = null;
        binanceWsRef.current.close();
      }
      if (backendWsRef.current) {
        backendWsRef.current.onclose = null;
        backendWsRef.current.close();
      }
    };
  }, [applyFeedPayload, flushBinanceTickers, refresh, refreshAll, syncMexcFastTickers, syncMexcFullFeed]);

  // Auto-rotate hot search ticker, breaking news bar & events
  useEffect(() => {
    const tHot = window.setInterval(() => setHotIdx((p) => p + 1), 3500);
    const tBar = window.setInterval(() => setTickerBarIdx((p) => p + 1), 5000);
    const tEvt = window.setInterval(() => setEventIdx((p) => p + 1), 6500);
    return () => {
      window.clearInterval(tHot);
      window.clearInterval(tBar);
      window.clearInterval(tEvt);
    };
  }, []);

  // Merged live coin map
  const mergedCoinsMap = useMemo(() => {
    const map = new Map();
    const marketBySym = new Map();
    (markets || []).forEach((m) => {
      const s = String(m?.symbol || "").toUpperCase();
      if (s) marketBySym.set(s, m);
    });

    const sourcePool = marketMode === "futures" ? mexcFuturesMap : mexcSpotMap;

    Object.values(sourcePool || {}).forEach((item) => {
      const sym = String(item?.symbol || "").toUpperCase();
      if (!sym) return;
      const m = marketBySym.get(sym);
      const spotFallback = mexcSpotMap[sym];
      const hist =
        Array.isArray(item.history) && item.history.length >= 6
          ? item.history
          : Array.isArray(spotFallback?.history) && spotFallback.history.length >= 6
          ? spotFallback.history
          : [];
      map.set(sym, {
        id: m?.id || sym.toLowerCase(),
        symbol: sym,
        displaySymbol: DISPLAY_PAIR_LABELS[sym] || sym,
        name: m?.name || item.name || sym,
        image: item.image || spotFallback?.image || m?.image || "",
        price: Number(item.price || 0),
        change24h: Number(item.change24h || 0),
        volume: Number(item.volume || 0),
        history: hist,
      });
    });

    Object.values(binanceMap || {}).forEach((item) => {
      const sym = String(item?.symbol || "").toUpperCase();
      if (!sym) return;
      const prev = map.get(sym);
      const m = marketBySym.get(sym);
      const liveP = Number(item.price || prev?.price || 0);
      const baseHist = prev?.history || [];
      const mergedHist =
        baseHist.length >= 6 && liveP > 0
          ? [...baseHist.slice(0, -1), liveP]
          : baseHist;
      map.set(sym, {
        id: prev?.id || m?.id || sym.toLowerCase(),
        symbol: sym,
        displaySymbol: DISPLAY_PAIR_LABELS[sym] || sym,
        name: prev?.name || m?.name || sym,
        image: prev?.image || m?.image || "",
        price: liveP,
        change24h: Number(item.change24h ?? prev?.change24h ?? 0),
        volume: Math.max(Number(item.volume || 0), Number(prev?.volume || 0)),
        history: mergedHist,
      });
    });

    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (!sym) return;
      const existing = map.get(sym);
      const isOverridden = Boolean(m?.override_active);
      const price = isOverridden
        ? Number(m.live_price || m.current_price || existing?.price || 0)
        : Number(existing?.price || m.live_price || m.current_price || 0);
      const chg = isOverridden
        ? Number(m.price_change_percentage_24h ?? existing?.change24h ?? 0)
        : Number(existing?.change24h ?? m.price_change_percentage_24h ?? 0);
      const spark = Array.isArray(m?.sparkline_in_7d?.price)
        ? m.sparkline_in_7d.price.slice(-24)
        : [];
      map.set(sym, {
        id: m.id || sym.toLowerCase(),
        symbol: sym,
        displaySymbol: DISPLAY_PAIR_LABELS[sym] || sym,
        name: m.name || existing?.name || sym,
        image: existing?.image || m.image || "",
        price,
        change24h: chg,
        volume: isOverridden
          ? Number(m.total_volume || existing?.volume || 0)
          : Number(existing?.volume || m.total_volume || 0),
        history:
          existing?.history && existing.history.length >= 6
            ? existing.history
            : spark,
      });
    });

    return map;
  }, [binanceMap, mexcSpotMap, mexcFuturesMap, markets, marketMode]);

  const getCoin = useCallback(
    (sym) => {
      const clean = String(sym || "").toUpperCase();
      return (
        mergedCoinsMap.get(clean) || {
          id: clean.toLowerCase(),
          symbol: clean,
          displaySymbol: DISPLAY_PAIR_LABELS[clean] || clean,
          name: clean,
          image: "",
          price: 0,
          change24h: 0,
          volume: 0,
          history: [],
        }
      );
    },
    [mergedCoinsMap]
  );

  const allCoinsList = useMemo(() => Array.from(mergedCoinsMap.values()), [mergedCoinsMap]);

  const btcCoin = getCoin("BTC");
  const goldCoin = mergedCoinsMap.get("XAUT") || getCoin("PAXG");
  const zecCoin = getCoin("ZEC");
  const stockCoin = mergedCoinsMap.get("INJ") || getCoin("SOL");

  const sentimentPct = useMemo(() => {
    if (mexcFeed.sentiment && Number.isFinite(Number(mexcFeed.sentiment.bullish_pct))) {
      return Number(mexcFeed.sentiment.bullish_pct);
    }
    const basket = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "SUI"].map(
      (s) => getCoin(s)
    );
    const avg = basket.reduce((acc, c) => acc + Number(c.change24h || 0), 0) / basket.length;
    return Math.max(12, Math.min(94, Math.round(52 + avg * 6)));
  }, [mexcFeed.sentiment, getCoin]);

  const totalBalanceUsdt = useMemo(() => {
    const balances = user?.balances || {};
    let total = 0;
    for (const [k, v] of Object.entries(balances)) {
      if (String(k).startsWith("_")) continue;
      const amt = Number(v || 0);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      const sym = String(k).toUpperCase();
      if (sym === "USDT" || sym === "USDC") {
        total += amt;
      } else if (sym === "SAR") {
        total += amt / (Number(sarRate) > 0 ? Number(sarRate) : 3.75);
      } else {
        const p = Number(getCoin(sym).price || 0);
        total += p > 0 ? amt * p : 0;
      }
    }
    return total;
  }, [user, getCoin, sarRate]);

  const quoteCode = assetUnit || "USDT";
  const displayTotalBalance = hideBalance
    ? "••••"
    : totalBalanceUsdt === 0
    ? "0"
    : fmtAssetUnit(totalBalanceUsdt, quoteCode);

  const goTradeSymbol = (sym) => {
    const clean = String(sym || "BTC").toUpperCase();
    navigate(`/chart?symbol=${clean}${marketMode === "futures" ? "&mode=futures" : ""}`);
  };

  const quickServicesPages = [
    [
      {
        id: "rewards",
        labelAr: "مكافآت التداول",
        labelEn: "Trading Rewards",
        icon: Wallet,
        badge: "",
        onClick: () => navigate(isKycLocked ? "/kyc" : "/wallet"),
      },
      {
        id: "savings",
        labelAr: "اكتشف توفيراتك",
        labelEn: "Discover Savings",
        icon: Gift,
        badge: "BTC",
        onClick: () => navigate("/markets"),
      },
      {
        id: "zero-fee",
        labelAr: "اربح مع 0 رسوم",
        labelEn: "0-Fee Earn",
        icon: Percent,
        badge: "",
        isZeroIcon: true,
        onClick: () => navigate(isKycLocked ? "/kyc" : "/spot?symbol=BTC"),
      },
      {
        id: "snipe-btc",
        labelAr: "اقتنص BTC عند $40K",
        labelEn: "Snipe BTC $40K",
        icon: Compass,
        badge: "",
        onClick: () => navigate(isKycLocked ? "/kyc" : "/futures?symbol=BTC"),
      },
      {
        id: "m-day",
        labelAr: "M-Day",
        labelEn: "M-Day",
        icon: Box,
        badge: "2",
        onClick: () => {
          setFeedTab("events");
          newsSectionRef.current?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "my-rewards",
        labelAr: "مكافآتي",
        labelEn: "My Rewards",
        icon: Ticket,
        badge: "",
        onClick: () => navigate("/account"),
      },
      {
        id: "p2p",
        labelAr: "P2P",
        labelEn: "P2P",
        icon: Users,
        badge: "",
        onClick: () => navigate(isKycLocked ? "/kyc" : "/wallet"),
      },
      {
        id: "airdrop",
        labelAr: "+Airdrop",
        labelEn: "+Airdrop",
        icon: Send,
        badge: "",
        onClick: () => {
          setFeedTab("events");
          newsSectionRef.current?.scrollIntoView({ behavior: "smooth" });
        },
      },
    ],
    [
      {
        id: "spot-shortcut",
        labelAr: "التداول الفوري",
        labelEn: "Spot Trade",
        icon: ArrowLeftRight,
        badge: "",
        onClick: () => navigate(isKycLocked ? "/kyc" : "/spot?symbol=BTC"),
      },
      {
        id: "futures-shortcut",
        labelAr: "العقود الآجلة",
        labelEn: "Futures",
        icon: TrendingUp,
        badge: "LIVE",
        onClick: () => navigate(isKycLocked ? "/kyc" : "/futures?symbol=BTC"),
      },
      {
        id: "markets-shortcut",
        labelAr: "كل الأسواق",
        labelEn: "All Markets",
        icon: Coins,
        badge: "",
        onClick: () => navigate("/markets"),
      },
      {
        id: "alerts-shortcut",
        labelAr: "الإعلانات الحية",
        labelEn: "Live Notices",
        icon: Bell,
        badge: "",
        onClick: () => {
          setFeedTab("announcements");
          newsSectionRef.current?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "vip-shortcut",
        labelAr: "مزايا VIP",
        labelEn: "VIP Perks",
        icon: Award,
        badge: "",
        onClick: () => navigate("/account"),
      },
      {
        id: "ai-news-shortcut",
        labelAr: "أخبار AI",
        labelEn: "AI News",
        icon: Sparkles,
        badge: "AI",
        onClick: () => {
          setFeedTab("news");
          newsSectionRef.current?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "hot-movers",
        labelAr: "الأكثر ارتفاعاً",
        labelEn: "Top Gainers",
        icon: Flame,
        badge: "",
        onClick: () => setMarketCategory("gainers"),
      },
      {
        id: "sync-now",
        labelAr: "تحديث فوري",
        labelEn: "Sync Live",
        icon: Zap,
        badge: "",
        onClick: refreshAll,
      },
    ],
  ];

  const liveListingsPool = useMemo(() => {
    const isRealList = (arr) =>
      Array.isArray(arr) &&
      arr.length > 0 &&
      arr.some((x) => x && !String(x.id || "").startsWith("lst-") && !String(x.id || "").startsWith("fb-lst-"));

    const primary = isRealList(mexcFeed.listings)
      ? mexcFeed.listings
      : isRealList(mexcNewListings)
      ? mexcNewListings
      : (mexcFeed.listings?.length ? mexcFeed.listings : mexcNewListings?.length ? mexcNewListings : FALLBACK_LISTINGS);

    const secondary = primary === mexcFeed.listings ? mexcNewListings : mexcFeed.listings;
    const seen = new Set();
    const out = [];
    [...(primary || []), ...(secondary || [])].forEach((item, idx) => {
      const sym = String(item?.symbol || "").trim().toUpperCase();
      if (!sym || seen.has(sym)) return;
      if (out.length >= 12) return;
      seen.add(sym);
      out.push({
        id: item.id || `mexc-live-${sym}-${idx}`,
        symbol: sym,
        pair: item.pair || `${sym}/USDT`,
        price: Number(item.price || 0),
        change24h: Number(item.change24h || 0),
        chg: item.chg || formatSignedPct(item.change24h || 0),
        image: item.image || "",
        market: item.market || "spot",
      });
    });
    return out.length ? out : FALLBACK_LISTINGS;
  }, [mexcFeed.listings, mexcNewListings]);

  const listingSlides = useMemo(() => {
    const chunks = [];
    for (let i = 0; i < liveListingsPool.length; i += 3) {
      chunks.push(liveListingsPool.slice(i, i + 3));
    }
    return chunks.length ? chunks : [FALLBACK_LISTINGS];
  }, [liveListingsPool]);

  const listingSlidesCount = listingSlides.length;
  const currentListingSlide = listingPage % listingSlidesCount;

  // Smooth MEXC-style auto-slide every 4s across all real new listing pages
  useEffect(() => {
    if (listingPaused || listingSlidesCount <= 1) return undefined;
    const tList = window.setInterval(() => {
      setListingPage((p) => (p + 1) % listingSlidesCount);
    }, 4000);
    return () => window.clearInterval(tList);
  }, [listingPaused, listingSlidesCount]);

  // Market list filtering by MEXC tabs
  const marketRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return allCoinsList
        .filter(
          (c) =>
            c.symbol.toLowerCase().includes(q) ||
            (c.displaySymbol || "").toLowerCase().includes(q) ||
            (c.name || "").toLowerCase().includes(q)
        )
        .slice(0, 15);
    }

    let list = [];
    if (marketCategory === "favorites") {
      list = favorites.map((s) => getCoin(s));
    } else if (marketCategory === "trending") {
      const defaults = ["BTC", "ETH", "XAUT", "ZEC", "SOL", "KAS", "INJ", "USDC", "XRP", "BNB", "DOGE", "STRK", "TRB", "PEPE"];
      list = defaults.map((s) => (s === "XAUT" ? goldCoin : getCoin(s)));
    } else if (marketCategory === "stocks") {
      list = ["XAUT", "PAXG", "BTC", "ETH", "SOL", "LINK", "INJ", "AVAX"].map((s) =>
        s === "XAUT" ? goldCoin : getCoin(s)
      );
    } else if (marketCategory === "tradfi") {
      list = ["XAUT", "PAXG", "USDC", "BTC", "ETH", "BNB", "XRP", "LTC"].map((s) =>
        s === "XAUT" ? goldCoin : getCoin(s)
      );
    } else if (marketCategory === "preipo") {
      const listingSyms = (liveListingsPool || []).map((l) => l.symbol).filter(Boolean);
      const uniqueSyms = Array.from(new Set([...listingSyms, "STRK", "KAS", "SUI", "APT", "INJ", "TRB"]));
      list = uniqueSyms.map((s) => getCoin(s));
    } else if (marketCategory === "ai") {
      const aiSyms = ["FET", "RENDER", "TAO", "WLD", "NEAR", "INJ", "SOL", "ETH"];
      list = aiSyms.map((s) => getCoin(s)).filter((c) => c.price > 0 || aiSyms.includes(c.symbol));
    } else if (marketCategory === "gainers") {
      list = [...allCoinsList]
        .filter((c) => c.price > 0)
        .sort((a, b) => Number(b.change24h || 0) - Number(a.change24h || 0))
        .slice(0, 14);
    } else {
      list = allCoinsList.slice(0, 12);
    }

    return showAllRows ? list.slice(0, 16) : list.slice(0, 8);
  }, [
    searchQuery,
    allCoinsList,
    marketCategory,
    favorites,
    getCoin,
    goldCoin,
    liveListingsPool,
    showAllRows,
  ]);

  // News & Feed filtering
  const filteredArticles = useMemo(() => {
    let base = [];
    if (feedTab === "events") {
      base = mexcFeed.events?.length
        ? mexcFeed.events
        : (mexcFeed.articles || []).filter((a) => a.category === "events");
    } else if (feedTab === "announcements") {
      base = mexcFeed.announcements?.length
        ? mexcFeed.announcements
        : (mexcFeed.articles || []).filter((a) => a.category === "announcements");
    } else if (feedTab === "square") {
      base = (mexcFeed.articles || []).filter((a) => a.category === "square");
    } else if (feedTab === "smart") {
      base = (mexcFeed.articles || []).filter((a) => a.category === "smart");
    } else {
      base = mexcFeed.articles || [];
    }

    if (!base.length) base = mexcFeed.articles || [];

    if (newsFilter === "ترند") {
      const subset = base.filter((a) => a.tag === "ترند");
      return subset.length ? subset : base;
    }
    if (newsFilter === "مميز") {
      const subset = base.filter((a) => a.tag === "مميز");
      return subset.length ? subset : base;
    }
    return base;
  }, [feedTab, newsFilter, mexcFeed]);

  const hotList = mexcFeed.hot_search?.length ? mexcFeed.hot_search : ["ZEC", "STRK", "BTC"];
  const activeHotSym = hotList[hotIdx % hotList.length];

  const breakingList = mexcFeed.tickers?.length ? mexcFeed.tickers : FALLBACK_TICKERS;
  const activeBreaking = breakingList[tickerBarIdx % breakingList.length];

  const eventsList = mexcFeed.events?.length ? mexcFeed.events : [];
  const activeEventBanner = eventsList.length
    ? eventsList[eventIdx % eventsList.length]
    : null;

  const scrollToNews = (tabName) => {
    if (tabName) setFeedTab(tabName);
    setHasNewAlertDot(false);
    newsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-36"
    >
      {/* 1. STICKY SAFE-AREA TOP HEADER BAR (EXACT MEXC LAYOUT + AURAX COLORS) */}
      <div
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md"
      >
        <div className="max-w-[560px] mx-auto px-3 pb-2">
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => navigate("/account")}
            aria-label={isEn ? "Profile" : "الملف الشخصي"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition shrink-0"
          >
            <User size={20} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={() => scrollToNews("events")}
            aria-label={isEn ? "Rewards & Events" : "المكافآت والأحداث"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition shrink-0"
          >
            <Gift size={19} strokeWidth={2} />
          </button>

          <div className="relative flex-1">
            <Search
              size={15}
              className={`absolute ${isEn ? "left-3" : "right-3"} top-1/2 -translate-y-1/2 text-[var(--ax-text3)] pointer-events-none`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? `${activeHotSym}  Trending Now`
                  : `${activeHotSym}  تشفير مشيد به`
              }
              className={`w-full h-9 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-full ${
                isEn ? "pl-9 pr-8" : "pr-9 pl-8"
              } text-xs font-medium text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none transition`}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className={`absolute ${isEn ? "right-2.5" : "left-2.5"} top-1/2 -translate-y-1/2 text-[var(--ax-text3)]`}
              >
                <X size={13} />
              </button>
            ) : (
              <Flame
                size={13}
                className={`absolute ${isEn ? "right-3" : "left-3"} top-1/2 -translate-y-1/2 text-[var(--ax-amber)] pointer-events-none`}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate("/account")}
            aria-label={isEn ? "Support" : "الدعم الفني"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition shrink-0"
          >
            <Headphones size={19} strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => scrollToNews("announcements")}
            aria-label={isEn ? "Announcements" : "الإعلانات والرسائل"}
            className="relative w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition shrink-0"
          >
            <MessageSquare size={19} strokeWidth={2} />
            {hasNewAlertDot && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--ax-amber)] ring-2 ring-[var(--ax-bg)]" />
            )}
          </button>
        </div>
        </div>
      </div>

      <div className="max-w-[560px] mx-auto px-3 pt-1.5 space-y-3.5">

        {/* 2. TOTAL ASSETS OR MEXC-EXACT IDENTITY VERIFICATION GATE */}
        {isKycLocked ? (
          <div className="pt-1 space-y-3" data-testid="home-kyc-gate">
            {kycStatus === "pending" ? (
              <>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5B900]">
                    <Clock size={14} className="animate-pulse" />
                    <span>{isEn ? "Identity Verification" : "التحقق من الهوية"}</span>
                  </div>
                  <div className="text-[22px] leading-snug font-black text-[var(--ax-text)]">
                    {isEn ? "Verification in Progress" : "جارٍ عملية التحقق"}
                  </div>
                  <p className="text-[11.5px] text-[var(--ax-text3)] leading-relaxed">
                    {isEn
                      ? "Your documents are being reviewed. Trading, deposits, and withdrawals will unlock upon approval."
                      : "يتم الآن مراجعة وثائق الهوية من الإدارة، وسيتم فتح التداول والإيداع والسحب فور إتمام التحقق."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate("/kyc")}
                  data-testid="home-kyc-pending-btn"
                  className="w-full h-12 rounded-xl bg-[#F5B900]/18 hover:bg-[#F5B900]/25 border border-[#F5B900]/55 text-[#F5B900] text-sm font-extrabold flex items-center justify-center gap-2 transition"
                >
                  <Clock size={16} className="animate-pulse" />
                  <span>{isEn ? "Verifying Identity..." : "جارٍ عملية التحقق"}</span>
                </button>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ax-text2)]">
                    <ShieldCheck size={14} className="text-[#F5B900]" />
                    <span>{isEn ? "Identity Verification Required" : "التحقق من الهوية"}</span>
                  </div>
                  <div className="text-[21px] leading-snug font-black text-[var(--ax-text)]">
                    {isEn ? "Complete Identity Verification" : "أكمل إجراءات التحقق من الهوية"}
                  </div>
                  {kycStatus === "rejected" && user?.kyc_rejection_reason && (
                    <p className="text-[11.5px] text-rose-400 font-semibold">
                      {isEn ? "Rejected: " : "سبب الرفض: "}
                      {user.kyc_rejection_reason}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => navigate("/kyc")}
                  data-testid="home-kyc-verify-now-btn"
                  className="w-full h-12 rounded-xl bg-[#F5B900] hover:brightness-105 text-[#090D16] text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(245,185,0,0.28)] transition"
                >
                  <ShieldCheck size={17} />
                  <span>{isEn ? "Verify Now" : "التحقق الآن"}</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="pt-1 space-y-3">
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => setHideBalance((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              >
                <span>{isEn ? "Total Assets" : "إجمالي الأصول"}</span>
                {hideBalance ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              </button>

              <div className="flex items-baseline gap-1.5 pt-0.5">
                <span className="text-[34px] leading-none font-extrabold mono text-[var(--ax-text)]">
                  {displayTotalBalance}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheetOpen(true)}
                  data-testid="home-currency-trigger"
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] mono transition"
                >
                  <span>{quoteCode}</span>
                  <ChevronDown size={12} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="h-11 rounded-full btn-gold text-sm font-extrabold transition flex items-center justify-center"
              >
                {isEn ? "Deposit" : "إيداع"}
              </button>

              <button
                type="button"
                onClick={() => navigate(`/futures?symbol=${btcCoin.symbol}`)}
                className="h-11 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-sm font-extrabold text-[var(--ax-text)] transition flex items-center justify-center"
              >
                {isEn ? "Trade" : "تداول"}
              </button>
            </div>
          </div>
        )}

        {/* 3. QUICK SHORTCUTS 2x4 GRID + PAGE DOTS */}
        <div className="pt-1 space-y-2.5">
          <div className="grid grid-cols-4 gap-y-4 gap-x-2">
            {quickServicesPages[quickPage].map((item) => {
              const IconComp = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="relative flex flex-col items-center text-center gap-1.5 group"
                >
                  {item.badge && (
                    <span className="absolute -top-1.5 left-1/2 translate-x-1 px-1.5 py-[1px] rounded-md bg-[var(--ax-amber)] text-[#090D16] text-[9px] font-extrabold mono z-10 shadow-sm">
                      {item.badge}
                    </span>
                  )}
                  <div className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] group-hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:text-[var(--ax-amber)] transition">
                    {item.isZeroIcon ? (
                      <span className="text-lg font-black mono text-[var(--ax-amber)] leading-none">0</span>
                    ) : (
                      <IconComp size={20} strokeWidth={2} />
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--ax-text2)] group-hover:text-[var(--ax-text)] leading-tight line-clamp-2 px-0.5">
                    {isEn ? item.labelEn : item.labelAr}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {[0, 1].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setQuickPage(idx)}
                aria-label={`Page ${idx + 1}`}
                className={`h-1 rounded-full transition-all ${
                  quickPage === idx
                    ? "w-4 bg-[var(--ax-amber)]"
                    : "w-1.5 bg-[var(--ax-border)]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* 4. SENTIMENT GAUGE + REAL 24H CURVED SPARKLINES CARD */}
        {widgets.sentiment && (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate("/chart?symbol=BTC")}
                className="flex flex-col items-start gap-1.5 min-w-0 flex-1"
              >
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ax-text3)]">
                  <Flame size={12} className="text-[var(--ax-amber)]" />
                  <span>{isEn ? "Crypto" : "الكريبتو"}</span>
                </div>

                <div className="flex items-center gap-2">
                  <CoinAvatar
                    symbol="BTC"
                    image={btcCoin.image}
                    sizeClass="w-5 h-5"
                    textClass="text-[9px]"
                  />
                  <span className="text-sm font-extrabold mono text-[var(--ax-text)]">BTC</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    dir="ltr"
                    className={`text-xs font-extrabold mono ${
                      Number(btcCoin.change24h) > 0
                        ? "text-[var(--ax-green)]"
                        : Number(btcCoin.change24h) < 0
                        ? "text-[var(--ax-red)]"
                        : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {formatSignedPct(btcCoin.change24h)}
                  </span>
                  <SparkWave
                    history={btcCoin.history}
                    changePct={btcCoin.change24h}
                    width={82}
                    height={22}
                  />
                </div>
              </button>

              <SentimentGauge pct={sentimentPct} isEn={isEn} />
            </div>

            <div className="border-t border-[var(--ax-border)]/70 pt-3 grid grid-cols-3 gap-2">
              {[
                {
                  key: "metals",
                  catAr: "المعادن",
                  catEn: "Metals",
                  title: "GOLD(XAU)",
                  coin: goldCoin,
                  target: `/chart?symbol=${goldCoin.symbol}`,
                },
                {
                  key: "crypto",
                  catAr: "الكريبتو",
                  catEn: "Crypto",
                  title: zecCoin.symbol,
                  coin: zecCoin,
                  target: `/chart?symbol=${zecCoin.symbol}`,
                },
                {
                  key: "stocks",
                  catAr: "الأسهم",
                  catEn: "Stocks",
                  title: stockCoin.symbol,
                  coin: stockCoin,
                  target: `/chart?symbol=${stockCoin.symbol}`,
                },
              ].map((col) => {
                const chg = Number(col.coin?.change24h || 0);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => navigate(col.target)}
                    className="flex flex-col items-start text-start gap-1 min-w-0 hover:opacity-85 transition"
                  >
                    <span className="text-[10px] font-semibold text-[var(--ax-text3)] truncate w-full">
                      {isEn ? col.catEn : col.catAr}
                    </span>
                    <span className="text-xs font-extrabold mono text-[var(--ax-text)] truncate w-full">
                      {col.title}
                    </span>
                    <div className="flex items-center gap-1.5 w-full">
                      <span
                        dir="ltr"
                        className={`text-[11px] font-bold mono shrink-0 ${
                          chg > 0
                            ? "text-[var(--ax-green)]"
                            : chg < 0
                            ? "text-[var(--ax-red)]"
                            : "text-[var(--ax-text3)]"
                        }`}
                      >
                        {formatSignedPct(chg)}
                      </span>
                      <SparkWave
                        history={col.coin?.history}
                        changePct={chg}
                        width={46}
                        height={18}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. DISCOVER MORE EVENTS BANNER CARD */}
        {widgets.events && (
          <button
            type="button"
            onClick={() => scrollToNews("events")}
            className="w-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-2xl py-4 px-4 flex flex-col items-center justify-center gap-2 transition"
          >
            <div className="w-10 h-10 rounded-full border-2 border-[var(--ax-amber)]/70 bg-[var(--ax-s2)] flex items-center justify-center">
              <div className="w-4 h-4 rounded-full bg-[var(--ax-amber)]" />
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--ax-text)]">
              <span>{isEn ? "Discover more events" : "اكتشف المزيد من الأحداث"}</span>
              {isEn ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </div>
            {activeEventBanner && (
              <p className="text-[11px] text-[var(--ax-text3)] line-clamp-1 max-w-[94%]">
                {isEn
                  ? activeEventBanner.titleEn || activeEventBanner.titleAr
                  : activeEventBanner.titleAr || activeEventBanner.titleEn}
              </p>
            )}
          </button>
        )}

        {/* 6. TWO SIDE-BY-SIDE CARDS: ZERO FEES + REAL MEXC NEW LISTINGS */}
        {widgets.promos && (
          <div className="grid grid-cols-2 gap-2.5">
            <div
              onClick={() => navigate("/markets")}
              className="bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/40 rounded-2xl p-3.5 flex flex-col justify-between min-h-[156px] cursor-pointer transition"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[var(--ax-text2)]">
                <span>{isEn ? "0 Fees" : "صفر رسوم"}</span>
                {isEn ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
              </div>

              <div className="my-2">
                <div dir="ltr" className="text-xl font-extrabold mono text-[var(--ax-text)]">{fmtFiat(0.13)}</div>
                <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                  {isEn ? "Saved in trading fees" : "تم توفيرها من الرسوم"}
                </div>
              </div>

              <div className="flex items-center -space-x-2 rtl:space-x-reverse pt-1">
                {["BTC", "ETH", "SOL", "XAUT"].map((sym) => (
                  <CoinAvatar
                    key={sym}
                    symbol={sym}
                    image={getCoin(sym).image}
                    sizeClass="w-6 h-6 ring-2 ring-[var(--ax-s1)]"
                    textClass="text-[8px]"
                  />
                ))}
              </div>
            </div>

            <div
              onMouseEnter={() => setListingPaused(true)}
              onMouseLeave={() => setListingPaused(false)}
              onTouchStart={(e) => {
                setListingPaused(true);
                listingTouchStartXRef.current = e.touches?.[0]?.clientX || 0;
              }}
              onTouchEnd={(e) => {
                const endX = e.changedTouches?.[0]?.clientX || 0;
                const diffX = endX - listingTouchStartXRef.current;
                if (Math.abs(diffX) > 28 && listingSlidesCount > 1) {
                  setListingPage((prev) =>
                    diffX < 0
                      ? (prev + 1) % listingSlidesCount
                      : (prev - 1 + listingSlidesCount) % listingSlidesCount
                  );
                }
                setListingPaused(false);
              }}
              className="bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/40 rounded-2xl p-3.5 flex flex-col justify-between min-h-[156px] overflow-hidden transition"
            >
              <button
                type="button"
                onClick={() => setMarketCategory("preipo")}
                className="flex items-center justify-between text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] w-full"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span>{isEn ? "New Listings" : "الإدراجات الجديدة"}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--ax-green)] animate-pulse" />
                </span>
                {isEn ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
              </button>

              <div className="overflow-hidden my-2" dir="ltr">
                <div
                  style={{
                    transform: `translateX(-${currentListingSlide * 100}%)`,
                    transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className="flex w-full"
                >
                  {listingSlides.map((slideItems, slideIdx) => (
                    <div
                      key={slideIdx}
                      dir={isEn ? "ltr" : "rtl"}
                      className="w-full shrink-0 space-y-2"
                    >
                      {slideItems.map((lst) => {
                        const liveCoin = getCoin(lst.symbol);
                        const livePct =
                          liveCoin && liveCoin.price > 0
                            ? Number(liveCoin.change24h || 0)
                            : Number(lst.change24h || 0);
                        const pctStr =
                          liveCoin && liveCoin.price > 0
                            ? formatSignedPct(livePct)
                            : lst.chg || "0.00%";
                        return (
                          <button
                            key={lst.id}
                            type="button"
                            onClick={() =>
                              navigate(
                                `/chart?symbol=${String(lst.symbol || "BTC").toUpperCase()}${
                                  lst.market === "futures" ? "&mode=futures" : ""
                                }`
                              )
                            }
                            className="w-full flex items-center justify-between gap-1.5 text-[11px] hover:opacity-85 transition"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <CoinAvatar
                                symbol={lst.symbol}
                                image={lst.image || liveCoin.image}
                                sizeClass="w-4 h-4"
                                textClass="text-[7px]"
                              />
                              <span
                                dir="ltr"
                                className="font-bold mono text-[var(--ax-text)] truncate"
                              >
                                {lst.pair}
                              </span>
                            </div>
                            <span
                              dir="ltr"
                              className={`font-extrabold mono shrink-0 ${
                                livePct > 0
                                  ? "text-[var(--ax-green)]"
                                  : livePct < 0
                                  ? "text-[var(--ax-red)]"
                                  : "text-[var(--ax-text3)]"
                              }`}
                            >
                              {pctStr}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-center gap-1">
                {Array.from({ length: listingSlidesCount }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setListingPage(idx)}
                    aria-label={`New listings slide ${idx + 1}`}
                    className={`h-1 rounded-full transition-all duration-300 ${
                      currentListingSlide === idx
                        ? "w-4 bg-[var(--ax-amber)]"
                        : "w-1.5 bg-[var(--ax-border)]"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7. MAIN MARKETS CARD */}
        {widgets.markets && (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-1 text-xs font-bold">
              {[
                { id: "favorites", ar: "المفضلة", en: "Favorites" },
                { id: "trending", ar: "رائج", en: "Hot" },
                { id: "stocks", ar: "سهم", en: "Stocks" },
                { id: "tradfi", ar: "TradFi", en: "TradFi" },
                { id: "preipo", ar: "Pre-IPO", en: "Pre-IPO" },
                { id: "ai", ar: "مميز AI", en: "AI Picks", ai: true },
                { id: "gainers", ar: "الرابحون", en: "Gainers" },
              ].map((t) => {
                const active = marketCategory === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMarketCategory(t.id)}
                    className={`whitespace-nowrap inline-flex items-center gap-1 transition ${
                      active
                        ? "text-[var(--ax-text)] font-extrabold text-[13px]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    <span>{isEn ? t.en : t.ar}</span>
                    {t.ai && <Sparkles size={11} className="text-[var(--ax-amber)]" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold">
                {[
                  { id: "spot", ar: "العقود الفورية", en: "Spot" },
                  { id: "futures", ar: "العقود الآجلة", en: "Futures" },
                  { id: "cfd", ar: "CFD", en: "CFD" },
                ].map((m) => {
                  const active = marketMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMarketMode(m.id)}
                      className={`px-3 py-1 rounded-full transition ${
                        active
                          ? "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)] font-extrabold"
                          : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                      }`}
                    >
                      {isEn ? m.en : m.ar}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={refreshAll}
                title={isEn ? "Refresh Live" : "تحديث مباشر"}
                className="text-[var(--ax-text3)] hover:text-[var(--ax-amber)] p-1 transition"
              >
                <RefreshCw size={12} className={refreshing ? "animate-spin text-[var(--ax-amber)]" : ""} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ax-text3)] px-0.5 pt-1">
              <span className="flex-1 min-w-0">{isEn ? "Trading Pair" : "زوج التداول"}</span>
              <span className="w-[94px] text-center shrink-0">{isEn ? "Last Price" : "آخر سعر"}</span>
              <span className="w-[74px] text-center shrink-0">{isEn ? "24h Chg" : "تغيير"}</span>
            </div>

            <div className="divide-y divide-[var(--ax-border)]/45">
              {marketRows.map((row) => {
                const chg = Number(row.change24h || 0);
                const isZero = Math.abs(chg) < 0.005;
                const isPos = chg > 0;
                const convPrice = convertVal(row.price);
                const isFav = favorites.includes(row.symbol);
                const flash = flashMap[row.symbol];

                return (
                  <div
                    key={`${marketMode}-${row.symbol}`}
                    onClick={() => goTradeSymbol(row.symbol)}
                    className="flex items-center justify-between gap-2 py-2.5 px-0.5 hover:bg-[var(--ax-s2)]/60 rounded-xl cursor-pointer transition"
                  >
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <CoinAvatar symbol={row.symbol} image={row.image} sizeClass="w-7 h-7" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <div dir="ltr" className="flex items-baseline min-w-0 truncate">
                            <span className="text-[12.5px] font-extrabold mono text-[var(--ax-text)]">
                              {row.displaySymbol || row.symbol}
                            </span>
                            <span className="text-[10.5px] font-semibold mono text-[var(--ax-text3)]">
                              /USDT
                            </span>
                          </div>
                          {HOT_FLAME_COINS.has(row.symbol) && (
                            <Flame size={11} className="text-[var(--ax-amber)] shrink-0" />
                          )}
                        </div>
                        {row.symbol === "USDC" ? (
                          <span className="inline-block mt-0.5 px-1.5 py-[1px] rounded bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[9px] font-bold text-[var(--ax-text3)]">
                            {isEn ? "0 Fees" : "صفر رسوم"}
                          </span>
                        ) : (
                          marketCategory === "favorites" && (
                            <button
                              type="button"
                              onClick={(e) => toggleFavorite(row.symbol, e)}
                              className="inline-flex items-center gap-0.5 text-[10px] text-[var(--ax-amber)]"
                            >
                              <Star size={10} fill={isFav ? "currentColor" : "none"} />
                              <span>{row.name}</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="w-[94px] text-center shrink-0">
                      <div
                        dir="ltr"
                        className={`text-[13px] font-extrabold mono transition-colors duration-300 ${
                          flash === "up"
                            ? "text-[var(--ax-green)]"
                            : flash === "down"
                            ? "text-[var(--ax-red)]"
                            : "text-[var(--ax-text)]"
                        }`}
                      >
                        {formatPrice(convPrice)}
                      </div>
                      <div dir="ltr" className="text-[10px] text-[var(--ax-text3)] mono">
                        {fmtFiat(row.price)}
                      </div>
                    </div>

                    <div className="w-[74px] flex justify-end shrink-0">
                      <span
                        dir="ltr"
                        className={`w-full text-center px-1.5 py-1.5 rounded-lg text-[11.5px] font-extrabold mono ${
                          isZero
                            ? "bg-[var(--ax-s2)] text-[var(--ax-text2)] border border-[var(--ax-border)]"
                            : isPos
                            ? "bg-[var(--ax-green)] text-white"
                            : "bg-[var(--ax-red)] text-white"
                        }`}
                      >
                        {formatSignedPct(chg)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => setShowAllRows((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ax-text3)] hover:text-[var(--ax-amber)] transition"
              >
                <span>
                  {showAllRows
                    ? isEn
                      ? "Show Less"
                      : "عرض أقل"
                    : isEn
                    ? "View More"
                    : "عرض المزيد"}
                </span>
                {isEn ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
              </button>

              <span className="text-[var(--ax-border)]">|</span>

              <button
                type="button"
                onClick={() => navigate("/markets")}
                className="text-xs font-bold text-[var(--ax-amber)] hover:opacity-85 transition"
              >
                {isEn ? "All Markets" : "جميع الأسواق"}
              </button>
            </div>
          </div>
        )}

        {/* 8. ADD WIDGET PILL BUTTON */}
        <button
          type="button"
          onClick={() => setWidgetModalOpen(true)}
          className="w-full h-11 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center gap-2 text-xs font-extrabold text-[var(--ax-text)] transition"
        >
          <span className="w-4 h-4 rounded-full bg-[var(--ax-amber)] text-[#090D16] flex items-center justify-center">
            <Plus size={12} strokeWidth={3} />
          </span>
          <span>{isEn ? "Add Widget" : "إضافة أداة"}</span>
        </button>

        {/* 9. LIVE NEWS, SQUARE, SMART PICKS, EVENTS & ANNOUNCEMENTS */}
        {widgets.news && (
          <div ref={newsSectionRef} className="pt-1 space-y-3">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar pb-1 text-xs font-bold">
              {[
                { id: "news", ar: "أخبار", en: "News", ai: true },
                { id: "square", ar: "ميدان", en: "Square", isNew: true },
                { id: "smart", ar: "الاختيارات الذكية", en: "Smart Picks" },
                { id: "events", ar: "الأحداث", en: "Events" },
                { id: "announcements", ar: "الإعلانات", en: "Announcements" },
              ].map((tab) => {
                const active = feedTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFeedTab(tab.id)}
                    className={`whitespace-nowrap inline-flex items-center gap-1 pb-1 transition ${
                      active
                        ? "text-[var(--ax-text)] font-extrabold text-[13px] border-b-2 border-[var(--ax-amber)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    <span>{isEn ? tab.en : tab.ar}</span>
                    {tab.ai && <Sparkles size={12} className="text-[var(--ax-amber)]" />}
                    {tab.isNew && (
                      <span className="px-1.5 py-[1px] rounded bg-[var(--ax-amber)] text-[#090D16] text-[9px] font-black mono">
                        NEW
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold">
                {["ترند", "الأحدث", "مميز"].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setNewsFilter(f)}
                    className={`px-3 py-1 rounded-full transition ${
                      newsFilter === f
                        ? "bg-[var(--ax-s1)] text-[var(--ax-text)] border border-[var(--ax-border)] font-extrabold"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={refreshAll}
                aria-label={isEn ? "Sync News" : "تحديث الأخبار"}
                className="w-7 h-7 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-amber)] transition"
              >
                <Bell size={13} />
              </button>
            </div>

            {mexcFeed.highlights_24h && mexcFeed.highlights_24h.length > 0 && (
              <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--ax-text)]">
                    <Flame size={13} className="text-[var(--ax-amber)]" />
                    <span>
                      {isEn ? "Top Highlights (24h)" : "أبرز الأحداث خلال 24 ساعة"}
                    </span>
                  </span>
                  <span className="text-[10px] text-[var(--ax-text3)] mono">
                    {isEn ? "Updated: " : "تم التحديث: "}
                    {mexcFeed.updated_at || "LIVE"}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {mexcFeed.highlights_24h.slice(0, 3).map((hl, idx) => {
                    const coin = getCoin(hl.pair || "BTC");
                    return (
                      <button
                        key={hl.id || idx}
                        type="button"
                        onClick={() => navigate(`/chart?symbol=${String(hl.pair || "BTC").toUpperCase()}`)}
                        className="w-full flex items-center justify-between gap-2.5 text-start hover:opacity-85 transition"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="text-xs font-extrabold mono text-[var(--ax-amber)] shrink-0">
                            {hl.rank || idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-[var(--ax-text)] line-clamp-1">
                            {isEn ? hl.titleEn || hl.titleAr : hl.titleAr || hl.titleEn}
                          </span>
                        </div>
                        <CoinAvatar
                          symbol={hl.pair || "BTC"}
                          image={hl.image || coin.image}
                          sizeClass="w-5 h-5"
                          textClass="text-[8px]"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--ax-border)]/55">
              {filteredArticles.slice(0, 15).map((art) => {
                const pairSym = art.pair || "BTC";
                const liveCoin = getCoin(pairSym);
                const chg = Number(liveCoin.change24h || 0);
                const isPos = chg >= 0;

                return (
                  <div
                    key={art.id}
                    onClick={() => setSelectedArticle(art)}
                    className="py-3.5 space-y-2 cursor-pointer hover:opacity-90 transition"
                  >
                    <h3 className="text-[13px] font-bold text-[var(--ax-text)] leading-relaxed">
                      {isEn ? art.titleEn || art.titleAr : art.titleAr || art.titleEn}
                    </h3>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--ax-text3)]">
                        {isEn ? art.timeEn || art.timeAr : art.timeAr || art.timeEn} •{" "}
                        {art.source || "MEXC"}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/chart?symbol=${String(pairSym || "BTC").toUpperCase()}`);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/60 transition"
                      >
                        <CoinAvatar
                          symbol={pairSym}
                          image={liveCoin.image}
                          sizeClass="w-4 h-4"
                          textClass="text-[7px]"
                        />
                        <span className="text-[11px] font-extrabold mono text-[var(--ax-text)]">
                          {pairSym}
                        </span>
                        <span
                          dir="ltr"
                          className={`text-[11px] font-extrabold mono ${
                            isPos ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                          }`}
                        >
                          {formatSignedPct(chg)}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 10. STICKY FLOATING ARABIC BREAKING NEWS BAR */}
      {showBreakingBar && activeBreaking && (
        <div
          style={{ bottom: "calc(62px + env(safe-area-inset-bottom))" }}
          className="fixed inset-x-0 z-30 px-2.5 pointer-events-none"
        >
          <div className="max-w-[560px] mx-auto pointer-events-auto bg-[var(--ax-s1)]/95 backdrop-blur-md border border-[var(--ax-border)] rounded-2xl px-3 py-2 shadow-lg flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => scrollToNews("news")}
              className="flex-1 min-w-0 text-start text-[11px] font-semibold text-[var(--ax-text)] truncate hover:text-[var(--ax-amber)] transition"
            >
              {isEn
                ? activeBreaking.textEn || activeBreaking.textAr
                : activeBreaking.textAr || activeBreaking.textEn}
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollToNews("news")}
                className="w-6 h-6 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] text-xs font-black"
                title={isEn ? "Live News Feed" : "الأخبار المباشرة"}
              >
                ∞
              </button>
              <button
                type="button"
                onClick={() => setShowBreakingBar(false)}
                aria-label="Hide breaking bar"
                className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARTICLE READER MODAL */}
      {selectedArticle && (
        <div
          onClick={() => setSelectedArticle(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[11px] font-extrabold">
                {selectedArticle.source || "MEXC"} •{" "}
                {isEn ? selectedArticle.timeEn : selectedArticle.timeAr}
              </span>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="w-7 h-7 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text2)]"
              >
                <X size={15} />
              </button>
            </div>

            <h3 className="text-sm font-extrabold text-[var(--ax-text)] leading-relaxed">
              {isEn
                ? selectedArticle.titleEn || selectedArticle.titleAr
                : selectedArticle.titleAr || selectedArticle.titleEn}
            </h3>

            <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
              {isEn
                ? selectedArticle.summaryEn || selectedArticle.summaryAr
                : selectedArticle.summaryAr || selectedArticle.summaryEn}
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = `/chart?symbol=${String(selectedArticle.pair || "BTC").toUpperCase()}`;
                  setSelectedArticle(null);
                  navigate(target);
                }}
                className="flex-1 h-10 rounded-xl btn-gold text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <ArrowLeftRight size={14} />
                <span>
                  {isEn
                    ? `Trade ${selectedArticle.pair || "BTC"}/USDT`
                    : `تداول ${selectedArticle.pair || "BTC"}/USDT الآن`}
                </span>
              </button>

              {selectedArticle.url && (
                <a
                  href={selectedArticle.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 px-3.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] inline-flex items-center gap-1"
                >
                  <ExternalLink size={13} />
                  <span>{isEn ? "Source" : "المصدر"}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / CUSTOMIZE WIDGETS MODAL */}
      {widgetModalOpen && (
        <div
          onClick={() => setWidgetModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--ax-text)]">
                <SlidersHorizontal size={15} className="text-[var(--ax-amber)]" />
                <span>{isEn ? "Customize Home Widgets" : "تخصيص أدوات الصفحة الرئيسية"}</span>
              </div>
              <button
                type="button"
                onClick={() => setWidgetModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text2)]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-2">
              {[
                { key: "sentiment", ar: "لوحة معنويات السوق والمؤشرات", en: "Market Sentiment & Mini-Charts" },
                { key: "events", ar: "بانر اكتشف المزيد من الأحداث", en: "Discover More Events Banner" },
                { key: "promos", ar: "بطاقات الإدراجات الجديدة وصفر رسوم", en: "New Listings & Zero Fees Cards" },
                { key: "markets", ar: "جدول الأسواق الفورية والآجلة", en: "Spot & Futures Markets Table" },
                { key: "news", ar: "قسم الأخبار والإعلانات والأحداث", en: "Live News & Announcements Feed" },
              ].map((w) => (
                <label
                  key={w.key}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] cursor-pointer"
                >
                  <span className="text-xs font-bold text-[var(--ax-text)]">
                    {isEn ? w.en : w.ar}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(widgets[w.key])}
                    onChange={(e) =>
                      setWidgets((prev) => ({ ...prev, [w.key]: e.target.checked }))
                    }
                    className="accent-[var(--ax-amber)] w-4 h-4"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setWidgetModalOpen(false)}
              className="w-full h-10 rounded-xl btn-gold text-xs font-extrabold"
            >
              {isEn ? "Done" : "حفظ وإغلاق"}
            </button>
          </div>
        </div>
      )}

      <MexcCurrencySheet
        open={currencySheetOpen}
        onClose={() => setCurrencySheetOpen(false)}
        initialTab="fiat"
        mode="both"
        syncAssetUnitOnFiat={true}
      />
    </div>
  );
}
