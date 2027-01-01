import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto, getCoinIconUrl } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  X,
  Search,
  CandlestickChart,
  MoreHorizontal,
  RefreshCw,
  Sun,
  Moon,
  Share2,
  RotateCcw,
  ScrollText,
  Lock,
  Plus,
  Minus,
  Check,
  Calculator,
  Info,
  Layers,
  TrendingUp,
  Activity,
  SlidersHorizontal,
  ArrowUpDown,
  FileText,
  ShieldAlert,
  Pencil,
} from "lucide-react";
import { useThemeMode } from "../components/Layout";
import FuturesShareCardModal from "../components/FuturesShareCardModal";

const PROFIT_LOCK_TIERS = [25, 50, 75, 100];
const LEVERAGE_TICKS = [1, 50, 100, 150, 200];
const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

const TOP_CATEGORIES = [
  { id: "futures", label: "العقود الآجلة", preset: "BTC" },
  { id: "stocks", label: "الأسهم", preset: "SOL" },
  { id: "tradfi", label: "TradFi", preset: "XAUT" },
  { id: "metals", label: "المعادن", preset: "XAUT" },
  { id: "oil", label: "Oil", preset: "ETH" },
];

const ORDER_TYPES_CATALOG = [
  {
    id: "limit",
    titleAr: "الحد",
    titleEn: "Limit",
    descAr: "الشراء أو البيع بسعر محدد أو أفضل",
    descEn: "Buy or sell at a specified price or better",
  },
  {
    id: "market",
    titleAr: "السوق",
    titleEn: "Market",
    descAr: "الشراء أو البيع فوراً بأفضل سعر متاح",
    descEn: "Buy or sell immediately at the best available price",
  },
  {
    id: "chase_limit",
    titleAr: "طلب حد التتبع",
    titleEn: "Chase Limit",
    descAr: "يتتبع تلقائياً أفضل سعر في السوق ويعدّل حتى يتم الملء",
    descEn: "Automatically chases the best market price until filled",
  },
  {
    id: "trigger",
    titleAr: "التشغيل",
    titleEn: "Trigger",
    descAr: "يقوم بتشغيل طلب الحد أو طلب السوق بمجرد الوصول إلى السعر المحدد مسبقاً",
    descEn: "Triggers a limit or market order when the trigger price is reached",
  },
  {
    id: "post_only",
    titleAr: "النشر فقط",
    titleEn: "Post Only",
    descAr: "يضمن الملء كصانع؛ يتم إلغاء الطلبات إذا كان من الممكن الملء على الفور",
    descEn: "Ensures maker execution; cancels if it would fill immediately",
  },
  {
    id: "trailing_stop",
    titleAr: "وقف متحرك",
    titleEn: "Trailing Stop",
    descAr: "يتم تحديد سعر التشغيل بناءً على اتجاهات السوق، ويتم تنفيذه عندما ينعكس السعر بمقدار محدد مسبقاً",
    descEn: "Executes when price reverses by a preset percentage from peak",
  },
];

const FLOW_TYPE_LABELS = {
  open_margin: "حجز هامش فتح",
  close_margin_release: "تحرير هامش إغلاق",
  realized_pnl: "ربح/خسارة محققة",
  margin_add: "إضافة هامش",
  margin_reduce: "تقليل هامش",
  liquidation: "تصفية تلقائية",
  transfer_in: "تحويل وارد للعقود",
  transfer_out: "تحويل صادر من العقود",
  transfer_internal: "نقل بين المحافظ",
};

const TRANSFER_ACCOUNTS = [
  { id: "spot", label: "العقود الفورية", alertName: "الفوري" },
  { id: "futures", label: "العقود الآجلة", alertName: "العقود الآجلة" },
  { id: "fiat", label: "الفيات", alertName: "الفيات" },
  { id: "prediction", label: "سوق التوقعات", alertName: "سوق التوقعات" },
];

const TRANSFER_PROMO_SLIDES = [
  {
    badge: "0%",
    title: "مزايا ميجا: تحدي بدون رسوم",
    sub: "عقود أسهم غير محدودة بدون رسوم، مدخرات بدون حدود",
  },
  {
    badge: "0%",
    title: "نقل فوري بين الحسابات",
    sub: "تحويل فوري بدون أي رسوم بين الفوري والعقود والفيات",
  },
  {
    badge: "50%",
    title: "خصم رسوم العقود الآجلة",
    sub: "استمتع بخصم يصل إلى 50% على رسوم التداول الدائمة",
  },
  {
    badge: "200X",
    title: "سيولة عالية ورافعة مرنة",
    sub: "تحكم كامل بالوضع المتبادل والمعزول وحجز الأرباح",
  },
  {
    badge: "24/7",
    title: "إدارة فورية للمحفظة",
    sub: "انقل أرصدتك واستخدمها في التداول في أي لحظة",
  },
];

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

function TransferAccountIcon({ accountId }) {
  if (accountId === "spot") {
    return (
      <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
        <span className="w-2.5 h-2.5 rotate-45 bg-[#0B0D12] rounded-[1px]" />
      </span>
    );
  }
  if (accountId === "futures") {
    return (
      <span className="w-6 h-6 rounded-[6px] bg-white flex items-center justify-center shrink-0">
        <span className="w-3 h-3 rounded-full border-2 border-[#0B0D12] relative">
          <span className="absolute -bottom-[3px] inset-x-0 h-[2px] bg-[#0B0D12]" />
        </span>
      </span>
    );
  }
  if (accountId === "fiat") {
    return (
      <span className="w-6 h-6 rounded-full bg-[#26A17B]/20 border border-[#26A17B]/50 text-[#26A17B] flex items-center justify-center text-[11px] font-black shrink-0">
        $
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-full bg-[#3B82F6]/20 border border-[#3B82F6]/50 text-[#60A5FA] flex items-center justify-center text-[11px] font-black shrink-0">
      ◎
    </span>
  );
}

function TransferCoinIcon({ symbol, image }) {
  const sym = String(symbol || "USDT").toUpperCase();
  if (sym === "USDT") {
    return (
      <span className="w-6 h-6 rounded-full bg-[#26A17B] text-white flex items-center justify-center text-[13px] font-black shrink-0">
        ₮
      </span>
    );
  }
  if (image) {
    return <img src={image} alt={sym} className="w-6 h-6 rounded-full shrink-0" />;
  }
  return (
    <span className="w-6 h-6 rounded-full bg-[#F5B900]/20 border border-[#F5B900]/40 text-[#F5B900] flex items-center justify-center text-[9.5px] font-black mono shrink-0">
      {sym.slice(0, 2)}
    </span>
  );
}

function cleanSymbol(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[/_-]?(USDT|SAR)$/i, "")
    .replace(/[^A-Z0-9]/g, "");
}

function getDecimalsByPrice(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return 4;
  if (num >= 1000) return 1;
  if (num >= 100) return 2;
  if (num >= 10) return 3;
  if (num >= 0.1) return 4;
  return 5;
}

function getMmrForLev(lev) {
  const l = Math.max(1, Number(lev) || 1);
  if (l >= 150) return 0.002;
  if (l >= 100) return 0.003;
  if (l >= 50) return 0.004;
  return 0.005;
}

function fmtLocalDateTime(isoStr) {
  if (!isoStr) return "—";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr).replace("T", " ").slice(0, 19);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${y}-${mo}-${day} ${hh}:${mm}:${ss}`;
}

function fmtCommaPrice(val, dec = 2) {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return "0.00";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function fmtTrim(val, maxDec = 6) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || Math.abs(n) < 1e-10) return "0";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDec,
  });
}

function getFundingCountdown() {
  const now = new Date();
  const utcH = now.getUTCHours();
  const nextBucket = utcH < 8 ? 8 : utcH < 16 ? 16 : 24;
  const target = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    nextBucket,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((target - now.getTime()) / 1000));
  const hh = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const ss = String(diffSec % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function getDepthBarStyle(pct, isBuy) {
  const widthPct = Math.min(100, Math.max(10, Number(pct) || 12));
  const fillColor = isBuy ? "rgba(22, 199, 132, 0.22)" : "rgba(234, 57, 67, 0.24)";
  return {
    backgroundImage: `linear-gradient(to left, ${fillColor}, ${fillColor})`,
    backgroundPosition: "right center",
    backgroundRepeat: "no-repeat",
    backgroundSize: `${widthPct}% 100%`,
    transition: "background-size 160ms ease-out",
  };
}

function EmptyOrdersState({ isEn }) {
  return (
    <div className="h-[58vh] flex flex-col items-center justify-center text-center px-6">
      <div className="w-16 h-16 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text3)] mb-4">
        <FileText size={30} strokeWidth={1.6} />
      </div>
      <div className="text-sm font-bold text-[var(--ax-text2)]">
        {isEn ? "No data found" : "لم يتم العثور على بيانات"}
      </div>
      <div className="text-xs text-[var(--ax-text3)] mt-1">
        {isEn ? "No matching results found" : "لم يتم العثور على نتائج مطابقة"}
      </div>
    </div>
  );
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

const FUTURES_PREF_MARGIN_KEY = "aurax_futures_margin_mode";
const FUTURES_PREF_LEV_KEY = "aurax_futures_leverage";
const FUTURES_LAST_SYM_KEY = "aurax_futures_last_symbol";
const FUTURES_CACHE_PREFIX = "aurax_futures_cache_v1_";

function readSavedFuturesSymbol() {
  try {
    const v = cleanSymbol(localStorage.getItem(FUTURES_LAST_SYM_KEY) || "");
    if (v) return v;
  } catch {
    /* ignore */
  }
  return "BTC";
}
const _MEM_FUTURES_CACHE = {};

function readSavedMarginMode() {
  try {
    const v = localStorage.getItem(FUTURES_PREF_MARGIN_KEY);
    if (v === "Isolated" || v === "Cross") return v;
  } catch {
    /* ignore */
  }
  return "Cross";
}

function readSavedLeverage() {
  try {
    const n = Number(localStorage.getItem(FUTURES_PREF_LEV_KEY));
    if (Number.isFinite(n) && n >= 1 && n <= 200) return Math.round(n);
  } catch {
    /* ignore */
  }
  return 20;
}

function readFuturesCache(userId) {
  if (!userId) return null;
  if (_MEM_FUTURES_CACHE[userId]) return _MEM_FUTURES_CACHE[userId];
  try {
    const raw = sessionStorage.getItem(FUTURES_CACHE_PREFIX + userId);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        _MEM_FUTURES_CACHE[userId] = parsed;
        return parsed;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeFuturesCache(userId, patch) {
  if (!userId) return;
  const prev = _MEM_FUTURES_CACHE[userId] || {};
  const next = { ...prev, ...patch, ts: Date.now() };
  _MEM_FUTURES_CACHE[userId] = next;
  try {
    sessionStorage.setItem(FUTURES_CACHE_PREFIX + userId, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function FuturesCoinLogo({ symbol, image, size = 26 }) {
  const clean = cleanSymbol(symbol) || "B";
  const proxyUrl = getCoinIconUrl(clean);
  const primarySrc = image || proxyUrl;
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [clean, image]);

  const activeSrc =
    stage === 0 ? primarySrc : stage === 1 && proxyUrl && proxyUrl !== primarySrc ? proxyUrl : "";

  if (activeSrc) {
    return (
      <img
        src={activeSrc}
        alt={clean}
        loading="lazy"
        decoding="async"
        onError={() => setStage((s) => (s === 0 && proxyUrl && proxyUrl !== primarySrc ? 1 : 2))}
        style={{ width: size, height: size }}
        className="rounded-full object-cover shrink-0 bg-white/5 border border-[var(--ax-border)]"
      />
    );
  }
  return (
    <span
      style={{ width: size, height: size }}
      className="rounded-full shrink-0 bg-[#2563EB]/25 border border-[#3B82F6]/30 text-[#60A5FA] flex items-center justify-center text-[10px] font-black mono"
    >
      {clean.slice(0, 2)}
    </span>
  );
}

export default function Futures() {
  const { markets = [], mexcFutures = [], marketOverrides, getOverrideInfo, getEffectivePrice, getEffectiveVolume, preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user, refresh, updateBalances, isEn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = cleanSymbol(searchParams.get("symbol")) || readSavedFuturesSymbol();

  // Live streaming tickers & depth
  const [streamMap, setStreamMap] = useState({});
  const [liveDepth, setLiveDepth] = useState({ bids: [], asks: [], alreadyScaled: false });
  const [waveTick, setWaveTick] = useState(0);
  const [fundingCountdown, setFundingCountdown] = useState(() => getFundingCountdown());
  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const depthWsRef = useRef(null);
  const reconnectRef = useRef(null);
  const depthReconnectRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    const waveId = window.setInterval(() => setWaveTick((t) => (t + 1) % 360), 340);
    const cdId = window.setInterval(() => setFundingCountdown(getFundingCountdown()), 1000);
    return () => {
      window.clearInterval(waveId);
      window.clearInterval(cdId);
    };
  }, []);

  const flushTickers = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

    setStreamMap((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const t = batch[pair];
        const sym = pair.replace(/USDT$/, "").toLowerCase();
        const old = next[pair] || {};
        const price = Number(t.c ?? old.live_price ?? 0);
        const openPrice = Number(t.o ?? old.openPrice ?? price);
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
              price_change_percentage_24h: Number(item.priceChangePercent || 0),
            };
          }
          setStreamMap(map);
          return;
        } catch {
          /* fallback */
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
            if (!rafRef.current) rafRef.current = window.requestAnimationFrame(flushTickers);
          } catch {
            /* ignore */
          }
        };
        ws.onclose = () => {
          if (mountedRef.current) reconnectRef.current = window.setTimeout(connectWs, 2500);
        };
      } catch {
        if (mountedRef.current) reconnectRef.current = window.setTimeout(connectWs, 3500);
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
        wsRef.current.close();
      }
    };
  }, [flushTickers]);

  const liveMarkets = useMemo(() => {
    const map = new Map();
    (mexcFutures || []).forEach((m) => {
      const sym = cleanSymbol(m?.symbol);
      if (!sym) return;
      map.set(`${sym}USDT`, {
        ...m,
        symbol: sym.toLowerCase(),
        image: m.image || getCoinIconUrl(sym),
      });
    });
    (markets || []).forEach((m) => {
      const sym = cleanSymbol(m?.symbol);
      if (!sym) return;
      const prev = map.get(`${sym}USDT`);
      map.set(`${sym}USDT`, {
        ...(prev || {}),
        ...m,
        fundingRate: prev?.fundingRate ?? m.fundingRate ?? 0,
        maxLeverage: prev?.maxLeverage ?? m.maxLeverage ?? 100,
        isNew: Boolean(prev?.isNew || m.isNew),
        image: prev?.image || m.image || getCoinIconUrl(sym),
      });
    });
    Object.entries(streamMap).forEach(([pair, b]) => {
      const prev = map.get(pair);
      const sym = cleanSymbol(b?.symbol || prev?.symbol || pair);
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
  }, [mexcFutures, markets, streamMap, marketOverrides, getOverrideInfo, getEffectivePrice, getEffectiveVolume]);

  // Core trading state
  const [topCategory, setTopCategory] = useState("futures");
  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [actionMode, setActionMode] = useState("open"); // "open" (فتح) | "close" (إغلاق)
  const [marginType, setMarginType] = useState(() => readSavedMarginMode()); // "Cross" | "Isolated"
  const [leverageNum, setLeverageNum] = useState(() => readSavedLeverage());
  const [orderType, setOrderType] = useState("market"); // limit | market | chase_limit | trigger | post_only | trailing_stop
  const [amount, setAmount] = useState("");
  const [amountUnit, setAmountUnit] = useState("COIN"); // "COIN" | "QUOTE"
  const [priceInput, setPriceInput] = useState("");
  const [triggerPriceInput, setTriggerPriceInput] = useState("");
  const [callbackRateInput, setCallbackRateInput] = useState("1.0");
  const [sliderPct, setSliderPct] = useState(0);
  const [autoTransferEnabled, setAutoTransferEnabled] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [inlineTp, setInlineTp] = useState("");
  const [inlineSl, setInlineSl] = useState("");
  const [orderBookStep, setOrderBookStep] = useState("0.1");
  const [orderBookMode, setOrderBookMode] = useState("both");

  // Modal toggles
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [pendingMarginMode, setPendingMarginMode] = useState(() => readSavedMarginMode());
  const [applyMarginAll, setApplyMarginAll] = useState(false);
  const [savingMarginMode, setSavingMarginMode] = useState(false);

  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [pendingLeverage, setPendingLeverage] = useState(() => readSavedLeverage());
  const [applyLevAll, setApplyLevAll] = useState(false);
  const [savingLev, setSavingLev] = useState(false);

  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [showCalcModal, setShowCalcModal] = useState(false);
  const [calcSide, setCalcSide] = useState("long");
  const [calcLev, setCalcLev] = useState("20");
  const [calcEntry, setCalcEntry] = useState("");
  const [calcExit, setCalcExit] = useState("");
  const [calcQty, setCalcQty] = useState("1");

  // Transfer modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState("spot");
  const [transferTo, setTransferTo] = useState("futures");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [transferCoin, setTransferCoin] = useState("USDT");
  const [transferPickerMode, setTransferPickerMode] = useState(null); // null | "from" | "to" | "coin"
  const [transferCoinQuery, setTransferCoinQuery] = useState("");
  const [showTransferHistory, setShowTransferHistory] = useState(false);
  const [promoSlideIdx, setPromoSlideIdx] = useState(0);

  // Full-screen MEXC Orders & History page
  const [showOrdersHistoryModal, setShowOrdersHistoryModal] = useState(false);
  const [historyModalTab, setHistoryModalTab] = useState("positions"); // open | trades | positions | tpsl | flow
  const [historyPairFilter, setHistoryPairFilter] = useState("ALL");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("ALL");
  const [historyPeriodFilter, setHistoryPeriodFilter] = useState("30d"); // 7d | 30d | all
  const [historyDirFilter, setHistoryDirFilter] = useState("ALL"); // ALL | long | short
  const [historySort, setHistorySort] = useState("close_time"); // close_time | pnl

  // Bottom tabs & data (hydrated immediately from cache to prevent flicker/disappearance)
  const [activeTab, setActiveTab] = useState("positions"); // positions | open | strategy | ai
  const [positions, setPositions] = useState(() => readFuturesCache(user?.user_id)?.positions || []);
  const [openOrders, setOpenOrders] = useState(() => readFuturesCache(user?.user_id)?.openOrders || []);
  const [allOrders, setAllOrders] = useState(() => readFuturesCache(user?.user_id)?.allOrders || []);
  const [closedTrades, setClosedTrades] = useState(() => readFuturesCache(user?.user_id)?.closedTrades || []);
  const [capitalFlow, setCapitalFlow] = useState(() => readFuturesCache(user?.user_id)?.capitalFlow || []);
  const [instantBalances, setInstantBalances] = useState(null);

  // Persist last selected Futures symbol across Chart navigation & app restarts
  useEffect(() => {
    const clean = cleanSymbol(selectedSymbol);
    if (!clean) return;
    try {
      localStorage.setItem(FUTURES_LAST_SYM_KEY, clean);
    } catch {
      /* ignore */
    }
  }, [selectedSymbol]);

  // Sync URL symbol param changes when navigated explicitly with ?symbol=...
  useEffect(() => {
    const fromUrl = cleanSymbol(searchParams.get("symbol"));
    if (fromUrl) {
      setSelectedSymbol(fromUrl);
      try {
        localStorage.setItem(FUTURES_LAST_SYM_KEY, fromUrl);
      } catch {
        /* ignore */
      }
    }
  }, [searchParams]);

  useEffect(() => {
    try {
      localStorage.setItem(FUTURES_PREF_MARGIN_KEY, marginType);
    } catch {
      /* ignore */
    }
  }, [marginType]);

  useEffect(() => {
    try {
      localStorage.setItem(FUTURES_PREF_LEV_KEY, String(leverageNum));
    } catch {
      /* ignore */
    }
  }, [leverageNum]);

  useEffect(() => {
    if (!user?.user_id) return;
    const cached = readFuturesCache(user.user_id);
    if (cached) {
      if (Array.isArray(cached.positions)) setPositions(cached.positions);
      if (Array.isArray(cached.openOrders)) setOpenOrders(cached.openOrders);
    }
  }, [user?.user_id]);

  // Clear local instant override once AuthContext user catches up
  useEffect(() => {
    if (user?.futures_balances) {
      setInstantBalances(null);
    }
  }, [user?.futures_balances, user?.spot_balances]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [expandedPosIds, setExpandedPosIds] = useState({});
  const [submittingSide, setSubmittingSide] = useState(null);
  const [closingId, setClosingId] = useState(null);
  const [closingAll, setClosingAll] = useState(false);
  const [loadingPos, setLoadingPos] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Action Modals on Positions & Trades
  const [sharePositionCard, setSharePositionCard] = useState(null);
  const [tpSlModalPos, setTpSlModalPos] = useState(null);
  const [editSlInput, setEditSlInput] = useState("");
  const [editTpInput, setEditTpInput] = useState("");
  const [autoLockEnabled, setAutoLockEnabled] = useState(false);
  const [autoLockTiers, setAutoLockTiers] = useState(PROFIT_LOCK_TIERS);
  const [lockPctInput, setLockPctInput] = useState(25);
  const [savingTpSl, setSavingTpSl] = useState(false);

  const [closeModalPos, setCloseModalPos] = useState(null);
  const [closePctInput, setClosePctInput] = useState(100);
  const [closeOrderMode, setCloseOrderMode] = useState("market"); // market | limit
  const [closeLimitPrice, setCloseLimitPrice] = useState("");

  const [adjustMarginPos, setAdjustMarginPos] = useState(null);
  const [adjustMarginAction, setAdjustMarginAction] = useState("add"); // add | reduce
  const [adjustMarginAmount, setAdjustMarginAmount] = useState("");
  const [adjustingMargin, setAdjustingMargin] = useState(false);

  const [marginHistoryModalData, setMarginHistoryModalData] = useState(null);
  const [liqDetailModalTrade, setLiqDetailModalTrade] = useState(null);

  const symbolUpper = cleanSymbol(selectedSymbol) || "BTC";

  const getCoinMarketData = useCallback(
    (sym) => {
      const clean = cleanSymbol(sym);
      if (!clean) return null;
      const fromStream = streamMap[`${clean}USDT`];
      const fromMarkets = liveMarkets.find((m) => cleanSymbol(m.symbol) === clean);
      if (!fromStream && !fromMarkets) return null;
      return { ...(fromMarkets || {}), ...(fromStream || {}), symbol: clean.toLowerCase() };
    },
    [streamMap, liveMarkets]
  );

  const selectedCoin = useMemo(() => {
    return (
      getCoinMarketData(symbolUpper) || {
        id: symbolUpper.toLowerCase(),
        symbol: symbolUpper.toLowerCase(),
        name: symbolUpper,
        live_price: 0,
        price_change_percentage_24h: 0,
      }
    );
  }, [getCoinMarketData, symbolUpper]);

  const livePrice = Number(selectedCoin?.live_price || selectedCoin?.current_price || 0);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}${quoteLabel}`;
  const markDec = getDecimalsByPrice(convertVal(livePrice));

  const applyInstantBalances = useCallback(
    (resData) => {
      if (!resData || typeof resData !== "object") return;
      if (resData.futures_balances || resData.spot_balances) {
        setInstantBalances({
          futures_balances: resData.futures_balances || null,
          spot_balances: resData.spot_balances || null,
        });
      }
      if (resData.balances && typeof updateBalances === "function") {
        updateBalances(resData.balances);
      }
    },
    [updateBalances]
  );

  const futuresBalances = useMemo(() => {
    if (instantBalances?.futures_balances && typeof instantBalances.futures_balances === "object") {
      return instantBalances.futures_balances;
    }
    return user?.futures_balances && typeof user.futures_balances === "object" ? user.futures_balances : {};
  }, [user, instantBalances]);

  const spotBalances = useMemo(() => {
    if (instantBalances?.spot_balances && typeof instantBalances.spot_balances === "object") {
      return instantBalances.spot_balances;
    }
    if (user?.spot_balances && typeof user.spot_balances === "object" && Object.keys(user.spot_balances).length > 0) {
      return user.spot_balances;
    }
    if (user?.futures_balances && typeof user.futures_balances === "object") return {};
    return user?.balances || {};
  }, [user, instantBalances]);

  const fiatBalances = useMemo(
    () => (user?.fiat_balances && typeof user.fiat_balances === "object" ? user.fiat_balances : {}),
    [user]
  );

  const predictionBalances = useMemo(
    () => (user?.prediction_balances && typeof user.prediction_balances === "object" ? user.prediction_balances : {}),
    [user]
  );

  const rateSafe = Number(sarRate) > 0 ? Number(sarRate) : 3.75;
  const useSarFuturesWallet =
    isSar && Number(futuresBalances?.SAR ?? 0) > 0 && Number(futuresBalances?.USDT ?? 0) <= 0;
  const availableUsdt = useSarFuturesWallet
    ? Number(futuresBalances?.SAR ?? 0) / rateSafe
    : Number(futuresBalances?.USDT ?? 0);
  const availableDisplay = convertVal(availableUsdt);

  // Live Depth: Binance WS + automatic MEXC Backend Depth fallback for all MEXC-exclusive & newly listed contracts!
  useEffect(() => {
    let active = true;
    let lastWsTick = 0;
    setLiveDepth({ bids: [], asks: [], alreadyScaled: false });
    const pairLower = `${symbolUpper.toLowerCase()}usdt`;

    const pollMexcDepth = async () => {
      if (!active || !mountedRef.current || Date.now() - lastWsTick < 2500) return;
      try {
        const res = await api.get(`/mexc/depth?symbol=${encodeURIComponent(symbolUpper)}&limit=10`);
        const d = res?.data;
        if (!active || !mountedRef.current || !d) return;
        const nextBids = (d.bids || []).slice(0, 7).map((b) => [String(b.price), String(b.qty)]);
        const nextAsks = (d.asks || []).slice(0, 7).map((a) => [String(a.price), String(a.qty)]);
        if (nextBids.length || nextAsks.length) {
          setLiveDepth({ bids: nextBids, asks: nextAsks, alreadyScaled: true });
        }
      } catch {
        /* ignore */
      }
    };

    const connectDepth = () => {
      if (!active || !mountedRef.current) return;
      try {
        const dWs = new WebSocket(`wss://stream.binance.com:9443/ws/${pairLower}@depth10@100ms`);
        depthWsRef.current = dWs;
        dWs.onmessage = (evt) => {
          if (!active || !mountedRef.current) return;
          try {
            const data = JSON.parse(evt.data);
            if (data?.bids?.length || data?.asks?.length) {
              lastWsTick = Date.now();
              setLiveDepth({
                bids: (data.bids || []).slice(0, 7),
                asks: (data.asks || []).slice(0, 7),
                alreadyScaled: false,
              });
            }
          } catch {
            /* ignore */
          }
        };
        dWs.onclose = () => {
          if (active && mountedRef.current) depthReconnectRef.current = window.setTimeout(connectDepth, 2200);
        };
      } catch {
        if (active && mountedRef.current) depthReconnectRef.current = window.setTimeout(connectDepth, 3200);
      }
    };

    connectDepth();
    pollMexcDepth();
    const pollId = window.setInterval(pollMexcDepth, 2000);
    return () => {
      active = false;
      window.clearInterval(pollId);
      if (depthReconnectRef.current) window.clearTimeout(depthReconnectRef.current);
      if (depthWsRef.current) {
        depthWsRef.current.onclose = null;
        depthWsRef.current.close();
      }
    };
  }, [symbolUpper]);

  // Seed default price input on symbol switch
  useEffect(() => {
    if (livePrice > 0) {
      const displayBase = convertVal(livePrice);
      const dec = getDecimalsByPrice(displayBase);
      setPriceInput(displayBase.toFixed(dec));
      setOrderBookStep(displayBase >= 1000 ? "0.1" : displayBase >= 10 ? "0.01" : "0.001");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate, livePrice > 0]);

  const loadHistoryData = useCallback(async () => {
    if (!user?.user_id) return;
    try {
      const [allOrdRes, trdRes, flowRes] = await Promise.allSettled([
        api.get("/orders"),
        api.get("/futures/trades"),
        api.get("/futures/capital-flow"),
      ]);
      const patch = {};
      if (allOrdRes.status === "fulfilled") {
        const list = (Array.isArray(allOrdRes.value.data) ? allOrdRes.value.data : []).filter(
          (o) => (o.market || "futures") === "futures"
        );
        setAllOrders(list);
        patch.allOrders = list;
      }
      if (trdRes.status === "fulfilled") {
        const list = Array.isArray(trdRes.value.data) ? trdRes.value.data : [];
        setClosedTrades(list);
        patch.closedTrades = list;
      }
      if (flowRes.status === "fulfilled") {
        const list = Array.isArray(flowRes.value.data) ? flowRes.value.data : [];
        setCapitalFlow(list);
        patch.capitalFlow = list;
      }
      if (Object.keys(patch).length > 0) writeFuturesCache(user.user_id, patch);
    } catch {
      /* ignore */
    }
  }, [user?.user_id]);

  const loadPositions = useCallback(
    async (includeHistory = false) => {
      if (!user?.user_id) {
        setPositions([]);
        setOpenOrders([]);
        setAllOrders([]);
        setClosedTrades([]);
        setCapitalFlow([]);
        return;
      }
      setLoadingPos(true);
      try {
        const [posRes, openRes] = await Promise.allSettled([
          api.get("/positions"),
          api.get("/orders/open"),
        ]);
        const patch = {};
        if (posRes.status === "fulfilled") {
          const list = Array.isArray(posRes.value.data) ? posRes.value.data : [];
          setPositions(list);
          patch.positions = list;
        }
        if (openRes.status === "fulfilled") {
          const list = (Array.isArray(openRes.value.data) ? openRes.value.data : []).filter(
            (o) => (o.market || "futures") === "futures"
          );
          setOpenOrders(list);
          patch.openOrders = list;
        }
        if (Object.keys(patch).length > 0) writeFuturesCache(user.user_id, patch);
        if (includeHistory) {
          loadHistoryData();
        }
      } catch {
        /* ignore */
      } finally {
        setLoadingPos(false);
      }
    },
    [user?.user_id, loadHistoryData]
  );

  useEffect(() => {
    loadPositions(false);
    const pollId = window.setInterval(() => loadPositions(false), 12000);
    return () => window.clearInterval(pollId);
  }, [loadPositions]);

  useEffect(() => {
    if (showOrdersHistoryModal || showTransferHistory) {
      loadHistoryData();
    }
  }, [showOrdersHistoryModal, showTransferHistory, loadHistoryData]);

  const resolvePositionSymbol = useCallback(
    (pos) => cleanSymbol(pos?.symbol || pos?.coin || pos?.asset || pos?.pair || "") || symbolUpper,
    [symbolUpper]
  );

  const getMarketPriceForSymbol = useCallback(
    (sym, fallbackPrice = 0) => {
      const clean = cleanSymbol(sym);
      const found = getCoinMarketData(clean);
      const p = Number(found?.live_price || found?.current_price || 0);
      if (Number.isFinite(p) && p > 0) return p;
      const fb = Number(fallbackPrice || 0);
      return Number.isFinite(fb) && fb > 0 ? fb : 0;
    },
    [getCoinMarketData]
  );

  // Real-time Cross Pool Calculation (syncs dynamically with live prices & wallet balance!)
  const liveCrossPool = useMemo(() => {
    let totalCrossMargin = 0;
    let totalCrossUpnl = 0;
    let totalCrossMaint = 0;

    (positions || []).forEach((p) => {
      const mode = String(p?.margin_mode || "cross").toLowerCase();
      if (mode !== "cross") return;
      const sym = resolvePositionSymbol(p);
      const isPosSar = String(p?.pair || "").toUpperCase().endsWith("/SAR");
      const entryRaw = Number(p.entry_price || 0);
      const entry = isPosSar ? entryRaw / rateSafe : entryRaw;
      const qty = Number(p.amount || 0);
      const lev = Math.max(1, Number(p.leverage || 1));
      const marginRaw = Number(p.margin || (entryRaw * qty) / lev || 0);
      const margin = isPosSar ? marginRaw / rateSafe : marginRaw;
      const mark = getMarketPriceForSymbol(sym, entry) || entry;
      const isLong = ["buy", "long"].includes((p.side || "").toLowerCase());
      const upnl = isLong ? (mark - entry) * qty : (entry - mark) * qty;
      const mmr = getMmrForLev(lev);
      totalCrossMargin += margin;
      totalCrossUpnl += upnl;
      totalCrossMaint += mark * qty * mmr;
    });

    const crossEquity = availableUsdt + totalCrossMargin + totalCrossUpnl;
    return { totalCrossMargin, totalCrossUpnl, totalCrossMaint, crossEquity };
  }, [positions, availableUsdt, resolvePositionSymbol, getMarketPriceForSymbol, rateSafe]);

  const calcPositionPnl = useCallback(
    (pos) => {
      const posSym = resolvePositionSymbol(pos);
      const isPosSar = String(pos?.pair || "").toUpperCase().endsWith("/SAR");
      const entryRaw = Number(pos.entry_price ?? pos.price ?? 0);
      const entry = isPosSar ? entryRaw / rateSafe : entryRaw;
      const qty = Number(pos.amount ?? pos.quantity ?? pos.size ?? 0);
      const lev = Math.max(1, Number(pos.leverage || 1));
      const marginRaw = Number(pos.margin || (entryRaw * qty) / lev || 0);
      const margin = isPosSar ? marginRaw / rateSafe : marginRaw;
      const mktPrice = getMarketPriceForSymbol(posSym, entry) || entry;
      const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
      const posMarginMode = String(pos.margin_mode || "cross").toLowerCase() === "isolated" ? "isolated" : "cross";
      const mmr = getMmrForLev(lev);

      const rawPnl = isLong ? (mktPrice - entry) * qty : (entry - mktPrice) * qty;
      const maint = mktPrice * qty * mmr;

      let liqPrice = 0;
      let marginRatio = 0;
      let effPnl = rawPnl;

      if (posMarginMode === "isolated") {
        const equity = margin + rawPnl;
        marginRatio = equity > 1e-9 ? (maint / equity) * 100 : 100;
        effPnl = Math.max(-margin, rawPnl);
        const denom = isLong ? qty * (1 - mmr) : qty * (1 + mmr);
        if (denom > 0) {
          liqPrice = isLong
            ? Math.max(0, (entry * qty - margin) / denom)
            : Math.max(0, (entry * qty + margin) / denom);
        }
      } else {
        const otherMargin = Math.max(0, liveCrossPool.totalCrossMargin - margin);
        const otherUpnl = liveCrossPool.totalCrossUpnl - rawPnl;
        const otherMaint = Math.max(0, liveCrossPool.totalCrossMaint - maint);
        const collateral = Math.max(0, availableUsdt) + margin + otherMargin + otherUpnl - otherMaint;
        const denom = isLong ? qty * (1 - mmr) : qty * (1 + mmr);
        if (denom > 0) {
          liqPrice = isLong
            ? Math.max(0, (entry * qty - collateral) / denom)
            : Math.max(0, (entry * qty + collateral) / denom);
        }
        marginRatio = liveCrossPool.crossEquity > 1e-9 ? (liveCrossPool.totalCrossMaint / liveCrossPool.crossEquity) * 100 : 100;
      }

      const roePct = margin > 0 ? (effPnl / margin) * 100 : 0;

      return {
        posSym,
        pnl: Number.isFinite(effPnl) ? effPnl : 0,
        roePct: Number.isFinite(roePct) ? roePct : 0,
        mktPrice,
        isLong,
        margin,
        qty,
        lev,
        entry,
        liqPrice,
        marginRatio: Math.min(100, Math.max(0.01, Number.isFinite(marginRatio) ? marginRatio : 0.01)),
        posMarginMode,
      };
    },
    [resolvePositionSymbol, getMarketPriceForSymbol, liveCrossPool, availableUsdt, rateSafe]
  );

  // Order form live estimates
  const parsedInputPrice = parseFloat(priceInput);
  const execPriceUsdt =
    (orderType === "limit" || orderType === "post_only" || orderType === "trigger") &&
    Number.isFinite(parsedInputPrice) &&
    parsedInputPrice > 0
      ? isSar
        ? parsedInputPrice / sarRate
        : parsedInputPrice
      : livePrice;

  const rawAmtInput = parseFloat(amount) || 0;
  const qtyNum =
    amountUnit === "QUOTE"
      ? execPriceUsdt > 0
        ? (isSar ? rawAmtInput / sarRate : rawAmtInput) / execPriceUsdt
        : 0
      : rawAmtInput;

  const maxSideQty =
    execPriceUsdt > 0 && availableUsdt > 0 ? (availableUsdt * leverageNum) / execPriceUsdt : 0;
  const marginRequiredUsdt =
    execPriceUsdt > 0 && qtyNum > 0 ? (execPriceUsdt * qtyNum) / leverageNum : 0;

  // Live Order Book (7 asks + 7 bids, synced with organic pump/dump buyer-seller pressure)
  const { asks, bids, buyRatioPct, sellRatioPct } = useMemo(() => {
    const stepUnit = Math.max(0.00001, parseFloat(orderBookStep) || livePrice * 0.00003);
    const ov = (marketOverrides?.[symbolUpper]?.active ? marketOverrides[symbolUpper] : null) || (getOverrideInfo ? getOverrideInfo(symbolUpper) : null);
    const isCtrl = Boolean(ov && ov.active);
    const pMult = isCtrl ? Number(ov.mult || 1) : 1;
    const buyP = isCtrl ? Number(ov.buy_pressure ?? 0.5) : 0.5;
    const qScale = isCtrl ? Math.max(0.1, Number(ov.liquidity_mult || 1)) : 1;
    const bidW = isCtrl ? Math.max(0.45, Math.min(2.1, buyP * 2.0)) : 1;
    const askW = isCtrl ? Math.max(0.45, Math.min(2.1, (1 - buyP) * 2.0)) : 1;
    const backendScaled = Boolean(liveDepth.alreadyScaled);
    const rowPMult = backendScaled ? 1 : pMult;
    const rowAskScale = backendScaled ? 1 : qScale * askW;
    const rowBidScale = backendScaled ? 1 : qScale * bidW;

    const rawAsks = Array.from({ length: 7 }, (_, idx) => {
      const wsRow = liveDepth.asks[6 - idx];
      const p = wsRow ? parseFloat(wsRow[0]) * rowPMult : livePrice + (7 - idx) * stepUnit;
      const amt = wsRow ? parseFloat(wsRow[1]) * rowAskScale : (0.08 + ((idx * 37) % 13) * 0.07) * qScale * askW;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const rawBids = Array.from({ length: 7 }, (_, idx) => {
      const wsRow = liveDepth.bids[idx];
      const p = wsRow ? parseFloat(wsRow[0]) * rowPMult : Math.max(0.00001, livePrice - (idx + 1) * stepUnit);
      const amt = wsRow ? parseFloat(wsRow[1]) * rowBidScale : (0.09 + ((idx * 29) % 11) * 0.08) * qScale * bidW;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const sumBids = rawBids.reduce((s, r) => s + r.amount, 0);
    const sumAsks = rawAsks.reduce((s, r) => s + r.amount, 0);
    const tot = sumBids + sumAsks;
    const buyPct = isCtrl
      ? Math.min(86, Math.max(14, Math.round(buyP * 100)))
      : tot > 0
      ? Math.min(88, Math.max(12, (sumBids / tot) * 100))
      : 51;
    const sellPct = 100 - buyPct;

    const maxAskAmt = Math.max(0.0001, ...rawAsks.map((r) => r.amount));
    const maxBidAmt = Math.max(0.0001, ...rawBids.map((r) => r.amount));

    const asksArr = rawAsks.map((r, idx) => ({
      ...r,
      depthPct: Math.min(96, Math.max(12, Math.round(18 + (r.amount / maxAskAmt) * 62 + Math.sin(waveTick * 0.4 + idx) * 6))),
    }));
    const bidsArr = rawBids.map((r, idx) => ({
      ...r,
      depthPct: Math.min(96, Math.max(12, Math.round(18 + (r.amount / maxBidAmt) * 62 + Math.cos(waveTick * 0.4 + idx) * 6))),
    }));

    return { asks: asksArr, bids: bidsArr, buyRatioPct: buyPct, sellRatioPct: sellPct };
  }, [livePrice, liveDepth, convertVal, waveTick, orderBookStep, symbolUpper, marketOverrides, getOverrideInfo]);

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (actionMode === "close") {
      const symPos = positions.find((p) => resolvePositionSymbol(p) === symbolUpper);
      if (symPos) {
        const qClose = (Number(symPos.amount || 0) * pct) / 100;
        setAmount(
          amountUnit === "QUOTE"
            ? (qClose * execPriceUsdt * (isSar ? sarRate : 1)).toFixed(2)
            : qClose.toFixed(4)
        );
      }
      return;
    }
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error(isEn ? `Available futures ${quoteLabel} balance is 0.00` : `رصيد العقود ${quoteLabel} المتاح 0.00`);
      return;
    }
    if (execPriceUsdt > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * leverageNum) / execPriceUsdt;
      setAmount(
        amountUnit === "QUOTE"
          ? convertVal(usdtAlloc * leverageNum).toFixed(2)
          : coinQty.toFixed(4)
      );
    }
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const step = amountUnit === "QUOTE" ? 10 : livePrice >= 1000 ? 0.001 : livePrice >= 10 ? 0.1 : 1;
    const next = Math.max(0, cur + dir * step);
    setAmount(next > 0 ? String(Number(next.toFixed(4))) : "");
    setSliderPct(0);
  };

  // Actions
  const handleConfirmMarginMode = async () => {
    const nextMode = pendingMarginMode === "Isolated" ? "isolated" : "cross";
    setSavingMarginMode(true);
    try {
      setMarginType(pendingMarginMode);
      if (user) {
        await api.patch("/positions/switch-margin-mode", {
          margin_mode: nextMode,
          symbol: applyMarginAll ? undefined : symbolUpper,
          apply_all: applyMarginAll,
        });
        await loadPositions();
      }
      toast.success(
        applyMarginAll
          ? `تم تحويل وضع الهامش إلى ${nextMode === "cross" ? "متبادل" : "معزول"} لجميع العقود`
          : `تم اختيار وضع الهامش: ${nextMode === "cross" ? "متبادل" : "معزول"}`
      );
      setShowMarginModal(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setSavingMarginMode(false);
    }
  };

  const handleConfirmLeverage = async () => {
    const nextLev = Math.max(1, Math.min(200, Math.round(Number(pendingLeverage) || 20)));
    setSavingLev(true);
    try {
      setLeverageNum(nextLev);
      if (user && positions.length > 0) {
        const res = await api.patch("/positions/adjust-leverage", {
          leverage: nextLev,
          symbol: applyLevAll ? undefined : symbolUpper,
          apply_all: applyLevAll,
        });
        if (res?.data?.updated_count > 0 && typeof refresh === "function") {
          await refresh();
        }
        await loadPositions();
      }
      toast.success(`تم ضبط الرافعة المالية إلى ${nextLev}X`);
      setShowLeverageModal(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message));
    } finally {
      setSavingLev(false);
    }
  };

  const handleExecute = async (sideDir) => {
    if (!user) {
      navigate("/login");
      return;
    }

    // If user is in `إغلاق` (Close) tab, close matching open position
    if (actionMode === "close") {
      const targetPos = positions.find(
        (p) =>
          resolvePositionSymbol(p) === symbolUpper &&
          (sideDir === "long"
            ? ["buy", "long"].includes((p.side || "").toLowerCase())
            : ["sell", "short"].includes((p.side || "").toLowerCase()))
      );
      if (!targetPos) {
        toast.error(
          sideDir === "long"
            ? `لا توجد صفقة شراء (طويل) مفتوحة لـ ${pairLabel}`
            : `لا توجد صفقة بيع (قصير) مفتوحة لـ ${pairLabel}`
        );
        return;
      }
      const closePct = sliderPct > 0 ? sliderPct : qtyNum > 0 ? Math.min(100, (qtyNum / Number(targetPos.amount || 1)) * 100) : 100;
      await handleClosePosition(targetPos, closePct);
      setAmount("");
      setSliderPct(0);
      return;
    }

    if (qtyNum <= 0) {
      toast.error(isEn ? "Please enter an amount first" : "يرجى إدخال المبلغ أولاً");
      return;
    }

    const activeCoinPrice = getMarketPriceForSymbol(symbolUpper, livePrice);
    const targetPriceUsdt =
      orderType === "limit" || orderType === "post_only"
        ? execPriceUsdt
        : orderType === "trigger"
        ? parseFloat(triggerPriceInput) > 0
          ? isSar
            ? parseFloat(triggerPriceInput) / sarRate
            : parseFloat(triggerPriceInput)
          : activeCoinPrice
        : activeCoinPrice;

    if (!targetPriceUsdt || targetPriceUsdt <= 0) {
      toast.error(`سعر ${pairLabel} غير متاح حالياً`);
      return;
    }

    const tpParsed = tpSlEnabled && parseFloat(inlineTp) > 0 ? (isSar ? parseFloat(inlineTp) / sarRate : parseFloat(inlineTp)) : null;
    const slParsed = tpSlEnabled && parseFloat(inlineSl) > 0 ? (isSar ? parseFloat(inlineSl) / sarRate : parseFloat(inlineSl)) : null;
    const trigParsed =
      (orderType === "trigger" || orderType === "trailing_stop") && parseFloat(triggerPriceInput) > 0
        ? isSar
          ? parseFloat(triggerPriceInput) / sarRate
          : parseFloat(triggerPriceInput)
        : null;

    const orderQuote = useSarFuturesWallet ? "SAR" : "USDT";
    const priceScale = useSarFuturesWallet ? rateSafe : 1;

    setSubmittingSide(sideDir);
    try {
      const { data } = await api.post("/orders", {
        pair: `${symbolUpper}/${orderQuote}`,
        symbol: symbolUpper,
        market: "futures",
        side: sideDir,
        order_type: orderType,
        price: targetPriceUsdt * priceScale,
        entry_price: targetPriceUsdt * priceScale,
        amount: qtyNum,
        leverage: leverageNum,
        margin_mode: marginType === "Cross" ? "cross" : "isolated",
        take_profit: tpParsed ? tpParsed * priceScale : null,
        stop_loss: slParsed ? slParsed * priceScale : null,
        trigger_price: trigParsed ? trigParsed * priceScale : null,
        callback_rate: orderType === "trailing_stop" ? parseFloat(callbackRateInput) || 1.0 : null,
      });
      applyInstantBalances(data);
      if (data?.status === "open") {
        if (data?.order) {
          setOpenOrders((prev) => {
            const next = [data.order, ...prev.filter((o) => o.id !== data.order.id)];
            writeFuturesCache(user?.user_id, { openOrders: next });
            return next;
          });
        }
        setActiveTab("open");
        toast.success(`تم وضع طلب ${sideDir === "long" ? "طويل" : "قصير"} معلق لـ ${pairLabel}`);
      } else {
        if (data?.position) {
          setPositions((prev) => {
            const next = [data.position, ...prev.filter((p) => p.id !== data.position.id)];
            writeFuturesCache(user?.user_id, { positions: next });
            return next;
          });
        }
        setActiveTab("positions");
        toast.success(`تم فتح صفقة ${sideDir === "long" ? "طويل" : "قصير"} لـ ${pairLabel} (${leverageNum}X)`);
      }
      setAmount("");
      setSliderPct(0);
      // Background silent sync (non-blocking)
      if (typeof refresh === "function") refresh();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || err?.message || "تعذر تنفيذ الطلب"));
    } finally {
      setSubmittingSide(null);
    }
  };

  const handleClosePosition = async (pos, closePct = 100, overridePrice = null) => {
    if (!pos?.id) return;
    setClosingId(pos.id);
    try {
      const posSym = resolvePositionSymbol(pos);
      const isPosSar = String(pos?.pair || "").toUpperCase().endsWith("/SAR");
      const baseUsd = overridePrice || getMarketPriceForSymbol(posSym, isPosSar ? Number(pos.entry_price || 0) / rateSafe : pos.entry_price);
      const posMktPrice = isPosSar ? baseUsd * rateSafe : baseUsd;
      const { data } = await api.post(`/positions/${pos.id}/close`, {
        close_price: posMktPrice > 0 ? posMktPrice : undefined,
        close_pct: Number(closePct) || 100,
      });
      applyInstantBalances(data);
      setPositions((prev) => {
        const next =
          data?.status === "partially_closed"
            ? prev.map((p) =>
                p.id === pos.id
                  ? {
                      ...p,
                      amount: Number(data.remaining_amount ?? p.amount),
                      margin: Number(data.remaining_margin ?? p.margin),
                    }
                  : p
              )
            : prev.filter((p) => p.id !== pos.id);
        writeFuturesCache(user?.user_id, { positions: next });
        return next;
      });
      const rawPnlNum = Number(data?.pnl || 0);
      const pnlVal = isPosSar ? (isSar ? rawPnlNum : rawPnlNum / rateSafe) : convertVal(rawPnlNum);
      const sign = pnlVal >= 0 ? "+" : "";
      toast.success(
        `تم إغلاق ${data?.close_pct ?? closePct}% (PNL: ${sign}${pnlVal.toFixed(2)} ${quoteLabel})`
      );
      setCloseModalPos(null);
      if (typeof refresh === "function") refresh();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إغلاق الصفقة"));
    } finally {
      setClosingId(null);
    }
  };

  const handleCloseAllPositions = async () => {
    if (!positions.length) return;
    setClosingAll(true);
    try {
      const { data } = await api.post("/positions/close-all", {
        symbol: hideOtherPairs ? symbolUpper : undefined,
      });
      applyInstantBalances(data);
      setPositions((prev) => {
        const next = hideOtherPairs ? prev.filter((p) => resolvePositionSymbol(p) !== symbolUpper) : [];
        writeFuturesCache(user?.user_id, { positions: next });
        return next;
      });
      toast.success(`تم إغلاق ${data?.closed_count ?? 0} صفقة بنجاح`);
      if (typeof refresh === "function") refresh();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إغلاق جميع الصفقات"));
    } finally {
      setClosingAll(false);
    }
  };

  const handleReversePosition = async (pos) => {
    if (!pos?.id) return;
    const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
    const nextSide = isLong ? "short" : "long";
    const posSym = resolvePositionSymbol(pos);
    const isPosSar = String(pos?.pair || "").toUpperCase().endsWith("/SAR");
    const posQuote = isPosSar ? "SAR" : "USDT";
    const baseUsd = getMarketPriceForSymbol(posSym, isPosSar ? Number(pos.entry_price || 0) / rateSafe : pos.entry_price);
    const posMktPrice = isPosSar ? baseUsd * rateSafe : baseUsd;
    const posLev = Math.max(1, Number(pos.leverage || leverageNum || 20));
    const posMargin = Number(pos.margin || 10);
    const nextQty = posMktPrice > 0 ? (posMargin * posLev) / posMktPrice : Number(pos.amount || 0.01);

    setClosingId(pos.id);
    try {
      await api.post(`/positions/${pos.id}/close`, {
        close_price: posMktPrice > 0 ? posMktPrice : undefined,
        close_pct: 100,
      });
      const { data: revData } = await api.post("/orders", {
        pair: `${posSym}/${posQuote}`,
        symbol: posSym,
        market: "futures",
        side: nextSide,
        order_type: "market",
        price: posMktPrice,
        entry_price: posMktPrice,
        amount: nextQty,
        leverage: posLev,
        margin_mode: String(pos.margin_mode || "cross").toLowerCase(),
      });
      applyInstantBalances(revData);
      setPositions((prev) => {
        const filtered = prev.filter((p) => p.id !== pos.id);
        const next = revData?.position ? [revData.position, ...filtered] : filtered;
        writeFuturesCache(user?.user_id, { positions: next });
        return next;
      });
      toast.success(`تم عكس صفقة ${posSym}${quoteLabel} إلى ${nextSide === "long" ? "طويل" : "قصير"}`);
      if (typeof refresh === "function") refresh();
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر عكس الصفقة"));
    } finally {
      setClosingId(null);
    }
  };

  const openTpSlModal = (pos) => {
    setTpSlModalPos(pos);
    setEditSlInput(pos?.stop_loss ? String(convertVal(Number(pos.stop_loss))) : "");
    setEditTpInput(pos?.take_profit ? String(convertVal(Number(pos.take_profit))) : "");
    setAutoLockEnabled(Boolean(pos?.profit_lock_enabled));
    const existingTargets = Array.isArray(pos?.tp_targets) ? pos.tp_targets : [];
    const tiers = existingTargets.map((t) => Number(t?.pct)).filter((p) => PROFIT_LOCK_TIERS.includes(p));
    setAutoLockTiers(tiers.length > 0 ? tiers : PROFIT_LOCK_TIERS);
    setLockPctInput(25);
  };

  const handleSaveTpSlAndLock = async () => {
    if (!tpSlModalPos?.id) return;
    setSavingTpSl(true);
    try {
      const slParsed = parseFloat(editSlInput);
      const tpParsed = parseFloat(editTpInput);
      await api.patch(`/positions/${tpSlModalPos.id}/tpsl`, {
        stop_loss: Number.isFinite(slParsed) && slParsed > 0 ? (isSar ? slParsed / sarRate : slParsed) : null,
        take_profit: Number.isFinite(tpParsed) && tpParsed > 0 ? (isSar ? tpParsed / sarRate : tpParsed) : null,
      });
      await api.patch(`/positions/${tpSlModalPos.id}/profit-lock`, {
        enabled: autoLockEnabled,
        steps_pct: autoLockTiers,
        step_gap_pct: 2.0,
      });
      await loadPositions();
      toast.success("تم حفظ إعدادات TP/SL وحجز الأرباح");
      setTpSlModalPos(null);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر الحفظ"));
    } finally {
      setSavingTpSl(false);
    }
  };

  const handleManualLockNow = async (pct) => {
    if (!tpSlModalPos?.id) return;
    setSavingTpSl(true);
    try {
      const posSym = resolvePositionSymbol(tpSlModalPos);
      const markPrice = getMarketPriceForSymbol(posSym, tpSlModalPos.entry_price);
      await api.post(`/positions/${tpSlModalPos.id}/lock-profit`, {
        pct: Number(pct) || 25,
        close_price: markPrice > 0 ? markPrice : undefined,
      });
      if (typeof refresh === "function") await refresh();
      await loadPositions();
      toast.success(`تم حجز ${pct}% من الأرباح الآن`);
      setTpSlModalPos(null);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر حجز الأرباح"));
    } finally {
      setSavingTpSl(false);
    }
  };

  const handleSubmitAdjustMargin = async () => {
    if (!adjustMarginPos?.id) return;
    const raw = parseFloat(adjustMarginAmount);
    if (!Number.isFinite(raw) || raw <= 0) {
      toast.error("أدخل مبلغ هامش صحيحاً");
      return;
    }
    const usdtAmt = isSar ? raw / sarRate : raw;
    setAdjustingMargin(true);
    try {
      await api.post(`/positions/${adjustMarginPos.id}/adjust-margin`, {
        amount: usdtAmt,
        action: adjustMarginAction,
      });
      if (typeof refresh === "function") await refresh();
      await loadPositions();
      toast.success(
        adjustMarginAction === "add"
          ? `تمت إضافة ${raw} ${quoteLabel} إلى هامش الصفقة`
          : `تم تقليل ${raw} ${quoteLabel} من هامش الصفقة`
      );
      setAdjustMarginPos(null);
      setAdjustMarginAmount("");
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر تعديل الهامش"));
    } finally {
      setAdjustingMargin(false);
    }
  };

  const handleCancelOpenOrder = async (orderId) => {
    try {
      await api.delete(`/orders/${orderId}`);
      if (typeof refresh === "function") await refresh();
      await loadPositions();
      toast.success("تم إلغاء الطلب واسترجاع الهامش");
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إلغاء الطلب"));
    }
  };

  const getAccountCoinBalance = useCallback(
    (accountId, coinSym = transferCoin) => {
      const sym = String(coinSym || "USDT").toUpperCase();
      if (accountId === "spot") return Number(spotBalances?.[sym] ?? 0);
      if (accountId === "futures") return Number(futuresBalances?.[sym] ?? 0);
      if (accountId === "fiat") return Number(fiatBalances?.[sym] ?? 0);
      if (accountId === "prediction") return Number(predictionBalances?.[sym] ?? 0);
      return 0;
    },
    [spotBalances, futuresBalances, fiatBalances, predictionBalances, transferCoin]
  );

  const transferCoinOptions = useMemo(() => {
    const seen = new Map();
    const pushCoin = (sym, name, image = "") => {
      const clean = cleanSymbol(sym);
      if (!clean) return;
      if (!seen.has(clean)) seen.set(clean, { symbol: clean, name: name || clean, image });
    };
    pushCoin("USDT", "Tether");
    pushCoin("SAR", "Saudi Riyal");
    Object.keys(spotBalances || {}).forEach((k) => pushCoin(k, k));
    Object.keys(futuresBalances || {}).forEach((k) => pushCoin(k, k));
    Object.keys(fiatBalances || {}).forEach((k) => pushCoin(k, k));
    Object.keys(predictionBalances || {}).forEach((k) => pushCoin(k, k));
    (liveMarkets || []).slice(0, 60).forEach((m) => pushCoin(m.symbol, m.name, m.image));

    const q = transferCoinQuery.trim().toLowerCase();
    const all = Array.from(seen.values());
    return q
      ? all.filter((c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      : all;
  }, [spotBalances, futuresBalances, fiatBalances, predictionBalances, liveMarkets, transferCoinQuery]);

  const transferHistoryItems = useMemo(
    () =>
      (capitalFlow || []).filter((cf) =>
        ["transfer_in", "transfer_out", "transfer_internal"].includes(String(cf.flow_type || ""))
      ),
    [capitalFlow]
  );

  const sourceTransferAvail = getAccountCoinBalance(transferFrom, transferCoin);
  const parsedTransferAmt = parseFloat(transferAmount) || 0;
  const canSubmitTransfer =
    !transferring &&
    transferFrom !== transferTo &&
    parsedTransferAmt > 0 &&
    parsedTransferAmt <= sourceTransferAvail + 1e-9;

  useEffect(() => {
    if (!showTransferModal) return undefined;
    const id = window.setInterval(
      () => setPromoSlideIdx((i) => (i + 1) % TRANSFER_PROMO_SLIDES.length),
      5500
    );
    return () => window.clearInterval(id);
  }, [showTransferModal]);

  const openTransferPage = useCallback(() => {
    if (!user) {
      navigate("/login");
      return;
    }
    setTransferFrom("spot");
    setTransferTo("futures");
    setTransferCoin(
      isSar && Number(spotBalances?.SAR ?? 0) > 0 && Number(spotBalances?.USDT ?? 0) <= 0
        ? "SAR"
        : "USDT"
    );
    setTransferAmount("");
    setTransferPickerMode(null);
    setShowTransferHistory(false);
    setShowTransferModal(true);
  }, [user, navigate, isSar, spotBalances]);

  const handleConfirmTransfer = async () => {
    const amt = parseFloat(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }
    if (transferFrom === transferTo) {
      toast.error("اختر حسابين مختلفين للنقل");
      return;
    }
    if (amt > sourceTransferAvail + 1e-9) {
      toast.error(`الرصيد المتاح لـ ${transferCoin} غير كافٍ`);
      return;
    }
    setTransferring(true);
    try {
      const { data: xferData } = await submitWalletTransfer({
        from_account: transferFrom,
        to_account: transferTo,
        currency: transferCoin,
        amount: amt,
      });
      applyInstantBalances(xferData);
      const toLabel = TRANSFER_ACCOUNTS.find((a) => a.id === transferTo)?.label || transferTo;
      if (typeof refresh === "function") refresh();
      toast.success(`تم نقل ${fmtTrim(amt, 6)} ${transferCoin} إلى ${toLabel}`);
      setTransferAmount("");
      setTransferPickerMode(null);
      setShowTransferModal(false);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إتمام النقل"));
    } finally {
      setTransferring(false);
    }
  };

  // Filtered lists for main & history modal
  const visiblePositions = useMemo(
    () => (hideOtherPairs ? positions.filter((p) => resolvePositionSymbol(p) === symbolUpper) : positions),
    [positions, hideOtherPairs, resolvePositionSymbol, symbolUpper]
  );

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = q
      ? liveMarkets.filter(
          (m) => (m.symbol || "").toLowerCase().includes(q) || (m.name || "").toLowerCase().includes(q)
        )
      : liveMarkets;
    return pool.slice(0, 120);
  }, [liveMarkets, searchQuery]);

  const historyCutoffMs = useMemo(() => {
    if (historyPeriodFilter === "7d") return Date.now() - 7 * 24 * 3600 * 1000;
    if (historyPeriodFilter === "30d") return Date.now() - 30 * 24 * 3600 * 1000;
    return 0;
  }, [historyPeriodFilter]);

  const filteredOpenOrders = useMemo(
    () =>
      openOrders.filter((o) => {
        const pairNorm = `${cleanSymbol(o.pair || o.symbol)}USDT`;
        if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
        if (historyTypeFilter !== "ALL" && String(o.order_type || "").toLowerCase() !== historyTypeFilter) return false;
        return true;
      }),
    [openOrders, historyPairFilter, historyTypeFilter]
  );

  const filteredAllOrders = useMemo(
    () =>
      allOrders.filter((o) => {
        const pairNorm = `${cleanSymbol(o.pair || o.symbol)}USDT`;
        if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
        if (historyTypeFilter !== "ALL" && String(o.order_type || "").toLowerCase() !== historyTypeFilter) return false;
        if (historyCutoffMs > 0) {
          const ts = new Date(o.created_at || 0).getTime();
          if (ts > 0 && ts < historyCutoffMs) return false;
        }
        return true;
      }),
    [allOrders, historyPairFilter, historyTypeFilter, historyCutoffMs]
  );

  const filteredClosedTrades = useMemo(() => {
    const list = closedTrades.filter((t) => {
      const pairNorm = `${cleanSymbol(t.pair || t.symbol)}USDT`;
      if (historyPairFilter !== "ALL" && pairNorm !== historyPairFilter) return false;
      if (historyDirFilter !== "ALL" && String(t.side || "").toLowerCase() !== historyDirFilter) return false;
      if (historyCutoffMs > 0) {
        const ts = new Date(t.created_at || 0).getTime();
        if (ts > 0 && ts < historyCutoffMs) return false;
      }
      return true;
    });
    if (historySort === "pnl") {
      return [...list].sort((a, b) => Number(b.pnl || 0) - Number(a.pnl || 0));
    }
    return list;
  }, [closedTrades, historyPairFilter, historyDirFilter, historyCutoffMs, historySort]);

  const activeOrderTypeMeta =
    ORDER_TYPES_CATALOG.find((item) => item.id === orderType) || ORDER_TYPES_CATALOG[1];

  // Live preview of adjusted margin liquidation price
  const previewAdjustedLiq = useMemo(() => {
    if (!adjustMarginPos) return 0;
    const raw = parseFloat(adjustMarginAmount) || 0;
    const delta = adjustMarginAction === "add" ? raw : -raw;
    const usdtDelta = isSar ? delta / sarRate : delta;
    const curM = Number(adjustMarginPos.margin || 0);
    const nextM = Math.max(0.01, curM + usdtDelta);
    const e = Number(adjustMarginPos.entry_price || 0);
    const q = Number(adjustMarginPos.amount || 0);
    const l = Math.max(1, Number(adjustMarginPos.leverage || 1));
    const mmr = getMmrForLev(l);
    const isL = ["buy", "long"].includes((adjustMarginPos.side || "").toLowerCase());
    const denom = isL ? q * (1 - mmr) : q * (1 + mmr);
    if (denom <= 0) return 0;
    return isL ? Math.max(0, (e * q - nextM) / denom) : Math.max(0, (e * q + nextM) / denom);
  }, [adjustMarginPos, adjustMarginAmount, adjustMarginAction, isSar, sarRate]);

  // Calculator outputs
  const calcOutputs = useMemo(() => {
    const e = parseFloat(calcEntry) || livePrice || 0;
    const x = parseFloat(calcExit) || livePrice || 0;
    const q = parseFloat(calcQty) || 0;
    const l = Math.max(1, Math.min(200, parseFloat(calcLev) || 20));
    const mmr = getMmrForLev(l);
    const margin = e > 0 && q > 0 ? (e * q) / l : 0;
    const pnl = e > 0 && x > 0 && q > 0 ? (calcSide === "long" ? (x - e) * q : (e - x) * q) : 0;
    const roe = margin > 0 ? (pnl / margin) * 100 : 0;
    const denom = calcSide === "long" ? q * (1 - mmr) : q * (1 + mmr);
    const liq = denom > 0 ? (calcSide === "long" ? Math.max(0, (e * q - margin) / denom) : (e * q + margin) / denom) : 0;
    return { margin, pnl, roe, liq };
  }, [calcEntry, calcExit, calcQty, calcLev, calcSide, livePrice]);

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-16 select-none"
    >
      {/* 1 & 2. STICKY SAFE-AREA TOP CATEGORY & PAIR HEADER (EXACT MEXC + IPHONE PROTECTED) */}
      <div
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md border-b border-[var(--ax-border)]/40"
      >
        <div className="max-w-[560px] mx-auto px-3 pb-2 space-y-2">
          {/* 1. EXACT MEXC TOP CATEGORY BAR (1000148097.jpg) */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar whitespace-nowrap text-[14px] font-bold">
              {TOP_CATEGORIES.map((cat) => {
                const active = topCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setTopCategory(cat.id);
                      if (cat.preset && cat.id !== "futures") {
                        setSelectedSymbol(cat.preset);
                      }
                    }}
                    className={
                      active
                        ? "text-[var(--ax-text)] font-extrabold text-[15px]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[10px] font-extrabold mono text-[var(--ax-amber)]">
              $1M
            </span>
          </div>

          {/* 2. PAIR HEADER ROW (1000148097.jpg) */}
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <button
                type="button"
                onClick={() => setShowCoinModal(true)}
                className="flex items-center gap-1.5 font-heading font-extrabold text-[18px] sm:text-[19px] leading-none text-[var(--ax-text)]"
              >
                <span dir="ltr" className="mono">{pairLabel}</span>
                <ChevronDown size={16} className="text-[var(--ax-text2)] shrink-0" />
                <span
                  dir="ltr"
                  className={`text-xs font-extrabold mono tabular-nums ${chg >= 0 ? "text-[#16C784]" : "text-[#EA3943]"}`}
                >
                  {chg >= 0 ? "+" : ""}
                  {chg.toFixed(2)}%
                </span>
              </button>
              <button
                type="button"
                onClick={() => toast.info("خصم رسوم العقود الآجلة 50% مفعّل لحسابك")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#3B82F6]/15 text-[#60A5FA] text-[10.5px] font-bold"
              >
                <span>خصم رسوم 50%</span>
                <ChevronLeft size={11} />
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setCalcEntry(livePrice > 0 ? String(convertVal(livePrice).toFixed(markDec)) : "");
                  setCalcExit(livePrice > 0 ? String((convertVal(livePrice) * 1.02).toFixed(markDec)) : "");
                  setCalcLev(String(leverageNum));
                  setShowCalcModal(true);
                }}
                className="p-2 rounded-lg text-[var(--ax-text2)] hover:text-[var(--ax-amber)] hover:bg-[var(--ax-s1)]"
                title="حاسبة العقود الآجلة"
              >
                <Calculator size={18} />
              </button>
              <button
                type="button"
                onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
                className="p-2 rounded-lg text-[var(--ax-text2)] hover:text-[var(--ax-amber)] hover:bg-[var(--ax-s1)]"
                title="الشارت المباشر"
              >
                <CandlestickChart size={18} />
              </button>
              <button
                type="button"
                onClick={() => setShowMoreMenu(true)}
                className="p-2 rounded-lg text-[var(--ax-text2)] hover:text-[var(--ax-amber)] hover:bg-[var(--ax-s1)]"
                aria-label="المزيد"
              >
                <MoreHorizontal size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[560px] mx-auto px-3 pt-2.5 space-y-2.5">
        {/* 3. MAIN 2-COLUMN MEXC GRID (RTL: RIGHT = Order Form, LEFT = Order Book) */}
        <div className="grid grid-cols-12 gap-2.5 items-start">
          {/* RIGHT COLUMN: ORDER FORM (col-span-7) */}
          <div className="col-span-7 min-w-0 space-y-2">
            {/* Margin Mode & Leverage Pills */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPendingMarginMode(marginType);
                  setApplyMarginAll(false);
                  setShowMarginModal(true);
                }}
                data-testid="futures-margin-mode-btn"
                className="h-8 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 text-xs font-extrabold flex items-center justify-between hover:border-[var(--ax-amber)]/50 transition"
              >
                <span>{marginType === "Cross" ? "متبادل" : "معزول"}</span>
                <ChevronDown size={13} className="text-[var(--ax-text3)]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPendingLeverage(leverageNum);
                  setApplyLevAll(false);
                  setShowLeverageModal(true);
                }}
                data-testid="futures-leverage-btn"
                className="h-8 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 text-xs font-extrabold mono flex items-center justify-between hover:border-[var(--ax-amber)]/50 transition"
              >
                <span dir="ltr">{leverageNum}X</span>
                <ChevronDown size={13} className="text-[var(--ax-text3)]" />
              </button>
            </div>

            {/* فتح / إغلاق Segmented Pill Toggle */}
            <div className="grid grid-cols-2 bg-[var(--ax-s1)] p-0.5 rounded-full border border-[var(--ax-border)]">
              <button
                type="button"
                onClick={() => setActionMode("open")}
                className={`py-1.5 rounded-full text-xs font-extrabold transition ${
                  actionMode === "open"
                    ? "bg-[#16C784] text-[#04120C] shadow-sm"
                    : "text-[var(--ax-text2)]"
                }`}
              >
                فتح
              </button>
              <button
                type="button"
                onClick={() => setActionMode("close")}
                className={`py-1.5 rounded-full text-xs font-extrabold transition ${
                  actionMode === "close"
                    ? "bg-[#EA3943] text-white shadow-sm"
                    : "text-[var(--ax-text2)]"
                }`}
              >
                إغلاق
              </button>
            </div>

            {/* Available Balance + Circular White Plus Icon */}
            <div className="flex items-center justify-between text-[11px] pt-0.5">
              <span className="text-[var(--ax-text3)] inline-flex items-center gap-1 min-w-0">
                <span className="shrink-0">متاح</span>
                <span dir="ltr" className="mono tabular-nums font-extrabold text-[var(--ax-text)] truncate">
                  {availableDisplay > 0 ? availableDisplay.toFixed(2) : "0"} {quoteLabel}
                </span>
              </span>
              <button
                type="button"
                onClick={openTransferPage}
                aria-label="تحويل رصيد"
                className="w-4 h-4 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] inline-flex items-center justify-center hover:opacity-85 transition shrink-0"
              >
                <Plus size={11} strokeWidth={3} />
              </button>
            </div>

            {/* Order Type Dropdown */}
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              data-testid="futures-order-type-btn"
              className="w-full h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 text-xs font-extrabold flex items-center justify-between"
            >
              <Info size={13} className="text-[var(--ax-text3)]" />
              <span>{activeOrderTypeMeta.titleAr}</span>
              <ChevronDown size={13} className="text-[var(--ax-text3)]" />
            </button>

            {/* Conditional Price / Trigger / Callback Inputs */}
            {orderType === "market" && (
              <div className="w-full h-9 rounded-lg bg-[var(--ax-s1)]/70 border border-[var(--ax-border)]/70 flex items-center justify-center text-xs font-bold text-[var(--ax-text3)]">
                سعر السوق
              </div>
            )}

            {orderType === "chase_limit" && (
              <div className="w-full h-9 rounded-lg bg-[var(--ax-s1)]/70 border border-[#F5B900]/30 flex items-center justify-center text-[11px] font-bold text-[var(--ax-amber)]">
                يتتبع أفضل سعر تلقائياً
              </div>
            )}

            {(orderType === "limit" || orderType === "post_only") && (
              <div className="grid grid-cols-12 gap-1">
                <div className="col-span-9 h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[var(--ax-text3)] shrink-0">السعر</span>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold mono text-left outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const b = convertVal(livePrice);
                    setPriceInput(b.toFixed(getDecimalsByPrice(b)));
                  }}
                  className="col-span-3 h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[10.5px] font-extrabold mono text-[var(--ax-text)]"
                >
                  BBO
                </button>
              </div>
            )}

            {orderType === "trigger" && (
              <div className="space-y-1.5">
                <div className="h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[var(--ax-text3)] shrink-0">سعر التشغيل</span>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    placeholder="0.00"
                    value={triggerPriceInput}
                    onChange={(e) => setTriggerPriceInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold mono text-left outline-none"
                  />
                </div>
                <div className="h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[var(--ax-text3)] shrink-0">السعر</span>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold mono text-left outline-none"
                  />
                </div>
              </div>
            )}

            {orderType === "trailing_stop" && (
              <div className="space-y-1.5">
                <div className="h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[var(--ax-text3)] shrink-0">معدل الارتداد %</span>
                  <input
                    type="number"
                    step="0.1"
                    dir="ltr"
                    value={callbackRateInput}
                    onChange={(e) => setCallbackRateInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold mono text-left outline-none"
                  />
                </div>
                <div className="h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[var(--ax-text3)] shrink-0">تشغيل (اختياري)</span>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    placeholder="تلقائي"
                    value={triggerPriceInput}
                    onChange={(e) => setTriggerPriceInput(e.target.value)}
                    className="w-full min-w-0 bg-transparent text-xs font-extrabold mono text-left outline-none"
                  />
                </div>
              </div>
            )}

            {/* Amount Box (- | input | + | BTC ▼) */}
            <div className="h-9 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] px-2 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => stepAmount(1)}
                className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              >
                <Plus size={13} />
              </button>
              <input
                type="number"
                step="any"
                placeholder="المبلغ"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setSliderPct(0);
                }}
                className="w-full min-w-0 bg-transparent text-center text-xs font-extrabold mono outline-none placeholder:text-[var(--ax-text3)]"
              />
              <button
                type="button"
                onClick={() => stepAmount(-1)}
                className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              >
                <Minus size={13} />
              </button>
              <button
                type="button"
                onClick={() => setAmountUnit((u) => (u === "COIN" ? "QUOTE" : "COIN"))}
                className="shrink-0 pl-1 border-r border-[var(--ax-border)] pr-1.5 text-[10.5px] font-extrabold mono text-[var(--ax-text)] inline-flex items-center gap-0.5"
              >
                <span>{amountUnit === "COIN" ? symbolUpper : quoteLabel}</span>
                <ChevronDown size={10} />
              </button>
            </div>

            {/* MEXC Sleek 5-Dot Percentage Slider */}
            <div className="px-1 pt-1 pb-0.5 space-y-1">
              <div className="relative flex items-center">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="25"
                  value={sliderPct}
                  onChange={(e) => handlePercent(Number(e.target.value))}
                  className="w-full accent-white h-1 bg-[var(--ax-s3)] rounded-lg cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between text-[9.5px] mono text-[var(--ax-text3)]">
                {[0, 25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handlePercent(pct)}
                    className={`w-2.5 h-2.5 rounded-full border transition ${
                      sliderPct >= pct
                        ? "bg-[var(--ax-text)] border-[var(--ax-text)]"
                        : "bg-[var(--ax-bg)] border-[var(--ax-text3)]"
                    }`}
                    aria-label={`${pct}%`}
                  />
                ))}
              </div>
            </div>

            {/* Checkboxes: رخصة تحويل الأموال & TP/SL */}
            <div className="space-y-1.5 pt-0.5 text-[11px] font-semibold text-[var(--ax-text2)]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTransferEnabled}
                  onChange={(e) => setAutoTransferEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-[#16C784]"
                />
                <span>رخصة تحويل الأموال</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-[#16C784]"
                />
                <span>TP/SL</span>
              </label>

              {tpSlEnabled && actionMode === "open" && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    placeholder="TP جني ربح"
                    value={inlineTp}
                    onChange={(e) => setInlineTp(e.target.value)}
                    className="h-8 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2 text-[11px] mono outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    placeholder="SL وقف خسارة"
                    value={inlineSl}
                    onChange={(e) => setInlineSl(e.target.value)}
                    className="h-8 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2 text-[11px] mono outline-none"
                  />
                </div>
              )}
            </div>

            {/* LONG Button + Info */}
            <div className="space-y-1.5 pt-1">
              <div className="space-y-0.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[var(--ax-text3)] truncate">الحد الأقصى الطويل</span>
                  <span dir="ltr" className="mono tabular-nums font-bold text-[var(--ax-text)] shrink-0">
                    {maxSideQty > 0 ? maxSideQty.toFixed(3) : "0"} {symbolUpper}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[var(--ax-text3)]">الهامش</span>
                  <span dir="ltr" className="mono tabular-nums font-bold text-[var(--ax-text)] shrink-0">
                    {marginRequiredUsdt > 0 ? convertVal(marginRequiredUsdt).toFixed(2) : "0"} {quoteLabel}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingSide !== null}
                onClick={() => handleExecute("long")}
                data-testid="futures-open-long-btn"
                className="w-full h-10 rounded-full bg-[#16C784] hover:bg-[#12B275] text-white font-heading font-extrabold text-[13.5px] transition disabled:opacity-60"
              >
                {submittingSide === "long"
                  ? "جارٍ التنفيذ..."
                  : actionMode === "open"
                  ? "فتح طويل"
                  : "إغلاق طويل"}
              </button>
            </div>

            {/* SHORT Button + Info */}
            <div className="space-y-1.5 pt-0.5">
              <div className="space-y-0.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[var(--ax-text3)] truncate">الحد الأقصى القصير</span>
                  <span dir="ltr" className="mono tabular-nums font-bold text-[var(--ax-text)] shrink-0">
                    {maxSideQty > 0 ? maxSideQty.toFixed(3) : "0"} {symbolUpper}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[var(--ax-text3)]">الهامش</span>
                  <span dir="ltr" className="mono tabular-nums font-bold text-[var(--ax-text)] shrink-0">
                    {marginRequiredUsdt > 0 ? convertVal(marginRequiredUsdt).toFixed(2) : "0"} {quoteLabel}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingSide !== null}
                onClick={() => handleExecute("short")}
                data-testid="futures-open-short-btn"
                className="w-full h-10 rounded-full bg-[#EA3943] hover:bg-[#D62D37] text-white font-heading font-extrabold text-[13.5px] transition disabled:opacity-60"
              >
                {submittingSide === "short"
                  ? "جارٍ التنفيذ..."
                  : actionMode === "open"
                  ? "فتح قصير"
                  : "إغلاق قصير"}
              </button>
            </div>
          </div>

          {/* LEFT COLUMN: LIVE ORDER BOOK (col-span-5) */}
          <div className="col-span-5 min-w-0 space-y-1">
            {/* Funding / Countdown */}
            <div className="text-[10px] leading-tight pb-1 text-left">
              <div className="text-[var(--ax-text3)]">التمويل / العد التنازلي</div>
              <div dir="ltr" className="font-bold mono tabular-nums text-[var(--ax-text)] mt-0.5 truncate">
                {fundingCountdown} / {Number(selectedCoin?.fundingRate || 0) !== 0 ? `${Number(selectedCoin.fundingRate) > 0 ? "+" : ""}${(Number(selectedCoin.fundingRate) * 100).toFixed(4)}%` : "+0.0084%"}
              </div>
            </div>

            {/* Book Headers */}
            <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)] pb-0.5">
              <div>
                <div>السعر</div>
                <div dir="ltr">({quoteLabel})</div>
              </div>
              <div className="text-left">
                <div>المبلغ</div>
                <div dir="ltr">({symbolUpper})</div>
              </div>
            </div>

            {/* Asks (7 rows) */}
            {orderBookMode !== "bids" && (
              <div className="space-y-0.5">
                {asks.map((ask, idx) => (
                  <button
                    key={idx}
                    type="button"
                    style={getDepthBarStyle(ask.depthPct, false)}
                    onClick={() => {
                      setOrderType("limit");
                      setPriceInput(ask.price.toFixed(getDecimalsByPrice(ask.price)));
                    }}
                    className="w-full flex items-center justify-between text-[10.5px] sm:text-[11px] mono tabular-nums py-[3px] px-1 rounded-sm"
                  >
                    <span dir="ltr" className="text-[#EA3943] font-bold">
                      {fmtCommaPrice(ask.price, getDecimalsByPrice(ask.price))}
                    </span>
                    <span dir="ltr" className="text-[var(--ax-text)] font-medium">
                      {ask.amount.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Center Last & Fair Price */}
            <div className="py-1.5 text-center">
              <div
                dir="ltr"
                className={`text-[15px] leading-tight font-extrabold mono tabular-nums ${
                  chg >= 0 ? "text-[#16C784]" : "text-[#EA3943]"
                }`}
              >
                {fmtCommaPrice(convertVal(livePrice), markDec)}
              </div>
              <div dir="ltr" className="text-[11px] mono tabular-nums text-[var(--ax-text3)] mt-0.5">
                {fmtCommaPrice(convertVal(livePrice * 0.99992), markDec)}
              </div>
            </div>

            {/* Bids (7 rows) */}
            {orderBookMode !== "asks" && (
              <div className="space-y-0.5">
                {bids.map((bid, idx) => (
                  <button
                    key={idx}
                    type="button"
                    style={getDepthBarStyle(bid.depthPct, true)}
                    onClick={() => {
                      setOrderType("limit");
                      setPriceInput(bid.price.toFixed(getDecimalsByPrice(bid.price)));
                    }}
                    className="w-full flex items-center justify-between text-[10.5px] sm:text-[11px] mono tabular-nums py-[3px] px-1 rounded-sm"
                  >
                    <span dir="ltr" className="text-[#16C784] font-bold">
                      {fmtCommaPrice(bid.price, getDecimalsByPrice(bid.price))}
                    </span>
                    <span dir="ltr" className="text-[var(--ax-text)] font-medium">
                      {bid.amount.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Buy / Sell Ratio Bar (51% ش / 49% ب) */}
            <div className="pt-1.5 space-y-1">
              <div className="h-1.5 w-full rounded-full overflow-hidden flex">
                <div style={{ width: `${sellRatioPct}%` }} className="bg-[#EA3943] transition-all duration-200" />
                <div style={{ width: `${buyRatioPct}%` }} className="bg-[#16C784] transition-all duration-200" />
              </div>
              <div className="flex items-center justify-between text-[10px] mono tabular-nums font-bold">
                <span className="text-[#EA3943]">{Math.round(sellRatioPct)}% ب</span>
                <span className="text-[#16C784]">{Math.round(buyRatioPct)}% ش</span>
              </div>

              {/* Precision & Depth Mode Toggle */}
              <div className="flex items-center justify-between gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="flex-1 h-7 rounded-md bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2 text-[11px] mono flex items-center justify-between"
                >
                  <span>{orderBookStep}</span>
                  <ChevronDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOrderBookMode((m) => (m === "both" ? "asks" : m === "asks" ? "bids" : "both"))
                  }
                  className="w-7 h-7 rounded-md bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)]"
                  title="وضع العمق"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4. POSITIONS TABS BAR + HISTORY ICON (1000148097.jpg & 1000146471.jpg) */}
        <div className="pt-2 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2">
            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar whitespace-nowrap text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[var(--ax-text)] font-extrabold text-[13px]"
                    : "text-[var(--ax-text3)]"
                }
              >
                الصفقات ({visiblePositions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open"
                    ? "text-[var(--ax-text)] font-extrabold text-[13px]"
                    : "text-[var(--ax-text3)]"
                }
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={
                  activeTab === "strategy"
                    ? "text-[var(--ax-text)] font-extrabold text-[13px]"
                    : "text-[var(--ax-text3)]"
                }
              >
                استراتيجية (0)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ai")}
                className="inline-flex items-center gap-1 text-[var(--ax-text3)]"
              >
                <span>AI</span>
                <span className="px-1.5 py-[1px] rounded bg-[#3B82F6] text-white text-[9px] font-black mono">
                  NEW
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={loadPositions}
                disabled={loadingPos}
                className="p-1.5 text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                title="تحديث"
              >
                <RefreshCw size={14} className={loadingPos ? "animate-spin" : ""} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryModalTab("positions");
                  setShowOrdersHistoryModal(true);
                }}
                data-testid="futures-orders-history-icon"
                className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text)] hover:border-[var(--ax-amber)] transition"
                title="طلبات العقود الآجلة والسجل"
              >
                <ScrollText size={15} />
              </button>
            </div>
          </div>

          {/* Hide Other Pairs + Close All Row (1000146471.jpg) */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[var(--ax-text2)] cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={hideOtherPairs}
                onChange={(e) => setHideOtherPairs(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[var(--ax-amber)]"
              />
              <span>إخفاء الأزواج الأخرى</span>
            </label>

            <button
              type="button"
              disabled={!positions.length || closingAll}
              onClick={handleCloseAllPositions}
              className="px-3 py-1 rounded-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text)] disabled:opacity-45 transition"
            >
              {closingAll ? "جارٍ الإغلاق..." : "إغلاق الكل"}
            </button>
          </div>

          {/* OPEN POSITIONS LIST — EXACT MEXC 1000146471.jpg ORDER! */}
          {activeTab === "positions" && visiblePositions.length === 0 && (
            <div className="py-10 flex flex-col items-center justify-center text-center text-[var(--ax-text3)]">
              <ShieldAlert size={28} className="opacity-60 mb-2" />
              <div className="text-xs font-bold">لا توجد صفقات مفتوحة حالياً</div>
            </div>
          )}

          {activeTab === "positions" &&
            visiblePositions.map((pos) => {
              const {
                posSym,
                pnl,
                roePct,
                mktPrice,
                isLong,
                margin,
                qty,
                lev,
                entry,
                liqPrice,
                marginRatio,
                posMarginMode,
              } = calcPositionPnl(pos);
              const isProfit = pnl >= 0;
              const dispPnl = convertVal(pnl);
              const dispMark = convertVal(mktPrice);
              const dispEntry = convertVal(entry);
              const dispLiq = convertVal(liqPrice);
              const dec = getDecimalsByPrice(dispMark || dispEntry);
              const isExpanded = Boolean(expandedPosIds[pos.id]);
              const lockActive = Boolean(pos?.profit_lock_enabled);

              return (
                <div
                  key={pos.id}
                  data-testid={`position-card-${pos.id}`}
                  className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2.5 text-xs"
                >
                  {/* Row 1: Badge + Pair + Perp (Right) | Share Icon (Left) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`w-5 h-5 rounded text-[11px] font-black flex items-center justify-center ${
                          isLong ? "bg-[#16C784] text-white" : "bg-[#EA3943] text-white"
                        }`}
                      >
                        {isLong ? "ش" : "ب"}
                      </span>
                      <span dir="ltr" className="font-heading font-extrabold text-[15px] mono text-[var(--ax-text)]">
                        {posSym}
                        {quoteLabel}
                      </span>
                      <span className="text-xs font-bold text-[var(--ax-text2)]">دائم</span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSharePositionCard({
                          symbol: posSym,
                          pair: `${posSym}${quoteLabel}`,
                          side: isLong ? "long" : "short",
                          leverage: lev,
                          marginMode: posMarginMode === "cross" ? "متبادل" : "معزول",
                          pnlPct: roePct,
                          pnlUsdt: dispPnl,
                          quoteLabel,
                          entryPrice: dispEntry,
                          markPrice: dispMark,
                          margin: convertVal(margin),
                          size: qty,
                          decimals: dec,
                          timestamp: fmtLocalDateTime(new Date().toISOString()),
                        })
                      }
                      className="w-8 h-8 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-amber)] transition shrink-0"
                      title="مشاركة الصفقة"
                    >
                      <Share2 size={14} />
                    </button>
                  </div>

                  {/* Row 2: Margin Mode & Leverage Pill */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingMarginMode(posMarginMode === "cross" ? "Cross" : "Isolated");
                        setApplyMarginAll(false);
                        setShowMarginModal(true);
                      }}
                      className="px-2 py-0.5 rounded bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text2)] mono"
                    >
                      {posMarginMode === "cross" ? "متبادل" : "معزول"} {lev}X
                    </button>
                    {lockActive && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[10px] font-extrabold">
                        <Lock size={10} /> حجز مفعل
                      </span>
                    )}
                  </div>

                  {/* Row 3: Unrealized PNL Label (Right) | Value [%] (Left) */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ax-text2)]">
                      <span>PNL غير المحققة ({quoteLabel})</span>
                      <button
                        type="button"
                        onClick={() => openTpSlModal(pos)}
                        className="px-1.5 py-[1px] rounded bg-[var(--ax-s2)] text-[9.5px] font-black mono text-[var(--ax-amber)]"
                      >
                        L
                      </button>
                    </div>
                    <div
                      dir="ltr"
                      className={`font-mono tabular-nums font-extrabold text-[13.5px] sm:text-[14px] ${
                        isProfit ? "text-[#16C784]" : "text-[#EA3943]"
                      }`}
                    >
                      {dispPnl >= 0 ? "+" : ""}
                      {dispPnl.toFixed(4)} [{roePct >= 0 ? "+" : ""}
                      {roePct.toFixed(2)}%]
                    </div>
                  </div>

                  {/* Row 4: حجم | الهامش (with edit icon for Isolated!) | نسبة التداول الاقتراضي */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="text-right">
                      <div className="text-[10.5px] text-[var(--ax-text3)]">حجم ({posSym})</div>
                      <div dir="ltr" className="font-extrabold mono tabular-nums text-[var(--ax-text)] mt-0.5 text-right">
                        {fmtTrim(qty, 4)}
                      </div>
                    </div>

                    <div className="text-center">
                      <div className="text-[10.5px] text-[var(--ax-text3)] inline-flex items-center gap-1">
                        <span>الهامش ({quoteLabel})</span>
                        {posMarginMode === "isolated" && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustMarginPos(pos);
                              setAdjustMarginAction("add");
                              setAdjustMarginAmount("");
                            }}
                            className="text-[var(--ax-amber)] hover:opacity-80"
                            title="تعديل الهامش المعزول"
                          >
                            <Pencil size={10} />
                          </button>
                        )}
                      </div>
                      <div dir="ltr" className="font-extrabold mono tabular-nums text-[var(--ax-text)] mt-0.5">
                        {convertVal(margin).toFixed(4)}
                      </div>
                    </div>

                    <div className="text-left">
                      <div className="text-[10.5px] text-[var(--ax-text3)]">نسبة التداول الاقتراضي</div>
                      <div
                        dir="ltr"
                        className={`font-extrabold mono tabular-nums mt-0.5 ${
                          marginRatio >= 75
                            ? "text-[#EA3943]"
                            : marginRatio >= 45
                            ? "text-[#F5B900]"
                            : "text-[var(--ax-text)]"
                        }`}
                      >
                        {marginRatio.toFixed(2)}%
                      </div>
                    </div>
                  </div>

                  {/* Row 5: متوسط السعر | السعر العادل | سعر التصفية */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="text-right">
                      <div className="text-[10.5px] text-[var(--ax-text3)]">متوسط السعر</div>
                      <div dir="ltr" className="font-extrabold mono tabular-nums text-[var(--ax-text)] mt-0.5 text-right">
                        {dispEntry.toFixed(dec)}
                      </div>
                    </div>

                    <div className="text-center">
                      <div className="text-[10.5px] text-[var(--ax-text3)]">السعر العادل</div>
                      <div dir="ltr" className="font-extrabold mono tabular-nums text-[var(--ax-text)] mt-0.5">
                        {dispMark.toFixed(dec)}
                      </div>
                    </div>

                    <div className="text-left">
                      <div className="text-[10.5px] text-[var(--ax-text3)]">سعر التصفية</div>
                      <div dir="ltr" className="font-extrabold mono tabular-nums text-[#F5B900] mt-0.5">
                        {dispLiq > 0 ? dispLiq.toFixed(dec) : "0.00000"}
                      </div>
                    </div>
                  </div>

                  {/* Expandable extra details chevron */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPosIds((prev) => ({ ...prev, [pos.id]: !prev[pos.id] }))
                    }
                    className="w-full py-0.5 flex items-center justify-center text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                    aria-label="المزيد من تفاصيل الصفقة"
                  >
                    {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>

                  {isExpanded && (
                    <div className="rounded-xl bg-[var(--ax-s2)]/70 border border-[var(--ax-border)] p-2.5 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between mono">
                        <span className="text-[var(--ax-text3)]">TP / SL</span>
                        <span dir="ltr" className="font-bold">
                          TP: {pos.take_profit ? convertVal(Number(pos.take_profit)).toFixed(dec) : "—"} | SL:{" "}
                          {pos.stop_loss ? convertVal(Number(pos.stop_loss)).toFixed(dec) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mono">
                        <span className="text-[var(--ax-text3)]">الربح/الخسارة المحققة</span>
                        <span
                          dir="ltr"
                          className={`font-bold ${
                            Number(pos.realized_pnl || 0) >= 0 ? "text-[#16C784]" : "text-[#EA3943]"
                          }`}
                        >
                          {convertVal(Number(pos.realized_pnl || 0)).toFixed(4)} {quoteLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        {posMarginMode === "isolated" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustMarginPos(pos);
                              setAdjustMarginAction("add");
                              setAdjustMarginAmount("");
                            }}
                            className="px-3 py-1 rounded-lg bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] font-bold"
                          >
                            تعديل الهامش (+/-)
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-[var(--ax-text3)]">
                            هامش متبادل مشترك مع المحفظة
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setMarginHistoryModalData({
                              pair: `${posSym}${quoteLabel}`,
                              history: Array.isArray(pos.margin_history) ? pos.margin_history : [],
                            })
                          }
                          className="text-[#3B82F6] font-bold hover:underline"
                        >
                          سجل تعديل الهامش
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Row 6: EXACT 4 MEXC Pill Buttons: TP/SL | عكس | إغلاق | إغلاق سريع */}
                  <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openTpSlModal(pos)}
                      className="h-9 px-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[10.5px] sm:text-[11px] font-bold text-[var(--ax-text)] whitespace-nowrap"
                    >
                      TP/SL
                    </button>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleReversePosition(pos)}
                      className="h-9 px-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[10.5px] sm:text-[11px] font-bold text-[var(--ax-text)] inline-flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50"
                    >
                      <RotateCcw size={11} />
                      <span>عكس</span>
                    </button>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => {
                        setCloseModalPos(pos);
                        setClosePctInput(100);
                        setCloseOrderMode("market");
                        setCloseLimitPrice(dispMark.toFixed(dec));
                      }}
                      className="h-9 px-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-[10.5px] sm:text-[11px] font-bold text-[var(--ax-text)] whitespace-nowrap disabled:opacity-50"
                    >
                      إغلاق
                    </button>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos, 100)}
                      className="h-9 px-1 rounded-full bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 border border-[#3B82F6]/30 text-[#60A5FA] text-[10.5px] sm:text-[11px] font-extrabold whitespace-nowrap disabled:opacity-50"
                    >
                      {closingId === pos.id ? "..." : "إغلاق سريع"}
                    </button>
                  </div>
                </div>
              );
            })}

          {/* Open Orders Tab */}
          {activeTab === "open" &&
            (openOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ax-text3)]">
                لا توجد طلبات مفتوحة حالياً
              </div>
            ) : (
              openOrders.map((o) => {
                const isLong = ["buy", "long"].includes(String(o.side || "").toLowerCase());
                return (
                  <div
                    key={o.id}
                    className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 flex items-center justify-between gap-2 text-xs mono"
                  >
                    <div>
                      <div className="font-extrabold text-[var(--ax-text)]">
                        {o.pair}{" "}
                        <span className={isLong ? "text-[#16C784]" : "text-[#EA3943]"}>
                          ({isLong ? "طويل" : "قصير"} • {o.leverage}X)
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                        النوع: {o.order_type} | السعر: {fmtVal(Number(o.price || 0))} | الكمية: {o.amount}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelOpenOrder(o.id)}
                      className="px-3 py-1.5 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)]"
                    >
                      إلغاء
                    </button>
                  </div>
                );
              })
            ))}

          {(activeTab === "strategy" || activeTab === "ai") && (
            <div className="py-10 text-center text-xs text-[var(--ax-text3)]">
              لا توجد استراتيجيات نشطة حالياً
            </div>
          )}
        </div>

        {/* 5. BOTTOM COLLAPSIBLE CHART BAR (1000148097.jpg) */}
        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full h-11 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 flex items-center justify-between text-xs font-extrabold hover:border-[var(--ax-amber)]/50 transition"
        >
          <span className="inline-flex items-center gap-2">
            <CandlestickChart size={15} className="text-[var(--ax-amber)]" />
            <span>رسم بياني {pairLabel}</span>
          </span>
          <ChevronUp size={16} className="text-[var(--ax-text2)]" />
        </button>
      </div>

      {/* ====================================================================== */}
      {/* BOTTOM SHEET 1: وضع الهامش (EXACT MEXC 1000148103.jpg)                 */}
      {/* ====================================================================== */}
      {showMarginModal && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/75 flex items-end justify-center"
          onClick={() => setShowMarginModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-[560px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-5 pt-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1" />
            <h3 className="font-heading text-lg font-extrabold text-white">وضع الهامش</h3>

            <div className="space-y-3">
              {/* Isolated Card */}
              <button
                type="button"
                onClick={() => setPendingMarginMode("Isolated")}
                className={`w-full text-right rounded-2xl p-4 border transition flex items-start justify-between gap-3 ${
                  pendingMarginMode === "Isolated"
                    ? "bg-[#1A202E] border-white/30"
                    : "bg-[#151A25] border-white/5"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="font-heading text-sm font-extrabold text-white">معزول</div>
                  <p className="text-[11.5px] text-[#9AA4B8] leading-relaxed">
                    في وضع الهامش المعزول، سيتم إضافة مقدار معين من الهامش إلى الصفقة. إذا انخفض الهامش عن مستوى الصيانة، فسيتم التصفية. في غضون ذلك، يمكنك اختيار إضافة أو تقليل هامش الصفقة.
                  </p>
                </div>
                <span
                  className={`mt-1 w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                    pendingMarginMode === "Isolated" ? "border-white" : "border-white/30"
                  }`}
                >
                  {pendingMarginMode === "Isolated" && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
                </span>
              </button>

              {/* Cross Card */}
              <button
                type="button"
                onClick={() => setPendingMarginMode("Cross")}
                className={`w-full text-right rounded-2xl p-4 border transition flex items-start justify-between gap-3 ${
                  pendingMarginMode === "Cross"
                    ? "bg-[#1A202E] border-white/30"
                    : "bg-[#151A25] border-white/5"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="font-heading text-sm font-extrabold text-white">متبادل</div>
                  <p className="text-[11.5px] text-[#9AA4B8] leading-relaxed">
                    في وضع التداول الافتراضي المتبادل، سيتم تقاسم الهامش عبر جميع الصفقات. في حالة التصفية، قد يفقد المتداولون كل الهامش والصفقات التي تمت تسويتها باستخدام هذا الأصل.
                  </p>
                </div>
                <span
                  className={`mt-1 w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                    pendingMarginMode === "Cross" ? "border-white" : "border-white/30"
                  }`}
                >
                  {pendingMarginMode === "Cross" && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
                </span>
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-[#CBD5E1] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={applyMarginAll}
                onChange={(e) => setApplyMarginAll(e.target.checked)}
                className="w-4 h-4 rounded accent-white"
              />
              <span>تطبيق تعديل وضع الهامش على جميع العقود الآجلة</span>
              <Info size={13} className="text-[#7D89A1]" />
            </label>

            <button
              type="button"
              disabled={savingMarginMode}
              onClick={handleConfirmMarginMode}
              className="w-full h-12 rounded-full bg-white text-[#090D16] font-heading font-extrabold text-sm hover:opacity-95 transition disabled:opacity-60"
            >
              {savingMarginMode ? "جارٍ التعديل..." : "تأكيد"}
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* BOTTOM SHEET 2: نوع الطلب (EXACT MEXC 1000148101.jpg — 6 ORDER TYPES)  */}
      {/* ====================================================================== */}
      {showOrderTypeModal && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/75 flex items-end justify-center"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-[560px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-5 pt-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 max-h-[82vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1" />
            <h3 className="font-heading text-lg font-extrabold text-white pb-1">نوع الطلب</h3>

            <div className="divide-y divide-white/[0.06]">
              {ORDER_TYPES_CATALOG.map((item) => {
                const active = orderType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOrderType(item.id);
                      setShowOrderTypeModal(false);
                    }}
                    className="w-full py-3.5 flex items-start justify-between gap-3 text-right hover:bg-white/[0.02] rounded-xl px-1 transition"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 text-white shrink-0">
                        {item.id === "limit" && <Layers size={18} />}
                        {item.id === "market" && <TrendingUp size={18} />}
                        {item.id === "chase_limit" && <Activity size={18} />}
                        {item.id === "trigger" && <SlidersHorizontal size={18} />}
                        {item.id === "post_only" && <ArrowUpDown size={18} />}
                        {item.id === "trailing_stop" && <CandlestickChart size={18} />}
                      </span>
                      <div className="space-y-1">
                        <div className="text-sm font-extrabold text-white">{item.titleAr}</div>
                        <p className="text-[11.5px] text-[#8A95AA] leading-relaxed">{item.descAr}</p>
                      </div>
                    </div>
                    {active && <Check size={18} className="text-white shrink-0 mt-1" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* BOTTOM SHEET 3: الرافعة المالية (EXACT MEXC 1000148099.jpg)             */}
      {/* ====================================================================== */}
      {showLeverageModal && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1000] bg-black/75 flex items-end justify-center"
          onClick={() => setShowLeverageModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-[560px] rounded-t-3xl bg-[#11151E] border-t border-white/10 px-5 pt-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-5"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1" />
            <h3 className="font-heading text-lg font-extrabold text-white">الرافعة المالية</h3>

            {/* Stepper Box (+ | 200 X | -) */}
            <div className="h-12 rounded-xl bg-[#1A202E] border border-white/10 px-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPendingLeverage((l) => Math.min(200, l + 1))}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-white"
              >
                <Plus size={18} />
              </button>
              <span dir="ltr" className="font-heading text-lg font-extrabold mono text-white">
                {pendingLeverage} X
              </span>
              <button
                type="button"
                onClick={() => setPendingLeverage((l) => Math.max(1, l - 1))}
                className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-white"
              >
                <Minus size={18} />
              </button>
            </div>

            {/* Slider + Ticks (1X..200X) */}
            <div className="space-y-2">
              <input
                type="range"
                min="1"
                max="200"
                step="1"
                value={pendingLeverage}
                onChange={(e) => setPendingLeverage(Number(e.target.value))}
                className="w-full accent-white h-1 bg-white/20 rounded-lg cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] mono text-[#9AA4B8]">
                {LEVERAGE_TICKS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPendingLeverage(t)}
                    className={pendingLeverage === t ? "text-white font-extrabold" : ""}
                  >
                    {t}X
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-[#9AA4B8]">
              <div>
                أقصى صفقة قابلة للفتح بسعر السوق مع مضاعف الرافعة المالية الحالي:{" "}
                <strong dir="ltr" className="mono text-white">
                  {livePrice > 0 ? ((availableUsdt * pendingLeverage) / livePrice).toFixed(4) : "0"} {symbolUpper}
                </strong>
              </div>
              <div>
                الحد الأقصى لمبلغ الصفقة عند الرافعة المالية الحالية:{" "}
                <strong dir="ltr" className="mono text-white">
                  {pendingLeverage >= 150 ? "31" : pendingLeverage >= 100 ? "60" : "150"} {symbolUpper}
                </strong>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={applyLevAll}
                onChange={(e) => setApplyLevAll(e.target.checked)}
                className="w-4 h-4 rounded accent-white"
              />
              <span>تطبيق تعديل الرافعة المالية على جميع العقود الآجلة</span>
              <Info size={13} className="text-[#7D89A1]" />
            </label>

            <button
              type="button"
              disabled={savingLev}
              onClick={handleConfirmLeverage}
              className="w-full h-12 rounded-full bg-white text-[#090D16] font-heading font-extrabold text-sm hover:opacity-95 transition disabled:opacity-60"
            >
              {savingLev ? "جارٍ التحديث..." : "تأكيد"}
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* FULL-SCREEN: طلبات العقود الآجلة (EXACT MEXC 1000148105/107/109)       */}
      {/* ====================================================================== */}
      {showOrdersHistoryModal && (
        <ModalPortal>
        <div
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
          className="fixed inset-0 z-[1000] bg-[var(--ax-bg)] text-[var(--ax-text)] flex flex-col overscroll-contain"
          dir="rtl"
        >
          {/* Header */}
          <div className="max-w-[560px] w-full mx-auto px-4 flex items-center justify-between py-3">
            <button
              type="button"
              onClick={() => setShowOrdersHistoryModal(false)}
              className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
              aria-label="رجوع"
            >
              <ChevronRight size={22} />
            </button>
            <h2 className="font-heading text-base font-extrabold">طلبات العقود الآجلة</h2>
            <button
              type="button"
              onClick={loadPositions}
              className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              aria-label="تحديث"
            >
              <RefreshCw size={17} className={loadingPos ? "animate-spin" : ""} />
            </button>
          </div>

          {/* 5 Scrollable Tabs (RTL exact order from 1000148105 / 1000148107 / 1000148109) */}
          <div className="max-w-[560px] w-full mx-auto flex items-center gap-5 px-4 border-b border-[var(--ax-border)] overflow-x-auto no-scrollbar whitespace-nowrap text-[12.5px] font-bold">
            {[
              { id: "open", label: "الطلبات المفتوحة" },
              { id: "trades", label: "سجل التداول والطلبات" },
              { id: "positions", label: "الصفقات" },
              { id: "tpsl", label: "TP/SL" },
              { id: "flow", label: "تدفق رأس المال" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setHistoryModalTab(t.id)}
                className={`py-3 relative transition ${
                  historyModalTab === t.id
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)]"
                }`}
              >
                {t.label}
                {historyModalTab === t.id && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[var(--ax-text)]" />
                )}
              </button>
            ))}
          </div>

          {/* Filters Row */}
          <div className="max-w-[560px] w-full mx-auto px-4 py-2.5 flex items-center gap-4 overflow-x-auto no-scrollbar whitespace-nowrap text-[11.5px] font-bold text-[var(--ax-text2)] border-b border-[var(--ax-border)]/40">
            <button
              type="button"
              onClick={() => setHistoryPairFilter((p) => (p === "ALL" ? `${symbolUpper}USDT` : "ALL"))}
              className="inline-flex items-center gap-1"
            >
              <span>{historyPairFilter === "ALL" ? "جميع الأزواج" : historyPairFilter}</span>
              <ChevronDown size={12} />
            </button>

            {historyModalTab === "open" && (
              <button
                type="button"
                onClick={() =>
                  setHistoryTypeFilter((t) => (t === "ALL" ? "limit" : t === "limit" ? "trigger" : "ALL"))
                }
                className="inline-flex items-center gap-1"
              >
                <span>
                  {historyTypeFilter === "ALL"
                    ? "الكل"
                    : historyTypeFilter === "limit"
                    ? "الحد"
                    : "التشغيل"}
                </span>
                <ChevronDown size={12} />
              </button>
            )}

            {(historyModalTab === "trades" || historyModalTab === "positions") && (
              <button
                type="button"
                onClick={() =>
                  setHistoryPeriodFilter((p) => (p === "30d" ? "7d" : p === "7d" ? "all" : "30d"))
                }
                className="inline-flex items-center gap-1"
              >
                <span>
                  {historyPeriodFilter === "30d"
                    ? "آخر 30 يوم"
                    : historyPeriodFilter === "7d"
                    ? "آخر 7 أيام"
                    : "كل الأوقات"}
                </span>
                <ChevronDown size={12} />
              </button>
            )}

            {historyModalTab === "positions" && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setHistoryDirFilter((d) => (d === "ALL" ? "long" : d === "long" ? "short" : "ALL"))
                  }
                  className="inline-flex items-center gap-1"
                >
                  <span>
                    {historyDirFilter === "ALL"
                      ? "كل الاتجاهات"
                      : historyDirFilter === "long"
                      ? "طويل"
                      : "قصير"}
                  </span>
                  <ChevronDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setHistorySort((s) => (s === "close_time" ? "pnl" : "close_time"))}
                  className="inline-flex items-center gap-1"
                >
                  <span>{historySort === "close_time" ? "وقت الإغلاق" : "أعلى ربح"}</span>
                  <ChevronDown size={12} />
                </button>
              </>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="max-w-[560px] w-full mx-auto flex-1 overflow-y-auto px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3">
            {/* TAB 1: الطلبات المفتوحة */}
            {historyModalTab === "open" &&
              (filteredOpenOrders.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                filteredOpenOrders.map((o) => {
                  const isL = ["buy", "long"].includes(String(o.side || "").toLowerCase());
                  return (
                    <div
                      key={o.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="font-extrabold mono text-sm">
                            {String(o.pair || "").replace("/", "")} دائم
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isL ? "bg-[#16C784]/15 text-[#16C784]" : "bg-[#EA3943]/15 text-[#EA3943]"
                            }`}
                          >
                            {isL ? "طويل" : "قصير"}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono">
                            {o.margin_mode === "isolated" ? "معزول" : "متبادل"} {o.leverage}X
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancelOpenOrder(o.id)}
                          className="px-3 py-1 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] mono pt-1">
                        <div>
                          <span className="text-[var(--ax-text3)] font-sans">النوع: </span>
                          {o.order_type}
                        </div>
                        <div className="text-left">
                          <span className="text-[var(--ax-text3)] font-sans">السعر: </span>
                          <span dir="ltr">{fmtVal(Number(o.price || 0))}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ax-text3)] font-sans">الكمية: </span>
                          <span dir="ltr">{o.amount}</span>
                        </div>
                        <div className="text-left">
                          <span className="text-[var(--ax-text3)] font-sans">الوقت: </span>
                          <span dir="ltr">{fmtLocalDateTime(o.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              ))}

            {/* TAB 2: سجل التداول والطلبات */}
            {historyModalTab === "trades" &&
              (filteredAllOrders.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                filteredAllOrders.map((o) => {
                  const isL = ["buy", "long"].includes(String(o.side || "").toLowerCase());
                  return (
                    <div
                      key={o.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="font-extrabold mono text-sm">
                            {String(o.pair || "").replace("/", "")} دائم
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isL ? "bg-[#16C784]/15 text-[#16C784]" : "bg-[#EA3943]/15 text-[#EA3943]"
                            }`}
                          >
                            {isL ? "طويل" : "قصير"}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                            o.status === "filled"
                              ? "bg-[#16C784]/15 text-[#16C784]"
                              : o.status === "cancelled"
                              ? "bg-[var(--ax-s2)] text-[var(--ax-text3)]"
                              : "bg-[#F5B900]/15 text-[#F5B900]"
                          }`}
                        >
                          {{ filled: "منفّذ", open: "مفتوح", cancelled: "ملغي" }[o.status] || o.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] mono">
                        <div>
                          <span className="text-[var(--ax-text3)] font-sans">النوع: </span>
                          {o.order_type}
                        </div>
                        <div className="text-left">
                          <span className="text-[var(--ax-text3)] font-sans">السعر: </span>
                          <span dir="ltr">{fmtVal(Number(o.price || 0))}</span>
                        </div>
                        <div>
                          <span className="text-[var(--ax-text3)] font-sans">الكمية: </span>
                          <span dir="ltr">{o.amount}</span>
                        </div>
                        <div className="text-left">
                          <span className="text-[var(--ax-text3)] font-sans">الوقت: </span>
                          <span dir="ltr">{fmtLocalDateTime(o.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              ))}

            {/* TAB 3: الصفقات (EXACT MEXC 1000148109.jpg CLOSED POSITION CARD!) */}
            {historyModalTab === "positions" &&
              (filteredClosedTrades.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                filteredClosedTrades.map((t) => {
                  const symClean = cleanSymbol(t.symbol || t.pair) || "BTC";
                  const isL = ["long", "buy"].includes(String(t.side || "").toLowerCase());
                  const pnlVal = convertVal(Number(t.pnl || 0));
                  const marginVal = convertVal(Number(t.margin || t.margin_released || 0));
                  const pnlPctVal =
                    t.pnl_pct !== undefined && t.pnl_pct !== null && Number(t.pnl_pct) !== 0
                      ? Number(t.pnl_pct)
                      : marginVal > 0
                      ? (pnlVal / marginVal) * 100
                      : 0;
                  const entryDisp = convertVal(Number(t.entry_price || 0));
                  const exitDisp = convertVal(Number(t.exit_price || 0));
                  const liqDisp = convertVal(Number(t.liq_price || 0));
                  const dec = getDecimalsByPrice(entryDisp || exitDisp);
                  const isProfit = pnlVal >= 0;
                  const mModeLabel =
                    String(t.margin_mode || "cross").toLowerCase() === "isolated" ? "معزول" : "متبادل";

                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3 text-xs"
                    >
                      {/* Header Row (Exact 1000148109.jpg) */}
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--ax-border)]/50">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span dir="ltr" className="font-heading font-extrabold text-[15px] mono">
                              {symClean}
                              {quoteLabel}
                            </span>
                            <span className="text-xs font-bold text-[var(--ax-text2)]">دائم</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                                isL ? "bg-[#16C784]/15 text-[#16C784]" : "bg-[#EA3943]/15 text-[#EA3943]"
                              }`}
                            >
                              {isL ? "طويل" : "قصير"}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[10.5px] font-bold mono text-[var(--ax-text2)]">
                              {mModeLabel} {t.leverage || 20}X
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setLiqDetailModalTrade(t)}
                            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                          >
                            <span>تفاصيل التصفية</span>
                            <ChevronLeft size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSharePositionCard({
                                symbol: symClean,
                                pair: `${symClean}${quoteLabel}`,
                                side: isL ? "long" : "short",
                                leverage: t.leverage || 20,
                                marginMode: mModeLabel,
                                pnlPct: pnlPctVal,
                                pnlUsdt: pnlVal,
                                quoteLabel,
                                entryPrice: entryDisp,
                                markPrice: exitDisp,
                                margin: marginVal,
                                size: Number(t.closed_qty || 0),
                                decimals: dec,
                                timestamp: fmtLocalDateTime(t.created_at),
                              })
                            }
                            className="p-1.5 rounded-full bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
                            title="مشاركة"
                          >
                            <Share2 size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Exact Key-Value Rows from 1000148109.jpg */}
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">مبلغ ({symClean})</span>
                          <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                            {fmtTrim(t.closed_qty, 4)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">سعر الدخول</span>
                          <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                            {entryDisp.toFixed(dec)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)] border-b border-dotted border-[var(--ax-text3)]">
                            سعر الإغلاق
                          </span>
                          <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                            {exitDisp.toFixed(dec)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">سعر التصفية</span>
                          <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                            {liqDisp > 0 ? liqDisp.toFixed(dec) : "0.00000"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)] border-b border-dotted border-[var(--ax-text3)]">
                            PNL المحققة ({quoteLabel})
                          </span>
                          <span
                            dir="ltr"
                            className={`mono font-extrabold ${
                              isProfit ? "text-[#16C784]" : "text-[#EA3943]"
                            }`}
                          >
                            {isProfit ? "+" : ""}
                            {pnlVal.toFixed(4)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">معدل PNL</span>
                          <span
                            dir="ltr"
                            className={`mono font-extrabold ${
                              isProfit ? "text-[#16C784]" : "text-[#EA3943]"
                            }`}
                          >
                            {isProfit ? "+" : ""}
                            {pnlPctVal.toFixed(2)}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">سجل تعديل الهامش</span>
                          <button
                            type="button"
                            onClick={() =>
                              setMarginHistoryModalData({
                                pair: `${symClean}${quoteLabel}`,
                                history: Array.isArray(t.margin_history) ? t.margin_history : [],
                              })
                            }
                            className="text-[#3B82F6] font-bold hover:underline"
                          >
                            عرض السجل
                          </button>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">وقت الفتح</span>
                          <span dir="ltr" className="mono font-semibold text-[var(--ax-text2)]">
                            {fmtLocalDateTime(t.opened_at || t.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--ax-text3)]">وقت الإغلاق</span>
                          <span dir="ltr" className="mono font-semibold text-[var(--ax-text2)]">
                            {fmtLocalDateTime(t.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              ))}

            {/* TAB 4: TP/SL */}
            {historyModalTab === "tpsl" &&
              (positions.filter((p) => p.stop_loss || p.take_profit || p.profit_lock_enabled).length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                positions
                  .filter((p) => p.stop_loss || p.take_profit || p.profit_lock_enabled)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 flex items-center justify-between text-xs mono"
                    >
                      <div>
                        <div className="font-extrabold">{p.pair}</div>
                        <div className="text-[11px] text-[var(--ax-text3)] mt-0.5">
                          TP: {p.take_profit || "—"} | SL: {p.stop_loss || "—"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openTpSlModal(p)}
                        className="px-3 py-1 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] font-sans font-bold"
                      >
                        تعديل
                      </button>
                    </div>
                  ))
              ))}

            {/* TAB 5: تدفق رأس المال */}
            {historyModalTab === "flow" &&
              (capitalFlow.length === 0 ? (
                <EmptyOrdersState isEn={isEn} />
              ) : (
                capitalFlow.map((cf) => {
                  const isInternal = cf.flow_type === "transfer_internal";
                  const cfCur = cf.currency || quoteLabel;
                  const amt = isInternal ? Number(cf.amount || 0) : convertVal(Number(cf.amount || 0));
                  const posFlow = amt >= 0;
                  return (
                    <div
                      key={cf.id}
                      className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-[var(--ax-text)]">
                          {FLOW_TYPE_LABELS[cf.flow_type] || cf.flow_type}
                        </div>
                        <div className="text-[10.5px] text-[var(--ax-text3)] mt-0.5 truncate">
                          {cf.pair ? `${cf.pair} • ` : ""}
                          {cf.note || "—"}
                        </div>
                        <div dir="ltr" className="text-[10px] mono text-[var(--ax-text3)] mt-0.5 text-right">
                          {fmtLocalDateTime(cf.created_at)}
                        </div>
                      </div>
                      <span
                        dir="ltr"
                        className={`mono font-extrabold shrink-0 ${
                          isInternal
                            ? "text-[var(--ax-text)]"
                            : posFlow
                            ? "text-[#16C784]"
                            : "text-[#EA3943]"
                        }`}
                      >
                        {isInternal ? "" : posFlow ? "+" : ""}
                        {isInternal ? fmtTrim(amt, 6) : amt.toFixed(4)} {isInternal ? cfCur : quoteLabel}
                      </span>
                    </div>
                  );
                })
              ))}
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: ADJUST ISOLATED MARGIN (+/-)                                    */}
      {/* ====================================================================== */}
      {adjustMarginPos && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setAdjustMarginPos(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-extrabold">
                تعديل الهامش — {resolvePositionSymbol(adjustMarginPos)}
                {quoteLabel}
              </h3>
              <button type="button" onClick={() => setAdjustMarginPos(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--ax-s2)]">
              <button
                type="button"
                onClick={() => setAdjustMarginAction("add")}
                className={`py-2 rounded-lg font-extrabold ${
                  adjustMarginAction === "add" ? "bg-[#16C784] text-white" : "text-[var(--ax-text3)]"
                }`}
              >
                إضافة هامش (+)
              </button>
              <button
                type="button"
                onClick={() => setAdjustMarginAction("reduce")}
                className={`py-2 rounded-lg font-extrabold ${
                  adjustMarginAction === "reduce" ? "bg-[#EA3943] text-white" : "text-[var(--ax-text3)]"
                }`}
              >
                تقليل هامش (-)
              </button>
            </div>

            <div className="space-y-1 text-[11px] bg-[var(--ax-s2)] rounded-xl p-3 mono">
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">الهامش الحالي:</span>
                <span>{convertVal(Number(adjustMarginPos.margin || 0)).toFixed(4)} {quoteLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">متاح في العقود:</span>
                <span>{availableDisplay.toFixed(4)} {quoteLabel}</span>
              </div>
              <div className="flex justify-between text-[#F5B900] font-bold">
                <span className="font-sans">سعر التصفية المتوقع بعد التعديل:</span>
                <span dir="ltr">
                  {convertVal(previewAdjustedLiq).toFixed(getDecimalsByPrice(convertVal(adjustMarginPos.entry_price)))}
                </span>
              </div>
            </div>

            <input
              type="number"
              step="any"
              placeholder={`المبلغ (${quoteLabel})`}
              value={adjustMarginAmount}
              onChange={(e) => setAdjustMarginAmount(e.target.value)}
              className="w-full h-10 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3 mono font-bold outline-none focus:border-[var(--ax-amber)]"
            />

            <button
              type="button"
              disabled={adjustingMargin}
              onClick={handleSubmitAdjustMargin}
              className="w-full h-11 rounded-full btn-gold font-extrabold text-sm disabled:opacity-60"
            >
              {adjustingMargin ? "جارٍ التحديث..." : "تأكيد تعديل الهامش"}
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: PARTIAL / LIMIT / MARKET CLOSE                                  */}
      {/* ====================================================================== */}
      {closeModalPos && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setCloseModalPos(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-extrabold">
                إغلاق {resolvePositionSymbol(closeModalPos)}
                {quoteLabel}
              </h3>
              <button type="button" onClick={() => setCloseModalPos(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--ax-s2)]">
              <button
                type="button"
                onClick={() => setCloseOrderMode("market")}
                className={`py-2 rounded-lg font-bold ${
                  closeOrderMode === "market" ? "bg-[var(--ax-bg)] text-white" : "text-[var(--ax-text3)]"
                }`}
              >
                بسعر السوق
              </button>
              <button
                type="button"
                onClick={() => setCloseOrderMode("limit")}
                className={`py-2 rounded-lg font-bold ${
                  closeOrderMode === "limit" ? "bg-[var(--ax-bg)] text-white" : "text-[var(--ax-text3)]"
                }`}
              >
                بسعر محدد
              </button>
            </div>

            {closeOrderMode === "limit" && (
              <input
                type="number"
                step="any"
                value={closeLimitPrice}
                onChange={(e) => setCloseLimitPrice(e.target.value)}
                placeholder="سعر الإغلاق"
                className="w-full h-10 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3 mono font-bold outline-none"
              />
            )}

            <div className="space-y-2">
              <div className="flex justify-between font-bold">
                <span className="text-[var(--ax-text3)]">نسبة الإغلاق</span>
                <span className="mono">{closePctInput}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setClosePctInput(pct)}
                    className={`py-2 rounded-xl border font-bold mono ${
                      closePctInput === pct
                        ? "border-[var(--ax-amber)] bg-[var(--ax-amber)]/15 text-[var(--ax-amber)]"
                        : "border-[var(--ax-border)] bg-[var(--ax-bg)]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={closingId === closeModalPos.id}
              onClick={() => {
                const parsedLimit = parseFloat(closeLimitPrice);
                const override =
                  closeOrderMode === "limit" && parsedLimit > 0
                    ? isSar
                      ? parsedLimit / sarRate
                      : parsedLimit
                    : null;
                handleClosePosition(closeModalPos, closePctInput, override);
              }}
              className="w-full h-11 rounded-full bg-[#EA3943] text-white font-extrabold text-sm disabled:opacity-60"
            >
              {closingId === closeModalPos.id ? "جارٍ الإغلاق..." : `تأكيد إغلاق ${closePctInput}%`}
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: TP/SL + PROFIT LOCK                                             */}
      {/* ====================================================================== */}
      {tpSlModalPos && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setTpSlModalPos(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-heading text-sm font-extrabold">
                TP/SL وحجز الأرباح — {resolvePositionSymbol(tpSlModalPos)}
                {quoteLabel}
              </h3>
              <button type="button" onClick={() => setTpSlModalPos(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block">
                <span className="text-[var(--ax-text3)]">جني الأرباح (TP)</span>
                <input
                  type="number"
                  step="any"
                  value={editTpInput}
                  onChange={(e) => setEditTpInput(e.target.value)}
                  className="w-full mt-1 h-9 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3 mono outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[var(--ax-text3)]">وقف الخسارة (SL)</span>
                <input
                  type="number"
                  step="any"
                  value={editSlInput}
                  onChange={(e) => setEditSlInput(e.target.value)}
                  className="w-full mt-1 h-9 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3 mono outline-none"
                />
              </label>
            </div>

            <label className="flex items-center justify-between bg-[var(--ax-s2)] rounded-xl px-3 py-2 cursor-pointer">
              <span className="font-bold">تفعيل حجز الأرباح التلقائي (Profit Lock)</span>
              <input
                type="checkbox"
                checked={autoLockEnabled}
                onChange={(e) => setAutoLockEnabled(e.target.checked)}
                className="w-4 h-4 accent-[var(--ax-amber)]"
              />
            </label>

            {autoLockEnabled && (
              <div className="grid grid-cols-4 gap-1.5">
                {PROFIT_LOCK_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() =>
                      setAutoLockTiers((prev) =>
                        prev.includes(tier)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== tier)
                            : prev
                          : [...prev, tier].sort((a, b) => a - b)
                      )
                    }
                    className={`py-1.5 rounded-lg border mono font-bold ${
                      autoLockTiers.includes(tier)
                        ? "border-[var(--ax-amber)] text-[var(--ax-amber)] bg-[var(--ax-s2)]"
                        : "border-[var(--ax-border)]"
                    }`}
                  >
                    {tier}%
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={savingTpSl}
              onClick={handleSaveTpSlAndLock}
              className="w-full h-10 rounded-full btn-gold font-extrabold text-sm"
            >
              {savingTpSl ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
            </button>

            <div className="border-t border-[var(--ax-border)] pt-2.5 space-y-2">
              <div className="text-[var(--ax-text3)] font-bold">حجز جزء من الربح الآن:</div>
              <div className="grid grid-cols-4 gap-1.5">
                {PROFIT_LOCK_TIERS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setLockPctInput(pct)}
                    className={`py-1.5 rounded-lg border mono font-bold ${
                      lockPctInput === pct ? "border-[#16C784] text-[#16C784]" : "border-[var(--ax-border)]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={savingTpSl}
                onClick={() => handleManualLockNow(lockPctInput)}
                className="w-full h-9 rounded-full bg-[#16C784] text-white font-extrabold"
              >
                حجز {lockPctInput}% الآن
              </button>
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: MARGIN ADJUSTMENT HISTORY (سجل تعديل الهامش)                    */}
      {/* ====================================================================== */}
      {marginHistoryModalData && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1150] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setMarginHistoryModalData(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-md max-h-[75vh] overflow-y-auto rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-heading text-sm font-extrabold">
                سجل تعديل الهامش — {marginHistoryModalData.pair}
              </h3>
              <button type="button" onClick={() => setMarginHistoryModalData(null)}>
                <X size={18} />
              </button>
            </div>
            {marginHistoryModalData.history.length === 0 ? (
              <div className="py-8 text-center text-[var(--ax-text3)]">
                لا توجد تعديلات إضافية على هامش هذه الصفقة
              </div>
            ) : (
              <div className="divide-y divide-[var(--ax-border)]/50">
                {marginHistoryModalData.history.map((h, i) => (
                  <div key={i} className="py-2.5 space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{h.note || h.action}</span>
                      <span
                        dir="ltr"
                        className={`mono ${
                          Number(h.delta || 0) >= 0 ? "text-[#16C784]" : "text-[#EA3943]"
                        }`}
                      >
                        {Number(h.delta || 0) >= 0 ? "+" : ""}
                        {Number(h.delta || 0).toFixed(4)} {quoteLabel}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10.5px] text-[var(--ax-text3)] mono">
                      <span>الهامش بعد: {Number(h.margin_after || 0).toFixed(4)}</span>
                      <span dir="ltr">{fmtLocalDateTime(h.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: LIQUIDATION / CLOSE DETAILS (تفاصيل التصفية)                    */}
      {/* ====================================================================== */}
      {liqDetailModalTrade && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1150] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLiqDetailModalTrade(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-heading text-sm font-extrabold">تفاصيل الإغلاق / التصفية</h3>
              <button type="button" onClick={() => setLiqDetailModalTrade(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2 mono">
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">سبب الإغلاق</span>
                <span className="font-sans font-bold">
                  {{
                    manual_close: "إغلاق يدوي",
                    partial_close: "إغلاق جزئي",
                    close_all: "إغلاق الكل",
                    liquidation: "تصفية تلقائية",
                    stop_loss: "وقف الخسارة (SL)",
                    take_profit: "جني الأرباح (TP)",
                    profit_lock_manual: "حجز أرباح يدوي",
                    profit_lock_auto: "حجز أرباح تلقائي",
                  }[liqDetailModalTrade.reason] || liqDetailModalTrade.reason}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">نسبة الإغلاق</span>
                <span>{Number(liqDetailModalTrade.close_pct || 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">الهامش المحرّر</span>
                <span>
                  {convertVal(Number(liqDetailModalTrade.margin_released || 0)).toFixed(4)} {quoteLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">سعر التصفية</span>
                <span>{convertVal(Number(liqDetailModalTrade.liq_price || 0)).toFixed(4)}</span>
              </div>
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* FULL-SCREEN: نقل (EXACT MEXC 1000148120 / 1000148122 / 1000148124)     */}
      {/* ====================================================================== */}
      {showTransferModal && (
        <ModalPortal>
          <div
            dir="rtl"
            style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
            className="fixed inset-0 z-[1000] bg-[#0B0D12] text-white flex flex-col select-none overscroll-contain"
            data-testid="mexc-transfer-page"
          >
            {/* Top Header Bar: > Back (Right) | نقل (Center) | History Icon (Left) */}
            <div className="max-w-[560px] w-full mx-auto px-4 h-12 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setTransferPickerMode(null);
                  setShowTransferModal(false);
                }}
                className="p-1.5 -mr-1.5 text-white hover:opacity-80"
                aria-label="رجوع"
              >
                <ChevronRight size={24} />
              </button>

              <h2 className="font-heading text-[17px] font-extrabold tracking-wide">نقل</h2>

              <button
                type="button"
                onClick={() => setShowTransferHistory(true)}
                className="p-1.5 -ml-1.5 text-white/90 hover:text-white"
                aria-label="سجل التحويلات"
              >
                <ScrollText size={20} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="max-w-[560px] w-full mx-auto flex-1 overflow-y-auto px-4 pt-3 pb-4 space-y-4">
              {/* Connected From / To Card with centered floating Swap button */}
              <div className="relative rounded-2xl bg-[#141820] border border-white/[0.05] overflow-visible">
                {/* Row: من */}
                <button
                  type="button"
                  onClick={() => setTransferPickerMode("from")}
                  data-testid="transfer-from-btn"
                  className="w-full px-4 py-4 flex items-center justify-between border-b border-white/[0.06]"
                >
                  <div className="text-right space-y-2">
                    <div className="text-[11.5px] text-[#7F889B] font-semibold">من</div>
                    <div className="flex items-center gap-2.5">
                      <TransferAccountIcon accountId={transferFrom} />
                      <span className="text-[15px] font-extrabold text-white">
                        {TRANSFER_ACCOUNTS.find((a) => a.id === transferFrom)?.label}
                      </span>
                    </div>
                  </div>
                  <ChevronDown size={15} className="text-[#7F889B]" />
                </button>

                {/* Centered Floating Swap Button */}
                <button
                  type="button"
                  onClick={() => {
                    const prevFrom = transferFrom;
                    setTransferFrom(transferTo);
                    setTransferTo(prevFrom);
                    setTransferAmount("");
                  }}
                  data-testid="transfer-swap-btn"
                  aria-label="تبديل الحسابات"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-[#1C212C] border-4 border-[#0B0D12] text-white flex items-center justify-center hover:bg-[#252C3B] transition active:scale-95"
                >
                  <ArrowUpDown size={16} />
                </button>

                {/* Row: إلى */}
                <button
                  type="button"
                  onClick={() => setTransferPickerMode("to")}
                  data-testid="transfer-to-btn"
                  className="w-full px-4 py-4 flex items-center justify-between"
                >
                  <div className="text-right space-y-2">
                    <div className="text-[11.5px] text-[#7F889B] font-semibold">إلى</div>
                    <div className="flex items-center gap-2.5">
                      <TransferAccountIcon accountId={transferTo} />
                      <span className="text-[15px] font-extrabold text-white">
                        {TRANSFER_ACCOUNTS.find((a) => a.id === transferTo)?.label}
                      </span>
                    </div>
                  </div>
                  <ChevronDown size={15} className="text-[#7F889B]" />
                </button>
              </div>

              {/* Coin Selector Row */}
              <button
                type="button"
                onClick={() => {
                  setTransferCoinQuery("");
                  setTransferPickerMode("coin");
                }}
                data-testid="transfer-coin-btn"
                className="w-full h-[54px] rounded-xl bg-[#141820] border border-white/[0.05] px-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <TransferCoinIcon
                    symbol={transferCoin}
                    image={transferCoinOptions.find((c) => c.symbol === transferCoin)?.image}
                  />
                  <span className="text-[15px] font-extrabold mono text-white">{transferCoin}</span>
                </div>
                <ChevronDown size={15} className="text-[#7F889B]" />
              </button>

              {/* Amount Section */}
              <div className="space-y-2 pt-1">
                <div className="text-[13px] font-bold text-white">المبلغ</div>
                <div className="h-[54px] rounded-xl bg-[#141820] border border-white/[0.05] focus-within:border-white/25 px-4 flex items-center justify-between gap-2">
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder={`المجموع (${transferCoin})`}
                    data-testid="transfer-amount-input"
                    className="flex-1 bg-transparent text-right text-[14px] font-bold mono text-white placeholder:text-[#5B6475] placeholder:font-sans outline-none"
                  />
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTransferAmount(
                          sourceTransferAvail > 0 ? String(Number(sourceTransferAvail.toFixed(8))) : "0"
                        )
                      }
                      data-testid="transfer-max-btn"
                      className="text-[13px] font-extrabold text-white hover:opacity-80"
                    >
                      الكل
                    </button>
                    <span className="text-[13px] font-bold mono text-[#B6BECD]">{transferCoin}</span>
                  </div>
                </div>

                <div className="text-[12px] text-[#7F889B] font-semibold">
                  متاح:{" "}
                  <span dir="ltr" className="mono text-[#CBD5E1]">
                    {fmtTrim(sourceTransferAvail, 8)} {transferCoin}
                  </span>
                </div>
              </div>

              {/* Zero-Balance Alert Card */}
              {sourceTransferAvail <= 0 && (
                <div className="rounded-2xl bg-[#141820] border border-white/[0.05] p-4 flex items-start gap-2.5 text-xs">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-white text-[#0B0D12] flex items-center justify-center text-[10px] font-black shrink-0">
                    i
                  </span>
                  <div className="space-y-2 leading-relaxed text-[#CBD5E1]">
                    <div>
                      الرصيد{" "}
                      {TRANSFER_ACCOUNTS.find((a) => a.id === transferFrom)?.alertName || "الحالي"}{" "}
                      الحالي المتاح لـ {transferCoin} هو 0. يرجى الإيداع أولاً.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTransferModal(false);
                        navigate("/wallet");
                      }}
                      className="inline-flex items-center gap-1 font-extrabold text-white border-b border-white/70 pb-0.5 hover:opacity-85"
                    >
                      <span>إيداع الآن</span>
                      <ChevronLeft size={13} />
                    </button>
                  </div>
                </div>
              )}

              {/* Promo Carousel Banner Card (0% / 1/5) */}
              {(() => {
                const slide = TRANSFER_PROMO_SLIDES[promoSlideIdx] || TRANSFER_PROMO_SLIDES[0];
                return (
                  <button
                    type="button"
                    onClick={() => setPromoSlideIdx((i) => (i + 1) % TRANSFER_PROMO_SLIDES.length)}
                    className="w-full rounded-2xl bg-[#141820] border border-white/[0.05] p-4 flex items-center justify-between gap-3 text-right"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-white text-[#0B0D12] font-heading font-black text-sm flex items-center justify-center shrink-0 -rotate-6 shadow-md mono">
                        {slide.badge}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="text-[13px] font-extrabold text-white truncate">{slide.title}</div>
                        <div className="text-[11px] text-[#7F889B] leading-snug">{slide.sub}</div>
                      </div>
                    </div>
                    <span dir="ltr" className="self-start text-[10.5px] mono font-bold text-[#7F889B] shrink-0">
                      {promoSlideIdx + 1}/{TRANSFER_PROMO_SLIDES.length}
                    </span>
                  </button>
                );
              })()}
            </div>

            {/* Bottom Pinned Pill Button (Always Above Safe Area & BottomNav) */}
            <div className="max-w-[560px] w-full mx-auto px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] bg-[#0B0D12]">
              <button
                type="button"
                disabled={!canSubmitTransfer}
                onClick={handleConfirmTransfer}
                data-testid="transfer-submit-btn"
                className={`w-full h-12 rounded-full font-heading font-extrabold text-[15px] transition ${
                  canSubmitTransfer
                    ? "bg-white text-[#0B0D12] hover:opacity-95"
                    : "bg-[#1B1F29] text-[#565E70] cursor-not-allowed"
                }`}
              >
                {transferring ? "جارٍ النقل..." : "نقل"}
              </button>
            </div>
          </div>

          {/* Bottom Sheet: من / إلى (Exact 1000148122.jpg & 1000148124.jpg) */}
          {(transferPickerMode === "from" || transferPickerMode === "to") && (
            <div
              className="fixed inset-0 z-[1100] bg-black/70 flex items-end justify-center"
              onClick={() => setTransferPickerMode(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                dir="rtl"
                className="w-full max-w-[560px] rounded-t-3xl bg-[#131720] border-t border-white/10 px-5 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] space-y-2"
              >
                <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-2" />
                <h3 className="font-heading text-lg font-extrabold text-white pb-2">
                  {transferPickerMode === "from" ? "من" : "إلى"}
                </h3>

                <div className="divide-y divide-white/[0.04]">
                  {TRANSFER_ACCOUNTS.filter((acc) =>
                    transferPickerMode === "from" ? acc.id !== transferTo : acc.id !== transferFrom
                  ).map((acc) => {
                    const isSelected =
                      transferPickerMode === "from"
                        ? transferFrom === acc.id
                        : transferTo === acc.id;
                    const bal = getAccountCoinBalance(acc.id, transferCoin);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          if (transferPickerMode === "from") setTransferFrom(acc.id);
                          else setTransferTo(acc.id);
                          setTransferAmount("");
                          setTransferPickerMode(null);
                        }}
                        className="w-full py-4 flex items-center justify-between text-right hover:bg-white/[0.02] rounded-xl px-1 transition"
                      >
                        <span className="text-[15px] font-bold text-white">{acc.label}</span>
                        <div className="flex items-center gap-2.5">
                          <span dir="ltr" className="text-[13px] mono font-bold text-[#B6BECD]">
                            {fmtTrim(bal, 8)} {transferCoin}
                          </span>
                          {isSelected && <Check size={17} className="text-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Sheet: Coin Picker */}
          {transferPickerMode === "coin" && (
            <div
              className="fixed inset-0 z-[1100] bg-black/70 flex items-end justify-center"
              onClick={() => setTransferPickerMode(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                dir="rtl"
                className="w-full max-w-[560px] h-[72vh] rounded-t-3xl bg-[#131720] border-t border-white/10 px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] flex flex-col gap-3"
              >
                <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-base font-extrabold text-white">اختر العملة</h3>
                  <button type="button" onClick={() => setTransferPickerMode(null)} className="text-[#9AA4B8]">
                    <X size={18} />
                  </button>
                </div>
                <div className="relative">
                  <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7A91]" />
                  <input
                    type="text"
                    placeholder="ابحث عن عملة…"
                    value={transferCoinQuery}
                    onChange={(e) => setTransferCoinQuery(e.target.value)}
                    className="w-full h-10 rounded-xl bg-[#0B0D12] border border-white/10 pr-9 pl-3 text-xs text-white outline-none"
                  />
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
                  {transferCoinOptions.map((c) => {
                    const bal = getAccountCoinBalance(transferFrom, c.symbol);
                    return (
                      <button
                        key={c.symbol}
                        type="button"
                        onClick={() => {
                          setTransferCoin(c.symbol);
                          setTransferAmount("");
                          setTransferPickerMode(null);
                        }}
                        className="w-full py-3 flex items-center justify-between hover:bg-white/[0.03] px-1 rounded-xl"
                      >
                        <div className="flex items-center gap-2.5">
                          <TransferCoinIcon symbol={c.symbol} image={c.image} />
                          <div className="text-right">
                            <div className="text-sm font-extrabold mono text-white">{c.symbol}</div>
                            <div className="text-[10.5px] text-[#7F889B]">{c.name}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="text-xs mono font-bold text-[#CBD5E1]">
                            {fmtTrim(bal, 6)}
                          </span>
                          {transferCoin === c.symbol && <Check size={16} className="text-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Full-Screen Transfer History Sheet */}
          {showTransferHistory && (
            <div
              dir="rtl"
              style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
              className="fixed inset-0 z-[1150] bg-[#0B0D12] text-white flex flex-col overscroll-contain"
            >
              <div className="max-w-[560px] w-full mx-auto px-4 h-12 flex items-center justify-between border-b border-white/[0.06]">
                <button type="button" onClick={() => setShowTransferHistory(false)}>
                  <ChevronRight size={22} />
                </button>
                <h3 className="font-heading text-base font-extrabold">سجل التحويلات</h3>
                <button type="button" onClick={loadPositions} className="text-[#9AA4B8]">
                  <RefreshCw size={16} />
                </button>
              </div>
              <div className="max-w-[560px] w-full mx-auto flex-1 overflow-y-auto px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-2.5">
                {transferHistoryItems.length === 0 ? (
                  <EmptyOrdersState isEn={isEn} />
                ) : (
                  transferHistoryItems.map((cf) => {
                    const isInternal = cf.flow_type === "transfer_internal";
                    const amt = Number(cf.amount || 0);
                    const isIn = amt >= 0;
                    return (
                      <div
                        key={cf.id}
                        className="rounded-2xl bg-[#141820] border border-white/[0.05] p-3.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-extrabold text-white">{cf.note || FLOW_TYPE_LABELS[cf.flow_type]}</div>
                          <div dir="ltr" className="text-[10.5px] mono text-[#7F889B] mt-1 text-right">
                            {fmtLocalDateTime(cf.created_at)}
                          </div>
                        </div>
                        <span
                          dir="ltr"
                          className={`mono font-extrabold ${
                            isInternal ? "text-white" : isIn ? "text-[#16C784]" : "text-[#EA3943]"
                          }`}
                        >
                          {isInternal ? "" : isIn ? "+" : ""}
                          {fmtTrim(amt, 6)} {cf.currency || "USDT"}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: CALCULATOR                                                      */}
      {/* ====================================================================== */}
      {showCalcModal && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowCalcModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
            className="w-full max-w-sm rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-heading text-sm font-extrabold">حاسبة العقود الآجلة</h3>
              <button type="button" onClick={() => setShowCalcModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--ax-s2)]">
              <button
                type="button"
                onClick={() => setCalcSide("long")}
                className={`py-1.5 rounded-lg font-bold ${calcSide === "long" ? "bg-[#16C784] text-white" : ""}`}
              >
                طويل (Long)
              </button>
              <button
                type="button"
                onClick={() => setCalcSide("short")}
                className={`py-1.5 rounded-lg font-bold ${calcSide === "short" ? "bg-[#EA3943] text-white" : ""}`}
              >
                قصير (Short)
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="text-[var(--ax-text3)]">سعر الدخول</span>
                <input type="number" value={calcEntry} onChange={(e) => setCalcEntry(e.target.value)} className="w-full mt-1 h-9 rounded-lg bg-[var(--ax-bg)] border border-[var(--ax-border)] px-2 mono outline-none" />
              </label>
              <label>
                <span className="text-[var(--ax-text3)]">سعر الإغلاق</span>
                <input type="number" value={calcExit} onChange={(e) => setCalcExit(e.target.value)} className="w-full mt-1 h-9 rounded-lg bg-[var(--ax-bg)] border border-[var(--ax-border)] px-2 mono outline-none" />
              </label>
              <label>
                <span className="text-[var(--ax-text3)]">الكمية ({symbolUpper})</span>
                <input type="number" value={calcQty} onChange={(e) => setCalcQty(e.target.value)} className="w-full mt-1 h-9 rounded-lg bg-[var(--ax-bg)] border border-[var(--ax-border)] px-2 mono outline-none" />
              </label>
              <label>
                <span className="text-[var(--ax-text3)]">الرافعة (X)</span>
                <input type="number" value={calcLev} onChange={(e) => setCalcLev(e.target.value)} className="w-full mt-1 h-9 rounded-lg bg-[var(--ax-bg)] border border-[var(--ax-border)] px-2 mono outline-none" />
              </label>
            </div>
            <div className="rounded-xl bg-[var(--ax-s2)] p-3 space-y-1.5 mono">
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">الهامش المطلوب:</span>
                <span>{calcOutputs.margin.toFixed(2)} {quoteLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ax-text3)]">الربح/الخسارة:</span>
                <span className={calcOutputs.pnl >= 0 ? "text-[#16C784] font-bold" : "text-[#EA3943] font-bold"}>
                  {calcOutputs.pnl >= 0 ? "+" : ""}
                  {calcOutputs.pnl.toFixed(2)} ({calcOutputs.roe.toFixed(2)}%)
                </span>
              </div>
              <div className="flex justify-between text-[#F5B900]">
                <span className="font-sans">سعر التصفية (معزول):</span>
                <span>{calcOutputs.liq.toFixed(markDec)}</span>
              </div>
            </div>
          </div>
        </div>
              </ModalPortal>
      )}

      {/* ====================================================================== */}
      {/* MODAL: MORE MENU & COIN SELECTOR & PRECISION                           */}
      {/* ====================================================================== */}
      {showMoreMenu && (
        <ModalPortal>
        <div className="fixed inset-0 z-[1050] bg-black/75 flex items-end justify-center" onClick={() => setShowMoreMenu(false)}>
          <div onClick={(e) => e.stopPropagation()} dir="rtl" className="w-full max-w-[560px] rounded-t-3xl bg-[var(--ax-s1)] border-t border-[var(--ax-border)] px-5 pt-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-2.5 text-sm font-bold">
            <button type="button" onClick={() => { toggleTheme(); setShowMoreMenu(false); }} className="w-full p-3 rounded-xl bg-[var(--ax-s2)] flex items-center justify-between">
              <span className="inline-flex items-center gap-2">{isDark ? <Sun size={16} /> : <Moon size={16} />} تبديل الوضع الليلي/النهاري</span>
            </button>
            <button type="button" onClick={() => { setShowMoreMenu(false); openTransferPage(); }} className="w-full p-3 rounded-xl bg-[var(--ax-s2)] text-right">
              تحويل رصيد من الفوري للعقود
            </button>
            <button type="button" onClick={() => { setShowMoreMenu(false); navigate(`/spot?symbol=${symbolUpper}`); }} className="w-full p-3 rounded-xl bg-[var(--ax-s2)] text-right">
              فتح التداول الفوري ({pairLabel})
            </button>
          </div>
        </div>
              </ModalPortal>
      )}

      {showCoinModal && (
        <ModalPortal>
        <div className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4" onClick={() => setShowCoinModal(false)}>
          <div onClick={(e) => e.stopPropagation()} dir="rtl" className="w-full max-w-md max-h-[82vh] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <h3 className="font-heading font-extrabold text-sm">اختر العقد الدائم ({liveMarkets.length})</h3>
              <button type="button" onClick={() => setShowCoinModal(false)}><X size={18} /></button>
            </div>
            <div className="relative">
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                type="text"
                placeholder="ابحث عن أي عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl pr-9 pl-3 text-xs outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/50">
              {filteredMarkets.map((m) => {
                const mSym = cleanSymbol(m.symbol);
                const mChg = Number(m.price_change_percentage_24h || 0);
                return (
                  <button
                    key={m.id || mSym}
                    type="button"
                    onClick={() => {
                      setSelectedSymbol(mSym || "BTC");
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between hover:bg-[var(--ax-s2)] rounded-xl text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FuturesCoinLogo symbol={mSym} image={m.image} size={26} />
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span dir="ltr" className="font-extrabold mono">{mSym}{quoteLabel}</span>
                        {m.isNew && (
                          <span className="px-1.5 py-[1px] rounded bg-[#16C784]/18 text-[#16C784] text-[9.5px] font-extrabold shrink-0">
                            جديد
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-left mono">
                      <div>{fmtVal(Number(m.live_price || m.current_price || 0))}</div>
                      <div dir="ltr" className={mChg >= 0 ? "text-[#16C784]" : "text-[#EA3943]"}>
                        {mChg >= 0 ? "+" : ""}{mChg.toFixed(2)}%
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

      {showStepModal && (
        <ModalPortal>
        <div className="fixed inset-0 z-[1050] bg-black/80 flex items-center justify-center p-4" onClick={() => setShowStepModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 space-y-2 text-center">
            <h3 className="font-bold text-sm">دقة السعر</h3>
            {["0.001", "0.01", "0.1", "0.5", "1", "5", "10"].map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => { setOrderBookStep(step); setShowStepModal(false); }}
                className={`w-full py-2 rounded-xl border mono text-xs font-bold ${
                  orderBookStep === step ? "border-[var(--ax-amber)] text-[var(--ax-amber)]" : "border-[var(--ax-border)]"
                }`}
              >
                {step}
              </button>
            ))}
          </div>
        </div>
              </ModalPortal>
      )}

      {sharePositionCard && (
        <ModalPortal>
          <FuturesShareCardModal
            position={sharePositionCard}
            card={sharePositionCard}
            quoteLabel={quoteLabel}
            isEn={isEn}
            onClose={() => setSharePositionCard(null)}
          />
        </ModalPortal>
      )}
    </div>
  );
}
