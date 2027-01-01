import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto, getCoinIconUrl, StableCoinIcon } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  X,
  Search,
  CandlestickChart,
  MoreHorizontal,
  Plus,
  Minus,
  Info,
  ClipboardList,
  ArrowLeftRight,
  ArrowDown,
  ArrowUpDown,
  CreditCard,
  Check,
  FileText,
  Wallet,
  Sparkles,
  Sun,
  Moon,
  Clock,
  SlidersHorizontal,
  GitBranch,
  Activity,
  TrendingUp,
  ShieldCheck,
  RefreshCw,
  Landmark,
  Star,
} from "lucide-react";
import { useThemeMode } from "../components/Layout";

const SPOT_LAST_SYM_KEY = "aurax_spot_last_symbol";

function readSavedSpotSymbol() {
  try {
    const v = (localStorage.getItem(SPOT_LAST_SYM_KEY) || "").trim().toUpperCase().replace(/USDT$/, "");
    if (v) return v;
  } catch {
    /* ignore */
  }
  return "BTC";
}

const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

/* ============================================================================
 * FORMATTING HELPERS (EXACT MEXC COMPACT ZEROS & PRECISION)
 * ============================================================================ */
function fmtBookPrice(raw, stepStr = "0.01") {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  const dec = stepStr === "10" || stepStr === "1" ? 0 : stepStr === "0.1" ? 1 : n >= 100 ? 2 : n >= 1 ? 4 : 6;
  if (n >= 1000) {
    return n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  return n.toFixed(dec);
}

function fmtCompactQty(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "0.00000000";
  if (n >= 100) return n.toFixed(4);
  if (n >= 1) return n.toFixed(6);
  if (n >= 0.001) return n.toFixed(8);
  const fixed = n.toFixed(12);
  const m = fixed.match(/^0\.(0+)(\d{1,4})/);
  if (m && m[1].length >= 4) {
    return `0.0{${m[1].length}}${m[2]}`;
  }
  return n.toFixed(8);
}

function fmtBalClean(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  if (n >= 1) return Number(n.toFixed(4)).toString();
  return Number(n.toFixed(6)).toString();
}

function getDepthBarStyle(pct, isBuy) {
  const widthPct = Math.min(100, Math.max(8, Number(pct) || 8));
  const fillColor = isBuy ? "rgba(22, 199, 132, 0.16)" : "rgba(246, 70, 93, 0.18)";
  return {
    backgroundImage: `linear-gradient(to left, ${fillColor}, ${fillColor})`,
    backgroundPosition: "right center",
    backgroundRepeat: "no-repeat",
    backgroundSize: `${widthPct}% 100%`,
    transition: "background-size 160ms ease-out",
  };
}

async function submitWalletTransfer(payload) {
  try {
    return await api.post("/wallet/transfer", payload);
  } catch (err) {
    if (err?.response?.status === 404) {
      return await api.post("/api/wallet/transfer", payload);
    }
    throw err;
  }
}

/* ============================================================================
 * STATIC CONFIGS MATCHING MEXC SCREENSHOTS (1000148334..344)
 * ============================================================================ */
const ORDER_TYPES = [
  {
    id: "limit",
    label: "الحد",
    desc: "الشراء أو البيع بسعر محدد أو أفضل",
    icon: SlidersHorizontal,
  },
  {
    id: "market",
    label: "السوق",
    desc: "الشراء أو البيع فوراً بأفضل سعر متاح",
    icon: TrendingUp,
  },
  {
    id: "tpsl",
    label: "TP/SL",
    desc: "يضع طلباً محدداً أو طلب السوق عندما يصل السعر إلى سعر التشغيل",
    icon: Activity,
  },
  {
    id: "oco",
    label: "OCO",
    desc: "يقدم طلبين في وقت واحد. عند تفعيل أحدهما، يُلغى الآخر تلقائياً.",
    icon: GitBranch,
  },
  {
    id: "trailing",
    label: "الإيقاف المتحرك",
    desc: "يتم تحديد سعر التشغيل بناءً على اتجاهات السوق، ويتم تنفيذه عندما ينعكس السعر بمقدار محدد مسبقاً.",
    icon: ShieldCheck,
  },
];

const TRANSFER_WALLETS = [
  { id: "futures", label: "العقود الآجلة", shortIcon: "F" },
  { id: "spot", label: "العقود الفورية", shortIcon: "S" },
  { id: "fiat", label: "الفيات", shortIcon: "P" },
  { id: "prediction", label: "سوق التوقعات", shortIcon: "Q" },
];

const TRANSFER_PROMOS = [
  {
    top: "عقود أسهم غير محدودة بدون رسوم، مدخرات بدون حدود",
    sub: "مزايا ميجا: تحدي بدون رسوم",
    badge: "0%",
  },
  {
    top: "تحويل فوري ومجاني 100% بين جميع محافظ AuraX",
    sub: "بدون أي رسوم شبكة أو تأخير",
    badge: "0%",
  },
  {
    top: "صفر رسوم صانع سوق (Maker 0%) في التداول الفوري",
    sub: "سيولة فورية على أكثر من 120 زوج تداول",
    badge: "0%",
  },
  {
    top: "تداول العقود الآجلة برافعة تصل إلى 200X",
    sub: "دعم كامل للهامش المتبادل والمعزول",
    badge: "200X",
  },
  {
    top: "شارك في مهرجان TradFi وحوض جوائز 1,000,000 USDT",
    sub: "عروض حصرية لمتداولي AuraX",
    badge: "$1M",
  },
];

const BOOK_STEPS = ["0.01", "0.1", "1", "10"];
const MINI_CHART_INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"];

/* ============================================================================
 * INLINE MINI CANDLE / LINE CHART COMPONENT (FOR BOTTOM CHART DRAWER)
 * ============================================================================ */
function InlineMiniChart({ candles = [], isUp = true }) {
  if (!candles.length) {
    return (
      <div className="h-[150px] flex items-center justify-center text-xs text-[var(--ax-text3)]">
        جارٍ تحميل الرسم البياني الحي...
      </div>
    );
  }
  const w = 360;
  const h = 148;
  const padY = 10;
  const highs = candles.map((c) => c.h);
  const lows = candles.map((c) => c.l);
  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const range = maxP - minP || 1;
  const stepX = w / Math.max(1, candles.length);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[148px] overflow-visible">
      <defs>
        <linearGradient id="spotMiniGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isUp ? "#16C784" : "#F6465D"} stopOpacity="0.22" />
          <stop offset="100%" stopColor={isUp ? "#16C784" : "#F6465D"} stopOpacity="0" />
        </linearGradient>
      </defs>
      {candles.map((c, idx) => {
        const x = idx * stepX + stepX / 2;
        const yHigh = padY + ((maxP - c.h) / range) * (h - padY * 2);
        const yLow = padY + ((maxP - c.l) / range) * (h - padY * 2);
        const yOpen = padY + ((maxP - c.o) / range) * (h - padY * 2);
        const yClose = padY + ((maxP - c.c) / range) * (h - padY * 2);
        const green = c.c >= c.o;
        const color = green ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)";
        const bodyTop = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
        const bodyW = Math.max(2, stepX * 0.62);
        return (
          <g key={idx}>
            <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1" />
            <rect
              x={x - bodyW / 2}
              y={bodyTop}
              width={bodyW}
              height={bodyH}
              fill={color}
              rx="0.6"
            />
          </g>
        );
      })}
    </svg>
  );
}

function SpotCoinLogo({ symbol, image, size = 26 }) {
  return <StableCoinIcon symbol={symbol} image={image} size={size} />;
}

export default function Spot() {
  const { markets = [], mexcSpot = [], marketOverrides, getOverrideInfo, getEffectivePrice, getEffectiveVolume, preferredCurrency, sarRate = 3.75, isSar = false, convertVal, fmtFiat, fmtSignedFiat } = useCrypto();
  const { user, refresh, updateBalances } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = (searchParams.get("symbol") || "").trim().toUpperCase().replace(/USDT$/, "") || readSavedSpotSymbol();
  const initialSide = searchParams.get("side") === "sell" ? "sell" : "buy";

  // Streaming state
  const [streamCoins, setStreamCoins] = useState({});
  const [liveDepth, setLiveDepth] = useState({ bids: [], asks: [], alreadyScaled: false });
  const [waveTick, setWaveTick] = useState(0);
  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const depthWsRef = useRef(null);
  const reconnectRef = useRef(null);
  const mountedRef = useRef(true);

  // Pair & Order Form State
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [side, setSide] = useState(initialSide); // "buy" | "sell"
  const [orderType, setOrderType] = useState("market"); // "limit" | "market" | "tpsl" | "oco" | "trailing"
  const [priceInput, setPriceInput] = useState("");
  const [triggerPriceInput, setTriggerPriceInput] = useState("");
  const [ocoStopLimitInput, setOcoStopLimitInput] = useState("");
  const [tpslExecMode, setTpslExecMode] = useState("market"); // "market" | "limit"
  const [trailingPct, setTrailingPct] = useState("1");
  const [amountInputMode, setAmountInputMode] = useState("total"); // "total" (USDT) | "qty" (BTC)
  const [amount, setAmount] = useState("");
  const [totalQuote, setTotalQuote] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Order Book controls
  const [bookStep, setBookStep] = useState("0.01");
  const [bookStepMenuOpen, setBookStepMenuOpen] = useState(false);
  const [bookViewMode, setBookViewMode] = useState("both"); // "both" | "bids" | "asks"
  const [bookAmountUnit, setBookAmountUnit] = useState("base"); // "base" | "quote"

  // Bottom Orders / Trades / Strategies Tabs
  const [activeBottomTab, setActiveBottomTab] = useState("open"); // "open" | "trades" | "strategies"
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [openOrders, setOpenOrders] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_spot_open_orders_v1") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [executedOrders, setExecutedOrders] = useState([]);
  const [strategies, setStrategies] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_spot_strategies_v1") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  // Modals & Sheets State
  const [showOrderTypeSheet, setShowOrderTypeSheet] = useState(false);
  const [showAddFundsSheet, setShowAddFundsSheet] = useState(false);
  const [addFundsShowMore, setAddFundsShowMore] = useState(false);
  const [showTransferPage, setShowTransferPage] = useState(false);
  const [transferFrom, setTransferFrom] = useState("futures"); // "futures" | "spot" | "fiat" | "prediction"
  const [transferTo, setTransferTo] = useState("spot");
  const [transferCurrency, setTransferCurrency] = useState("USDT");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [transferWalletPicker, setTransferWalletPicker] = useState(null); // null | "from" | "to"
  const [transferCoinPicker, setTransferCoinPicker] = useState(false);
  const [transferPromoIdx, setTransferPromoIdx] = useState(0);
  const [showTransferHistory, setShowTransferHistory] = useState(false);
  const [transferHistory, setTransferHistory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_spot_transfer_hist_v1") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [showOrderHistoryModal, setShowOrderHistoryModal] = useState(false);
  const [showAvailSheet, setShowAvailSheet] = useState(false);
  const [showStrategyModal, setShowStrategyModal] = useState(false);
  const [strategyAmount, setStrategyAmount] = useState("50");
  const [strategyFreq, setStrategyFreq] = useState("يومياً");

  // Inline Expandable Mini Chart Drawer
  const [miniChartOpen, setMiniChartOpen] = useState(false);
  const [miniChartInterval, setMiniChartInterval] = useState("15m");
  const [miniCandles, setMiniCandles] = useState([]);

  // Persist last selected Spot symbol across Chart navigation & app restarts
  useEffect(() => {
    const clean = String(selectedSymbol || "").trim().toUpperCase().replace(/USDT$/, "");
    if (!clean) return;
    try {
      localStorage.setItem(SPOT_LAST_SYM_KEY, clean);
    } catch {
      /* ignore */
    }
  }, [selectedSymbol]);

  // Sync URL symbol param changes when navigated explicitly with ?symbol=...
  useEffect(() => {
    const paramSym = (searchParams.get("symbol") || "").trim().toUpperCase().replace(/USDT$/, "");
    if (paramSym) {
      setSelectedSymbol(paramSym);
      try {
        localStorage.setItem(SPOT_LAST_SYM_KEY, paramSym);
      } catch {
        /* ignore */
      }
    }
    const paramSide = searchParams.get("side");
    if (paramSide === "buy" || paramSide === "sell") setSide(paramSide);
  }, [searchParams]);

  // Subtle depth animation tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setWaveTick((t) => (t + 1) % 360);
    }, 340);
    return () => window.clearInterval(timer);
  }, []);

  // Load real executed spot orders from backend
  const loadBackendSpotOrders = useCallback(async () => {
    if (!user?.user_id) return;
    try {
      const res = await api.get("/orders");
      if (Array.isArray(res?.data)) {
        const spotList = res.data.filter((o) => (o.market || "spot") === "spot");
        setExecutedOrders(spotList);
      }
    } catch {
      /* ignore */
    }
  }, [user?.user_id]);

  useEffect(() => {
    loadBackendSpotOrders();
  }, [loadBackendSpotOrders]);

  // Live Binance miniTicker stream
  const flushCoins = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

    setStreamCoins((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const t = batch[pair];
        const sym = pair.replace(/USDT$/, "").toLowerCase();
        const old = next[pair] || {};
        const price = Number(t.c ?? old.live_price ?? 0);
        const openPrice = Number(t.o ?? old.openPrice ?? price);
        const vol = Number(t.q ?? old.total_volume ?? 0);
        const pct =
          openPrice > 0
            ? ((price - openPrice) / openPrice) * 100
            : Number(old.price_change_percentage_24h ?? 0);

        next[pair] = {
          ...old,
          id: old.id || sym,
          symbol: sym,
          name: old.name || sym.toUpperCase(),
          image: old.image || "",
          live_price: price > 0 ? price : old.live_price || 0,
          openPrice,
          total_volume: vol,
          price_change_percentage_24h: pct,
        };
      }
      return next;
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const loadSnapshot = async () => {
      for (const base of MARKET_REST_BASES) {
        try {
          const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
          if (!res.ok) continue;
          const list = await res.json();
          if (!mountedRef.current || !Array.isArray(list)) return;

          const map = {};
          for (const item of list) {
            const pair = String(item?.symbol || "").toUpperCase();
            if (!pair.endsWith("USDT")) continue;
            const sym = pair.replace(/USDT$/, "").toLowerCase();
            const price = Number(item.lastPrice || 0);
            if (!Number.isFinite(price) || price <= 0) continue;
            map[pair] = {
              id: sym,
              symbol: sym,
              name: sym.toUpperCase(),
              image: "",
              live_price: price,
              openPrice: Number(item.openPrice || price),
              total_volume: Number(item.quoteVolume || 0),
              price_change_percentage_24h: Number(item.priceChangePercent || 0),
            };
          }
          setStreamCoins(map);
          return;
        } catch {
          /* try fallback */
        }
      }
    };

    const connectWs = () => {
      if (!mountedRef.current) return;
      try {
        const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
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
              rafRef.current = window.requestAnimationFrame(flushCoins);
            }
          } catch {
            /* ignore */
          }
        };

        ws.onclose = () => {
          if (!mountedRef.current) return;
          reconnectRef.current = window.setTimeout(connectWs, 2500);
        };
      } catch {
        /* ignore */
      }
    };

    loadSnapshot();
    connectWs();

    return () => {
      mountedRef.current = false;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        try {
          wsRef.current.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [flushCoins]);

  const liveMarkets = useMemo(() => {
    const map = new Map();
    (mexcSpot || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (!sym) return;
      map.set(`${sym}USDT`, {
        ...m,
        symbol: sym.toLowerCase(),
        image: m.image || getCoinIconUrl(sym),
      });
    });
    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (!sym) return;
      const prev = map.get(`${sym}USDT`);
      map.set(`${sym}USDT`, {
        ...(prev || {}),
        ...m,
        isNew: Boolean(prev?.isNew || m.isNew),
        image: prev?.image || m.image || getCoinIconUrl(sym),
      });
    });
    Object.entries(streamCoins).forEach(([pair, b]) => {
      const prev = map.get(pair);
      const sym = String(b?.symbol || prev?.symbol || pair.replace(/USDT$/, "")).toUpperCase();
      const ov = (marketOverrides?.[sym]?.active ? marketOverrides[sym] : null) || (getOverrideInfo ? getOverrideInfo(sym) : null);
      const rawP = Number(b.live_price || b.current_price || 0);
      const rawV = Number(b.total_volume || prev?.total_volume || 0);
      const effP = ov ? getEffectivePrice(sym, rawP) : rawP;
      const effV = ov ? getEffectiveVolume(sym, rawV) : rawV;
      const effChg = ov
        ? Number(((Number(b.price_change_percentage_24h || 0)) + (Number(ov.mult || 1) - 1) * 100).toFixed(2))
        : Number(b.price_change_percentage_24h || 0);
      map.set(pair, {
        ...(prev || {}),
        ...b,
        current_price: effP > 0 ? effP : prev?.current_price || 0,
        live_price: effP > 0 ? effP : prev?.live_price || 0,
        total_volume: effV,
        price_change_percentage_24h: effChg,
        name: prev?.name || b.name,
        image: prev?.image || b.image,
      });
    });
    return Array.from(map.values()).sort(
      (a, b) => Number(b.total_volume || 0) - Number(a.total_volume || 0)
    );
  }, [mexcSpot, markets, streamCoins, marketOverrides, getOverrideInfo, getEffectivePrice, getEffectiveVolume]);

  const selectedCoin = useMemo(() => {
    return (
      liveMarkets.find((m) => (m.symbol || "").toUpperCase() === selectedSymbol.toUpperCase()) || {
        id: selectedSymbol.toLowerCase(),
        symbol: selectedSymbol.toLowerCase(),
        name: selectedSymbol,
        live_price: 0,
        price_change_percentage_24h: 0,
      }
    );
  }, [liveMarkets, selectedSymbol]);

  const currentPrice = Number(selectedCoin?.live_price || selectedCoin?.current_price || 0);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}/${quoteLabel}`;

  // All 4 wallet buckets from backend user profile
  const walletBuckets = useMemo(() => {
    const spot =
      user?.spot_balances && typeof user.spot_balances === "object"
        ? user.spot_balances
        : user?.balances || {};
    const futures =
      user?.futures_balances && typeof user.futures_balances === "object"
        ? user.futures_balances
        : {};
    const fiat =
      user?.fiat_balances && typeof user.fiat_balances === "object"
        ? user.fiat_balances
        : {};
    const prediction =
      user?.prediction_balances && typeof user.prediction_balances === "object"
        ? user.prediction_balances
        : {};
    return { spot, futures, fiat, prediction };
  }, [user]);

  const availableUsdt = Number(walletBuckets.spot?.USDT ?? 0);
  const availableDisplayQuote = convertVal(availableUsdt);
  const availableCoin = Number(walletBuckets.spot?.[symbolUpper] ?? 0);

  // Live Depth: Binance WS + automatic MEXC Backend Depth fallback for all MEXC-exclusive & newly listed coins!
  useEffect(() => {
    let active = true;
    let lastWsTick = 0;
    setLiveDepth({ bids: [], asks: [], alreadyScaled: false });
    const pairLower = `${symbolUpper.toLowerCase()}usdt`;
    let dWs = null;

    const pollMexcDepth = async () => {
      if (!active || Date.now() - lastWsTick < 2500) return;
      try {
        const res = await api.get(`/mexc/depth?symbol=${encodeURIComponent(symbolUpper)}&limit=12`);
        const d = res?.data;
        if (!active || !d) return;
        const nextBids = (d.bids || []).slice(0, 10).map((b) => [String(b.price), String(b.qty)]);
        const nextAsks = (d.asks || []).slice(0, 10).map((a) => [String(a.price), String(a.qty)]);
        if (nextBids.length || nextAsks.length) {
          setLiveDepth({ bids: nextBids, asks: nextAsks, alreadyScaled: true });
        }
      } catch {
        /* ignore */
      }
    };

    try {
      dWs = new WebSocket(`wss://stream.binance.com:9443/ws/${pairLower}@depth10@100ms`);
      depthWsRef.current = dWs;
      dWs.onmessage = (evt) => {
        if (!active) return;
        try {
          const data = JSON.parse(evt.data);
          if (data?.bids?.length || data?.asks?.length) {
            lastWsTick = Date.now();
            setLiveDepth({
              bids: (data.bids || []).slice(0, 10),
              asks: (data.asks || []).slice(0, 10),
              alreadyScaled: false,
            });
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore */
    }

    pollMexcDepth();
    const pollId = window.setInterval(pollMexcDepth, 2000);

    return () => {
      active = false;
      window.clearInterval(pollId);
      if (dWs) {
        try {
          dWs.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [symbolUpper]);

  // Fetch inline mini chart klines when drawer is opened
  useEffect(() => {
    if (!miniChartOpen) return undefined;
    let active = true;
    const fetchKlines = async () => {
      try {
        const res = await api.get(`/mexc/klines?symbol=${encodeURIComponent(symbolUpper)}&interval=${encodeURIComponent(miniChartInterval)}&limit=36`);
        const arr = res?.data?.candles;
        if (active && Array.isArray(arr) && arr.length > 2) {
          setMiniCandles(
            arr.map((k) => ({
              t: Number(k.time),
              o: Number(k.open),
              h: Number(k.high),
              l: Number(k.low),
              c: Number(k.close),
            }))
          );
          return;
        }
      } catch {
        /* fallback to direct Binance */
      }
      const ov = getOverrideInfo ? getOverrideInfo(symbolUpper) : null;
      const mScale = ov && ov.active ? Number(ov.mult || 1) : 1;
      for (const base of MARKET_REST_BASES) {
        try {
          const res = await fetch(
            `${base}/klines?symbol=${symbolUpper}USDT&interval=${miniChartInterval}&limit=36`,
            { cache: "no-store" }
          );
          if (!res.ok) continue;
          const raw = await res.json();
          if (!active || !Array.isArray(raw)) return;
          setMiniCandles(
            raw.map((k) => ({
              t: k[0],
              o: parseFloat(k[1]) * mScale,
              h: parseFloat(k[2]) * mScale,
              l: parseFloat(k[3]) * mScale,
              c: parseFloat(k[4]) * mScale,
            }))
          );
          return;
        } catch {
          /* try fallback */
        }
      }
    };
    fetchKlines();
    const id = window.setInterval(fetchKlines, 8000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [miniChartOpen, symbolUpper, miniChartInterval, getOverrideInfo]);

  // Sync default limit price when pair changes
  useEffect(() => {
    if (currentPrice > 0) {
      const disp = convertVal(currentPrice);
      setPriceInput(disp.toFixed(disp >= 100 ? 2 : 4));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate]);

  // Effective execution price
  const parsedPriceInput = parseFloat(priceInput);
  const execPriceUsdt =
    orderType !== "market" &&
    !(orderType === "tpsl" && tpslExecMode === "market") &&
    Number.isFinite(parsedPriceInput) &&
    parsedPriceInput > 0
      ? isSar
        ? parsedPriceInput / sarRate
        : parsedPriceInput
      : currentPrice;

  const execPriceDisplay = convertVal(execPriceUsdt);

  // Order book calculation (5 asks + 5 bids in split mode, 10 in single-side mode, synced with organic overrides)
  const { asks, bids } = useMemo(() => {
    const rowCount = bookViewMode === "both" ? 5 : 10;
    const stepNum = parseFloat(bookStep) || 0.01;
    const fallbackStep = Math.max(stepNum, currentPrice * 0.00004);
    const ov = (marketOverrides?.[symbolUpper]?.active ? marketOverrides[symbolUpper] : null) || (getOverrideInfo ? getOverrideInfo(symbolUpper) : null);
    const pMult = ov && ov.active ? Number(ov.mult || 1) : 1;
    const buyP = ov && ov.active ? Number(ov.buy_pressure ?? 0.5) : 0.5;
    const qScale = ov && ov.active ? Math.max(0.1, Number(ov.liquidity_mult || 1)) : 1;
    const bidW = ov && ov.active ? Math.max(0.45, Math.min(2.1, buyP * 2.0)) : 1;
    const askW = ov && ov.active ? Math.max(0.45, Math.min(2.1, (1 - buyP) * 2.0)) : 1;
    const backendScaled = Boolean(liveDepth.alreadyScaled);
    const rowPMult = backendScaled ? 1 : pMult;
    const rowAskScale = backendScaled ? 1 : qScale * askW;
    const rowBidScale = backendScaled ? 1 : qScale * bidW;

    const rawAsks = Array.from({ length: rowCount }, (_, idx) => {
      const wsRow = liveDepth.asks[rowCount - 1 - idx];
      const p = wsRow ? parseFloat(wsRow[0]) * rowPMult : currentPrice + (rowCount - idx) * fallbackStep;
      const amt = wsRow ? parseFloat(wsRow[1]) * rowAskScale : (0.002 + idx * 0.14) * qScale * askW;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const rawBids = Array.from({ length: rowCount }, (_, idx) => {
      const wsRow = liveDepth.bids[idx];
      const p = wsRow ? parseFloat(wsRow[0]) * rowPMult : Math.max(0.00001, currentPrice - (idx + 1) * fallbackStep);
      const amt = wsRow ? parseFloat(wsRow[1]) * rowBidScale : (0.003 + idx * 0.16) * qScale * bidW;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const maxAsk = Math.max(0.0001, ...rawAsks.map((r) => r.amount));
    const maxBid = Math.max(0.0001, ...rawBids.map((r) => r.amount));

    const asksArr = rawAsks.map((r, idx) => {
      const sizeRatio = (r.amount / maxAsk) * 68;
      const wave = Math.sin(waveTick * 0.4 + idx * 1.1) * 6;
      return { ...r, depthPct: Math.min(95, Math.max(10, Math.round(14 + sizeRatio + wave))) };
    });

    const bidsArr = rawBids.map((r, idx) => {
      const sizeRatio = (r.amount / maxBid) * 68;
      const wave = Math.cos(waveTick * 0.4 + idx * 1.1) * 6;
      return { ...r, depthPct: Math.min(95, Math.max(10, Math.round(14 + sizeRatio + wave))) };
    });

    return { asks: asksArr, bids: bidsArr };
  }, [currentPrice, liveDepth, convertVal, waveTick, bookStep, bookViewMode, symbolUpper, marketOverrides, getOverrideInfo]);

  // Input handlers
  const handleAmountInput = (val) => {
    setAmount(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!Number.isNaN(n) && n >= 0 && execPriceDisplay > 0) {
      setTotalQuote((n * execPriceDisplay).toFixed(2));
    } else {
      setTotalQuote("");
    }
  };

  const handleTotalInput = (val) => {
    setTotalQuote(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!Number.isNaN(n) && n >= 0 && execPriceDisplay > 0) {
      setAmount((n / execPriceDisplay).toFixed(6).replace(/0+$/, "").replace(/\.$/, ""));
    } else {
      setAmount("");
    }
  };

  const handleStepMainValue = (deltaSign) => {
    const step = amountInputMode === "total" ? 10 : 0.01;
    if (amountInputMode === "total") {
      const cur = parseFloat(totalQuote) || 0;
      const next = Math.max(0, cur + deltaSign * step);
      handleTotalInput(next > 0 ? next.toFixed(2) : "");
    } else {
      const cur = parseFloat(amount) || 0;
      const next = Math.max(0, cur + deltaSign * step);
      handleAmountInput(next > 0 ? next.toFixed(4) : "");
    }
  };

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (pct === 0) {
      setAmount("");
      setTotalQuote("");
      return;
    }
    if (side === "buy") {
      if (availableUsdt <= 0) {
        toast.error(`رصيد الفوري المتاح 0 ${quoteLabel}`);
        return;
      }
      const usdtAlloc = (availableUsdt * pct) / 100;
      const dispAlloc = convertVal(usdtAlloc);
      setTotalQuote(dispAlloc.toFixed(2));
      if (execPriceUsdt > 0) {
        setAmount((usdtAlloc / execPriceUsdt).toFixed(6).replace(/0+$/, "").replace(/\.$/, ""));
      }
    } else {
      if (availableCoin <= 0) {
        toast.error(`رصيد ${symbolUpper} المتاح 0`);
        return;
      }
      const coinAlloc = (availableCoin * pct) / 100;
      setAmount(coinAlloc.toFixed(6).replace(/0+$/, "").replace(/\.$/, ""));
      setTotalQuote(convertVal(coinAlloc * execPriceUsdt).toFixed(2));
    }
  };

  // Persist open orders helper
  const saveOpenOrders = useCallback((nextList) => {
    setOpenOrders(nextList);
    try {
      localStorage.setItem("aurax_spot_open_orders_v1", JSON.stringify(nextList));
    } catch {
      /* ignore */
    }
  }, []);

  // Submit Spot Order (Real API for Market, Saved Pending Order for Limit/TP-SL/OCO/Trailing)
  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }

    const qtyParsed = parseFloat(amount);
    const totParsed = parseFloat(totalQuote);
    const effectiveQty =
      Number.isFinite(qtyParsed) && qtyParsed > 0
        ? qtyParsed
        : Number.isFinite(totParsed) && totParsed > 0 && execPriceDisplay > 0
        ? totParsed / execPriceDisplay
        : 0;

    if (!effectiveQty || effectiveQty <= 0) {
      toast.error("يرجى إدخال المبلغ أو المجموع أولاً");
      return;
    }
    if (!execPriceUsdt || execPriceUsdt <= 0) {
      toast.error("السعر غير متاح حالياً");
      return;
    }

    const totalUsdtVal = effectiveQty * execPriceUsdt;

    if (orderType === "market") {
      setSubmitting(true);
      try {
        const { data } = await api.post("/orders", {
          pair: `${symbolUpper}/USDT`,
          symbol: symbolUpper,
          market: "spot",
          side: side === "buy" ? "long" : "short",
          order_type: "market",
          price: execPriceUsdt,
          amount: effectiveQty,
          leverage: 1,
        });
        if (data?.balances && typeof updateBalances === "function") {
          updateBalances(data.balances);
        }
        if (typeof refresh === "function") {
          await refresh();
        }
        await loadBackendSpotOrders();
        toast.success(`تم تنفيذ أمر ${side === "buy" ? "شراء" : "بيع"} ${symbolUpper} بسعر السوق بنجاح`);
        setAmount("");
        setTotalQuote("");
        setSliderPct(0);
      } catch (err) {
        toast.error(apiErr(err?.response?.data?.detail || "تعذر تنفيذ الأمر الفوري"));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Validate extra fields for Trigger / OCO / Trailing
    if ((orderType === "tpsl" || orderType === "oco") && (!parseFloat(triggerPriceInput) || parseFloat(triggerPriceInput) <= 0)) {
      toast.error("يرجى إدخال سعر التشغيل");
      return;
    }

    const typeMeta = ORDER_TYPES.find((t) => t.id === orderType) || ORDER_TYPES[0];
    const newPending = {
      id: `sp_${Date.now()}`,
      pair: pairLabel,
      symbol: symbolUpper,
      side,
      orderType,
      orderTypeLabel: typeMeta.label,
      priceUsdt: execPriceUsdt,
      triggerPrice: parseFloat(triggerPriceInput) || null,
      trailingPct: orderType === "trailing" ? parseFloat(trailingPct) || 1 : null,
      amount: effectiveQty,
      totalUsdt: totalUsdtVal,
      createdAt: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    };
    saveOpenOrders([newPending, ...openOrders]);
    toast.success(`تم إدراج طلب ${typeMeta.label} على ${pairLabel} بنجاح`);
    setAmount("");
    setTotalQuote("");
    setSliderPct(0);
  };

  // Transfer Logic (Exact MEXC 4-Wallet Transfer Page)
  const getWalletBalance = useCallback(
    (walletId, cur) => {
      const bucket = walletBuckets[walletId] || {};
      return Number(bucket?.[cur] ?? 0);
    },
    [walletBuckets]
  );

  const transferSourceAvail = getWalletBalance(transferFrom, transferCurrency);

  const openExactTransferPage = (defaultFrom = "futures", defaultTo = "spot") => {
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }
    setShowAddFundsSheet(false);
    setTransferFrom(defaultFrom);
    setTransferTo(defaultTo);
    setTransferCurrency(isSar ? "SAR" : "USDT");
    setTransferAmount("");
    setTransferWalletPicker(null);
    setTransferCoinPicker(false);
    setShowTransferPage(true);
  };

  const handleSwapTransferDirection = () => {
    setTransferFrom(transferTo);
    setTransferTo(transferFrom);
    setTransferAmount("");
  };

  const handlePickTransferWallet = (targetRole, walletId) => {
    if (targetRole === "from") {
      if (walletId === transferTo) {
        setTransferTo(transferFrom);
      }
      setTransferFrom(walletId);
    } else {
      if (walletId === transferFrom) {
        setTransferFrom(transferTo);
      }
      setTransferTo(walletId);
    }
    setTransferAmount("");
    setTransferWalletPicker(null);
  };

  const handleConfirmTransfer = async () => {
    const rawAmt = parseFloat(transferAmount);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }
    if (rawAmt > transferSourceAvail + 1e-9) {
      toast.error("الرصيد القابل للتحويل غير كافٍ");
      return;
    }
    setTransferring(true);
    try {
      const { data } = await submitWalletTransfer({
        from_account: transferFrom,
        to_account: transferTo,
        currency: transferCurrency,
        amount: rawAmt,
      });
      if (data?.balances && typeof updateBalances === "function") {
        updateBalances(data.balances);
      }
      if (typeof refresh === "function") {
        await refresh();
      }
      const fromMeta = TRANSFER_WALLETS.find((w) => w.id === transferFrom);
      const toMeta = TRANSFER_WALLETS.find((w) => w.id === transferTo);
      const histRec = {
        id: `trf_${Date.now()}`,
        fromLabel: fromMeta?.label || transferFrom,
        toLabel: toMeta?.label || transferTo,
        currency: transferCurrency,
        amount: rawAmt,
        createdAt: new Date().toLocaleString("ar-EG"),
      };
      const nextHist = [histRec, ...transferHistory].slice(0, 40);
      setTransferHistory(nextHist);
      try {
        localStorage.setItem("aurax_spot_transfer_hist_v1", JSON.stringify(nextHist));
      } catch {
        /* ignore */
      }
      toast.success(`تم نقل ${fmtBalClean(rawAmt)} ${transferCurrency} بنجاح`);
      setTransferAmount("");
      setShowTransferPage(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إتمام عملية النقل"));
    } finally {
      setTransferring(false);
    }
  };

  // Available transfer coins list
  const transferCoinsList = useMemo(() => {
    const set = new Set(["USDT", "BTC", "ETH", "SOL", "BNB", "SAR"]);
    Object.values(walletBuckets).forEach((b) => {
      Object.keys(b || {}).forEach((k) => {
        if (!k.startsWith("_")) set.add(k);
      });
    });
    return Array.from(set);
  }, [walletBuckets]);

  // Filtered Coin Selector list
  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveMarkets.slice(0, 100);
    return liveMarkets
      .filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [liveMarkets, searchQuery]);

  // Filtered bottom lists
  const visibleOpenOrders = useMemo(
    () => (hideOtherPairs ? openOrders.filter((o) => o.symbol === symbolUpper) : openOrders),
    [openOrders, hideOtherPairs, symbolUpper]
  );

  const visibleExecutedOrders = useMemo(
    () =>
      hideOtherPairs
        ? executedOrders.filter((o) => String(o.pair || "").startsWith(`${symbolUpper}/`))
        : executedOrders,
    [executedOrders, hideOtherPairs, symbolUpper]
  );

  // Spot holdings with non-zero balance + LIVE Unrealized PNL (from real buy cost basis)
  const spotHoldings = useMemo(() => {
    const costBasis = user?.spot_cost_basis && typeof user.spot_cost_basis === "object" ? user.spot_cost_basis : {};
    const priceLookup = {};
    (liveMarkets || []).forEach((m) => {
      const s = String(m.symbol || "").toUpperCase();
      const p = Number(m.live_price || m.current_price || 0);
      if (s && p > 0) priceLookup[s] = p;
    });
    return Object.entries(walletBuckets.spot || {})
      .filter(([k, v]) => !k.startsWith("_") && Number(v) > 1e-8)
      .map(([currency, rawQty]) => {
        const qty = Number(rawQty);
        const sym = String(currency).toUpperCase();
        const isStable = sym === "USDT" || sym === "USDC" || sym === "SAR";
        const curPx = isStable ? (sym === "SAR" ? 1 / Number(sarRate || 3.75) : 1) : Number(priceLookup[sym] || 0);
        const curValUsdt = qty * curPx;
        const basis = costBasis[sym];
        let avgEntry = 0;
        let unrealizedPnl = 0;
        let pnlPct = 0;
        if (!isStable && basis && Number(basis.qty || 0) > 1e-8 && Number(basis.cost_usdt || 0) > 0 && curPx > 0) {
          avgEntry = Number(basis.cost_usdt) / Number(basis.qty);
          const costForQty = avgEntry * qty;
          unrealizedPnl = curValUsdt - costForQty;
          pnlPct = costForQty > 1e-8 ? (unrealizedPnl / costForQty) * 100 : 0;
        }
        return { currency: sym, qty, curPx, curValUsdt, avgEntry, unrealizedPnl, pnlPct, isStable };
      });
  }, [walletBuckets.spot, user?.spot_cost_basis, liveMarkets, sarRate]);

  // Spot PNL summary (Unrealized + Realized Today — both profits & losses!)
  const spotPnlSummary = useMemo(() => {
    const unrealized = spotHoldings.reduce((s, h) => s + (h.isStable ? 0 : Number(h.unrealizedPnl || 0)), 0);
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const log = Array.isArray(user?.spot_pnl_log) ? user.spot_pnl_log : [];
    const realized = log.reduce((s, item) => {
      const ts = new Date(item?.created_at || 0).getTime();
      if (!Number.isFinite(ts) || ts < cutoff) return s;
      return s + Number(item?.pnl_usdt || 0);
    }, 0);
    return { unrealized, realized, total: unrealized + realized };
  }, [spotHoldings, user?.spot_pnl_log]);

  // Create Spot Strategy handler
  const handleCreateStrategy = () => {
    const amt = parseFloat(strategyAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("أدخل مبلغ الاستثمار");
      return;
    }
    const newStrat = {
      id: `str_${Date.now()}`,
      pair: pairLabel,
      symbol: symbolUpper,
      type: "استثمار تلقائي (DCA)",
      amount: amt,
      quote: quoteLabel,
      freq: strategyFreq,
      status: "نشط",
      createdAt: new Date().toLocaleDateString("ar-EG"),
    };
    const next = [newStrat, ...strategies];
    setStrategies(next);
    try {
      localStorage.setItem("aurax_spot_strategies_v1", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    toast.success(`تم إنشاء استراتيجية DCA على ${pairLabel}`);
    setShowStrategyModal(false);
  };

  const activeOrderTypeMeta = ORDER_TYPES.find((t) => t.id === orderType) || ORDER_TYPES[1];
  const fromWalletMeta = TRANSFER_WALLETS.find((w) => w.id === transferFrom) || TRANSFER_WALLETS[0];
  const toWalletMeta = TRANSFER_WALLETS.find((w) => w.id === transferTo) || TRANSFER_WALLETS[1];
  const activeTransferPromo = TRANSFER_PROMOS[transferPromoIdx] || TRANSFER_PROMOS[0];

  const displayAvailableValue = side === "buy" ? availableDisplayQuote : availableCoin;
  const displayAvailableUnit = side === "buy" ? quoteLabel : symbolUpper;

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-[118px] md:pb-16 text-right select-none"
    >
      {/* ================================================================== */}
      {/* 1. STICKY SAFE-AREA MEXC TOP NAVIGATION TABS                       */}
      {/* ================================================================== */}
      <div
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md border-b border-[var(--ax-border)]/50"
      >
        <div className="max-w-[560px] mx-auto px-3.5">
        <div className="flex items-center justify-between gap-4 overflow-x-auto no-scrollbar py-1.5">
          <button
            type="button"
            className="shrink-0 font-heading text-[16px] font-extrabold text-[var(--ax-text)] whitespace-nowrap"
          >
            العقود الفورية
          </button>

          <button
            type="button"
            onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
            className="shrink-0 font-heading text-[15px] font-bold text-[var(--ax-text3)] hover:text-[var(--ax-text)] whitespace-nowrap transition"
          >
            العقود الآجلة
          </button>

          <button
            type="button"
            onClick={() => navigate("/markets?tab=preipo")}
            className="shrink-0 inline-flex items-center gap-1.5 font-heading text-[15px] font-bold text-[var(--ax-text3)] hover:text-[var(--ax-text)] whitespace-nowrap transition"
          >
            <span>التوقعات</span>
            <span className="px-1.5 py-[1px] rounded-full bg-[#2563EB] text-white text-[9.5px] font-extrabold leading-tight">
              New
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/markets?tab=tradfi")}
            className="shrink-0 inline-flex items-center gap-1.5 font-heading text-[15px] font-bold text-[var(--ax-text3)] hover:text-[var(--ax-text)] whitespace-nowrap transition"
          >
            <span>TradFi</span>
            <span className="w-5 h-5 rounded bg-[#2563EB]/25 text-[#60A5FA] inline-flex items-center justify-center">
              <Sparkles size={11} />
            </span>
          </button>
        </div>
        </div>
      </div>

      <div className="max-w-[560px] mx-auto px-3.5 pt-2 space-y-2.5">

        {/* ================================================================== */}
        {/* 2. EXACT MEXC PAIR HEADER ROW (BTC/USDT ▾ -1.23%  |  <200X 📊 ...) */}
        {/* ================================================================== */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Right: Pair Selector + 24h % */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              data-testid="spot-pair-selector"
              className="inline-flex items-center gap-1 font-heading font-extrabold text-[19px] text-[var(--ax-text)] hover:opacity-85 transition"
            >
              <span dir="ltr" className="mono">{pairLabel}</span>
              <ChevronDown size={15} className="text-[var(--ax-text2)]" />
            </button>
            <span
              dir="ltr"
              style={{ color: chg >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)" }}
              className="text-xs font-extrabold mono"
            >
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          {/* Left: < 200X Pill + Chart Icon + More Dots */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
              className="px-2 py-0.5 rounded bg-[#1D4ED8]/22 text-[#60A5FA] text-[11px] font-extrabold mono inline-flex items-center gap-0.5 hover:bg-[#1D4ED8]/35 transition"
            >
              <span>200X</span>
              <ChevronLeft size={12} />
            </button>

            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              aria-label="الشارت والشموع"
              className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
            >
              <CandlestickChart size={19} />
            </button>

            <button
              type="button"
              onClick={() => setShowMoreMenu(true)}
              aria-label="المزيد"
              className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
            >
              <MoreHorizontal size={19} />
            </button>
          </div>
        </div>

        {/* ================================================================== */}
        {/* 3. MAIN 2-COLUMN TRADING WORKSPACE (RIGHT: FORM | LEFT: BOOK)      */}
        {/* ================================================================== */}
        <div className="grid grid-cols-12 gap-3 items-start pt-0.5">
          {/* RIGHT COLUMN (7 cols): MEXC ORDER FORM */}
          <div className="col-span-7 space-y-2.5">
            {/* Buy / Sell Rounded Pill Switcher */}
            <div className="grid grid-cols-2 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setSide("buy");
                  setSliderPct(0);
                }}
                data-testid="spot-side-buy"
                className={`h-9 rounded-full text-[13.5px] font-heading font-extrabold transition-all ${
                  side === "buy"
                    ? "bg-[#16C784] text-white shadow-sm"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                }`}
              >
                شراء
              </button>
              <button
                type="button"
                onClick={() => {
                  setSide("sell");
                  setSliderPct(0);
                }}
                data-testid="spot-side-sell"
                className={`h-9 rounded-full text-[13.5px] font-heading font-extrabold transition-all ${
                  side === "sell"
                    ? "bg-[#F6465D] text-white shadow-sm"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                }`}
              >
                بيع
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-2.5">
              {/* Order Type Dropdown Pill -> opens 1000148336.jpg Sheet */}
              <button
                type="button"
                onClick={() => setShowOrderTypeSheet(true)}
                data-testid="spot-order-type-btn"
                className="w-full h-10 rounded-xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-3 flex items-center justify-between text-xs font-extrabold transition"
              >
                <Info size={14} className="text-[var(--ax-text3)] shrink-0" />
                <span className="text-[var(--ax-text)] text-[13px]">{activeOrderTypeMeta.label}</span>
                <ChevronDown size={14} className="text-[var(--ax-text3)] shrink-0" />
              </button>

              {/* Trigger / Trailing Extra Inputs for TP/SL, OCO, Trailing Stop */}
              {(orderType === "tpsl" || orderType === "oco") && (
                <div className="w-full h-10 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-3 flex items-center justify-between gap-2">
                  <input
                    type="number"
                    step="any"
                    value={triggerPriceInput}
                    onChange={(e) => setTriggerPriceInput(e.target.value)}
                    placeholder={`سعر التشغيل (${quoteLabel})`}
                    className="w-full bg-transparent text-xs font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
                  />
                  {orderType === "tpsl" && (
                    <button
                      type="button"
                      onClick={() => setTpslExecMode((m) => (m === "market" ? "limit" : "market"))}
                      className="shrink-0 px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold text-[var(--ax-amber)]"
                    >
                      {tpslExecMode === "market" ? "السوق" : "الحد"}
                    </button>
                  )}
                </div>
              )}

              {orderType === "trailing" && (
                <div className="space-y-1.5">
                  <div className="w-full h-10 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3 flex items-center justify-between gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="20"
                      value={trailingPct}
                      onChange={(e) => setTrailingPct(e.target.value)}
                      placeholder="معدل الارتداد %"
                      className="w-full bg-transparent text-xs font-bold mono text-[var(--ax-text)] outline-none"
                    />
                    <span className="text-xs font-bold text-[var(--ax-text3)] mono">%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {["1", "2", "5"].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setTrailingPct(v)}
                        className={`py-1 rounded-lg text-[10.5px] font-bold mono border ${
                          trailingPct === v
                            ? "bg-[var(--ax-s2)] border-[var(--ax-amber)] text-[var(--ax-amber)]"
                            : "bg-[var(--ax-s1)] border-[var(--ax-border)] text-[var(--ax-text3)]"
                        }`}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Price Input Box (Exact MEXC Market disabled box vs Limit - / + box) */}
              {orderType === "market" || (orderType === "tpsl" && tpslExecMode === "market") ? (
                <button
                  type="button"
                  onClick={() => setOrderType("limit")}
                  className="w-full h-11 rounded-xl bg-[var(--ax-s1)]/70 border border-[var(--ax-border)]/70 flex items-center justify-center text-sm font-bold text-[var(--ax-text3)]"
                >
                  سعر السوق
                </button>
              ) : (
                <div className="w-full h-11 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const st = parseFloat(bookStep) || 0.01;
                      const cur = parseFloat(priceInput) || execPriceDisplay;
                      setPriceInput(Math.max(0.0001, cur - st).toFixed(cur >= 100 ? 2 : 4));
                    }}
                    className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    step="any"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder={`السعر (${quoteLabel})`}
                    className="w-full bg-transparent text-center text-xs font-extrabold mono text-[var(--ax-text)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const st = parseFloat(bookStep) || 0.01;
                      const cur = parseFloat(priceInput) || execPriceDisplay;
                      setPriceInput((cur + st).toFixed(cur >= 100 ? 2 : 4));
                    }}
                    className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              )}

              {orderType === "oco" && (
                <div className="w-full h-10 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3 flex items-center">
                  <input
                    type="number"
                    step="any"
                    value={ocoStopLimitInput}
                    onChange={(e) => setOcoStopLimitInput(e.target.value)}
                    placeholder={`سعر الإيقاف الحدي (${quoteLabel})`}
                    className="w-full bg-transparent text-xs font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
                  />
                </div>
              )}

              {/* Amount / Total Box with - / + and USDT ▾ / BTC ▾ Toggle (Exact 1000148334.jpg) */}
              <div className="w-full h-11 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepMainValue(-1)}
                  className="p-1 text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
                  aria-label="إنقاص"
                >
                  <Minus size={13} />
                </button>

                <input
                  type="number"
                  step="any"
                  value={amountInputMode === "total" ? totalQuote : amount}
                  onChange={(e) =>
                    amountInputMode === "total"
                      ? handleTotalInput(e.target.value)
                      : handleAmountInput(e.target.value)
                  }
                  placeholder={amountInputMode === "total" ? "المجموع" : "المبلغ"}
                  data-testid="spot-amount-input"
                  className="w-full bg-transparent text-center text-[13px] font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none min-w-0"
                />

                <button
                  type="button"
                  onClick={() => handleStepMainValue(1)}
                  className="p-1 text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
                  aria-label="زيادة"
                >
                  <Plus size={13} />
                </button>

                <span className="h-4 w-[1px] bg-[var(--ax-border)] shrink-0" />

                <button
                  type="button"
                  onClick={() => setAmountInputMode((m) => (m === "total" ? "qty" : "total"))}
                  className="inline-flex items-center gap-0.5 text-xs font-extrabold mono text-[var(--ax-text)] shrink-0 pr-0.5"
                >
                  <span>{amountInputMode === "total" ? quoteLabel : symbolUpper}</span>
                  <ChevronDown size={12} className="text-[var(--ax-text3)]" />
                </button>
              </div>

              {/* Exact MEXC 5-Node Percentage Slider */}
              <div className="py-2 px-1">
                <div className="relative flex items-center justify-between">
                  {/* Track Background */}
                  <div className="absolute inset-x-1 h-[2px] bg-[var(--ax-border)] rounded-full" />
                  {/* Active Fill Track (RTL: right to left) */}
                  <div
                    style={{
                      width: `${sliderPct}%`,
                      backgroundColor: side === "buy" ? "#16C784" : "#F6465D",
                    }}
                    className="absolute right-1 h-[2px] rounded-full transition-all duration-150"
                  />
                  {[0, 25, 50, 75, 100].map((pct) => {
                    const isCurrent = sliderPct === pct;
                    const isPassed = sliderPct >= pct && sliderPct > 0;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handlePercent(pct)}
                        aria-label={`${pct}%`}
                        className="relative z-10 w-5 h-5 flex items-center justify-center"
                      >
                        <span
                          className={`rounded-full transition-all ${
                            isCurrent
                              ? "w-4 h-4 bg-[var(--ax-bg)] border-[2.5px] border-[var(--ax-text)] shadow"
                              : isPassed
                              ? `w-2.5 h-2.5 ${side === "buy" ? "bg-[#16C784]" : "bg-[#F6465D]"}`
                              : "w-2 h-2 bg-[var(--ax-bg)] border border-[var(--ax-border)]"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Available Balance Row + Exact MEXC White '+' Add Funds Button */}
              <div className="flex items-center justify-between text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowAvailSheet(true)}
                  className="inline-flex items-center gap-1 text-[var(--ax-text3)] hover:text-[var(--ax-text)] font-bold"
                >
                  <span>متاح</span>
                  <ChevronDown size={12} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAddFundsShowMore(false);
                    setShowAddFundsSheet(true);
                  }}
                  data-testid="spot-add-funds-btn"
                  className="inline-flex items-center gap-1.5 font-extrabold mono text-[var(--ax-text)] hover:opacity-85 transition"
                >
                  <span dir="ltr">
                    {fmtBalClean(displayAvailableValue)} {displayAvailableUnit}
                  </span>
                  <span className="w-[18px] h-[18px] rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] inline-flex items-center justify-center shrink-0">
                    <Plus size={12} strokeWidth={3} />
                  </span>
                </button>
              </div>

              {/* Primary Full-Width Rounded Pill CTA Button */}
              <button
                type="submit"
                disabled={submitting}
                data-testid="spot-submit-order-btn"
                className={`w-full h-11 rounded-full font-heading font-extrabold text-[14.5px] text-white transition active:scale-[0.99] disabled:opacity-60 mt-1 ${
                  side === "buy"
                    ? "bg-[#16C784] hover:bg-[#14b375]"
                    : "bg-[#F6465D] hover:bg-[#e13c52]"
                }`}
              >
                {submitting
                  ? "جارٍ التنفيذ..."
                  : side === "buy"
                  ? `شراء ${symbolUpper}`
                  : `بيع ${symbolUpper}`}
              </button>
            </form>
          </div>

          {/* LEFT COLUMN (5 cols): EXACT MEXC LIVE ORDER BOOK */}
          <div className="col-span-5 space-y-1">
            {/* Order Book Headers */}
            <div className="flex items-start justify-between text-[10.5px] text-[var(--ax-text3)] font-semibold pb-1 leading-tight">
              <div className="text-right">
                <div>السعر</div>
                <div dir="ltr" className="mono">({quoteLabel})</div>
              </div>
              <button
                type="button"
                onClick={() => setBookAmountUnit((u) => (u === "base" ? "quote" : "base"))}
                className="text-left hover:text-[var(--ax-text)] transition"
              >
                <div className="inline-flex items-center gap-0.5">
                  <ChevronDown size={10} />
                  <span>المبلغ</span>
                </div>
                <div dir="ltr" className="mono">
                  ({bookAmountUnit === "base" ? symbolUpper : quoteLabel})
                </div>
              </button>
            </div>

            {/* Red Asks */}
            {bookViewMode !== "bids" && (
              <div className="space-y-[2px]">
                {asks.map((ask, idx) => {
                  const qtyVal = bookAmountUnit === "base" ? ask.amount : ask.amount * ask.price;
                  return (
                    <button
                      type="button"
                      key={`ask_${idx}`}
                      style={getDepthBarStyle(ask.depthPct, false)}
                      onClick={() => {
                        setOrderType("limit");
                        setPriceInput(ask.price.toFixed(ask.price >= 100 ? 2 : 4));
                      }}
                      className="w-full flex items-center justify-between text-[11px] mono py-[2.5px] px-1 rounded-sm"
                    >
                      <span dir="ltr" className="font-bold text-[#F6465D]">
                        {fmtBookPrice(ask.price, bookStep)}
                      </span>
                      <span dir="ltr" className="text-[var(--ax-text)]/90 font-medium">
                        {bookAmountUnit === "base" ? fmtCompactQty(qtyVal) : qtyVal.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Center Live Price Block */}
            <div className="py-1.5 text-center">
              <div
                dir="ltr"
                style={{ color: chg >= 0 ? "var(--ax-green, #16C784)" : "var(--ax-red, #F6465D)" }}
                className="font-heading text-[17px] leading-tight font-extrabold mono"
              >
                {fmtBookPrice(convertVal(currentPrice), bookStep)}
              </div>
              <div dir="ltr" className="text-[11px] mono text-[var(--ax-text3)] mt-0.5">
                ≈ {fmtFiat(currentPrice)}
              </div>
            </div>

            {/* Green Bids */}
            {bookViewMode !== "asks" && (
              <div className="space-y-[2px]">
                {bids.map((bid, idx) => {
                  const qtyVal = bookAmountUnit === "base" ? bid.amount : bid.amount * bid.price;
                  return (
                    <button
                      type="button"
                      key={`bid_${idx}`}
                      style={getDepthBarStyle(bid.depthPct, true)}
                      onClick={() => {
                        setOrderType("limit");
                        setPriceInput(bid.price.toFixed(bid.price >= 100 ? 2 : 4));
                      }}
                      className="w-full flex items-center justify-between text-[11px] mono py-[2.5px] px-1 rounded-sm"
                    >
                      <span dir="ltr" className="font-bold text-[#16C784]">
                        {fmtBookPrice(bid.price, bookStep)}
                      </span>
                      <span dir="ltr" className="text-[var(--ax-text)]/90 font-medium">
                        {bookAmountUnit === "base" ? fmtCompactQty(qtyVal) : qtyVal.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Order Book Bottom Controls: Precision Dropdown + View Mode Icon */}
            <div className="flex items-center justify-between gap-1.5 pt-1.5 relative">
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setBookStepMenuOpen((v) => !v)}
                  className="w-full h-7 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 flex items-center justify-between text-[11px] mono font-bold text-[var(--ax-text)]"
                >
                  <span>{bookStep}</span>
                  <ChevronDown size={11} className="text-[var(--ax-text3)]" />
                </button>

                {bookStepMenuOpen && (
                  <div className="absolute right-0 bottom-full mb-1 w-full rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] shadow-xl py-1 z-30">
                    {BOOK_STEPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setBookStep(st);
                          setBookStepMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-[11px] mono font-bold flex items-center justify-between hover:bg-[var(--ax-s2)] ${
                          bookStep === st ? "text-[var(--ax-amber)]" : "text-[var(--ax-text)]"
                        }`}
                      >
                        <span>{st}</span>
                        {bookStep === st && <Check size={11} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3-Mode Order Book Toggle Icon */}
              <button
                type="button"
                onClick={() =>
                  setBookViewMode((m) => (m === "both" ? "bids" : m === "bids" ? "asks" : "both"))
                }
                aria-label="تبديل عرض دفتر الأوامر"
                className="w-7 h-7 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] flex flex-col items-center justify-center gap-[2px] shrink-0"
              >
                <span className="flex items-center gap-[2px]">
                  <span className={`w-1.5 h-1.5 rounded-[1px] ${bookViewMode === "bids" ? "bg-[var(--ax-text3)]/40" : "bg-[#F6465D]"}`} />
                  <span className="w-2.5 h-[2px] bg-[var(--ax-text3)]/70 rounded" />
                </span>
                <span className="flex items-center gap-[2px]">
                  <span className={`w-1.5 h-1.5 rounded-[1px] ${bookViewMode === "asks" ? "bg-[var(--ax-text3)]/40" : "bg-[#16C784]"}`} />
                  <span className="w-2.5 h-[2px] bg-[var(--ax-text3)]/70 rounded" />
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ================================================================== */}
        {/* 4. PROMO EVENT BANNER CARD (EXACT 1000148334.jpg)                  */}
        {/* ================================================================== */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#2563EB]/30 to-[#1D4ED8]/10 border border-[#3B82F6]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
              <Sparkles size={20} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11.5px] text-[var(--ax-text2)] font-semibold truncate">
                تقاسم حوض الجوائز 1,000,000 USDT
              </div>
              <div className="font-heading text-xs font-extrabold text-[var(--ax-text)] truncate">
                مهرجان القلب TradFi بقيمة $1M
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPromoModal(true)}
            className="shrink-0 px-3.5 py-2 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[11.5px] font-extrabold text-[var(--ax-text)] transition"
          >
            عرض التفاصيل
          </button>
        </section>

        {/* ================================================================== */}
        {/* 5. BOTTOM ORDERS / POSITIONS / STRATEGIES TABS (1000148334.jpg)    */}
        {/* ================================================================== */}
        <section className="pt-1 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2.5">
            <div className="flex items-center gap-5 text-[13px] font-bold">
              <button
                type="button"
                onClick={() => setActiveBottomTab("open")}
                className={`relative pb-1 transition ${
                  activeBottomTab === "open"
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                الطلبات المفتوحة ({visibleOpenOrders.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveBottomTab("trades")}
                className={`relative pb-1 transition ${
                  activeBottomTab === "trades"
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                الصفقات ({spotHoldings.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveBottomTab("strategies")}
                className={`relative pb-1 transition ${
                  activeBottomTab === "strategies"
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                الاستراتيجيات ({strategies.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                loadBackendSpotOrders();
                setShowOrderHistoryModal(true);
              }}
              aria-label="سجل الطلبات"
              className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)] transition"
            >
              <ClipboardList size={17} />
            </button>
          </div>

          {/* Filter toggle when items exist */}
          {(visibleOpenOrders.length > 0 || (activeBottomTab === "trades" && visibleExecutedOrders.length > 0)) && (
            <label className="flex items-center justify-between text-xs text-[var(--ax-text3)] cursor-pointer px-0.5">
              <span>إخفاء الأزواج الأخرى</span>
              <input
                type="checkbox"
                checked={hideOtherPairs}
                onChange={(e) => setHideOtherPairs(e.target.checked)}
                className="w-3.5 h-3.5 accent-[var(--ax-amber)]"
              />
            </label>
          )}

          {/* TAB CONTENT: الطلبات المفتوحة */}
          {activeBottomTab === "open" && (
            visibleOpenOrders.length === 0 ? (
              <div className="py-8 flex flex-col items-center text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text3)]">
                  <FileText size={24} />
                </div>
                <div className="font-heading text-sm font-extrabold text-[var(--ax-text)] mono">
                  متاح: {fmtBalClean(availableDisplayQuote)} {quoteLabel}
                </div>
                <p className="text-xs text-[var(--ax-text3)]">
                  قم بالإيداع لتمويل حسابك وبدء التداول.
                </p>
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openExactTransferPage("futures", "spot")}
                    className="px-4 py-1.5 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-extrabold text-[var(--ax-text)] transition"
                  >
                    تحويل أموال
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/wallet")}
                    className="px-4 py-1.5 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] text-xs font-extrabold hover:opacity-90 transition"
                  >
                    إيداع الآن
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleOpenOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-extrabold text-[10.5px] ${
                            ord.side === "buy"
                              ? "bg-[#16C784]/15 text-[#16C784]"
                              : "bg-[#F6465D]/15 text-[#F6465D]"
                          }`}
                        >
                          {ord.side === "buy" ? "شراء" : "بيع"} • {ord.orderTypeLabel}
                        </span>
                        <span dir="ltr" className="font-heading font-extrabold mono text-sm">
                          {ord.pair}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          saveOpenOrders(openOrders.filter((x) => x.id !== ord.id));
                          toast.success("تم إلغاء الطلب المفتوح");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--ax-s2)] hover:bg-[#F6465D]/20 text-[var(--ax-text2)] hover:text-[#F6465D] font-bold text-[11px] transition"
                      >
                        إلغاء
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] mono pt-1 border-t border-[var(--ax-border)]/60">
                      <div>
                        <div className="text-[var(--ax-text3)]">السعر</div>
                        <div dir="ltr" className="font-bold text-right">{fmtBookPrice(convertVal(ord.priceUsdt), "0.01")}</div>
                      </div>
                      <div>
                        <div className="text-[var(--ax-text3)]">الكمية</div>
                        <div dir="ltr" className="font-bold text-right">{fmtBalClean(ord.amount)}</div>
                      </div>
                      <div>
                        <div className="text-[var(--ax-text3)]">الإجمالي</div>
                        <div dir="ltr" className="font-bold text-right">{fmtBalClean(convertVal(ord.totalUsdt))} {quoteLabel}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* TAB CONTENT: الصفقات (Holdings + Live Spot PNL + Executed Trades) */}
          {activeBottomTab === "trades" && (
            <div className="space-y-3">
              {/* Live Spot PNL Banner (Profits in Green / Losses in Red) */}
              {(Math.abs(spotPnlSummary.total) >= 0.005 || Math.abs(spotPnlSummary.realized) >= 0.005) && (
                <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="text-[11px] text-[var(--ax-text3)] font-bold">PNL العقود الفورية اليوم</div>
                    <div className="text-[10.5px] text-[var(--ax-text3)] mt-0.5">
                      محقق: <span dir="ltr" className={`mono font-bold ${spotPnlSummary.realized >= 0 ? "text-[#16C784]" : "text-[#F6465D]"}`}>{fmtSignedFiat(spotPnlSummary.realized)}</span>
                    </div>
                  </div>
                  <div
                    dir="ltr"
                    className={`font-heading text-sm font-extrabold mono ${
                      spotPnlSummary.total >= 0 ? "text-[#16C784]" : "text-[#F6465D]"
                    }`}
                  >
                    {fmtSignedFiat(spotPnlSummary.total)}
                  </div>
                </div>
              )}

              {spotHoldings.length === 0 ? (
                <div className="py-8 flex flex-col items-center text-center space-y-2 text-xs text-[var(--ax-text3)]">
                  <Wallet size={24} className="opacity-60" />
                  <div>لا توجد أرصدة فورية حالياً</div>
                </div>
              ) : (
                <div className="space-y-2">
                  {spotHoldings.map((h) => {
                    const hasPnl = !h.isStable && h.avgEntry > 0;
                    const isProfit = h.unrealizedPnl >= 0;
                    return (
                      <div
                        key={h.currency}
                        className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SpotCoinLogo symbol={h.currency} size={28} />
                          <div className="min-w-0">
                            <div className="font-heading font-extrabold text-sm mono">{h.currency}</div>
                            {hasPnl ? (
                              <div dir="ltr" className="text-[10.5px] mono text-[var(--ax-text3)]">
                                دخول: {fmtBookPrice(h.avgEntry, "0.01")}
                              </div>
                            ) : (
                              <div className="text-[11px] text-[var(--ax-text3)]">الرصيد الفوري المتاح</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-left mono">
                            <div dir="ltr" className="font-extrabold text-sm">{fmtBalClean(h.qty)}</div>
                            {hasPnl && (
                              <div
                                dir="ltr"
                                className={`text-[10.5px] font-extrabold ${
                                  isProfit ? "text-[#16C784]" : "text-[#F6465D]"
                                }`}
                              >
                                {fmtSignedFiat(h.unrealizedPnl)} ({isProfit ? "+" : ""}{h.pnlPct.toFixed(2)}%)
                              </div>
                            )}
                          </div>
                          {h.currency !== "USDT" && h.currency !== "SAR" && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSymbol(h.currency);
                                setSide("sell");
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#F6465D]/15 text-[#F6465D] font-bold text-[11px]"
                            >
                              بيع
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {visibleExecutedOrders.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-extrabold text-[var(--ax-text2)]">أحدث الصفقات المنفّذة</div>
                  {visibleExecutedOrders.slice(0, 6).map((tr) => (
                    <div
                      key={tr.id}
                      className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span dir="ltr" className="font-extrabold mono">{tr.pair}</span>
                        <span
                          className={`mr-2 text-[10.5px] font-extrabold ${
                            tr.side === "long" || tr.side === "buy" ? "text-[#16C784]" : "text-[#F6465D]"
                          }`}
                        >
                          {tr.side === "long" || tr.side === "buy" ? "شراء" : "بيع"}
                        </span>
                      </div>
                      <div dir="ltr" className="mono text-[11px] text-[var(--ax-text2)]">
                        {fmtBalClean(tr.amount)} @ {fmtBookPrice(tr.price, "0.01")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB CONTENT: الاستراتيجيات */}
          {activeBottomTab === "strategies" && (
            <div className="space-y-3">
              {strategies.length === 0 ? (
                <div className="py-7 flex flex-col items-center text-center space-y-2.5">
                  <div className="w-11 h-11 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text3)]">
                    <Sparkles size={20} />
                  </div>
                  <div className="text-xs font-bold text-[var(--ax-text2)]">لا توجد استراتيجيات نشطة حالياً</div>
                  <button
                    type="button"
                    onClick={() => setShowStrategyModal(true)}
                    className="px-5 py-2 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-extrabold text-[var(--ax-text)] transition"
                  >
                    + إنشاء استراتيجية استثمار تلقائي
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {strategies.map((st) => (
                    <div
                      key={st.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-heading font-extrabold text-sm">
                          {st.type} • <span className="mono">{st.pair}</span>
                        </div>
                        <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                          {st.amount} {st.quote} • {st.freq}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = strategies.filter((x) => x.id !== st.id);
                          setStrategies(next);
                          try {
                            localStorage.setItem("aurax_spot_strategies_v1", JSON.stringify(next));
                          } catch {
                            /* ignore */
                          }
                          toast.success("تم إيقاف الاستراتيجية");
                        }}
                        className="px-3 py-1 rounded-full bg-[#F6465D]/15 text-[#F6465D] font-bold text-[11px]"
                      >
                        إيقاف
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowStrategyModal(true)}
                    className="w-full py-2 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text2)]"
                  >
                    + إضافة استراتيجية جديدة
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ==================================================================== */}
      {/* 6. STICKY BOTTOM MINI CHART BAR (EXACT 1000148334.jpg)               */}
      {/* ==================================================================== */}
      <div className="fixed left-0 right-0 bottom-[calc(58px+env(safe-area-inset-bottom))] md:bottom-0 z-30 bg-[var(--ax-bg)]/98 backdrop-blur border-t border-[var(--ax-border)]">
        <div className="max-w-[560px] mx-auto px-4">
          <button
            type="button"
            onClick={() => setMiniChartOpen((v) => !v)}
            data-testid="spot-mini-chart-toggle"
            className="w-full h-10 flex items-center justify-between text-xs font-extrabold text-[var(--ax-text)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span>رسم بياني</span>
              <span dir="ltr" className="mono">{pairLabel}</span>
            </span>
            {miniChartOpen ? (
              <ChevronDown size={16} className="text-[var(--ax-text2)]" />
            ) : (
              <ChevronUp size={16} className="text-[var(--ax-text2)]" />
            )}
          </button>

          {miniChartOpen && (
            <div className="pb-3 space-y-2 border-t border-[var(--ax-border)]/60 pt-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {MINI_CHART_INTERVALS.map((iv) => (
                    <button
                      key={iv}
                      type="button"
                      onClick={() => setMiniChartInterval(iv)}
                      className={`px-2 py-0.5 rounded text-[11px] mono font-bold ${
                        miniChartInterval === iv
                          ? "bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                          : "text-[var(--ax-text3)]"
                      }`}
                    >
                      {iv}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
                  className="text-[11px] font-extrabold text-[var(--ax-amber)] shrink-0"
                >
                  فتح الشارت الكامل ←
                </button>
              </div>
              <InlineMiniChart candles={miniCandles} isUp={chg >= 0} />
            </div>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SHEET 1: نوع الطلب (EXACT 1000148336.jpg)                            */}
      {/* ==================================================================== */}
      {showOrderTypeSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1040] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowOrderTypeSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              data-testid="spot-order-type-sheet"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <h3 className="font-heading text-lg font-extrabold">نوع الطلب</h3>

              <div className="space-y-2">
                {ORDER_TYPES.map((item) => {
                  const IconComp = item.icon;
                  const active = orderType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOrderType(item.id);
                        setShowOrderTypeSheet(false);
                      }}
                      className={`w-full rounded-2xl px-3.5 py-3.5 flex items-center justify-between gap-3 text-right transition ${
                        active ? "bg-[var(--ax-s2)]" : "hover:bg-[var(--ax-s2)]/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 text-[var(--ax-text)] shrink-0">
                          <IconComp size={19} />
                        </span>
                        <div className="space-y-1">
                          <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                            {item.label}
                          </div>
                          <div className="text-xs text-[var(--ax-text3)] leading-relaxed">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                      {active && <Check size={18} className="text-[var(--ax-text)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* SHEET 2: إضافة الأموال (EXACT 1000148338.jpg)                        */}
      {/* ==================================================================== */}
      {showAddFundsSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1040] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowAddFundsSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              data-testid="spot-add-funds-sheet"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <h3 className="font-heading text-lg font-extrabold pb-1">إضافة الأموال</h3>

              {/* Option 1: تحويل -> opens exact MEXC Full-Screen نقل Page */}
              <button
                type="button"
                onClick={() => openExactTransferPage("futures", "spot")}
                data-testid="spot-add-funds-transfer-btn"
                className="w-full rounded-2xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] flex items-center justify-center shrink-0">
                  <ArrowLeftRight size={18} />
                </span>
                <div className="space-y-0.5">
                  <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                    تحويل
                  </div>
                  <div className="text-xs text-[var(--ax-text3)]">
                    تحويل الأموال إلى العقود الفورية
                  </div>
                </div>
              </button>

              {/* Option 2: إيداع على السلسلة */}
              <button
                type="button"
                onClick={() => {
                  setShowAddFundsSheet(false);
                  navigate("/wallet");
                }}
                className="w-full rounded-2xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] flex items-center justify-center shrink-0">
                  <ArrowDown size={19} strokeWidth={2.5} />
                </span>
                <div className="space-y-0.5">
                  <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                    إيداع على السلسلة
                  </div>
                  <div className="text-xs text-[var(--ax-text3)]">
                    تحويل الكريبتو من محفظة أو منصة كريبتو
                  </div>
                </div>
              </button>

              {/* Option 3: شراء سريع */}
              <button
                type="button"
                onClick={() => {
                  setShowAddFundsSheet(false);
                  navigate("/wallet");
                }}
                className="w-full rounded-2xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] p-4 flex items-center gap-3.5 text-right transition"
              >
                <span className="w-10 h-10 rounded-xl bg-[var(--ax-text)] text-[var(--ax-bg)] flex items-center justify-center shrink-0">
                  <CreditCard size={19} />
                </span>
                <div className="space-y-0.5">
                  <div className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                    شراء سريع
                  </div>
                  <div className="text-xs text-[var(--ax-text3)] leading-relaxed">
                    شراء الكريبتو باستخدام Visa أو Mastercard أو PayPal أو التحويل البنكي
                  </div>
                </div>
              </button>

              {/* Expandable المزيد ⌄ */}
              {addFundsShowMore && (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddFundsSheet(false);
                      navigate("/wallet");
                    }}
                    className="w-full rounded-2xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] p-3.5 flex items-center gap-3.5 text-right transition"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#16C784]/15 text-[#16C784] flex items-center justify-center shrink-0">
                      <Landmark size={18} />
                    </span>
                    <div className="space-y-0.5">
                      <div className="font-heading text-sm font-extrabold">التحويل البنكي المحلي (SAR)</div>
                      <div className="text-xs text-[var(--ax-text3)]">إيداع مباشر عبر البنوك السعودية المعتمدة</div>
                    </div>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setAddFundsShowMore((v) => !v)}
                className="w-full pt-1 flex items-center justify-center gap-1 text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              >
                <span>{addFundsShowMore ? "عرض أقل" : "المزيد"}</span>
                {addFundsShowMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* FULL-SCREEN PAGE: نقل (EXACT 1000148340.jpg, 1000148342, 1000148344) */}
      {/* ==================================================================== */}
      {showTransferPage && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}
            className="fixed inset-0 z-[1050] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col"
            data-testid="spot-transfer-fullscreen"
          >
            <div className="max-w-[560px] w-full mx-auto px-4 flex flex-col h-full">
              {/* Top Header: > Back | نقل | History Icon */}
              <div className="flex items-center justify-between py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowTransferPage(false)}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="رجوع"
                >
                  <ChevronRight size={24} />
                </button>
                <h2 className="font-heading text-[17px] font-extrabold">نقل</h2>
                <button
                  type="button"
                  onClick={() => setShowTransferHistory(true)}
                  className="p-1 text-[var(--ax-text)] hover:opacity-80"
                  aria-label="سجل النقل"
                >
                  <Clock size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pt-2 pb-6">
                {/* Dual From/To Card with Center Floating Swap Button (Exact 1000148340.jpg) */}
                <div className="relative rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] divide-y divide-[var(--ax-border)]/70">
                  {/* من Row */}
                  <button
                    type="button"
                    onClick={() => setTransferWalletPicker("from")}
                    data-testid="transfer-from-trigger"
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/60 rounded-t-2xl transition"
                  >
                    <div className="space-y-2 text-right">
                      <div className="text-xs text-[var(--ax-text3)] font-semibold">من</div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-md bg-[var(--ax-text)] text-[var(--ax-bg)] text-[11px] font-black flex items-center justify-center">
                          {fromWalletMeta.shortIcon}
                        </span>
                        <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                          {fromWalletMeta.label}
                        </span>
                      </div>
                    </div>
                    <ChevronDown size={15} className="text-[var(--ax-text3)]" />
                  </button>

                  {/* Center Floating Swap Circle */}
                  <button
                    type="button"
                    onClick={handleSwapTransferDirection}
                    aria-label="تبديل المحفظتين"
                    data-testid="transfer-swap-btn"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border-4 border-[var(--ax-bg)] text-[var(--ax-text)] flex items-center justify-center shadow-lg transition"
                  >
                    <ArrowUpDown size={16} />
                  </button>

                  {/* إلى Row */}
                  <button
                    type="button"
                    onClick={() => setTransferWalletPicker("to")}
                    data-testid="transfer-to-trigger"
                    className="w-full px-4 py-4 flex items-center justify-between hover:bg-[var(--ax-s2)]/60 rounded-b-2xl transition"
                  >
                    <div className="space-y-2 text-right">
                      <div className="text-xs text-[var(--ax-text3)] font-semibold">إلى</div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] text-[11px] font-black flex items-center justify-center">
                          {toWalletMeta.shortIcon}
                        </span>
                        <span className="font-heading text-[15px] font-extrabold text-[var(--ax-text)]">
                          {toWalletMeta.label}
                        </span>
                      </div>
                    </div>
                    <ChevronDown size={15} className="text-[var(--ax-text3)]" />
                  </button>
                </div>

                {/* Currency Selector Box (Exact USDT Green Circle) */}
                <button
                  type="button"
                  onClick={() => setTransferCoinPicker(true)}
                  className="w-full h-12 rounded-2xl bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] px-4 flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-[#26A17B] text-white font-heading font-black text-xs flex items-center justify-center">
                      {transferCurrency === "USDT" ? "₮" : transferCurrency.slice(0, 1)}
                    </span>
                    <span className="font-heading text-sm font-extrabold mono">{transferCurrency}</span>
                  </div>
                  <ChevronDown size={15} className="text-[var(--ax-text3)]" />
                </button>

                {/* Amount Input Section */}
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-bold text-[var(--ax-text2)]">المبلغ</div>
                  <div className="w-full h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-4 flex items-center justify-between gap-2">
                    <input
                      type="number"
                      step="any"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      placeholder={`المجموع (${transferCurrency})`}
                      data-testid="transfer-amount-input"
                      className="flex-1 bg-transparent text-sm font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setTransferAmount(transferSourceAvail > 0 ? String(transferSourceAvail) : "")
                      }
                      className="text-xs font-extrabold text-[var(--ax-text)] hover:text-[var(--ax-amber)] px-1 shrink-0"
                    >
                      الكل
                    </button>
                    <span className="text-xs font-bold mono text-[var(--ax-text3)] shrink-0">
                      {transferCurrency}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--ax-text3)] font-semibold mono">
                    قابل للتحويل: {fmtBalClean(transferSourceAvail)} {transferCurrency}
                  </div>
                </div>

                {/* Promo Banner Card (Exact 1000148340.jpg with 0% icon & 1/5 pager) */}
                <button
                  type="button"
                  onClick={() => setTransferPromoIdx((i) => (i + 1) % TRANSFER_PROMOS.length)}
                  className="w-full rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 flex items-center justify-between gap-3 text-right hover:border-[var(--ax-amber)]/35 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-xl bg-[#2563EB]/15 border border-[#3B82F6]/25 text-[#60A5FA] font-heading font-black text-base mono flex items-center justify-center shrink-0">
                      {activeTransferPromo.badge}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] text-[var(--ax-text3)] truncate">
                        {activeTransferPromo.top}
                      </div>
                      <div className="font-heading text-xs font-extrabold text-[var(--ax-text)] truncate">
                        {activeTransferPromo.sub}
                      </div>
                    </div>
                  </div>
                  <span dir="ltr" className="text-[10.5px] mono text-[var(--ax-text3)] shrink-0 self-start">
                    {transferPromoIdx + 1}/{TRANSFER_PROMOS.length}
                  </span>
                </button>
              </div>

              {/* Sticky Full-Width Bottom Confirm Button: نقل (100% visible above safe area!) */}
              <div className="pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] shrink-0">
                <button
                  type="button"
                  disabled={transferring || !parseFloat(transferAmount) || parseFloat(transferAmount) <= 0}
                  onClick={handleConfirmTransfer}
                  data-testid="transfer-confirm-btn"
                  className={`w-full h-12 rounded-full font-heading font-extrabold text-sm transition ${
                    parseFloat(transferAmount) > 0 && !transferring
                      ? "bg-[var(--ax-text)] text-[var(--ax-bg)] hover:opacity-95"
                      : "bg-[var(--ax-s1)] text-[var(--ax-text3)] border border-[var(--ax-border)] cursor-not-allowed"
                  }`}
                >
                  {transferring ? "جارٍ النقل..." : "نقل"}
                </button>
              </div>
            </div>

            {/* SUB-SHEET: من / إلى Wallet Picker (EXACT 1000148342.jpg & 1000148344.jpg) */}
            {transferWalletPicker && (
              <div
                className="fixed inset-0 z-[1070] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setTransferWalletPicker(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  data-testid={`transfer-picker-${transferWalletPicker}`}
                  className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(28px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
                  <h3 className="font-heading text-lg font-extrabold">
                    {transferWalletPicker === "from" ? "من" : "إلى"}
                  </h3>

                  <div className="divide-y divide-[var(--ax-border)]/50">
                    {TRANSFER_WALLETS.filter((w) =>
                      transferWalletPicker === "from" ? w.id !== transferTo : w.id !== transferFrom
                    ).map((w) => {
                      const isSelected =
                        transferWalletPicker === "from"
                          ? transferFrom === w.id
                          : transferTo === w.id;
                      const bal = getWalletBalance(w.id, transferCurrency);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => handlePickTransferWallet(transferWalletPicker, w.id)}
                          className="w-full py-4 flex items-center justify-between text-right hover:bg-[var(--ax-s2)]/50 px-1 rounded-xl transition"
                        >
                          <span className="font-heading text-[15px] font-bold text-[var(--ax-text)]">
                            {w.label}
                          </span>
                          <span className="inline-flex items-center gap-2.5 mono text-sm font-bold text-[var(--ax-text2)]">
                            <span dir="ltr">
                              {fmtBalClean(bal)} {transferCurrency}
                            </span>
                            {isSelected && <Check size={17} className="text-[var(--ax-text)]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-SHEET: Currency Picker */}
            {transferCoinPicker && (
              <div
                className="fixed inset-0 z-[1070] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setTransferCoinPicker(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 text-[var(--ax-text)] max-h-[70vh] overflow-y-auto"
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
                  <h3 className="font-heading text-base font-extrabold">اختر العملة للنقل</h3>
                  <div className="divide-y divide-[var(--ax-border)]/50">
                    {transferCoinsList.map((cur) => {
                      const bal = getWalletBalance(transferFrom, cur);
                      return (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => {
                            setTransferCurrency(cur);
                            setTransferAmount("");
                            setTransferCoinPicker(false);
                          }}
                          className="w-full py-3.5 flex items-center justify-between text-sm font-bold mono"
                        >
                          <span>{cur}</span>
                          <span className="inline-flex items-center gap-2 text-[var(--ax-text2)]">
                            <span dir="ltr">{fmtBalClean(bal)}</span>
                            {transferCurrency === cur && <Check size={16} className="text-[var(--ax-text)]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SUB-SHEET: Transfer History */}
            {showTransferHistory && (
              <div
                className="fixed inset-0 z-[1070] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setShowTransferHistory(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                  className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 text-[var(--ax-text)] max-h-[72vh] overflow-y-auto"
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-base font-extrabold">سجل النقل الداخلي</h3>
                    <button type="button" onClick={() => setShowTransferHistory(false)} className="text-[var(--ax-text2)]">
                      <X size={18} />
                    </button>
                  </div>
                  {transferHistory.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[var(--ax-text3)]">
                      لا توجد عمليات نقل مسجّلة حتى الآن
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--ax-border)]/50">
                      {transferHistory.map((h) => (
                        <div key={h.id} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">
                              من {h.fromLabel} ← إلى {h.toLabel}
                            </div>
                            <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">{h.createdAt}</div>
                          </div>
                          <span dir="ltr" className="mono font-extrabold text-[#16C784]">
                            {fmtBalClean(h.amount)} {h.currency}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: PAIR SELECTOR (FULL MEXC DRAWER)                              */}
      {/* ==================================================================== */}
      {showCoinModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowCoinModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] p-4 h-[80vh] flex flex-col text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto mb-3" />
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-heading font-extrabold text-base">
                  العقود الفورية ({liveMarkets.length})
                </h3>
                <button type="button" onClick={() => setShowCoinModal(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <div className="relative mb-3">
                <Search size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                <input
                  type="text"
                  autoFocus
                  placeholder="ابحث عن زوج تداول (BTC, ETH, SOL...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-10 bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-full pr-10 pl-4 text-xs text-[var(--ax-text)] outline-none"
                />
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/40">
                {filteredMarkets.map((m) => {
                  const sym = (m.symbol || "BTC").toUpperCase();
                  const mChg = Number(m.price_change_percentage_24h || 0);
                  const mPrice = Number(m.live_price || m.current_price || 0);
                  return (
                    <button
                      type="button"
                      key={m.id || sym}
                      onClick={() => {
                        setSelectedSymbol(sym);
                        setShowCoinModal(false);
                        setSearchQuery("");
                      }}
                      className="w-full py-3 px-1 flex items-center justify-between hover:bg-[var(--ax-s2)]/60 rounded-xl transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Star size={13} className={sym === symbolUpper ? "fill-[var(--ax-amber)] text-[var(--ax-amber)] shrink-0" : "text-[var(--ax-text3)] shrink-0"} />
                        <SpotCoinLogo symbol={sym} image={m.image} size={26} />
                        <div className="min-w-0 text-right">
                          <div className="flex items-center gap-1.5">
                            <span dir="ltr" className="font-heading text-sm font-extrabold mono">
                              {sym}<span className="text-[var(--ax-text3)] text-xs">/{quoteLabel}</span>
                            </span>
                            {m.isNew && (
                              <span className="px-1.5 py-[1px] rounded bg-[#16C784]/18 text-[#16C784] text-[9.5px] font-extrabold shrink-0">
                                جديد
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div dir="ltr" className="text-left mono text-xs">
                        <div className="font-extrabold text-[var(--ax-text)]">{fmtBookPrice(convertVal(mPrice), "0.01")}</div>
                        <div className={mChg >= 0 ? "text-[#16C784] font-bold" : "text-[#F6465D] font-bold"}>
                          {mChg >= 0 ? "+" : ""}
                          {mChg.toFixed(2)}%
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: MORE OPTIONS (...) MENU                                       */}
      {/* ==================================================================== */}
      {showMoreMenu && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowMoreMenu(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">خيارات التداول الفوري</h3>
                <button type="button" onClick={() => setShowMoreMenu(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    openExactTransferPage("futures", "spot");
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  <ArrowLeftRight size={19} className="text-[var(--ax-amber)]" />
                  <span>نقل الأموال</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    navigate("/wallet");
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  <ArrowDown size={19} className="text-[#16C784]" />
                  <span>إيداع</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleTheme();
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  {isDark ? <Sun size={19} className="text-[var(--ax-amber)]" /> : <Moon size={19} className="text-[var(--ax-amber)]" />}
                  <span>{isDark ? "وضع نهاري" : "وضع ليلي"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    navigate(`/chart?symbol=${symbolUpper}`);
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  <CandlestickChart size={19} />
                  <span>الشارت الكامل</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    loadBackendSpotOrders();
                    setShowOrderHistoryModal(true);
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  <ClipboardList size={19} />
                  <span>سجل الطلبات</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    toast.info("رسوم التداول الفوري: Maker 0.00% | Taker 0.05%");
                  }}
                  className="rounded-2xl bg-[var(--ax-s2)] p-3.5 flex flex-col items-center gap-2"
                >
                  <Info size={19} />
                  <span>الرسوم 0%</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: AVAILABLE BALANCE BREAKDOWN (متاح ▾)                          */}
      {/* ==================================================================== */}
      {showAvailSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowAvailSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <h3 className="font-heading text-base font-extrabold">ملخص الأرصدة المتاحة</h3>
              <div className="rounded-2xl bg-[var(--ax-s2)] divide-y divide-[var(--ax-border)]/60 text-xs">
                {TRANSFER_WALLETS.map((w) => (
                  <div key={w.id} className="px-4 py-3 flex items-center justify-between">
                    <span className="font-bold">{w.label}</span>
                    <span dir="ltr" className="mono font-extrabold">
                      {fmtBalClean(getWalletBalance(w.id, "USDT"))} USDT
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAvailSheet(false);
                  openExactTransferPage("futures", "spot");
                }}
                className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm"
              >
                نقل أموال إلى العقود الفورية
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: PROMO DETAILS (مهرجان القلب TradFi)                            */}
      {/* ==================================================================== */}
      {showPromoModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowPromoModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-lg font-extrabold">مهرجان TradFi بقيمة $1M</h3>
                <button type="button" onClick={() => setShowPromoModal(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                تداول العقود الفورية وعقود TradFi على منصة AuraX وتقاسم حوض جوائز بقيمة 1,000,000 USDT مع صفر رسوم صانع سوق ومكافآت يومية.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowPromoModal(false);
                  navigate("/markets?tab=tradfi");
                }}
                className="w-full h-11 rounded-full btn-gold font-extrabold text-sm"
              >
                استعراض أسواق TradFi
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: FULL ORDER HISTORY                                            */}
      {/* ==================================================================== */}
      {showOrderHistoryModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowOrderHistoryModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 text-[var(--ax-text)] max-h-[80vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">سجل الطلبات الفورية</h3>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={loadBackendSpotOrders} className="text-[var(--ax-text2)]">
                    <RefreshCw size={15} />
                  </button>
                  <button type="button" onClick={() => setShowOrderHistoryModal(false)} className="text-[var(--ax-text2)]">
                    <X size={18} />
                  </button>
                </div>
              </div>
              {executedOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--ax-text3)]">
                  لا توجد طلبات منفّذة مسجّلة حتى الآن
                </div>
              ) : (
                <div className="divide-y divide-[var(--ax-border)]/50">
                  {executedOrders.map((o) => (
                    <div key={o.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-heading font-extrabold mono">{o.pair}</div>
                        <div className="text-[11px] text-[var(--ax-text3)]">
                          {o.side === "long" || o.side === "buy" ? "شراء" : "بيع"} • {o.order_type || "market"}
                        </div>
                      </div>
                      <div dir="ltr" className="text-left mono">
                        <div className="font-extrabold">{fmtBalClean(o.amount)}</div>
                        <div className="text-[11px] text-[var(--ax-text3)]">@ {fmtBookPrice(o.price, "0.01")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CREATE SPOT STRATEGY (DCA)                                    */}
      {/* ==================================================================== */}
      {showStrategyModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowStrategyModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">إنشاء استراتيجية DCA على {pairLabel}</h3>
                <button type="button" onClick={() => setShowStrategyModal(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-[var(--ax-text2)] font-bold">مبلغ الشراء الدوري ({quoteLabel})</span>
                  <input
                    type="number"
                    value={strategyAmount}
                    onChange={(e) => setStrategyAmount(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm mono outline-none"
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {["يومياً", "أسبوعياً", "شهرياً"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setStrategyFreq(f)}
                      className={`py-2 rounded-xl font-bold border ${
                        strategyFreq === f
                          ? "bg-[var(--ax-s2)] border-[var(--ax-amber)] text-[var(--ax-amber)]"
                          : "bg-[var(--ax-bg)] border-[var(--ax-border)] text-[var(--ax-text3)]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCreateStrategy}
                className="w-full h-11 rounded-full bg-[#16C784] text-white font-heading font-extrabold text-sm"
              >
                تفعيل الاستراتيجية
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
