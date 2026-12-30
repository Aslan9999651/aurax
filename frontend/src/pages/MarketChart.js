import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Star,
  Bell,
  Share2,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Sparkles,
  Search,
  X,
  Check,
  TrendingUp,
  TrendingDown,
  RotateCcw,
  MoreHorizontal,
  Send,
  ThumbsUp,
  Activity,
  Sun,
  Moon,
} from "lucide-react";
import { useCrypto } from "../context/CryptoContext";
import { useThemeMode } from "../components/Layout";

const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

/* ============================================================================
 * FORMATTING & MATH HELPERS
 * ============================================================================ */
function drawRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fmtChartPrice(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1000) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00");
  if (n >= 0.001) return n.toFixed(5);
  return n.toFixed(7);
}

function fmtCompactVol(raw) {
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) return "0.00";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return v.toFixed(2);
}

function fmtAxisDate(tsMs, interval) {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return "";
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (interval === "1d" || interval === "1w" || interval === "1M") {
    return `${d.getFullYear()}-${mo}-${day}`;
  }
  return `${mo}-${day} ${hh}:${mm}`;
}

function fmtTooltipDate(tsMs) {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}.${mo}.${day} ${hh}:${mm}`;
}

function intervalToMs(iv) {
  const map = {
    "1m": 60 * 1000,
    "5m": 5 * 60 * 1000,
    "15m": 15 * 60 * 1000,
    "30m": 30 * 60 * 1000,
    "1h": 60 * 60 * 1000,
    "2h": 2 * 60 * 60 * 1000,
    "4h": 4 * 60 * 60 * 1000,
    "1d": 24 * 60 * 60 * 1000,
    "1w": 7 * 24 * 60 * 60 * 1000,
  };
  return map[iv] || 60 * 60 * 1000;
}

function fmtCountdown(remainingSec) {
  const s = Math.max(0, Math.floor(remainingSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/* ============================================================================
 * SYNTHETIC FALLBACK KLINES (USED ONLY IF BINANCE REST IS BLOCKED)
 * ============================================================================ */
function generateFallbackCandles(basePrice, interval, count = 240) {
  const p0 = basePrice > 0 ? basePrice : 67250;
  const stepMs = intervalToMs(interval);
  const nowAligned = Math.floor(Date.now() / stepMs) * stepMs;
  const out = [];
  let price = p0 * 0.965;
  for (let i = count - 1; i >= 0; i -= 1) {
    const t = nowAligned - i * stepMs;
    const o = price;
    const drift = i === 0 ? (p0 - o) : (Math.sin(i * 0.21) * 0.004 + (Math.random() - 0.49) * 0.011) * p0;
    const c = i === 0 ? p0 : Math.max(p0 * 0.6, o + drift);
    const wick = Math.abs(c - o) * (0.4 + Math.random() * 0.8) + p0 * 0.0018;
    const h = Math.max(o, c) + wick * Math.random();
    const l = Math.max(0.000001, Math.min(o, c) - wick * Math.random());
    const v = (18 + Math.random() * 95) * (1 + Math.abs(c - o) / Math.max(0.0001, p0) * 60);
    out.push({ t, o, h, l, c, v, q: v * c });
    price = c;
  }
  return out;
}

/* ============================================================================
 * TECHNICAL INDICATORS CALCULATOR (MA, EMA, BOLL, SAR, MACD, KDJ, RSI, MAVOL)
 * ============================================================================ */
function computeIndicators(candles) {
  const n = candles.length;
  const calcMA = (period, accessor = (c) => c.c) => {
    const res = new Array(n).fill(null);
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      sum += accessor(candles[i]);
      if (i >= period) sum -= accessor(candles[i - period]);
      if (i >= period - 1) res[i] = sum / period;
    }
    return res;
  };

  const calcEMA = (period, accessor = (c) => c.c) => {
    const res = new Array(n).fill(null);
    if (!n) return res;
    const k = 2 / (period + 1);
    let ema = accessor(candles[0]);
    res[0] = ema;
    for (let i = 1; i < n; i += 1) {
      ema = accessor(candles[i]) * k + ema * (1 - k);
      res[i] = ema;
    }
    return res;
  };

  // MA 5, 10, 30
  const ma5 = calcMA(5);
  const ma10 = calcMA(10);
  const ma30 = calcMA(30);

  // EMA 7, 25, 99
  const ema7 = calcEMA(7);
  const ema25 = calcEMA(25);
  const ema99 = calcEMA(99);

  // BOLL (20, 2)
  const bollMid = calcMA(20);
  const bollUp = new Array(n).fill(null);
  const bollDn = new Array(n).fill(null);
  for (let i = 19; i < n; i += 1) {
    const mean = bollMid[i];
    let sq = 0;
    for (let j = i - 19; j <= i; j += 1) {
      const diff = candles[j].c - mean;
      sq += diff * diff;
    }
    const sd = Math.sqrt(sq / 20);
    bollUp[i] = mean + 2 * sd;
    bollDn[i] = mean - 2 * sd;
  }

  // Parabolic SAR
  const sar = new Array(n).fill(null);
  if (n > 2) {
    let bull = candles[1].c >= candles[0].c;
    let af = 0.02;
    let ep = bull ? candles[0].h : candles[0].l;
    let curSar = bull ? candles[0].l : candles[0].h;
    for (let i = 1; i < n; i += 1) {
      curSar = curSar + af * (ep - curSar);
      if (bull) {
        if (candles[i].l < curSar) {
          bull = false;
          curSar = ep;
          ep = candles[i].l;
          af = 0.02;
        } else if (candles[i].h > ep) {
          ep = candles[i].h;
          af = Math.min(0.2, af + 0.02);
        }
      } else {
        if (candles[i].h > curSar) {
          bull = true;
          curSar = ep;
          ep = candles[i].h;
          af = 0.02;
        } else if (candles[i].l < ep) {
          ep = candles[i].l;
          af = Math.min(0.2, af + 0.02);
        }
      }
      sar[i] = { val: curSar, bull };
    }
  }

  // Volume MAs
  const volMa5 = calcMA(5, (c) => c.v);
  const volMa10 = calcMA(10, (c) => c.v);

  // MACD (12, 26, 9)
  const ema12 = calcEMA(12);
  const ema26 = calcEMA(26);
  const dif = new Array(n).fill(0);
  const dea = new Array(n).fill(0);
  const macdBar = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    dif[i] = (ema12[i] ?? 0) - (ema26[i] ?? 0);
    dea[i] = i === 0 ? dif[0] : dif[i] * (2 / 10) + dea[i - 1] * (8 / 10);
    macdBar[i] = (dif[i] - dea[i]) * 2;
  }

  // KDJ (9, 3, 3)
  const kArr = new Array(n).fill(50);
  const dArr = new Array(n).fill(50);
  const jArr = new Array(n).fill(50);
  for (let i = 0; i < n; i += 1) {
    const start = Math.max(0, i - 8);
    let hh = -Infinity;
    let ll = Infinity;
    for (let j = start; j <= i; j += 1) {
      if (candles[j].h > hh) hh = candles[j].h;
      if (candles[j].l < ll) ll = candles[j].l;
    }
    const rsv = hh === ll ? 50 : ((candles[i].c - ll) / (hh - ll)) * 100;
    const prevK = i === 0 ? 50 : kArr[i - 1];
    const prevD = i === 0 ? 50 : dArr[i - 1];
    kArr[i] = (2 / 3) * prevK + (1 / 3) * rsv;
    dArr[i] = (2 / 3) * prevD + (1 / 3) * kArr[i];
    jArr[i] = 3 * kArr[i] - 2 * dArr[i];
  }

  // RSI (6, 12)
  const calcRSI = (period) => {
    const out = new Array(n).fill(50);
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i < n; i += 1) {
      const diff = candles[i].c - candles[i - 1].c;
      const g = diff > 0 ? diff : 0;
      const l = diff < 0 ? -diff : 0;
      if (i <= period) {
        avgGain += g / period;
        avgLoss += l / period;
      } else {
        avgGain = (avgGain * (period - 1) + g) / period;
        avgLoss = (avgLoss * (period - 1) + l) / period;
      }
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return out;
  };
  const rsi6 = calcRSI(6);
  const rsi12 = calcRSI(12);

  return {
    ma5,
    ma10,
    ma30,
    ema7,
    ema25,
    ema99,
    bollUp,
    bollMid,
    bollDn,
    sar,
    volMa5,
    volMa10,
    dif,
    dea,
    macdBar,
    kArr,
    dArr,
    jArr,
    rsi6,
    rsi12,
  };
}

/* ============================================================================
 * CONSTANTS MATCHING MEXC VIDEO FRAMES
 * ============================================================================ */
const PRIMARY_TABS = [
  { id: "markets", label: "الأسواق" },
  { id: "info", label: "معلومات" },
  { id: "data", label: "بيانات التداول" },
  { id: "square", label: "ميدان" },
];

const QUICK_INTERVALS = [
  { id: "line", label: "الخط", apiIv: "1m" },
  { id: "15m", label: "15m", apiIv: "15m" },
  { id: "1h", label: "1h", apiIv: "1h" },
  { id: "4h", label: "4h", apiIv: "4h" },
  { id: "1d", label: "1D", apiIv: "1d" },
];

const MORE_INTERVALS = [
  { id: "1m", label: "1m", apiIv: "1m" },
  { id: "5m", label: "5m", apiIv: "5m" },
  { id: "30m", label: "30m", apiIv: "30m" },
  { id: "2h", label: "2h", apiIv: "2h" },
  { id: "1w", label: "أسبوع", apiIv: "1w" },
];

const MAIN_OVERLAY_INDICATORS = ["MA", "EMA", "BOLL", "SAR"];
const SUB_PANE_INDICATORS = ["VOL", "MAVOL", "MACD", "KDJ", "RSI"];

const INITIAL_SQUARE_POSTS = [
  {
    id: "sq_1",
    author: "أبو مزهر للتداول",
    tag: "صاعد",
    time: "منذ 12 دقيقة",
    body: "اختراق قوي للزخم على الإطار الزمني 1H مع زيادة واضحة في أحجام الشراء الفوري. راقب مستوى الدعم القريب لإدارة المخاطر.",
    likes: 42,
  },
  {
    id: "sq_2",
    author: "AuraX Alpha",
    tag: "صاعد",
    time: "منذ 38 دقيقة",
    body: "تدفقات السيولة الداخلة في آخر 4 ساعات إيجابية مع تراجع ضغط البيع عند المقاومة اللحظية.",
    likes: 27,
  },
  {
    id: "sq_3",
    author: "محلل السيولة",
    tag: "هابط",
    time: "منذ ساعة",
    body: "يفضل انتظار إغلاق شمعة الأربع ساعات قبل الدخول بأحجام كبيرة لتجنب الذبذبة السريعة.",
    likes: 15,
  },
];

/* ============================================================================
 * MAIN CHART PAGE COMPONENT (EXACT MEXC REPLICA WITH NATIVE PINCH & FREE PAN)
 * ============================================================================ */
export default function Chart() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { markets = [], isSar = false, sarRate = 3.75, convertVal } = useCrypto();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = (searchParams.get("symbol") || "BTC").trim().toUpperCase();
  const initialMode = searchParams.get("mode") || "";

  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [primaryTab, setPrimaryTab] = useState("markets"); // "markets" | "info" | "data" | "square"
  const [intervalId, setIntervalId] = useState("1h"); // "line" | "1m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "1d" | "1w"
  const [showMoreIntervals, setShowMoreIntervals] = useState(false);

  // Indicators (EXACT MEXC bottom bar: VOL, MA, EMA, BOLL, SAR, MAVOL, MACD, KDJ, RSI)
  const [mainOverlay, setMainOverlay] = useState("MA"); // null | "MA" | "EMA" | "BOLL" | "SAR"
  const [subIndicator, setSubIndicator] = useState(null); // null | "VOL" | "MAVOL" | "MACD" | "KDJ" | "RSI"
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Lower Section Tabs (الطلبات | التداولات | العمق)
  const [lowerTab, setLowerTab] = useState(initialMode === "depth" ? "depth" : "book");

  // Candles & Live Market Data
  const [candles, setCandles] = useState([]);
  const [candlesLoading, setCandlesLoading] = useState(true);
  const [ticker24h, setTicker24h] = useState({
    price: 0,
    changePct: 0,
    high: 0,
    low: 0,
    volBase: 0,
    volQuote: 0,
  });
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [] });
  const [recentTrades, setRecentTrades] = useState([]);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  // Modals & Interactive States
  const [showPairModal, setShowPairModal] = useState(false);
  const [pairSearch, setPairSearch] = useState("");
  const [showAiSheet, setShowAiSheet] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertTargetPrice, setAlertTargetPrice] = useState("");
  const [alertsList, setAlertsList] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_price_alerts_v1") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showWatermark, setShowWatermark] = useState(true);
  const [showHighLowTags, setShowHighLowTags] = useState(true);
  const [isFavorite, setIsFavorite] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_markets_favorites_v2") || "null");
      return Boolean(saved?.spot?.includes(initialSymbol) || saved?.futures?.includes(initialSymbol));
    } catch {
      return false;
    }
  });

  // Square (ميدان) community posts
  const [squarePosts, setSquarePosts] = useState(INITIAL_SQUARE_POSTS);
  const [postDraft, setPostDraft] = useState("");
  const [postBias, setPostBias] = useState("صاعد");

  // Canvas & Viewport Refs (Mutable refs for 60fps silky-smooth touch pan/pinch/inertia!)
  const chartWrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const [canvasDims, setCanvasDims] = useState({ width: 380, height: 390 });
  const [renderTick, setRenderTick] = useState(0);
  const [isManualYScale, setIsManualYScale] = useState(false);
  const [isScrolledAway, setIsScrolledAway] = useState(false);

  // Viewport State Ref:
  // candleStep: px per candle (spacing + body). Min 2.5px (zoomed way out) -> Max 44px (zoomed way in).
  // rightOffset: number of candles shifted to the left of the right axis (positive = future blank space on right, negative = scrolled back into history!)
  // yScaleZoom: 1.0 = auto-fit. Dragging on Y-axis or vertical pinch adjusts yScaleZoom & yPanRatio.
  const viewRef = useRef({
    candleStep: 7.5,
    rightOffset: 6, // leaves clean MEXC margin on the right of live candle
    yScaleZoom: 1,
    yPanOffsetPx: 0,
    crosshair: null, // null | { index, x, y, price }
  });

  // Gesture tracking ref
  const gestureRef = useRef({
    mode: "none", // "none" | "pan" | "pinch" | "crosshair" | "yscale"
    startX: 0,
    startY: 0,
    startRightOffset: 6,
    startYPan: 0,
    startYScale: 1,
    pinchStartDist: 0,
    pinchStartStep: 7.5,
    pinchStartMidX: 0,
    pinchAnchorIndex: 0,
    pinchStartDistY: 0,
    pinchStartYScale: 1,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    longPressTimer: null,
    inertiaRaf: null,
    lastTapTime: 0,
    moved: false,
  });

  const apiInterval = useMemo(() => {
    const all = [...QUICK_INTERVALS, ...MORE_INTERVALS];
    const found = all.find((x) => x.id === intervalId);
    return found ? found.apiIv : "1h";
  }, [intervalId]);

  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${selectedSymbol}/${quoteLabel}`;

  // Sync URL param changes
  useEffect(() => {
    const sym = (searchParams.get("symbol") || "").trim().toUpperCase();
    if (sym) setSelectedSymbol(sym);
  }, [searchParams]);

  // Countdown tick every second
  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Measure canvas container responsively
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const targetH = isFullscreen
        ? Math.max(320, window.innerHeight - 135)
        : subIndicator
        ? 440
        : 372;
      if (rect.width > 0) {
        setCanvasDims({ width: Math.floor(rect.width), height: targetH });
      }
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isFullscreen, subIndicator, primaryTab]);

  // Lookup baseline market price from CryptoContext
  const contextCoin = useMemo(
    () => (markets || []).find((m) => String(m.symbol || "").toUpperCase() === selectedSymbol),
    [markets, selectedSymbol]
  );

  // Fetch 500 Historical Candles + 24h Ticker Stats from Binance REST (with fallback)
  useEffect(() => {
    let active = true;
    setCandlesLoading(true);
    viewRef.current.rightOffset = 6;
    viewRef.current.yScaleZoom = 1;
    viewRef.current.yPanOffsetPx = 0;
    viewRef.current.crosshair = null;
    setIsManualYScale(false);
    setIsScrolledAway(false);

    const loadAll = async () => {
      let loadedCandles = null;
      for (const base of BINANCE_REST_BASES) {
        try {
          const [kRes, tRes] = await Promise.all([
            fetch(`${base}/klines?symbol=${selectedSymbol}USDT&interval=${apiInterval}&limit=500`, {
              cache: "no-store",
            }),
            fetch(`${base}/ticker/24hr?symbol=${selectedSymbol}USDT`, { cache: "no-store" }),
          ]);
          if (kRes.ok) {
            const rawK = await kRes.json();
            if (Array.isArray(rawK) && rawK.length > 5) {
              loadedCandles = rawK.map((k) => ({
                t: Number(k[0]),
                o: parseFloat(k[1]),
                h: parseFloat(k[2]),
                l: parseFloat(k[3]),
                c: parseFloat(k[4]),
                v: parseFloat(k[5]),
                q: parseFloat(k[7]),
              }));
            }
          }
          if (tRes.ok) {
            const td = await tRes.json();
            if (active && td && parseFloat(td.lastPrice) > 0) {
              setTicker24h({
                price: parseFloat(td.lastPrice),
                changePct: parseFloat(td.priceChangePercent || 0),
                high: parseFloat(td.highPrice || 0),
                low: parseFloat(td.lowPrice || 0),
                volBase: parseFloat(td.volume || 0),
                volQuote: parseFloat(td.quoteVolume || 0),
              });
            }
          }
          if (loadedCandles) break;
        } catch {
          /* try next endpoint */
        }
      }

      if (!active) return;
      if (!loadedCandles) {
        const seedPrice = Number(contextCoin?.current_price || 67250);
        loadedCandles = generateFallbackCandles(seedPrice, apiInterval, 260);
        const last = loadedCandles[loadedCandles.length - 1];
        setTicker24h((prev) =>
          prev.price > 0
            ? prev
            : {
                price: last.c,
                changePct: Number(contextCoin?.price_change_percentage_24h || 0.35),
                high: Number(contextCoin?.high_24h || last.c * 1.02),
                low: Number(contextCoin?.low_24h || last.c * 0.98),
                volBase: Number(contextCoin?.total_volume || 150000000) / Math.max(1, last.c),
                volQuote: Number(contextCoin?.total_volume || 150000000),
              }
        );
      }
      setCandles(loadedCandles);
      setCandlesLoading(false);
    };

    loadAll();
    return () => {
      active = false;
    };
  }, [selectedSymbol, apiInterval, contextCoin]);

  // Live WebSocket Streams: Kline + 24h Ticker + Depth10 + Recent Trades
  useEffect(() => {
    const symLow = `${selectedSymbol.toLowerCase()}usdt`;
    const streams = `${symLow}@kline_${apiInterval}/${symLow}@ticker/${symLow}@depth10@100ms/${symLow}@aggTrade`;
    let ws = null;
    let closed = false;
    let reconnectTimer = null;

    const connect = () => {
      if (closed) return;
      try {
        ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
        ws.onmessage = (ev) => {
          if (closed) return;
          try {
            const msg = JSON.parse(ev.data);
            const streamName = String(msg?.stream || "");
            const d = msg?.data;
            if (!d) return;

            if (streamName.includes("@kline_") && d.k) {
              const k = d.k;
              const liveCandle = {
                t: Number(k.t),
                o: parseFloat(k.o),
                h: parseFloat(k.h),
                l: parseFloat(k.l),
                c: parseFloat(k.c),
                v: parseFloat(k.v),
                q: parseFloat(k.q),
              };
              setCandles((prev) => {
                if (!prev.length) return [liveCandle];
                const last = prev[prev.length - 1];
                if (last.t === liveCandle.t) {
                  const next = prev.slice();
                  next[next.length - 1] = liveCandle;
                  return next;
                }
                if (liveCandle.t > last.t) {
                  return [...prev.slice(-599), liveCandle];
                }
                return prev;
              });
            } else if (streamName.endsWith("@ticker")) {
              const lp = parseFloat(d.c);
              if (lp > 0) {
                setTicker24h({
                  price: lp,
                  changePct: parseFloat(d.P || 0),
                  high: parseFloat(d.h || 0),
                  low: parseFloat(d.l || 0),
                  volBase: parseFloat(d.v || 0),
                  volQuote: parseFloat(d.q || 0),
                });
              }
            } else if (streamName.includes("@depth")) {
              if (Array.isArray(d.bids) && Array.isArray(d.asks)) {
                setOrderBook({
                  bids: d.bids.slice(0, 10).map(([p, q]) => ({ p: parseFloat(p), q: parseFloat(q) })),
                  asks: d.asks.slice(0, 10).map(([p, q]) => ({ p: parseFloat(p), q: parseFloat(q) })),
                });
              }
            } else if (streamName.endsWith("@aggTrade")) {
              const tr = {
                id: d.a || Date.now() + Math.random(),
                price: parseFloat(d.p),
                qty: parseFloat(d.q),
                isSell: Boolean(d.m),
                time: new Date(d.T || Date.now()).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                }),
              };
              setRecentTrades((prev) => [tr, ...prev.slice(0, 29)]);
            }
          } catch {
            /* ignore */
          }
        };
        ws.onclose = () => {
          if (!closed) reconnectTimer = window.setTimeout(connect, 4000);
        };
      } catch {
        /* ignore */
      }
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [selectedSymbol, apiInterval]);

  // Precompute all technical indicators whenever candles update
  const indicators = useMemo(() => computeIndicators(candles), [candles]);

  // Current candle countdown timer
  const countdownText = useMemo(() => {
    const ivSec = Math.max(60, Math.floor(intervalToMs(apiInterval) / 1000));
    const rem = ivSec - (nowSec % ivSec);
    return fmtCountdown(rem);
  }, [apiInterval, nowSec]);

  // Keep latest candles & dims accessible inside native touch listeners
  const latestDataRef = useRef({ candles: [], width: 380, height: 372, subIndicator: null });
  latestDataRef.current = {
    candles,
    width: canvasDims.width,
    height: canvasDims.height,
    subIndicator,
  };

  // Helper to clamp rightOffset within smooth bounds
  const clampRightOffset = useCallback((offset, totalCount, plotWidth, step) => {
    const visibleSlots = plotWidth / Math.max(2, step);
    const maxFutureBlank = Math.max(6, visibleSlots * 0.65);
    const minHistorical = -Math.max(0, totalCount - 4);
    return Math.max(minHistorical, Math.min(maxFutureBlank, offset));
  }, []);

  // Snap back to latest live candle smoothly
  const snapBackToLive = useCallback(() => {
    viewRef.current.rightOffset = 6;
    viewRef.current.yScaleZoom = 1;
    viewRef.current.yPanOffsetPx = 0;
    viewRef.current.crosshair = null;
    setIsManualYScale(false);
    setIsScrolledAway(false);
    setRenderTick((t) => t + 1);
  }, []);

  // ============================================================================
  // NATIVE NON-PASSIVE TOUCH + MOUSE GESTURE ENGINE (EXACT MEXC FEEL!)
  // ============================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const PRICE_AXIS_W = 68;
    const stopInertia = () => {
      if (gestureRef.current.inertiaRaf) {
        window.cancelAnimationFrame(gestureRef.current.inertiaRaf);
        gestureRef.current.inertiaRaf = null;
      }
    };
    const clearLongPress = () => {
      if (gestureRef.current.longPressTimer) {
        window.clearTimeout(gestureRef.current.longPressTimer);
        gestureRef.current.longPressTimer = null;
      }
    };

    const updateCrosshairAt = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { candles: arr, width } = latestDataRef.current;
      if (!arr.length) return;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const step = viewRef.current.candleStep;
      const rightEdgeIdx = arr.length - 1 + viewRef.current.rightOffset;
      const distFromRight = (plotW - x) / step;
      const idx = Math.max(0, Math.min(arr.length - 1, Math.round(rightEdgeIdx - distFromRight)));
      viewRef.current.crosshair = { index: idx, x: Math.min(plotW, Math.max(0, x)), y };
      setRenderTick((t) => t + 1);
    };

    const triggerRender = () => {
      setIsScrolledAway(viewRef.current.rightOffset < -1.5);
      setIsManualYScale(
        Math.abs(viewRef.current.yScaleZoom - 1) > 0.03 || Math.abs(viewRef.current.yPanOffsetPx) > 4
      );
      setRenderTick((t) => t + 1);
    };

    const onTouchStart = (e) => {
      stopInertia();
      clearLongPress();
      const rect = canvas.getBoundingClientRect();
      const g = gestureRef.current;
      const { candles: arr, width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);

      if (e.touches.length === 2) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dx = t1.clientX - t0.clientX;
        const dy = t1.clientY - t0.clientY;
        const dist = Math.hypot(dx, dy);
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const rightEdgeIdx = arr.length - 1 + viewRef.current.rightOffset;
        const anchorIdx = rightEdgeIdx - (plotW - midX) / viewRef.current.candleStep;

        g.mode = "pinch";
        g.pinchStartDist = Math.max(10, dist);
        g.pinchStartStep = viewRef.current.candleStep;
        g.pinchStartMidX = midX;
        g.pinchAnchorIndex = anchorIdx;
        g.pinchStartDistY = Math.max(12, Math.abs(dy));
        g.pinchStartYScale = viewRef.current.yScaleZoom;
        viewRef.current.crosshair = null;
        return;
      }

      if (e.touches.length === 1) {
        e.preventDefault();
        const t0 = e.touches[0];
        const localX = t0.clientX - rect.left;
        const localY = t0.clientY - rect.top;

        // Check tap on floating "Live Price ->" snap pill if scrolled away
        if (viewRef.current.rightOffset < -1.5 && localX > plotW - 115 && localX < plotW - 4 && localY > 60 && localY < 260) {
          // Will confirm on touchend if no drag
        }

        // Double tap resets auto-scale & live view
        const now = Date.now();
        if (now - g.lastTapTime < 280) {
          g.lastTapTime = 0;
          snapBackToLive();
          return;
        }
        g.lastTapTime = now;

        g.startX = t0.clientX;
        g.startY = t0.clientY;
        g.lastX = t0.clientX;
        g.lastTime = performance.now();
        g.velocityX = 0;
        g.moved = false;
        g.startRightOffset = viewRef.current.rightOffset;
        g.startYPan = viewRef.current.yPanOffsetPx;
        g.startYScale = viewRef.current.yScaleZoom;

        if (localX >= plotW) {
          g.mode = "yscale";
        } else {
          g.mode = "pan";
          // Long press activates MEXC crosshair OHLC inspector
          g.longPressTimer = window.setTimeout(() => {
            if (!g.moved) {
              g.mode = "crosshair";
              updateCrosshairAt(t0.clientX, t0.clientY);
              if (navigator.vibrate) {
                try {
                  navigator.vibrate(14);
                } catch {
                  /* ignore */
                }
              }
            }
          }, 260);
        }
      }
    };

    const onTouchMove = (e) => {
      const g = gestureRef.current;
      const rect = canvas.getBoundingClientRect();
      const { candles: arr, width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);

      if (e.touches.length === 2) {
        e.preventDefault();
        clearLongPress();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dx = t1.clientX - t0.clientX;
        const dy = t1.clientY - t0.clientY;
        const dist = Math.hypot(dx, dy);
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;

        if (g.mode !== "pinch") {
          const rightEdgeIdx = arr.length - 1 + viewRef.current.rightOffset;
          g.mode = "pinch";
          g.pinchStartDist = Math.max(10, dist);
          g.pinchStartStep = viewRef.current.candleStep;
          g.pinchStartMidX = midX;
          g.pinchAnchorIndex = rightEdgeIdx - (plotW - midX) / viewRef.current.candleStep;
          g.pinchStartDistY = Math.max(12, Math.abs(dy));
          g.pinchStartYScale = viewRef.current.yScaleZoom;
        }

        const scaleRatio = dist / Math.max(10, g.pinchStartDist);
        const nextStep = Math.max(2.4, Math.min(46, g.pinchStartStep * scaleRatio));
        viewRef.current.candleStep = nextStep;

        // Keep exact candle under two-finger midpoint locked in place while zooming + allow simultaneous pan!
        const nextRightEdge = g.pinchAnchorIndex + (plotW - midX) / nextStep;
        const rawOffset = nextRightEdge - (arr.length - 1);
        viewRef.current.rightOffset = clampRightOffset(rawOffset, arr.length, plotW, nextStep);

        // If user pinches predominantly vertically, also scale Y-axis smoothly
        if (Math.abs(dy) > Math.abs(dx) * 1.45 && g.pinchStartDistY > 24) {
          const yRatio = Math.max(0.45, Math.min(3.5, g.pinchStartYScale * (Math.abs(dy) / g.pinchStartDistY)));
          viewRef.current.yScaleZoom = yRatio;
        }
        triggerRender();
        return;
      }

      if (e.touches.length === 1) {
        e.preventDefault();
        const t0 = e.touches[0];
        const dx = t0.clientX - g.startX;
        const dy = t0.clientY - g.startY;

        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
          g.moved = true;
          clearLongPress();
        }

        if (g.mode === "crosshair") {
          updateCrosshairAt(t0.clientX, t0.clientY);
          return;
        }

        if (g.mode === "yscale") {
          const zoomFactor = Math.exp(-dy * 0.006);
          viewRef.current.yScaleZoom = Math.max(0.35, Math.min(4.0, g.startYScale * zoomFactor));
          triggerRender();
          return;
        }

        if (g.mode === "pan") {
          const now = performance.now();
          const dt = Math.max(8, now - g.lastTime);
          const stepDx = t0.clientX - g.lastX;
          g.velocityX = stepDx / dt; // px per ms
          g.lastX = t0.clientX;
          g.lastTime = now;

          // Dragging right reveals older history (decreases rightOffset); dragging left reveals newer/future space!
          const deltaCandles = dx / viewRef.current.candleStep;
          const nextOff = clampRightOffset(g.startRightOffset - deltaCandles, arr.length, plotW, viewRef.current.candleStep);
          viewRef.current.rightOffset = nextOff;

          // Allow free vertical pan when zoomed vertically or dragging sharply up/down
          if (Math.abs(viewRef.current.yScaleZoom - 1) > 0.04 || Math.abs(dy) > 28) {
            viewRef.current.yPanOffsetPx = Math.max(-180, Math.min(180, g.startYPan + dy));
          }
          viewRef.current.crosshair = null;
          triggerRender();
        }
      }
    };

    const onTouchEnd = (e) => {
      clearLongPress();
      const g = gestureRef.current;
      const { candles: arr, width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);

      if (e.touches.length === 1 && g.mode === "pinch") {
        // Seamlessly transition from pinch back to 1-finger pan without jumping
        const t0 = e.touches[0];
        g.mode = "pan";
        g.startX = t0.clientX;
        g.startY = t0.clientY;
        g.lastX = t0.clientX;
        g.startRightOffset = viewRef.current.rightOffset;
        g.startYPan = viewRef.current.yPanOffsetPx;
        return;
      }

      if (e.touches.length === 0) {
        // If quick tap while crosshair is active -> dismiss crosshair
        if (!g.moved && viewRef.current.crosshair && g.mode !== "crosshair") {
          viewRef.current.crosshair = null;
          triggerRender();
        } else if (g.mode === "pan" && Math.abs(g.velocityX) > 0.18) {
          // Smooth kinetic inertia glide like native MEXC
          let vel = g.velocityX * 16; // px per frame
          const stepInertia = () => {
            vel *= 0.92;
            if (Math.abs(vel) < 0.35) {
              g.inertiaRaf = null;
              return;
            }
            const nextOff = clampRightOffset(
              viewRef.current.rightOffset - vel / viewRef.current.candleStep,
              arr.length,
              plotW,
              viewRef.current.candleStep
            );
            viewRef.current.rightOffset = nextOff;
            triggerRender();
            g.inertiaRaf = window.requestAnimationFrame(stepInertia);
          };
          g.inertiaRaf = window.requestAnimationFrame(stepInertia);
        }
        g.mode = "none";
      }
    };

    // Desktop Mouse Pan + Wheel Zoom
    const onMouseDown = (e) => {
      stopInertia();
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const { width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const g = gestureRef.current;
      g.mode = localX >= plotW ? "yscale" : "pan";
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.startRightOffset = viewRef.current.rightOffset;
      g.startYPan = viewRef.current.yPanOffsetPx;
      g.startYScale = viewRef.current.yScaleZoom;
      g.moved = false;
    };

    const onMouseMove = (e) => {
      const g = gestureRef.current;
      if (g.mode === "none") return;
      const { candles: arr, width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) g.moved = true;

      if (g.mode === "yscale") {
        const zoomFactor = Math.exp(-dy * 0.006);
        viewRef.current.yScaleZoom = Math.max(0.35, Math.min(4.0, g.startYScale * zoomFactor));
        triggerRender();
      } else if (g.mode === "pan") {
        const nextOff = clampRightOffset(
          g.startRightOffset - dx / viewRef.current.candleStep,
          arr.length,
          plotW,
          viewRef.current.candleStep
        );
        viewRef.current.rightOffset = nextOff;
        if (Math.abs(viewRef.current.yScaleZoom - 1) > 0.04) {
          viewRef.current.yPanOffsetPx = Math.max(-180, Math.min(180, g.startYPan + dy));
        }
        viewRef.current.crosshair = null;
        triggerRender();
      }
    };

    const onMouseUp = () => {
      gestureRef.current.mode = "none";
    };

    const onWheel = (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const { candles: arr, width } = latestDataRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const oldStep = viewRef.current.candleStep;
      const rightEdgeIdx = arr.length - 1 + viewRef.current.rightOffset;
      const anchorIdx = rightEdgeIdx - (plotW - mouseX) / oldStep;

      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      const nextStep = Math.max(2.4, Math.min(46, oldStep * factor));
      viewRef.current.candleStep = nextStep;
      const nextRightEdge = anchorIdx + (plotW - mouseX) / nextStep;
      viewRef.current.rightOffset = clampRightOffset(nextRightEdge - (arr.length - 1), arr.length, plotW, nextStep);
      triggerRender();
    };

    canvas.addEventListener("touchstart", onTouchStart, { passive: false });
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    canvas.addEventListener("touchend", onTouchEnd, { passive: false });
    canvas.addEventListener("touchcancel", onTouchEnd, { passive: false });
    canvas.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      stopInertia();
      clearLongPress();
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchmove", onTouchMove);
      canvas.removeEventListener("touchend", onTouchEnd);
      canvas.removeEventListener("touchcancel", onTouchEnd);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [clampRightOffset, snapBackToLive, primaryTab]);

  // ============================================================================
  // HIGH-DPI CANVAS RENDERER (CANDLES, LINE, INDICATORS, HIGH/LOW TAGS, CROSSHAIR)
  // ============================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || primaryTab !== "markets") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = canvasDims.width;
    const H = canvasDims.height;
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Theme-aware colors
    const bgCol = isDark ? "#0B0E14" : "#FFFFFF";
    const gridCol = isDark ? "rgba(255,255,255,0.045)" : "rgba(15,23,42,0.07)";
    const textMuted = isDark ? "#6E7A91" : "#64748B";
    const textStrong = isDark ? "#F1F5F9" : "#0F172A";
    const greenCol = "#16C784";
    const redCol = "#F6465D";

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    const PRICE_AXIS_W = 68;
    const TIME_AXIS_H = 22;
    const TOP_PAD = 18;
    const SUB_H = subIndicator ? 84 : 0;
    const plotW = Math.max(80, W - PRICE_AXIS_W);
    const mainH = Math.max(160, H - TIME_AXIS_H - SUB_H - TOP_PAD);
    const mainBottom = TOP_PAD + mainH;

    if (!candles.length) {
      ctx.fillStyle = textMuted;
      ctx.font = "600 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(candlesLoading ? "جارٍ تحميل الشارت الحي..." : "لا توجد بيانات", plotW / 2, H / 2);
      return;
    }

    const step = viewRef.current.candleStep;
    const rightEdgeIdx = candles.length - 1 + viewRef.current.rightOffset;
    const idxToX = (idx) => plotW - (rightEdgeIdx - idx) * step;

    const firstVis = Math.max(0, Math.floor(rightEdgeIdx - plotW / step) - 1);
    const lastVis = Math.min(candles.length - 1, Math.ceil(rightEdgeIdx) + 1);

    // Compute visible price min/max
    let visMax = -Infinity;
    let visMin = Infinity;
    let highIdx = firstVis;
    let lowIdx = firstVis;
    for (let i = firstVis; i <= lastVis; i += 1) {
      const c = candles[i];
      if (!c) continue;
      if (c.h > visMax) {
        visMax = c.h;
        highIdx = i;
      }
      if (c.l < visMin) {
        visMin = c.l;
        lowIdx = i;
      }
      if (mainOverlay === "BOLL") {
        if (indicators.bollUp[i] && indicators.bollUp[i] > visMax) visMax = indicators.bollUp[i];
        if (indicators.bollDn[i] && indicators.bollDn[i] < visMin) visMin = indicators.bollDn[i];
      }
    }
    if (!Number.isFinite(visMax) || !Number.isFinite(visMin) || visMax <= visMin) {
      const fallbackP = candles[candles.length - 1]?.c || 100;
      visMax = fallbackP * 1.02;
      visMin = fallbackP * 0.98;
    }

    // Apply padding + manual Y-scale & Y-pan
    const rawSpan = visMax - visMin;
    const midP = (visMax + visMin) / 2;
    const scaledSpan = (rawSpan * 1.18) / Math.max(0.3, viewRef.current.yScaleZoom);
    const panPriceDelta = (viewRef.current.yPanOffsetPx / mainH) * scaledSpan;
    const topPrice = midP + scaledSpan / 2 + panPriceDelta;
    const botPrice = midP - scaledSpan / 2 + panPriceDelta;
    const priceToY = (p) => TOP_PAD + ((topPrice - p) / Math.max(1e-9, topPrice - botPrice)) * mainH;
    const yToPrice = (y) => topPrice - ((y - TOP_PAD) / mainH) * (topPrice - botPrice);

    // 1. Horizontal Gridlines + Y-axis labels
    const yTicks = 5;
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    ctx.font = "500 10.5px monospace";
    ctx.textAlign = "left";
    for (let i = 0; i <= yTicks; i += 1) {
      const y = TOP_PAD + (mainH / yTicks) * i;
      const pVal = topPrice - ((topPrice - botPrice) / yTicks) * i;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(plotW, Math.round(y) + 0.5);
      ctx.stroke();

      ctx.fillStyle = textMuted;
      ctx.fillText(fmtChartPrice(convertVal(pVal)), plotW + 5, y + 3.5);
    }

    // 2. Vertical Gridlines + X-axis timestamps
    const labelEveryPx = 92;
    const stepCandles = Math.max(1, Math.round(labelEveryPx / step));
    ctx.textAlign = "center";
    for (let i = Math.floor(firstVis / stepCandles) * stepCandles; i <= lastVis; i += stepCandles) {
      if (i < 0 || i >= candles.length) continue;
      const x = idxToX(i);
      if (x < 24 || x > plotW - 18) continue;
      ctx.strokeStyle = gridCol;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, TOP_PAD);
      ctx.lineTo(Math.round(x) + 0.5, H - TIME_AXIS_H);
      ctx.stroke();

      ctx.fillStyle = textMuted;
      ctx.font = "500 10px monospace";
      ctx.fillText(fmtAxisDate(candles[i].t, apiInterval), x, H - 6);
    }

    // 3. Subtle AuraX Watermark centered behind candles (just like MEXC!)
    if (showWatermark) {
      ctx.save();
      ctx.fillStyle = isDark ? "rgba(255,255,255,0.035)" : "rgba(15,23,42,0.04)";
      ctx.font = "900 28px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("AuraX", plotW / 2, TOP_PAD + mainH * 0.54);
      ctx.restore();
    }

    // Clip main plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_PAD, plotW, mainH);
    ctx.clip();

    // 4. Draw Either Line/Area Mode ("الخط") OR Candlesticks
    if (intervalId === "line") {
      ctx.beginPath();
      let started = false;
      let firstX = 0;
      let lastX = 0;
      for (let i = firstVis; i <= lastVis; i += 1) {
        const x = idxToX(i);
        const y = priceToY(candles[i].c);
        if (!started) {
          ctx.moveTo(x, y);
          firstX = x;
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
        lastX = x;
      }
      ctx.strokeStyle = "#3B82F6";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (started) {
        ctx.lineTo(lastX, mainBottom);
        ctx.lineTo(firstX, mainBottom);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, TOP_PAD, 0, mainBottom);
        grad.addColorStop(0, "rgba(59,130,246,0.28)");
        grad.addColorStop(1, "rgba(59,130,246,0.0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
    } else {
      const bodyW = Math.max(1.4, Math.min(28, step * 0.68));
      for (let i = firstVis; i <= lastVis; i += 1) {
        const c = candles[i];
        const x = idxToX(i);
        const yH = priceToY(c.h);
        const yL = priceToY(c.l);
        const yO = priceToY(c.o);
        const yC = priceToY(c.c);
        const isUp = c.c >= c.o;
        const col = isUp ? greenCol : redCol;

        // Wick
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, yH);
        ctx.lineTo(Math.round(x) + 0.5, yL);
        ctx.stroke();

        // Body
        const bTop = Math.min(yO, yC);
        const bH = Math.max(1.2, Math.abs(yC - yO));
        ctx.fillStyle = col;
        ctx.fillRect(x - bodyW / 2, bTop, bodyW, bH);
      }
    }

    // 5. Main Overlay Indicators (MA, EMA, BOLL, SAR)
    const drawLineSeries = (series, color) => {
      ctx.beginPath();
      let started = false;
      for (let i = firstVis; i <= lastVis; i += 1) {
        const v = series[i];
        if (v == null || !Number.isFinite(v)) continue;
        const x = idxToX(i);
        const y = priceToY(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    };

    if (mainOverlay === "MA") {
      drawLineSeries(indicators.ma5, "#F5B942");
      drawLineSeries(indicators.ma10, "#EC4899");
      drawLineSeries(indicators.ma30, "#8B5CF6");
    } else if (mainOverlay === "EMA") {
      drawLineSeries(indicators.ema7, "#F5B942");
      drawLineSeries(indicators.ema25, "#38BDF8");
      drawLineSeries(indicators.ema99, "#A855F7");
    } else if (mainOverlay === "BOLL") {
      drawLineSeries(indicators.bollUp, "#F5B942");
      drawLineSeries(indicators.bollMid, "#EC4899");
      drawLineSeries(indicators.bollDn, "#8B5CF6");
    } else if (mainOverlay === "SAR") {
      for (let i = firstVis; i <= lastVis; i += 1) {
        const item = indicators.sar[i];
        if (!item) continue;
        ctx.fillStyle = item.bull ? greenCol : redCol;
        ctx.beginPath();
        ctx.arc(idxToX(i), priceToY(item.val), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Visible High & Low Callout Pointers (EXACT MEXC video detail: 50,694.62 & 47,701.51!)
    if (showHighLowTags && candles[highIdx] && candles[lowIdx]) {
      const drawCallout = (idx, priceVal, isHigh) => {
        const x = idxToX(idx);
        const y = priceToY(priceVal);
        const label = fmtChartPrice(convertVal(priceVal));
        const goLeft = x > plotW * 0.52;
        const lineEnd = goLeft ? x - 18 : x + 18;
        ctx.strokeStyle = isDark ? "rgba(255,255,255,0.55)" : "rgba(15,23,42,0.55)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(lineEnd, y);
        ctx.stroke();

        ctx.fillStyle = textStrong;
        ctx.font = "600 10.5px monospace";
        ctx.textAlign = goLeft ? "right" : "left";
        ctx.fillText(label, goLeft ? lineEnd - 3 : lineEnd + 3, y + (isHigh ? 3 : 3.5));
      };
      drawCallout(highIdx, candles[highIdx].h, true);
      if (lowIdx !== highIdx) {
        drawCallout(lowIdx, candles[lowIdx].l, false);
      }
    }

    // 7. Live Last Price Horizontal Dashed Line
    const lastCandle = candles[candles.length - 1];
    const liveP = ticker24h.price > 0 ? ticker24h.price : lastCandle.c;
    const liveY = Math.max(TOP_PAD + 10, Math.min(mainBottom - 10, priceToY(liveP)));
    const liveIsUp = lastCandle.c >= lastCandle.o;
    const liveCol = liveIsUp ? greenCol : redCol;

    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = liveCol;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(liveY) + 0.5);
    ctx.lineTo(plotW, Math.round(liveY) + 0.5);
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // End main plot clip

    // 8. Live Price Tag on Y-Axis WITH Candle Countdown Timer (EXACT MEXC video!)
    if (viewRef.current.rightOffset >= -1.5) {
      const boxH = 29;
      const boxY = Math.max(TOP_PAD, Math.min(mainBottom - boxH, liveY - boxH / 2));
      ctx.fillStyle = isDark ? "#131C1B" : "#ECFDF5";
      ctx.strokeStyle = liveCol;
      ctx.lineWidth = 1;
      drawRoundRect(ctx, plotW + 2, boxY, PRICE_AXIS_W - 4, boxH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = liveCol;
      ctx.font = "700 10.5px monospace";
      ctx.textAlign = "center";
      ctx.fillText(fmtChartPrice(convertVal(liveP)), plotW + PRICE_AXIS_W / 2, boxY + 12);
      ctx.font = "600 9.5px monospace";
      ctx.fillText(countdownText, plotW + PRICE_AXIS_W / 2, boxY + 24);
    }

    // 9. Sub-Pane Technical Indicator (VOL, MAVOL, MACD, KDJ, RSI)
    if (subIndicator) {
      const subTop = mainBottom + 4;
      const subBot = H - TIME_AXIS_H - 4;
      const subH = Math.max(40, subBot - subTop);

      ctx.strokeStyle = gridCol;
      ctx.beginPath();
      ctx.moveTo(0, subTop - 2);
      ctx.lineTo(W, subTop - 2);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, subTop, plotW, subH);
      ctx.clip();

      const barW = Math.max(1.4, Math.min(24, step * 0.65));

      if (subIndicator === "VOL" || subIndicator === "MAVOL") {
        let maxV = 0.0001;
        for (let i = firstVis; i <= lastVis; i += 1) {
          if (candles[i].v > maxV) maxV = candles[i].v;
        }
        for (let i = firstVis; i <= lastVis; i += 1) {
          const c = candles[i];
          const bh = (c.v / maxV) * (subH - 14);
          ctx.fillStyle = c.c >= c.o ? "rgba(22,199,132,0.58)" : "rgba(246,70,93,0.58)";
          ctx.fillRect(idxToX(i) - barW / 2, subBot - bh, barW, bh);
        }
        if (subIndicator === "MAVOL") {
          const drawVolLine = (arr, color) => {
            ctx.beginPath();
            let st = false;
            for (let i = firstVis; i <= lastVis; i += 1) {
              if (arr[i] == null) continue;
              const x = idxToX(i);
              const y = subBot - (arr[i] / maxV) * (subH - 14);
              if (!st) {
                ctx.moveTo(x, y);
                st = true;
              } else {
                ctx.lineTo(x, y);
              }
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          };
          drawVolLine(indicators.volMa5, "#F5B942");
          drawVolLine(indicators.volMa10, "#EC4899");
        }
      } else if (subIndicator === "MACD") {
        let maxAbs = 0.0001;
        for (let i = firstVis; i <= lastVis; i += 1) {
          maxAbs = Math.max(
            maxAbs,
            Math.abs(indicators.dif[i] || 0),
            Math.abs(indicators.dea[i] || 0),
            Math.abs(indicators.macdBar[i] || 0)
          );
        }
        const midY = subTop + subH / 2;
        for (let i = firstVis; i <= lastVis; i += 1) {
          const val = indicators.macdBar[i] || 0;
          const bh = (Math.abs(val) / maxAbs) * (subH * 0.42);
          ctx.fillStyle = val >= 0 ? "rgba(22,199,132,0.65)" : "rgba(246,70,93,0.65)";
          ctx.fillRect(idxToX(i) - barW / 2, val >= 0 ? midY - bh : midY, barW, bh);
        }
        const drawSubL = (arr, color) => {
          ctx.beginPath();
          for (let i = firstVis; i <= lastVis; i += 1) {
            const x = idxToX(i);
            const y = midY - ((arr[i] || 0) / maxAbs) * (subH * 0.42);
            if (i === firstVis) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        };
        drawSubL(indicators.dif, "#F5B942");
        drawSubL(indicators.dea, "#EC4899");
      } else if (subIndicator === "KDJ" || subIndicator === "RSI") {
        const seriesList =
          subIndicator === "KDJ"
            ? [
                [indicators.kArr, "#F5B942"],
                [indicators.dArr, "#EC4899"],
                [indicators.jArr, "#8B5CF6"],
              ]
            : [
                [indicators.rsi6, "#F5B942"],
                [indicators.rsi12, "#38BDF8"],
              ];
        seriesList.forEach(([arr, color]) => {
          ctx.beginPath();
          for (let i = firstVis; i <= lastVis; i += 1) {
            const clamped = Math.max(0, Math.min(100, arr[i] ?? 50));
            const x = idxToX(i);
            const y = subBot - (clamped / 100) * (subH - 12);
            if (i === firstVis) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.15;
          ctx.stroke();
        });
      }
      ctx.restore();
    }

    // 10. Top Overlay Legend Values (MA5 / MA10 / MA30 or EMA or BOLL)
    const refIdx = viewRef.current.crosshair ? viewRef.current.crosshair.index : candles.length - 1;
    ctx.font = "600 9.5px monospace";
    ctx.textAlign = "left";
    if (mainOverlay === "MA") {
      const m5 = indicators.ma5[refIdx];
      const m10 = indicators.ma10[refIdx];
      const m30 = indicators.ma30[refIdx];
      ctx.fillStyle = "#F5B942";
      ctx.fillText(`MA5:${m5 ? fmtChartPrice(convertVal(m5)) : "--"}`, 6, 12);
      ctx.fillStyle = "#EC4899";
      ctx.fillText(`MA10:${m10 ? fmtChartPrice(convertVal(m10)) : "--"}`, 98, 12);
      ctx.fillStyle = "#8B5CF6";
      ctx.fillText(`MA30:${m30 ? fmtChartPrice(convertVal(m30)) : "--"}`, 194, 12);
    } else if (mainOverlay === "EMA") {
      ctx.fillStyle = "#F5B942";
      ctx.fillText(`EMA7:${fmtChartPrice(convertVal(indicators.ema7[refIdx]))}`, 6, 12);
      ctx.fillStyle = "#38BDF8";
      ctx.fillText(`EMA25:${fmtChartPrice(convertVal(indicators.ema25[refIdx]))}`, 106, 12);
    } else if (mainOverlay === "BOLL") {
      ctx.fillStyle = "#F5B942";
      ctx.fillText(`UP:${fmtChartPrice(convertVal(indicators.bollUp[refIdx]))}`, 6, 12);
      ctx.fillStyle = "#EC4899";
      ctx.fillText(`MB:${fmtChartPrice(convertVal(indicators.bollMid[refIdx]))}`, 100, 12);
      ctx.fillStyle = "#8B5CF6";
      ctx.fillText(`DN:${fmtChartPrice(convertVal(indicators.bollDn[refIdx]))}`, 194, 12);
    }

    // 11. EXACT MEXC CROSSHAIR & OHLC TOOLTIP (Frame 00:05!)
    const ch = viewRef.current.crosshair;
    if (ch && candles[ch.index]) {
      const c = candles[ch.index];
      const cx = idxToX(ch.index);
      const cy = Math.max(TOP_PAD, Math.min(mainBottom, ch.y));
      const chPrice = yToPrice(cy);
      const pctFromLive = liveP > 0 ? ((chPrice - liveP) / liveP) * 100 : 0;

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.45)" : "rgba(15,23,42,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(cx) + 0.5, TOP_PAD);
      ctx.lineTo(Math.round(cx) + 0.5, H - TIME_AXIS_H);
      ctx.moveTo(0, Math.round(cy) + 0.5);
      ctx.lineTo(plotW, Math.round(cy) + 0.5);
      ctx.stroke();
      ctx.restore();

      // White Highlighted Y-Axis Price + % Pill
      const yBoxH = 26;
      const yBoxTop = Math.max(TOP_PAD, Math.min(mainBottom - yBoxH, cy - yBoxH / 2));
      ctx.fillStyle = isDark ? "#FFFFFF" : "#0F172A";
      drawRoundRect(ctx, plotW + 2, yBoxTop, PRICE_AXIS_W - 4, yBoxH, 4);
      ctx.fill();
      ctx.fillStyle = isDark ? "#0B0E14" : "#FFFFFF";
      ctx.font = "700 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(fmtChartPrice(convertVal(chPrice)), plotW + PRICE_AXIS_W / 2, yBoxTop + 11);
      ctx.font = "600 9px monospace";
      ctx.fillText(`${pctFromLive >= 0 ? "+" : ""}${pctFromLive.toFixed(2)}%`, plotW + PRICE_AXIS_W / 2, yBoxTop + 22);

      // White Highlighted X-Axis Time Pill
      const timeStr = fmtAxisDate(c.t, apiInterval);
      const tBoxW = 86;
      const tBoxX = Math.max(2, Math.min(plotW - tBoxW - 2, cx - tBoxW / 2));
      ctx.fillStyle = isDark ? "#FFFFFF" : "#0F172A";
      drawRoundRect(ctx, tBoxX, H - TIME_AXIS_H + 2, tBoxW, 18, 4);
      ctx.fill();
      ctx.fillStyle = isDark ? "#0B0E14" : "#FFFFFF";
      ctx.font = "700 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(timeStr, tBoxX + tBoxW / 2, H - 8);

      // Floating OHLC Arabic Card (Top-Left or Top-Right away from finger!)
      const cardW = 148;
      const cardH = 146;
      const cardX = cx > plotW * 0.48 ? 8 : Math.max(8, plotW - cardW - 8);
      const cardY = TOP_PAD + 8;

      ctx.fillStyle = isDark ? "rgba(18, 22, 31, 0.94)" : "rgba(255, 255, 255, 0.96)";
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.15)";
      ctx.lineWidth = 1;
      drawRoundRect(ctx, cardX, cardY, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      const chgDiff = c.c - c.o;
      const chgPctVal = c.o > 0 ? (chgDiff / c.o) * 100 : 0;
      const ampPct = c.l > 0 ? ((c.h - c.l) / c.l) * 100 : 0;
      const rows = [
        ["الوقت", fmtTooltipDate(c.t), textStrong],
        ["الفتح", fmtChartPrice(convertVal(c.o)), textStrong],
        ["عالي", fmtChartPrice(convertVal(c.h)), textStrong],
        ["المنخفض", fmtChartPrice(convertVal(c.l)), textStrong],
        ["اغلاق", fmtChartPrice(convertVal(c.c)), textStrong],
        ["التغيير", `${chgDiff >= 0 ? "+" : ""}${fmtChartPrice(convertVal(Math.abs(chgDiff)))}`, chgDiff >= 0 ? greenCol : redCol],
        ["تغيير", `${chgPctVal >= 0 ? "+" : ""}${chgPctVal.toFixed(2)}%`, chgDiff >= 0 ? greenCol : redCol],
        ["السعة", `${ampPct.toFixed(2)}%`, textStrong],
        ["الحجم", fmtCompactVol(c.v), textStrong],
      ];

      rows.forEach(([lbl, val, col], rIdx) => {
        const ry = cardY + 15 + rIdx * 15;
        ctx.font = "600 10px sans-serif";
        ctx.fillStyle = textMuted;
        ctx.textAlign = "right";
        ctx.fillText(lbl, cardX + cardW - 8, ry);
        ctx.font = "700 10px monospace";
        ctx.fillStyle = col;
        ctx.textAlign = "left";
        ctx.fillText(val, cardX + 8, ry);
      });
    }
  }, [
    candles,
    candlesLoading,
    canvasDims,
    indicators,
    intervalId,
    apiInterval,
    mainOverlay,
    subIndicator,
    ticker24h.price,
    countdownText,
    convertVal,
    isDark,
    showWatermark,
    showHighLowTags,
    primaryTab,
    renderTick,
  ]);

  // Toggle favorite in localStorage
  const handleToggleFav = () => {
    const next = !isFavorite;
    setIsFavorite(next);
    try {
      const saved = JSON.parse(localStorage.getItem("aurax_markets_favorites_v2") || "null") || {
        spot: [],
        futures: [],
        cfd: [],
      };
      const curSpot = Array.isArray(saved.spot) ? saved.spot : [];
      saved.spot = next
        ? Array.from(new Set([...curSpot, selectedSymbol]))
        : curSpot.filter((s) => s !== selectedSymbol);
      localStorage.setItem("aurax_markets_favorites_v2", JSON.stringify(saved));
    } catch {
      /* ignore */
    }
    toast.success(next ? `تمت إضافة ${selectedSymbol} إلى المفضلة` : `تمت إزالة ${selectedSymbol} من المفضلة`);
  };

  // Price Alert save
  const handleSaveAlert = () => {
    const target = parseFloat(alertTargetPrice);
    if (!Number.isFinite(target) || target <= 0) {
      toast.error("أدخل سعراً مستهدفاً صحيحاً");
      return;
    }
    const rec = {
      id: `al_${Date.now()}`,
      symbol: selectedSymbol,
      price: target,
      createdAt: new Date().toLocaleTimeString("ar-EG"),
    };
    const next = [rec, ...alertsList];
    setAlertsList(next);
    try {
      localStorage.setItem("aurax_price_alerts_v1", JSON.stringify(next));
    } catch {
      /* ignore */
    }
    toast.success(`تم تفعيل تنبيه السعر على ${selectedSymbol} عند ${target}`);
    setAlertTargetPrice("");
    setShowAlertModal(false);
  };

  // Share chart summary
  const handleShareChart = async () => {
    const txt = `AuraX | ${pairLabel}: ${fmtChartPrice(convertVal(ticker24h.price))} (${
      ticker24h.changePct >= 0 ? "+" : ""
    }${ticker24h.changePct.toFixed(2)}%)`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `AuraX ${pairLabel}`, text: txt });
        return;
      } catch {
        /* fallback */
      }
    }
    try {
      await navigator.clipboard.writeText(txt);
      toast.success("تم نسخ ملخص الشارت للمشاركة");
    } catch {
      toast.info(txt);
    }
  };

  // Filtered pair list for pair selector
  const filteredPairs = useMemo(() => {
    const q = pairSearch.trim().toLowerCase();
    const list = (markets || []).filter((m) => {
      const sym = String(m.symbol || "").toUpperCase();
      if (!sym || sym === "USDT" || sym === "USDC") return false;
      if (!q) return true;
      return sym.toLowerCase().includes(q) || String(m.name || "").toLowerCase().includes(q);
    });
    return list.slice(0, 80);
  }, [markets, pairSearch]);

  // AI Analysis summary computed dynamically from real candles & RSI/MACD!
  const aiAnalysis = useMemo(() => {
    const lastIdx = candles.length - 1;
    if (lastIdx < 5) {
      return {
        bias: "محايد",
        rsiVal: 50,
        support: ticker24h.low || 0,
        resistance: ticker24h.high || 0,
        summary: "جارٍ تجميع بيانات الشموع لتحليل الاتجاه ومستويات الدعم والمقاومة.",
      };
    }
    const rsiVal = Number(indicators.rsi12[lastIdx] ?? 50);
    const macdVal = Number(indicators.macdBar[lastIdx] ?? 0);
    const recentSlice = candles.slice(-40);
    const sup = Math.min(...recentSlice.map((c) => c.l));
    const res = Math.max(...recentSlice.map((c) => c.h));
    const bias =
      rsiVal > 62 && macdVal > 0
        ? "صاعد قوي"
        : rsiVal < 38 && macdVal < 0
        ? "ضغط بيعي / تشبع بيعي"
        : macdVal >= 0
        ? "ميل إيجابي متوازن"
        : "تذبذب هابط حذر";
    const summary = `يتداول ${selectedSymbol} حالياً عند ${fmtChartPrice(
      convertVal(ticker24h.price)
    )} ${quoteLabel} بمؤشر قوة نسبية RSI(12) = ${rsiVal.toFixed(1)}. أقرب دعم فني على إطار ${apiInterval} عند ${fmtChartPrice(
      convertVal(sup)
    )} وأقرب مقاومة عند ${fmtChartPrice(convertVal(res))}.`;
    return { bias, rsiVal, support: sup, resistance: res, summary };
  }, [candles, indicators.rsi12, indicators.macdBar, ticker24h, selectedSymbol, convertVal, quoteLabel, apiInterval]);

  // Order book max volumes for depth bars
  const maxBookQty = useMemo(() => {
    const allQ = [...orderBook.bids, ...orderBook.asks].map((r) => r.q);
    return Math.max(0.0001, ...allQ);
  }, [orderBook]);

  const bidAskRatio = useMemo(() => {
    const bSum = orderBook.bids.reduce((s, r) => s + r.q, 0);
    const aSum = orderBook.asks.reduce((s, r) => s + r.q, 0);
    const tot = bSum + aSum;
    if (tot <= 0) return { buy: 52, sell: 48 };
    const buy = Math.round((bSum / tot) * 100);
    return { buy, sell: 100 - buy };
  }, [orderBook]);

  const isPriceUp = ticker24h.changePct >= 0;
  const liveDispPrice = convertVal(ticker24h.price || candles[candles.length - 1]?.c || 0);
  const activeMoreIv = MORE_INTERVALS.find((x) => x.id === intervalId);

  return (
    <div
      dir="rtl"
      style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
      className={`${
        isFullscreen ? "fixed inset-0 z-[1020] overflow-y-auto" : "min-h-[100dvh] pb-[106px]"
      } w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] select-none`}
    >
      <div className="max-w-[580px] mx-auto">
        {/* ================================================================== */}
        {/* 1. EXACT MEXC TOP HEADER (> BTC/USDT ▾   |   ↻ ☆ ↗)               */}
        {/* ================================================================== */}
        <header className="px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => (isFullscreen ? setIsFullscreen(false) : navigate(-1))}
              aria-label="رجوع"
              className="p-1 -mr-1 text-[var(--ax-text)] hover:opacity-80"
            >
              <ChevronRight size={23} />
            </button>

            <button
              type="button"
              onClick={() => {
                setPairSearch("");
                setShowPairModal(true);
              }}
              data-testid="chart-pair-selector"
              className="inline-flex items-center gap-1 font-heading text-[18px] font-extrabold text-[var(--ax-text)]"
            >
              <span dir="ltr" className="mono">{pairLabel}</span>
              <ChevronDown size={15} className="text-[var(--ax-text2)]" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-[var(--ax-text)] shrink-0">
            <button
              type="button"
              onClick={() => {
                setAlertTargetPrice(fmtChartPrice(liveDispPrice).replace(/,/g, ""));
                setShowAlertModal(true);
              }}
              aria-label="تنبيه السعر"
              className="p-1 hover:text-[var(--ax-amber)] transition"
            >
              <Bell size={18} />
            </button>

            <button
              type="button"
              onClick={handleToggleFav}
              aria-label="المفضلة"
              className="p-1 transition"
            >
              <Star
                size={19}
                className={
                  isFavorite
                    ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]"
                    : "text-[var(--ax-text)] hover:text-[var(--ax-amber)]"
                }
              />
            </button>

            <button
              type="button"
              onClick={handleShareChart}
              aria-label="مشاركة"
              className="p-1 hover:text-[var(--ax-amber)] transition"
            >
              <Share2 size={18} />
            </button>
          </div>
        </header>

        {/* ================================================================== */}
        {/* 2. PRIMARY SUB-TABS (الأسواق | معلومات | بيانات التداول | ميدان)   */}
        {/* ================================================================== */}
        {!isFullscreen && (
          <div className="px-3.5 flex items-center gap-6 border-b border-[var(--ax-border)] overflow-x-auto no-scrollbar">
            {PRIMARY_TABS.map((t) => {
              const active = primaryTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPrimaryTab(t.id)}
                  data-testid={`chart-tab-${t.id}`}
                  className={`relative pb-2.5 text-[13.5px] font-bold whitespace-nowrap transition ${
                    active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                  }`}
                >
                  {t.label}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 1: الأسواق (LIVE PRICE STATS + INTERACTIVE MEXC CHART + BOOK)  */}
        {/* ================================================================== */}
        {primaryTab === "markets" && (
          <div className="space-y-1">
            {/* 3. Price & 24h Stats Summary Block (EXACT video_1.mp4!) */}
            {!isFullscreen && (
              <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
                {/* Right: Huge Live Price + % Change + USD approx */}
                <div className="space-y-1 min-w-0">
                  <div
                    dir="ltr"
                    style={{ color: isPriceUp ? "#16C784" : "#F6465D" }}
                    className="font-heading text-[28px] leading-none font-extrabold mono text-right tracking-tight"
                  >
                    {fmtChartPrice(liveDispPrice)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11.5px] mono flex-wrap">
                    <span
                      dir="ltr"
                      style={{ color: isPriceUp ? "#16C784" : "#F6465D" }}
                      className="font-extrabold"
                    >
                      {isPriceUp ? "+" : ""}
                      {ticker24h.changePct.toFixed(2)}%
                    </span>
                    <span dir="ltr" className="text-[var(--ax-text2)] font-semibold">
                      ≈${fmtChartPrice(ticker24h.price || 0)} USD
                    </span>
                  </div>
                </div>

                {/* Left: Compact 4-row 24h Stats */}
                <div className="text-[10.5px] space-y-1 min-w-[162px] shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ax-text3)]">24 ساعة صعود</span>
                    <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                      {fmtChartPrice(convertVal(ticker24h.high))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ax-text3)]">24 ساعة هبوط</span>
                    <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                      {fmtChartPrice(convertVal(ticker24h.low))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ax-text3)]">حجم 24س ({selectedSymbol})</span>
                    <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                      {fmtCompactVol(ticker24h.volBase)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ax-text3)]">حجم 24س ({quoteLabel})</span>
                    <span dir="ltr" className="mono font-bold text-[var(--ax-text)]">
                      {fmtCompactVol(ticker24h.volQuote * (isSar ? sarRate : 1))}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 4. AI Technical Question Banner (EXACT video_1.mp4!) */}
            {!isFullscreen && (
              <div className="px-3.5 py-1">
                <button
                  type="button"
                  onClick={() => setShowAiSheet(true)}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-[var(--ax-s1)]/80 border border-[var(--ax-border)]/70 flex items-center justify-between text-xs hover:border-[var(--ax-amber)]/40 transition"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--ax-text2)]">
                    <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/20 text-[#60A5FA] text-[10px] font-black mono">
                      AI
                    </span>
                    <span>
                      {isPriceUp
                        ? `لماذا يرتفع سعر ${selectedSymbol}؟`
                        : `لماذا ينخفض سعر ${selectedSymbol}؟`}
                    </span>
                  </span>
                  <ChevronLeft size={14} className="text-[var(--ax-text3)]" />
                </button>
              </div>
            )}

            {/* 5. Timeframes & Chart Tools Toolbar */}
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-2 border-y border-[var(--ax-border)]/60 relative">
              <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar text-xs font-bold">
                {QUICK_INTERVALS.map((iv) => {
                  const active = intervalId === iv.id;
                  return (
                    <button
                      key={iv.id}
                      type="button"
                      onClick={() => {
                        setIntervalId(iv.id);
                        setShowMoreIntervals(false);
                      }}
                      className={`shrink-0 py-0.5 transition mono ${
                        active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                      }`}
                    >
                      {iv.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowMoreIntervals((v) => !v)}
                  className={`shrink-0 inline-flex items-center gap-0.5 py-0.5 transition ${
                    activeMoreIv ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                  }`}
                >
                  <span>{activeMoreIv ? activeMoreIv.label : "المزيد"}</span>
                  <ChevronDown size={12} />
                </button>
              </div>

              <div className="flex items-center gap-2.5 text-[var(--ax-text2)] shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSettingsSheet(true)}
                  aria-label="إعدادات الشارت"
                  className="p-1 hover:text-[var(--ax-text)]"
                >
                  <SlidersHorizontal size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen((v) => !v)}
                  aria-label="ملء الشاشة"
                  className="p-1 hover:text-[var(--ax-text)]"
                >
                  {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>

              {/* Popover for More Intervals */}
              {showMoreIntervals && (
                <div className="absolute left-3 right-3 top-full mt-1 z-40 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-2 grid grid-cols-5 gap-1.5 shadow-2xl">
                  {MORE_INTERVALS.map((iv) => (
                    <button
                      key={iv.id}
                      type="button"
                      onClick={() => {
                        setIntervalId(iv.id);
                        setShowMoreIntervals(false);
                      }}
                      className={`py-2 rounded-lg text-xs font-bold mono transition ${
                        intervalId === iv.id
                          ? "bg-[var(--ax-text)] text-[var(--ax-bg)]"
                          : "bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                      }`}
                    >
                      {iv.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 6. THE INTERACTIVE FREE-PAN & TWO-FINGER PINCH-ZOOM CANVAS */}
            <div ref={chartWrapperRef} className="relative w-full overflow-hidden">
              <canvas
                ref={canvasRef}
                data-testid="mexc-interactive-chart-canvas"
                style={{
                  width: `${canvasDims.width}px`,
                  height: `${canvasDims.height}px`,
                  touchAction: "none",
                  display: "block",
                }}
              />

              {/* Floating Live Snap-Back Pill (EXACT MEXC video_1.mp4 00:11..00:19: "49,039.75 ->") */}
              {isScrolledAway && (
                <button
                  type="button"
                  onClick={snapBackToLive}
                  data-testid="chart-snap-live-btn"
                  className="absolute top-[42%] right-[74px] z-20 px-2.5 py-1 rounded-full bg-[var(--ax-s1)]/95 border border-[#16C784]/60 text-[#16C784] text-[11px] font-extrabold mono inline-flex items-center gap-1 shadow-lg hover:scale-105 transition"
                >
                  <span dir="ltr">{fmtChartPrice(liveDispPrice)}</span>
                  <ChevronRight size={13} />
                </button>
              )}

              {/* Reset Auto-Scale Pill when user manually zoomed/panned vertically */}
              {isManualYScale && (
                <button
                  type="button"
                  onClick={snapBackToLive}
                  className="absolute bottom-8 left-3 z-20 px-2.5 py-1 rounded-full bg-[var(--ax-s1)]/95 border border-[var(--ax-border)] text-[10.5px] font-extrabold text-[var(--ax-amber)] inline-flex items-center gap-1 shadow"
                >
                  <RotateCcw size={11} />
                  <span>تلقائي</span>
                </button>
              )}
            </div>

            {/* 7. EXACT MEXC BOTTOM INDICATOR BAR (VOL | MA | EMA | BOLL | SAR | MAVOL | MACD | KDJ | RSI) */}
            <div className="px-3.5 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar border-y border-[var(--ax-border)]/70 text-[11.5px] font-bold mono">
              {MAIN_OVERLAY_INDICATORS.map((ind) => {
                const active = mainOverlay === ind;
                return (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setMainOverlay((cur) => (cur === ind ? null : ind))}
                    className={`shrink-0 transition ${
                      active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {ind}
                  </button>
                );
              })}

              <span className="h-3 w-[1px] bg-[var(--ax-border)] shrink-0" />

              {SUB_PANE_INDICATORS.map((ind) => {
                const active = subIndicator === ind;
                return (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setSubIndicator((cur) => (cur === ind ? null : ind))}
                    className={`shrink-0 transition ${
                      active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                    }`}
                  >
                    {ind}
                  </button>
                );
              })}
            </div>

            {/* 8. LOWER SECTION: الطلبات (Book) | التداولات (Trades) | العمق (Depth) */}
            {!isFullscreen && (
              <div className="px-3.5 pt-2 space-y-3">
                <div className="flex items-center gap-6 border-b border-[var(--ax-border)]/70 text-xs font-bold">
                  {[
                    { id: "book", label: "الطلبات" },
                    { id: "trades", label: "التداولات" },
                    { id: "depth", label: "العمق" },
                  ].map((lt) => {
                    const active = lowerTab === lt.id;
                    return (
                      <button
                        key={lt.id}
                        type="button"
                        onClick={() => setLowerTab(lt.id)}
                        className={`relative pb-2 transition ${
                          active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
                        }`}
                      >
                        {lt.label}
                        {active && (
                          <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[var(--ax-text)]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* LOWER TAB 1: LIVE ORDER BOOK */}
                {lowerTab === "book" && (
                  <div className="space-y-2.5 pb-2">
                    {/* Buy / Sell Pressure Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold mono">
                        <span className="text-[#16C784]">شراء {bidAskRatio.buy}%</span>
                        <span className="text-[#F6465D]">بيع {bidAskRatio.sell}%</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
                        <span className="bg-[#16C784] h-full transition-all" style={{ width: `${bidAskRatio.buy}%` }} />
                        <span className="bg-[#F6465D] h-full transition-all" style={{ width: `${bidAskRatio.sell}%` }} />
                      </div>
                    </div>

                    {/* Split Bids (Right) & Asks (Left) */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] mono">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-[var(--ax-text3)] font-sans pb-0.5">
                          <span>الكمية ({selectedSymbol})</span>
                          <span>شراء ({quoteLabel})</span>
                        </div>
                        {(orderBook.bids.length ? orderBook.bids : Array.from({ length: 8 }, (_, i) => ({
                          p: (ticker24h.price || 67000) * (1 - (i + 1) * 0.0003),
                          q: 0.25 + i * 0.3,
                        }))).slice(0, 8).map((b, i) => {
                          const wPct = Math.min(100, Math.max(10, (b.q / maxBookQty) * 100));
                          return (
                            <div
                              key={i}
                              style={{
                                background: `linear-gradient(to right, rgba(22,199,132,0.16) ${wPct}%, transparent ${wPct}%)`,
                              }}
                              className="flex justify-between py-0.5 px-1 rounded"
                            >
                              <span dir="ltr" className="text-[var(--ax-text2)]">{b.q.toFixed(4)}</span>
                              <span dir="ltr" className="font-bold text-[#16C784]">{fmtChartPrice(convertVal(b.p))}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-[var(--ax-text3)] font-sans pb-0.5">
                          <span>بيع ({quoteLabel})</span>
                          <span>الكمية ({selectedSymbol})</span>
                        </div>
                        {(orderBook.asks.length ? orderBook.asks : Array.from({ length: 8 }, (_, i) => ({
                          p: (ticker24h.price || 67000) * (1 + (i + 1) * 0.0003),
                          q: 0.22 + i * 0.28,
                        }))).slice(0, 8).map((a, i) => {
                          const wPct = Math.min(100, Math.max(10, (a.q / maxBookQty) * 100));
                          return (
                            <div
                              key={i}
                              style={{
                                background: `linear-gradient(to left, rgba(246,70,93,0.18) ${wPct}%, transparent ${wPct}%)`,
                              }}
                              className="flex justify-between py-0.5 px-1 rounded"
                            >
                              <span dir="ltr" className="font-bold text-[#F6465D]">{fmtChartPrice(convertVal(a.p))}</span>
                              <span dir="ltr" className="text-[var(--ax-text2)]">{a.q.toFixed(4)}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* LOWER TAB 2: LIVE RECENT TRADES */}
                {lowerTab === "trades" && (
                  <div className="space-y-1.5 text-[11.5px] mono pb-3">
                    <div className="grid grid-cols-3 text-[10.5px] text-[var(--ax-text3)] font-sans pb-1">
                      <span>الوقت</span>
                      <span className="text-center">السعر ({quoteLabel})</span>
                      <span className="text-left">الكمية ({selectedSymbol})</span>
                    </div>
                    {recentTrades.length === 0 ? (
                      <div className="py-8 text-center text-xs font-sans text-[var(--ax-text3)]">
                        جارٍ استلام الصفقات المباشرة...
                      </div>
                    ) : (
                      recentTrades.slice(0, 20).map((tr) => (
                        <div key={tr.id} className="grid grid-cols-3 py-1 border-b border-[var(--ax-border)]/30">
                          <span dir="ltr" className="text-right text-[var(--ax-text3)]">{tr.time}</span>
                          <span
                            dir="ltr"
                            className={`text-center font-bold ${tr.isSell ? "text-[#F6465D]" : "text-[#16C784]"}`}
                          >
                            {fmtChartPrice(convertVal(tr.price))}
                          </span>
                          <span dir="ltr" className="text-left text-[var(--ax-text)]">{tr.qty.toFixed(5)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* LOWER TAB 3: MARKET DEPTH VISUAL */}
                {lowerTab === "depth" && (
                  <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#16C784]">عمق طلبات الشراء</span>
                      <span className="text-[#F6465D]">عمق عروض البيع</span>
                    </div>
                    <svg viewBox="0 0 320 110" className="w-full h-[110px]">
                      <path
                        d="M 0,18 L 40,26 L 80,45 L 120,66 L 156,95 L 156,110 L 0,110 Z"
                        fill="rgba(22,199,132,0.22)"
                        stroke="#16C784"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M 164,95 L 200,70 L 240,48 L 280,28 L 320,14 L 320,110 L 164,110 Z"
                        fill="rgba(246,70,93,0.22)"
                        stroke="#F6465D"
                        strokeWidth="1.8"
                      />
                    </svg>
                    <div className="flex items-center justify-between text-[11px] mono text-[var(--ax-text3)]">
                      <span>{fmtChartPrice(convertVal(ticker24h.low))}</span>
                      <span className="text-[var(--ax-text)] font-bold">{fmtChartPrice(liveDispPrice)}</span>
                      <span>{fmtChartPrice(convertVal(ticker24h.high))}</span>
                    </div>
                  </div>
                )}

                {/* Community Social Strip (EXACT video_1.mp4 bottom!) */}
                <button
                  type="button"
                  onClick={() => setPrimaryTab("square")}
                  className="w-full py-2.5 px-3 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-between text-xs hover:border-[var(--ax-amber)]/35 transition"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-1.5 space-x-reverse">
                      <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white text-[9px] font-black flex items-center justify-center border border-[var(--ax-s1)]">A</span>
                      <span className="w-5 h-5 rounded-full bg-[#16C784] text-white text-[9px] font-black flex items-center justify-center border border-[var(--ax-s1)]">M</span>
                      <span className="w-5 h-5 rounded-full bg-[#F5B942] text-[#090D16] text-[9px] font-black flex items-center justify-center border border-[var(--ax-s1)]">S</span>
                    </div>
                    <span className="font-bold text-[var(--ax-text2)]">
                      5.013K مستخدم يبحثون عن أرباح رائعة أخرى
                    </span>
                  </div>
                  <ChevronLeft size={14} className="text-[var(--ax-text3)]" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 2: معلومات (COIN INFO)                                         */}
        {/* ================================================================== */}
        {primaryTab === "info" && (
          <div className="px-4 py-4 space-y-4">
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-heading text-lg font-extrabold">{contextCoin?.name || selectedSymbol}</div>
                  <div className="text-xs mono text-[var(--ax-text3)]">{selectedSymbol}</div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-xs font-extrabold mono">
                  Rank #{contextCoin?.market_cap_rank || 1}
                </span>
              </div>

              <div className="divide-y divide-[var(--ax-border)]/60 text-xs">
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ax-text3)]">القيمة السوقية</span>
                  <span dir="ltr" className="mono font-bold">${fmtCompactVol(contextCoin?.market_cap || 125000000000)}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ax-text3)]">أعلى سعر (24 ساعة)</span>
                  <span dir="ltr" className="mono font-bold">{fmtChartPrice(convertVal(ticker24h.high))} {quoteLabel}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ax-text3)]">أدنى سعر (24 ساعة)</span>
                  <span dir="ltr" className="mono font-bold">{fmtChartPrice(convertVal(ticker24h.low))} {quoteLabel}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-[var(--ax-text3)]">حجم التداول (24 ساعة)</span>
                  <span dir="ltr" className="mono font-bold">${fmtCompactVol(ticker24h.volQuote)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-2 text-xs leading-relaxed text-[var(--ax-text2)]">
              <div className="font-heading text-sm font-extrabold text-[var(--ax-text)]">نبذة عن الأصل</div>
              <p>
                يُعد {contextCoin?.name || selectedSymbol} ({selectedSymbol}) من الأصول الرقمية الرئيسية المتداولة بسيولة عالية على منصة AuraX في أسواق العقود الفورية والعقود الآجلة الدائمة على مدار الساعة.
              </p>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 3: بيانات التداول (MONEY FLOW & SENTIMENT)                     */}
        {/* ================================================================== */}
        {primaryTab === "data" && (
          <div className="px-4 py-4 space-y-4">
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-3">
              <div className="font-heading text-sm font-extrabold">تحليل تدفق السيولة (24 ساعة)</div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)] text-[10.5px]">التدفق الداخل</div>
                  <div dir="ltr" className="mono font-extrabold text-[#16C784] mt-1">
                    {fmtCompactVol(ticker24h.volQuote * (bidAskRatio.buy / 100))}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)] text-[10.5px]">التدفق الخارج</div>
                  <div dir="ltr" className="mono font-extrabold text-[#F6465D] mt-1">
                    {fmtCompactVol(ticker24h.volQuote * (bidAskRatio.sell / 100))}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)] text-[10.5px]">صافي التدفق</div>
                  <div
                    dir="ltr"
                    className={`mono font-extrabold mt-1 ${bidAskRatio.buy >= 50 ? "text-[#16C784]" : "text-[#F6465D]"}`}
                  >
                    {bidAskRatio.buy >= 50 ? "+" : "-"}
                    {fmtCompactVol(ticker24h.volQuote * (Math.abs(bidAskRatio.buy - 50) / 100))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 text-xs">
                {[
                  { label: "أوامر الحيتان (كبيرة)", buy: 58, sell: 42 },
                  { label: "أوامر متوسطة", buy: 49, sell: 51 },
                  { label: "أوامر الأفراد (صغيرة)", buy: 62, sell: 38 },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--ax-text2)] font-bold">{row.label}</span>
                      <span className="mono">
                        <span className="text-[#16C784]">{row.buy}%</span> /{" "}
                        <span className="text-[#F6465D]">{row.sell}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
                      <span className="bg-[#16C784]" style={{ width: `${row.buy}%` }} />
                      <span className="bg-[#F6465D]" style={{ width: `${row.sell}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 4: ميدان (COMMUNITY SQUARE)                                    */}
        {/* ================================================================== */}
        {primaryTab === "square" && (
          <div className="px-4 py-4 space-y-4">
            <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>شارك رأيك حول {selectedSymbol}</span>
                <div className="flex items-center gap-1.5">
                  {["صاعد", "هابط"].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setPostBias(b)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        postBias === b
                          ? b === "صاعد"
                            ? "bg-[#16C784] text-white"
                            : "bg-[#F6465D] text-white"
                          : "bg-[var(--ax-s2)] text-[var(--ax-text3)]"
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={postDraft}
                  onChange={(e) => setPostDraft(e.target.value)}
                  placeholder={`اكتب تحليلك لـ ${selectedSymbol}...`}
                  className="flex-1 h-10 rounded-full bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!postDraft.trim()) return;
                    setSquarePosts((prev) => [
                      {
                        id: `sq_${Date.now()}`,
                        author: "أنت",
                        tag: postBias,
                        time: "الآن",
                        body: postDraft.trim(),
                        likes: 1,
                      },
                      ...prev,
                    ]);
                    setPostDraft("");
                    toast.success("تم نشر تحليلك في الميدان");
                  }}
                  className="w-10 h-10 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] flex items-center justify-center shrink-0"
                >
                  <Send size={15} />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {squarePosts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-heading font-extrabold text-[var(--ax-text)]">{p.author}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          p.tag === "صاعد" ? "bg-[#16C784]/15 text-[#16C784]" : "bg-[#F6465D]/15 text-[#F6465D]"
                        }`}
                      >
                        {p.tag}
                      </span>
                    </div>
                    <span className="text-[10.5px] text-[var(--ax-text3)]">{p.time}</span>
                  </div>
                  <p className="text-[var(--ax-text2)] leading-relaxed">{p.body}</p>
                  <button
                    type="button"
                    onClick={() =>
                      setSquarePosts((prev) =>
                        prev.map((x) => (x.id === p.id ? { ...x, likes: x.likes + 1 } : x))
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--ax-text3)] hover:text-[var(--ax-amber)]"
                  >
                    <ThumbsUp size={12} />
                    <span className="mono">{p.likes}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* FIXED BOTTOM BUY / SELL ACTION BAR (EXACT video_1.mp4!)              */}
      {/* ==================================================================== */}
      {!isFullscreen && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-[var(--ax-bg)]/98 backdrop-blur border-t border-[var(--ax-border)] px-3.5 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div className="max-w-[580px] mx-auto flex items-center gap-2.5">
            {/* Quick Icon: العقود الآجلة */}
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${selectedSymbol}`)}
              className="flex flex-col items-center justify-center px-1.5 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
            >
              <Activity size={18} className="mb-0.5" />
              <span>العقود</span>
            </button>

            {/* Quick Icon: المزيد */}
            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              className="flex flex-col items-center justify-center px-1.5 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
            >
              <MoreHorizontal size={18} className="mb-0.5" />
              <span>المزيد</span>
            </button>

            {/* Green شراء Pill */}
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${selectedSymbol}&side=buy`)}
              data-testid="chart-buy-btn"
              className="flex-1 h-11 rounded-full bg-[#16C784] hover:bg-[#14b375] text-white font-heading font-extrabold text-sm transition"
            >
              شراء
            </button>

            {/* Red بيع Pill */}
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${selectedSymbol}&side=sell`)}
              data-testid="chart-sell-btn"
              className="flex-1 h-11 rounded-full bg-[#F6465D] hover:bg-[#e13c52] text-white font-heading font-extrabold text-sm transition"
            >
              بيع
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: PAIR SELECTOR DRAWER                                        */}
      {/* ==================================================================== */}
      {showPairModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowPairModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] p-4 h-[78vh] flex flex-col text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto mb-3" />
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-heading font-extrabold text-base">اختر الزوج للشارت</h3>
                <button type="button" onClick={() => setShowPairModal(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <div className="relative mb-3">
                <Search size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
                <input
                  autoFocus
                  value={pairSearch}
                  onChange={(e) => setPairSearch(e.target.value)}
                  placeholder="ابحث عن عملة (BTC, ETH, SOL, ZEC...)"
                  className="w-full h-10 rounded-full bg-[var(--ax-bg)] border border-[var(--ax-border)] pr-10 pl-4 text-xs outline-none"
                />
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/40">
                {filteredPairs.map((m) => {
                  const sym = String(m.symbol || "").toUpperCase();
                  const chgVal = Number(m.price_change_percentage_24h || 0);
                  return (
                    <button
                      key={m.id || sym}
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(sym);
                        setShowPairModal(false);
                      }}
                      className="w-full py-3 px-1 flex items-center justify-between hover:bg-[var(--ax-s2)]/60 rounded-xl transition"
                    >
                      <span dir="ltr" className="font-heading text-sm font-extrabold mono">
                        {sym}<span className="text-xs text-[var(--ax-text3)]">/{quoteLabel}</span>
                      </span>
                      <div dir="ltr" className="text-left mono text-xs">
                        <div className="font-extrabold">{fmtChartPrice(convertVal(m.current_price))}</div>
                        <div className={chgVal >= 0 ? "text-[#16C784] font-bold" : "text-[#F6465D] font-bold"}>
                          {chgVal >= 0 ? "+" : ""}{chgVal.toFixed(2)}%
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
      {/* MODAL 2: AI TECHNICAL ANALYSIS SHEET                                 */}
      {/* ==================================================================== */}
      {showAiSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowAiSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-heading text-base font-extrabold">
                  <Sparkles size={18} className="text-[var(--ax-amber)]" />
                  <span>التحليل الذكي الفوري — {pairLabel}</span>
                </div>
                <button type="button" onClick={() => setShowAiSheet(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)]">الاتجاه الفني</div>
                  <div className="font-extrabold text-[var(--ax-amber)] mt-1">{aiAnalysis.bias}</div>
                </div>
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)]">مؤشر RSI (12)</div>
                  <div dir="ltr" className="font-extrabold mono text-right mt-1">{aiAnalysis.rsiVal.toFixed(1)}</div>
                </div>
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)] inline-flex items-center gap-1">
                    <TrendingDown size={12} className="text-[#16C784]" /> أقرب دعم
                  </div>
                  <div dir="ltr" className="font-extrabold mono text-[#16C784] text-right mt-1">
                    {fmtChartPrice(convertVal(aiAnalysis.support))}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--ax-s2)] p-3">
                  <div className="text-[var(--ax-text3)] inline-flex items-center gap-1">
                    <TrendingUp size={12} className="text-[#F6465D]" /> أقرب مقاومة
                  </div>
                  <div dir="ltr" className="font-extrabold mono text-[#F6465D] text-right mt-1">
                    {fmtChartPrice(convertVal(aiAnalysis.resistance))}
                  </div>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[var(--ax-text2)] bg-[var(--ax-s2)]/70 rounded-xl p-3.5">
                {aiAnalysis.summary}
              </p>

              <button
                type="button"
                onClick={() => {
                  setShowAiSheet(false);
                  navigate(`/futures?symbol=${selectedSymbol}`);
                }}
                className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm"
              >
                فتح العقود الآجلة لـ {selectedSymbol}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: PRICE ALERT MODAL                                           */}
      {/* ==================================================================== */}
      {showAlertModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowAlertModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">تنبيه السعر — {pairLabel}</h3>
                <button type="button" onClick={() => setShowAlertModal(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>
              <input
                type="number"
                step="any"
                value={alertTargetPrice}
                onChange={(e) => setAlertTargetPrice(e.target.value)}
                placeholder={`السعر المستهدف (${quoteLabel})`}
                className="w-full h-11 rounded-xl bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-sm mono outline-none"
              />
              <button
                type="button"
                onClick={handleSaveAlert}
                className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] font-heading font-extrabold text-sm"
              >
                حفظ التنبيه
              </button>
              {alertsList.filter((a) => a.symbol === selectedSymbol).length > 0 && (
                <div className="space-y-1.5 pt-1 text-xs">
                  <div className="text-[var(--ax-text3)] font-bold">التنبيهات النشطة:</div>
                  {alertsList
                    .filter((a) => a.symbol === selectedSymbol)
                    .slice(0, 4)
                    .map((a) => (
                      <div key={a.id} className="flex items-center justify-between bg-[var(--ax-s2)] rounded-xl px-3 py-2">
                        <span dir="ltr" className="mono font-bold">{a.price} {quoteLabel}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = alertsList.filter((x) => x.id !== a.id);
                            setAlertsList(next);
                            try {
                              localStorage.setItem("aurax_price_alerts_v1", JSON.stringify(next));
                            } catch {
                              /* ignore */
                            }
                          }}
                          className="text-[#F6465D] font-bold"
                        >
                          حذف
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: CHART SETTINGS SHEET                                        */}
      {/* ==================================================================== */}
      {showSettingsSheet && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[1050] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowSettingsSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir="rtl"
              className="w-full max-w-[560px] rounded-t-3xl sm:rounded-3xl bg-[var(--ax-s1)] border-t sm:border border-[var(--ax-border)] px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-extrabold">إعدادات الشارت</h3>
                <button type="button" onClick={() => setShowSettingsSheet(false)} className="text-[var(--ax-text3)]">
                  <X size={18} />
                </button>
              </div>

              <div className="rounded-2xl bg-[var(--ax-s2)] divide-y divide-[var(--ax-border)]/60 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setShowHighLowTags((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between"
                >
                  <span>إظهار أعلى وأدنى سعر للشموع</span>
                  {showHighLowTags && <Check size={16} className="text-[#16C784]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setShowWatermark((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between"
                >
                  <span>إظهار العلامة المائية AuraX</span>
                  {showWatermark && <Check size={16} className="text-[#16C784]" />}
                </button>

                <button
                  type="button"
                  onClick={() => toggleTheme()}
                  className="w-full px-4 py-3.5 flex items-center justify-between"
                >
                  <span>{isDark ? "التحويل إلى الوضع النهاري" : "التحويل إلى الوضع الليلي"}</span>
                  {isDark ? <Sun size={16} className="text-[var(--ax-amber)]" /> : <Moon size={16} className="text-[var(--ax-amber)]" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    snapBackToLive();
                    setShowSettingsSheet(false);
                    toast.success("تمت إعادة ضبط مقياس الشارت");
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-[var(--ax-amber)]"
                >
                  <span>إعادة ضبط التكبير والتمرير (تلقائي)</span>
                  <RotateCcw size={15} />
                </button>
              </div>

              <p className="text-[11px] text-[var(--ax-text3)] leading-relaxed text-center">
                تلميح: استخدم إصبعين للتكبير والتصغير بحرية، وإصبعاً واحداً للتحريك، والضغط المطوّل لعرض تفاصيل الشمعة.
              </p>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
