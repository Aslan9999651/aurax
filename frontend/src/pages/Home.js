import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import {
  Search,
  Wallet,
  ArrowLeftRight,
  Gift,
  Coins,
  Percent,
  Calendar,
  Users,
  Award,
  Flame,
  TrendingUp,
  Newspaper,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Plus,
  UserCheck,
  Bell,
  Megaphone,
  Rocket,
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

const KNOWN_COIN_IMAGES = {
  BTC: "https://assets.coingecko.com/coins/images/1/small/bitcoin.png",
  ETH: "https://assets.coingecko.com/coins/images/279/small/ethereum.png",
  SOL: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
  BNB: "https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png",
  XRP: "https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png",
  DOGE: "https://assets.coingecko.com/coins/images/5/small/dogecoin.png",
  ADA: "https://assets.coingecko.com/coins/images/975/small/cardano.png",
  AVAX: "https://assets.coingecko.com/coins/images/12559/small/Avalanche_Circle_RedWhite_Trans.png",
  LINK: "https://assets.coingecko.com/coins/images/877/small/chainlink-new-logo.png",
  SUI: "https://assets.coingecko.com/coins/images/26375/small/sui-ocean-square.png",
  PAXG: "https://assets.coingecko.com/coins/images/9519/small/paxg.png",
  NVDA: "https://assets.coingecko.com/coins/images/30980/small/nvda.png",
};

function resolveCoinImage(symbol, marketItem) {
  const fromMarket =
    marketItem?.image ||
    marketItem?.logo ||
    marketItem?.logo_url ||
    marketItem?.icon ||
    marketItem?.thumb ||
    "";
  if (typeof fromMarket === "string" && fromMarket.trim()) {
    return fromMarket.trim();
  }
  const clean = String(symbol || "").toUpperCase();
  if (KNOWN_COIN_IMAGES[clean]) {
    return KNOWN_COIN_IMAGES[clean];
  }
  return `https://bin.bnbstatic.com/static/assets/logos/${clean}.png`;
}

function CoinAvatar({ symbol, image, sizeClass = "w-7 h-7", textClass = "text-[10px]" }) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanSym = String(symbol || "CO").toUpperCase();

  useEffect(() => {
    setImgFailed(false);
  }, [image, cleanSym]);

  if (!image || imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-amber)] flex items-center justify-center ${textClass} font-extrabold mono shrink-0`}
      >
        {cleanSym.slice(0, 2)}
      </div>
    );
  }

  return (
    <img
      src={image}
      alt={cleanSym}
      loading="lazy"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-full object-cover bg-[var(--ax-s2)] border border-[var(--ax-border)] shrink-0`}
    />
  );
}

const FALLBACK_MEXC_TICKERS = [
  {
    id: "mexc-tk-1",
    textAr: "إشعار: متابعة الإدراجات الجديدة وتنبيهات التداول الفوري والعقود",
    textEn: "Notice: Live tracking for new listings, spot & futures alerts",
    target: "/markets",
  },
  {
    id: "mexc-tk-2",
    textAr: "أخبار: تحديثات السيولة وحركة الأزواج الأكثر نشاطاً اليوم",
    textEn: "News: Liquidity updates and most active pairs today",
    target: "/futures?symbol=BTC",
  },
];

const FALLBACK_MEXC_LISTINGS = [
  {
    id: "mexc-lst-1",
    pair: "NEW1/USDT",
    chg: "+14.20%",
    isUp: true,
    target: "/spot?symbol=BTC",
  },
  {
    id: "mexc-lst-2",
    pair: "NEW2/USDT",
    chg: "+7.85%",
    isUp: true,
    target: "/spot?symbol=ETH",
  },
  {
    id: "mexc-lst-3",
    pair: "NEW3/USDT",
    chg: "+3.40%",
    isUp: true,
    target: "/spot?symbol=SOL",
  },
];

const FALLBACK_MEXC_ARTICLES = [
  {
    id: "mexc-n1",
    category: "news",
    tag: "ترند",
    timeAr: "مباشر",
    timeEn: "Live",
    badgeAr: "أخبار",
    badgeEn: "NEWS",
    titleAr: "آخر أخبار السوق والسيولة على المنصة",
    titleEn: "Latest platform market and liquidity updates",
    summaryAr: "تغذية إخبارية وإعلانية متجددة داخل الصفحة الرئيسية.",
    summaryEn: "Live news and announcements synced directly on Home.",
    pair: "BTC",
    target: "/futures?symbol=BTC",
  },
  {
    id: "mexc-n2",
    category: "listings",
    tag: "الأحدث",
    timeAr: "جديد",
    timeEn: "New",
    badgeAr: "إدراجات",
    badgeEn: "LISTINGS",
    titleAr: "أحدث الإدراجات وأزواج التداول الجديدة",
    titleEn: "Latest token listings and newly added trading pairs",
    summaryAr: "استعراض سريع للأصول المضافة حديثاً وحركتها اللحظية.",
    summaryEn: "Quick view of newly added assets and their live momentum.",
    pair: "ETH",
    target: "/spot?symbol=ETH",
  },
  {
    id: "mexc-n3",
    category: "notices",
    tag: "مميز",
    timeAr: "إشعار",
    timeEn: "Notice",
    badgeAr: "إشعارات",
    badgeEn: "NOTICES",
    titleAr: "إشعارات النظام وحملات التداول والإعلانات الرسمية",
    titleEn: "Official notices, trading campaigns, and system alerts",
    summaryAr: "تنبيهات مستمرة في الشريط المتحرك وفي تبويب الإشعارات.",
    summaryEn: "Continuous alerts in the moving bar and Notices tab.",
    pair: "SOL",
    target: "/futures?symbol=SOL",
  },
];

const LAUNCH_BANNERS = [
  {
    id: "lp-1",
    titleAr: "أسعار ومؤشرات لحظية + أخبار وإشعارات مباشرة",
    titleEn: "Live Market Prices & Indicators + Real-Time News & Notices",
    subAr: "تنفيذ سريع ومراقبة فورية من مكان واحد",
    subEn: "Fast execution and real-time tracking in one view",
    step: "1/2",
    target: "/futures?symbol=BTC",
  },
  {
    id: "lp-2",
    titleAr: "الإدراجات الجديدة وتنبيهات السوق المباشرة",
    titleEn: "New Listings & Direct Market Alerts",
    subAr: "انتقل مباشرة إلى السوق أو افتح صفقتك الفورية",
    subEn: "Jump directly to Markets or open your spot trade",
    step: "2/2",
    target: "/markets",
  },
];

function formatPrice(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1000) {
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (n >= 1) return n.toFixed(2);
  if (n >= 0.01) return n.toFixed(4);
  return n.toFixed(6);
}

function formatSignedPct(val) {
  const n = Number(val || 0);
  const safe = Number.isFinite(n) ? n : 0;
  const sign = safe >= 0 ? "+" : "-";
  return `${sign}${Math.abs(safe).toFixed(2)}%`;
}

function buildWavePath(history = [], changePct = 0, width = 86, height = 24) {
  const pts = Array.isArray(history) && history.length >= 2 ? history.slice(-16) : [];
  const pct = Number(changePct || 0);
  const baseSeries =
    pts.length >= 2
      ? pts
      : [
          100,
          100 + pct * 0.2,
          100 + pct * 0.45,
          100 + pct * 0.35,
          100 + pct * 0.72,
          100 + pct * 0.62,
          100 + pct,
        ];
  const minV = Math.min(...baseSeries);
  const maxV = Math.max(...baseSeries);
  const span = maxV - minV;

  return baseSeries
    .map((v, i) => {
      const x = (i / Math.max(1, baseSeries.length - 1)) * width;
      const norm = span > 1e-12 ? (v - minV) / span : 0.5;
      const y = height - 3 - norm * (height - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function SparkWave({ history, changePct, width = 84, height = 24 }) {
  const pct = Number(changePct || 0);
  const isPos = pct >= 0;
  const strokeColor = isPos ? "#16C784" : "#EA3943";
  const d = buildWavePath(history, pct, width, height);
  const lastPt = d.split(" ").pop()?.split(",") || [width, height / 2];
  const lx = Number(lastPt[0]) || width;
  const ly = Number(lastPt[1]) || height / 2;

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
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ transition: "stroke 220ms ease" }}
      />
      <circle
        cx={lx}
        cy={ly}
        r="2.8"
        fill={strokeColor}
        style={{ transition: "cx 220ms ease, cy 220ms ease, fill 220ms ease" }}
      />
    </svg>
  );
}

function SentimentGauge({ pct = 50, isEn = false }) {
  const [animatedPct, setAnimatedPct] = useState(50);
  const animatedPctRef = useRef(50);

  useEffect(() => {
    const target = Math.max(5, Math.min(98, Math.round(Number(pct) || 0)));
    let rafId = null;
    const startVal = animatedPctRef.current;
    const delta = target - startVal;
    const duration = 450;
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
  const accent = isBull ? "#16C784" : "#EA3943";
  const labelText = isBull
    ? isEn
      ? "Bullish Sentiment"
      : "معنويات صاعدة"
    : isEn
    ? "Bearish Sentiment"
    : "معنويات هابطة";

  const r = 40;
  const cx = 52;
  const cy = 48;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - animatedPct / 100);

  return (
    <div className="flex flex-col items-center justify-center shrink-0 select-none">
      <div className="relative w-[104px] h-[56px] flex items-end justify-center">
        <svg width="104" height="56" viewBox="0 0 104 56" className="overflow-visible">
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={accent}
            strokeWidth="6.5"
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
          style={{ color: accent, transition: "color 240ms ease" }}
          className="absolute inset-x-0 bottom-1 text-center text-base font-extrabold mono leading-none"
        >
          {animatedPct}%
        </span>
      </div>
      <span
        style={{ color: accent, transition: "color 240ms ease" }}
        className="text-[11px] font-extrabold mt-0.5 leading-tight"
      >
        {labelText}
      </span>
    </div>
  );
}

export default function Home() {
  const { markets = [], preferredCurrency, isSar, convertVal, fmtVal } = useCrypto();
  const { user, isEn } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [hideBalance, setHideBalance] = useState(false);
  const [binanceMap, setBinanceMap] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [tickerSubTab, setTickerSubTab] = useState("trending");
  const [tickerMode, setTickerMode] = useState("spot");
  const [feedSection, setFeedSection] = useState("news");
  const [newsFilter, setNewsFilter] = useState("ترند");

  const [mexcTickers, setMexcTickers] = useState(FALLBACK_MEXC_TICKERS);
  const [mexcListings, setMexcListings] = useState(FALLBACK_MEXC_LISTINGS);
  const [mexcArticles, setMexcArticles] = useState(FALLBACK_MEXC_ARTICLES);

  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectRef = useRef(null);
  const mountedRef = useRef(true);

  const flushBinanceTickers = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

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
        const prevHist = Array.isArray(old.history) ? old.history : [];
        const nextHist =
          price > 0 ? [...prevHist.slice(-15), price] : prevHist;

        next[sym] = {
          symbol: sym,
          price: price > 0 ? price : old.price || 0,
          openPrice,
          change24h: pct,
          volume: vol > 0 ? vol : old.volume || 0,
          history: nextHist,
        };
      }
      return next;
    });
  }, []);

  const syncBinancePrices = useCallback(async () => {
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
          const pct = Number(item.priceChangePercent || 0);
          const mid = openPrice > 0 ? (openPrice + price) / 2 : price;
          map[sym] = {
            symbol: sym,
            price,
            openPrice,
            change24h: pct,
            volume: Number(item.quoteVolume || 0),
            history: [openPrice, mid, price].filter((v) => v > 0),
          };
        }
        setBinanceMap(map);
        return;
      } catch {
        // try next Binance base
      }
    }
  }, []);

  const syncMexcFeed = useCallback(async () => {
    try {
      const res = await fetch(MEXC_FEED_ENDPOINT, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!mountedRef.current || !data || typeof data !== "object") return;

      if (Array.isArray(data.tickers) && data.tickers.length) {
        setMexcTickers(data.tickers);
      }
      if (Array.isArray(data.listings) && data.listings.length) {
        setMexcListings(data.listings);
      }
      if (Array.isArray(data.articles) && data.articles.length) {
        setMexcArticles(data.articles);
      }
    } catch {
      // keep existing feed
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([syncBinancePrices(), syncMexcFeed()]);
    if (mountedRef.current) setRefreshing(false);
  }, [syncBinancePrices, syncMexcFeed]);

  useEffect(() => {
    mountedRef.current = true;
    refreshAll();

    const mexcTimer = window.setInterval(syncMexcFeed, 45000);

    const connectBinanceWs = () => {
      if (!mountedRef.current) return;
      const ws = new WebSocket(BINANCE_WS_URL);
      wsRef.current = ws;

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
        reconnectRef.current = window.setTimeout(connectBinanceWs, 2500);
      };
    };

    connectBinanceWs();

    return () => {
      mountedRef.current = false;
      window.clearInterval(mexcTimer);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [flushBinanceTickers, refreshAll, syncMexcFeed]);

  const totalBalanceUsdt = useMemo(() => {
    const balances = user?.balances || {};
    if (typeof balances.USDT === "number") return balances.USDT;
    return Object.values(balances).reduce((acc, v) => acc + (Number(v) || 0), 0);
  }, [user]);

  const binanceCoins = useMemo(() => {
    const map = new Map();
    const marketBySym = new Map();

    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (sym) marketBySym.set(sym, m);
    });

    Object.values(binanceMap).forEach((item) => {
      const m = marketBySym.get(item.symbol);
      map.set(item.symbol, {
        id: item.symbol.toLowerCase(),
        symbol: item.symbol,
        name: m?.name || item.symbol,
        image: resolveCoinImage(item.symbol, m),
        price: item.price,
        change24h: item.change24h,
        volume: item.volume,
        history: item.history || [],
      });
    });

    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (!sym) return;
      const live = map.get(sym);
      const price = Number(live?.price || m.live_price || m.current_price || 0);
      const chg = Number(live?.change24h ?? m.price_change_percentage_24h ?? 0);
      const vol = Number(live?.volume || m.total_volume || 0);
      const spark = Array.isArray(m?.sparkline_in_7d?.price)
        ? m.sparkline_in_7d.price.slice(-16)
        : [];
      const history =
        live?.history && live.history.length >= 2
          ? live.history
          : spark.length >= 2
          ? spark
          : price > 0
          ? [price * (1 - chg / 100), price]
          : [];

      map.set(sym, {
        id: m.id || sym.toLowerCase(),
        symbol: sym,
        name: m.name || live?.name || sym,
        image: resolveCoinImage(sym, m),
        price,
        change24h: chg,
        volume: vol,
        history,
      });
    });

    return Array.from(map.values());
  }, [binanceMap, markets]);

  const getBinanceCoin = useCallback(
    (sym) => {
      const clean = String(sym || "").toUpperCase();
      return (
        binanceCoins.find((c) => c.symbol === clean) || {
          id: clean.toLowerCase(),
          symbol: clean,
          name: clean,
          image: resolveCoinImage(clean, null),
          price: 0,
          change24h: 0,
          volume: 0,
          history: [],
        }
      );
    },
    [binanceCoins]
  );

  const btcCoin = getBinanceCoin("BTC");
  const ethCoin = getBinanceCoin("ETH");
  const solCoin = getBinanceCoin("SOL");
  const nvdaCoin = getBinanceCoin("NVDA");
  const xauCoin = getBinanceCoin("PAXG");
  const semiCoin = getBinanceCoin("AVAX");

  const sentimentPct = useMemo(() => {
    const basket = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "SUI"].map(
      (s) => getBinanceCoin(s)
    );
    const valid = basket.filter((c) => Number.isFinite(Number(c.change24h)));
    if (!valid.length) return 50;
    const avgChange =
      valid.reduce((acc, c) => acc + Number(c.change24h || 0), 0) / valid.length;
    const rawScore = 50 + avgChange * 6.5;
    return Math.max(5, Math.min(96, Math.round(rawScore)));
  }, [getBinanceCoin]);

  const quickServices = [
    {
      id: "rewards",
      labelAr: "مكافآت التداول",
      labelEn: "Trading Rewards",
      icon: Gift,
      badge: "",
      onClick: () => navigate("/wallet"),
    },
    {
      id: "earn",
      labelAr: "اكتشف توفيراتك",
      labelEn: "Discover Earn",
      icon: Coins,
      badge: "BTC",
      onClick: () => navigate("/markets"),
    },
    {
      id: "zero-fee",
      labelAr: "عقود الأسهم بلا رسوم",
      labelEn: "Zero-Fee Stocks",
      icon: Percent,
      badge: "",
      onClick: () => navigate("/markets"),
    },
    {
      id: "sniper",
      labelAr: "اقتنص BTC بذكاء",
      labelEn: "Smart Entry",
      icon: TrendingUp,
      badge: "",
      onClick: () => navigate("/futures?symbol=BTC"),
    },
    {
      id: "m-day",
      labelAr: "M-Day",
      labelEn: "M-Day",
      icon: Award,
      badge: "2",
      onClick: () => navigate("/markets"),
    },
    {
      id: "my-rewards",
      labelAr: "مكافآتي",
      labelEn: "My Rewards",
      icon: Flame,
      badge: "",
      onClick: () => navigate("/account"),
    },
    {
      id: "p2p",
      labelAr: "P2P",
      labelEn: "P2P",
      icon: Users,
      badge: "",
      onClick: () => navigate("/wallet"),
    },
    {
      id: "events",
      labelAr: "مركز الأحداث",
      labelEn: "Events Hub",
      icon: Calendar,
      badge: "",
      onClick: () => navigate("/markets"),
    },
  ];

  const watchlistRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [];

    if (tickerSubTab === "stocks") {
      list = [
        { ...nvdaCoin, symbol: "NVDA", name: nvdaCoin.name || "NVDA" },
        { ...xauCoin, symbol: "PAXG", name: xauCoin.name || "GOLD (XAU)" },
        btcCoin,
        ethCoin,
        solCoin,
      ];
    } else if (tickerSubTab === "favorites") {
      list = ["BTC", "ETH", "SOL", "BNB", "XRP"].map((s) => getBinanceCoin(s));
    } else {
      list = ["BTC", "ETH", "PAXG", "SOL", "XRP", "DOGE"].map((s) => getBinanceCoin(s));
    }

    if (q) {
      return binanceCoins
        .filter((c) => c.symbol.toLowerCase().includes(q) || (c.name || "").toLowerCase().includes(q))
        .slice(0, 8);
    }

    return list;
  }, [
    searchQuery,
    tickerSubTab,
    binanceCoins,
    btcCoin,
    ethCoin,
    solCoin,
    nvdaCoin,
    xauCoin,
    getBinanceCoin,
  ]);

  const filteredFeed = useMemo(() => {
    if (feedSection === "listings") {
      const byCat = mexcArticles.filter((a) => a.category === "listings");
      return byCat.length ? byCat : mexcArticles;
    }
    if (feedSection === "notices") {
      const byCat = mexcArticles.filter((a) => a.category === "notices");
      return byCat.length ? byCat : mexcArticles;
    }
    if (feedSection !== "news") return mexcArticles;
    if (newsFilter === "ترند") return mexcArticles;
    const byTag = mexcArticles.filter((n) => n.tag === newsFilter);
    return byTag.length ? byTag : mexcArticles;
  }, [feedSection, newsFilter, mexcArticles]);

  const activeBanner = LAUNCH_BANNERS[bannerIdx % LAUNCH_BANNERS.length];
  const quoteCode = isSar ? "SAR" : preferredCurrency || "USD";
  const displayTotalBalance = hideBalance ? "••••" : formatPrice(convertVal(totalBalanceUsdt));

  const goTradeSymbol = (sym) => {
    const clean = String(sym || "BTC").toUpperCase();
    navigate(tickerMode === "futures" ? `/futures?symbol=${clean}` : `/spot?symbol=${clean}`);
  };

  const btcChg = Number(btcCoin.change24h || 0);
  const btcPos = btcChg >= 0;

  const assetColumns = [
    {
      key: "semi",
      catAr: "أشباه الموصلات...",
      catEn: "Semiconductors",
      sym: "SOXL",
      coinSym: semiCoin.symbol,
      image: semiCoin.image,
      chg: Number(semiCoin.change24h || 0),
      history: semiCoin.history,
      target: `/spot?symbol=${semiCoin.symbol}`,
    },
    {
      key: "stocks",
      catAr: "الأسهم",
      catEn: "Stocks",
      sym: "NVDA",
      coinSym: nvdaCoin.symbol,
      image: nvdaCoin.image,
      chg: Number(nvdaCoin.change24h || 0),
      history: nvdaCoin.history,
      target: "/markets",
    },
    {
      key: "metals",
      catAr: "المعادن",
      catEn: "Metals",
      sym: "GOLD(XAU)",
      coinSym: xauCoin.symbol,
      image: xauCoin.image,
      chg: Number(xauCoin.change24h || 0),
      history: xauCoin.history,
      target: `/spot?symbol=${xauCoin.symbol}`,
    },
  ];

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24"
    >
      <style>{`
        @keyframes auraxMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .aurax-marquee-track {
          display: flex;
          width: max-content;
          animation: auraxMarquee 26s linear infinite;
        }
        .aurax-marquee-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="max-w-[560px] mx-auto px-3 space-y-3">
        {/* الشريط العلوي + بحث + تحديث */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/account")}
            aria-label={isEn ? "Account" : "الحساب"}
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] shrink-0"
          >
            <UserCheck size={15} />
          </button>

          <button
            type="button"
            onClick={() => setFeedSection("notices")}
            aria-label={isEn ? "Notifications" : "الإشعارات"}
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
          >
            <Bell size={15} />
          </button>

          <div className="relative flex-1">
            <Search
              size={14}
              className={`absolute ${isEn ? "left-3" : "right-3"} top-1/2 -translate-y-1/2 text-[var(--ax-text3)]`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isEn ? "Search pairs & trends" : "ابحث عن الأزواج والاتجاهات"}
              className={`w-full h-9 bg-[var(--ax-s1)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-full ${
                isEn ? "pl-8 pr-3" : "pr-8 pl-3"
              } text-xs outline-none`}
            />
          </div>

          <button
            type="button"
            onClick={refreshAll}
            aria-label={isEn ? "Refresh" : "تحديث"}
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-amber)] shrink-0"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin text-[var(--ax-amber)]" : ""} />
          </button>
        </div>

        {/* شريط الإشعارات المتحرك */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl px-2.5 py-1.5 flex items-center gap-2 overflow-hidden">
          <span className="px-2 py-0.5 rounded-md bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[10px] font-extrabold shrink-0 inline-flex items-center gap-1">
            <Megaphone size={11} />
            <span>{isEn ? "ALERTS" : "تنبيهات"}</span>
          </span>

          <div className="overflow-hidden flex-1">
            <div className="aurax-marquee-track gap-6 items-center text-[11px] font-bold text-[var(--ax-text2)]">
              {[...mexcTickers, ...mexcTickers].map((tk, idx) => (
                <button
                  key={`${tk.id}-${idx}`}
                  type="button"
                  onClick={() => navigate(tk.target || "/markets")}
                  className="hover:text-[var(--ax-amber)] whitespace-nowrap transition"
                >
                  • {isEn ? tk.textEn || tk.textAr : tk.textAr || tk.textEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* إجمالي الأصول وأزرار التداول والإيداع */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setHideBalance((prev) => !prev)}
              className="text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] inline-flex items-center gap-1"
            >
              <span>{isEn ? "Total Assets" : "إجمالي الأصول"}</span>
              <span className="text-[10px] text-[var(--ax-text3)]">{hideBalance ? "▾" : "▴"}</span>
            </button>

            <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--ax-s2)] text-[var(--ax-amber)] font-bold mono">
              AURAX
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold mono text-[var(--ax-text)]">
              {displayTotalBalance}
            </span>
            <span className="text-xs font-bold text-[var(--ax-text3)] mono">{quoteCode}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${btcCoin.symbol}`)}
              className="py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-extrabold text-[var(--ax-text)] transition inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight size={14} className="text-[var(--ax-amber)]" />
              <span>{isEn ? "Trade" : "تداول"}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/wallet")}
              className="py-2.5 rounded-xl btn-gold text-xs font-extrabold transition inline-flex items-center justify-center gap-1.5"
            >
              <Wallet size={14} />
              <span>{isEn ? "Deposit" : "إيداع"}</span>
            </button>
          </div>
        </div>

        {/* شبكة الأدوات والخدمات السريعة */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3">
          <div className="grid grid-cols-4 gap-y-3.5 gap-x-2">
            {quickServices.map((item) => {
              const IconComp = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="relative flex flex-col items-center text-center gap-1.5 group"
                >
                  {item.badge && (
                    <span className="absolute -top-1.5 right-2 px-1.5 py-0.2 rounded-md bg-[var(--ax-amber)] text-[#090D16] text-[9px] font-extrabold mono z-10">
                      {item.badge}
                    </span>
                  )}
                  <div className="w-11 h-11 rounded-2xl bg-[var(--ax-s2)] group-hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] transition">
                    <IconComp size={18} />
                  </div>
                  <span className="text-[11px] font-bold text-[var(--ax-text2)] group-hover:text-[var(--ax-text)] leading-tight">
                    {isEn ? item.labelEn : item.labelAr}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* الإدراجات الجديدة + بطاقة صفر رسوم */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 text-[var(--ax-text)]">
                <Rocket size={13} className="text-[var(--ax-amber)]" />
                <span>{isEn ? "New Listings" : "إدراجات جديدة"}</span>
              </span>
              <button
                type="button"
                onClick={() => setFeedSection("listings")}
                className="text-[10px] text-[var(--ax-amber)]"
              >
                ›
              </button>
            </div>
            <div className="space-y-1.5">
              {mexcListings.slice(0, 3).map((lst) => (
                <button
                  key={lst.id}
                  type="button"
                  onClick={() => navigate(lst.target || "/markets")}
                  className="w-full flex items-center justify-between text-[11px] py-0.5 hover:opacity-85"
                >
                  <span className="font-bold mono text-[var(--ax-text)] truncate">{lst.pair}</span>
                  <span
                    className={`font-extrabold mono ${
                      lst.isUp !== false ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                    }`}
                  >
                    {lst.chg}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div
            onClick={() => navigate("/markets")}
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 flex flex-col justify-between cursor-pointer hover:border-[var(--ax-amber)]/50 transition"
          >
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span>{isEn ? "Zero Fees" : "صفر رسوم"}</span>
              <span className="text-[10px] text-[var(--ax-text3)]">›</span>
            </div>
            <div className="my-1">
              <div className="text-lg font-extrabold mono text-[var(--ax-amber)]">$0.13</div>
              <div className="text-[10px] text-[var(--ax-text3)]">
                {isEn ? "Saved on trading fees" : "تم توفيرها من الرسوم"}
              </div>
            </div>
          </div>
        </div>

        {/* بطاقة الكريبتو والمؤشر القوسي والموجات الحية */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <SentimentGauge pct={sentimentPct} isEn={isEn} />

            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${btcCoin.symbol}`)}
              className="flex items-center gap-2.5 shrink-0 hover:opacity-90 transition"
            >
              <div className="flex flex-col items-end">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold mono text-[var(--ax-text)]">BTC</span>
                  <CoinAvatar
                    symbol="BTC"
                    image={btcCoin.image}
                    sizeClass="w-5 h-5"
                    textClass="text-[9px]"
                  />
                </div>
                <span
                  dir="ltr"
                  style={{ transition: "color 220ms ease" }}
                  className={`text-xs font-extrabold mono mt-0.5 ${
                    btcPos ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                  }`}
                >
                  {formatSignedPct(btcChg)}
                </span>
              </div>

              <SparkWave history={btcCoin.history} changePct={btcChg} width={86} height={24} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[var(--ax-border)]">
            {assetColumns.map((col) => {
              const isPos = col.chg >= 0;
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => navigate(col.target)}
                  className="p-2 rounded-xl bg-[var(--ax-s2)]/65 hover:bg-[var(--ax-s2)] transition flex flex-col items-start text-right gap-1 min-w-0"
                >
                  <span className="text-[10px] text-[var(--ax-text3)] truncate w-full">
                    {isEn ? col.catEn : col.catAr}
                  </span>
                  <div className="flex items-center gap-1.5 w-full min-w-0">
                    <CoinAvatar
                      symbol={col.coinSym}
                      image={col.image}
                      sizeClass="w-4 h-4"
                      textClass="text-[8px]"
                    />
                    <span className="text-xs font-extrabold mono text-[var(--ax-text)] truncate">
                      {col.sym}
                    </span>
                  </div>
                  <div className="w-full flex items-center justify-between gap-1 pt-0.5">
                    <span
                      dir="ltr"
                      style={{ transition: "color 220ms ease" }}
                      className={`text-[11px] font-extrabold mono ${
                        isPos ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                      }`}
                    >
                      {formatSignedPct(col.chg)}
                    </span>
                    <SparkWave history={col.history} changePct={col.chg} width={54} height={20} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* شريط العروض التفاعلي */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => navigate(activeBanner.target)}
            className="px-3.5 py-2 rounded-xl btn-gold text-xs font-extrabold shrink-0"
          >
            {isEn ? "Join" : "انضم"}
          </button>

          <div className={`min-w-0 flex-1 ${isEn ? "text-left" : "text-right"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold mono text-[var(--ax-amber)]">
                {activeBanner.step}
              </span>
              <span className="text-xs font-extrabold text-[var(--ax-text)] truncate">
                {isEn ? activeBanner.titleEn : activeBanner.titleAr}
              </span>
            </div>
            <div className="text-[11px] text-[var(--ax-text3)] truncate mt-0.5">
              {isEn ? activeBanner.subEn : activeBanner.subAr}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setBannerIdx((prev) => (prev - 1 + LAUNCH_BANNERS.length) % LAUNCH_BANNERS.length)
              }
              className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              onClick={() => setBannerIdx((prev) => (prev + 1) % LAUNCH_BANNERS.length)}
              className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <ChevronLeft size={14} />
            </button>
          </div>
        </div>

        {/* قائمة الأسعار الفورية */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            <div className="flex items-center gap-3">
              {[
                { id: "favorites", ar: "المفضلة", en: "Favorites" },
                { id: "trending", ar: "رائج", en: "Trending" },
                { id: "stocks", ar: "أصول", en: "Assets" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTickerSubTab(t.id)}
                  className={`pb-1 transition ${
                    tickerSubTab === t.id
                      ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                      : "text-[var(--ax-text3)]"
                  }`}
                >
                  {isEn ? t.en : t.ar}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-[var(--ax-s2)] p-0.5 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setTickerMode("spot")}
                className={`px-2 py-0.5 rounded-md font-bold ${
                  tickerMode === "spot"
                    ? "bg-[var(--ax-s1)] text-[var(--ax-amber)]"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                {isEn ? "Spot" : "الفورية"}
              </button>
              <button
                type="button"
                onClick={() => setTickerMode("futures")}
                className={`px-2 py-0.5 rounded-md font-bold ${
                  tickerMode === "futures"
                    ? "bg-[var(--ax-s1)] text-[var(--ax-amber)]"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                {isEn ? "Futures" : "الآجلة"}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-1">
            <span>{isEn ? "Pair" : "الزوج"}</span>
            <div className="flex items-center gap-6">
              <span>{isEn ? "Last Price" : "آخر سعر"}</span>
              <span>{isEn ? "24h Chg" : "تغيير"}</span>
            </div>
          </div>

          <div className="divide-y divide-[var(--ax-border)]/70">
            {watchlistRows.map((row) => {
              const chg = Number(row.change24h || 0);
              const isPos = chg >= 0;
              const convPrice = convertVal(row.price);

              return (
                <div
                  key={row.symbol}
                  onClick={() => goTradeSymbol(row.symbol)}
                  className="py-2.5 px-1 flex items-center justify-between gap-2 hover:bg-[var(--ax-s2)]/60 rounded-xl cursor-pointer transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CoinAvatar symbol={row.symbol} image={row.image} />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold mono text-[var(--ax-text)] truncate">
                        {row.symbol}USDT
                      </div>
                      <div className="text-[10px] text-[var(--ax-text3)] truncate">{row.name}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className={isEn ? "text-right" : "text-left"}>
                      <div className="text-xs font-extrabold mono text-[var(--ax-text)]">
                        {formatPrice(convPrice)}
                      </div>
                      <div className="text-[10px] text-[var(--ax-text3)] mono">
                        {isSar ? fmtVal(row.price) : `$${formatPrice(row.price)}`}
                      </div>
                    </div>

                    <span
                      dir="ltr"
                      className={`min-w-[66px] text-center px-2 py-1 rounded-md text-[11px] font-extrabold mono ${
                        isPos ? "bg-[var(--ax-green)] text-white" : "bg-[var(--ax-red)] text-white"
                      }`}
                    >
                      {formatSignedPct(chg)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => navigate("/markets")}
            className="w-full py-2 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-bold text-[var(--ax-amber)] transition inline-flex items-center justify-center gap-1"
          >
            <Plus size={14} />
            <span>{isEn ? "View All Markets" : "عرض جميع الأسواق"}</span>
          </button>
        </div>

        {/* قسم الأخبار والإدراجات والإشعارات والميدان */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-3">
          <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            {[
              { id: "news", ar: "أخبار", en: "News", icon: Newspaper },
              { id: "listings", ar: "الإدراجات", en: "Listings", icon: Rocket },
              { id: "notices", ar: "الإشعارات", en: "Notices", icon: Bell },
              { id: "square", ar: "ميدان", en: "Square", icon: Sparkles },
            ].map((tab) => {
              const IconTab = tab.icon;
              const active = feedSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedSection(tab.id)}
                  className={`inline-flex items-center gap-1 pb-1 whitespace-nowrap transition ${
                    active
                      ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)]"
                      : "text-[var(--ax-text3)]"
                  }`}
                >
                  <IconTab size={13} className={active ? "text-[var(--ax-amber)]" : ""} />
                  <span>{isEn ? tab.en : tab.ar}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            {["ترند", "الأحدث", "مميز"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setNewsFilter(f)}
                className={`px-2.5 py-1 rounded-full transition ${
                  newsFilter === f
                    ? "bg-[var(--ax-s2)] text-[var(--ax-amber)] border border-[var(--ax-amber)]/40"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {filteredFeed.map((article) => {
              const liveCoin = getBinanceCoin(article.pair || "BTC");
              const livePrice = Number(liveCoin.price || 0);
              const liveChg = Number(liveCoin.change24h || 0);
              const isPos = liveChg >= 0;

              return (
                <div
                  key={article.id}
                  onClick={() => navigate(article.target || "/markets")}
                  className="p-3 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)]/80 border border-[var(--ax-border)] cursor-pointer transition space-y-2"
                >
                  <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)]">
                    <span className="px-2 py-0.5 rounded bg-[var(--ax-s1)] text-[var(--ax-amber)] font-bold">
                      {isEn ? article.badgeEn || article.badgeAr : article.badgeAr || article.badgeEn}
                    </span>
                    <span>{isEn ? article.timeEn || article.timeAr : article.timeAr || article.timeEn}</span>
                  </div>

                  <div className="text-xs font-extrabold text-[var(--ax-text)] leading-relaxed">
                    {isEn ? article.titleEn || article.titleAr : article.titleAr || article.titleEn}
                  </div>

                  <p className="text-[11px] text-[var(--ax-text2)] leading-relaxed">
                    {isEn ? article.summaryEn || article.summaryAr : article.summaryAr || article.summaryEn}
                  </p>

                  <div className="flex items-center justify-between pt-1 border-t border-[var(--ax-border)]/60 text-[11px] mono">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--ax-text)]">
                      <CoinAvatar
                        symbol={article.pair || "BTC"}
                        image={liveCoin.image}
                        sizeClass="w-4 h-4"
                        textClass="text-[8px]"
                      />
                      <span>{article.pair || "BTC"}USDT</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--ax-text3)]">${formatPrice(livePrice)}</span>
                      <span
                        dir="ltr"
                        className={`px-2 py-0.5 rounded font-extrabold ${
                          isPos
                            ? "bg-[var(--ax-green)]/15 text-[var(--ax-green)]"
                            : "bg-[var(--ax-red)]/15 text-[var(--ax-red)]"
                        }`}
                      >
                        {formatSignedPct(liveChg)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
