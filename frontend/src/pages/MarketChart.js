import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  Star,
  Bell,
  History,
  Maximize2,
  Minimize2,
  Sparkles,
  SlidersHorizontal,
  CandlestickChart,
  Plus,
  Search,
  X,
  RefreshCw,
  Info,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";

const API_BASE = String(
  process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || ""
).replace(/\/$/, "");
const BINANCE_WS_BASE = "wss://stream.binance.com:9443/ws";

const PRIMARY_TIMEFRAMES = [
  { id: "line", labelAr: "الخط", labelEn: "Line", isLine: true },
  { id: "15m", labelAr: "15m", labelEn: "15m" },
  { id: "1h", labelAr: "1h", labelEn: "1h" },
  { id: "4h", labelAr: "4h", labelEn: "4h" },
  { id: "1d", labelAr: "1D", labelEn: "1D" },
  { id: "1w", labelAr: "أسبوع", labelEn: "1W" },
];

const MORE_TIMEFRAMES = [
  { id: "1m", labelAr: "1m", labelEn: "1m" },
  { id: "3m", labelAr: "3m", labelEn: "3m" },
  { id: "5m", labelAr: "5m", labelEn: "5m" },
  { id: "10m", labelAr: "10m", labelEn: "10m" },
  { id: "30m", labelAr: "30m", labelEn: "30m" },
  { id: "2h", labelAr: "2h", labelEn: "2h" },
  { id: "6h", labelAr: "6h", labelEn: "6h" },
  { id: "8h", labelAr: "8h", labelEn: "8h" },
  { id: "12h", labelAr: "12h", labelEn: "12h" },
  { id: "2d", labelAr: "2D", labelEn: "2D" },
  { id: "3d", labelAr: "3D", labelEn: "3D" },
  { id: "5d", labelAr: "5D", labelEn: "5D" },
  { id: "1M", labelAr: "شهر", labelEn: "1M" },
];

const ALL_TF_MAP = [...PRIMARY_TIMEFRAMES, ...MORE_TIMEFRAMES].reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const TF_DURATION_MS = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "10m": 600_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "2h": 7_200_000,
  "4h": 14_400_000,
  "6h": 21_600_000,
  "8h": 28_800_000,
  "12h": 43_200_000,
  "1d": 86_400_000,
  "2d": 172_800_000,
  "3d": 259_200_000,
  "5d": 432_000_000,
  "1w": 604_800_000,
  "1M": 2_592_000_000,
};

const BINANCE_WS_TF = new Set(["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1d", "3d", "1w", "1M"]);

const MAIN_OVERLAYS = ["MA", "EMA", "BOLL", "SAR"];
const SUB_INDICATORS = ["VOL", "MAVOL", "MACD", "KDJ", "RSI", "WR"];
const FLOW_INTERVALS = ["15m", "30m", "1h", "2h", "4h", "1D"];

const KNOWN_LOGOS = {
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
  INJ: "https://assets.coingecko.com/coins/images/12882/small/Secondary_Symbol.png",
  STRK: "https://assets.coingecko.com/coins/images/26433/small/starknet.png",
  TRB: "https://assets.coingecko.com/coins/images/9644/small/Blk_icon_current.png",
};

const DEFAULT_VISIBLE_COUNT = 58;
const DEFAULT_PAN_OFFSET = -5; // clean MEXC future margin on the right of live candle
const MIN_VISIBLE_COUNT = 14;
const MAX_VISIBLE_COUNT = 220;
const SVG_W = 520;
const AXIS_W = 76;
const TIME_H = 20;
const PLOT_W = SVG_W - AXIS_W;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function fmtPrice(val, forceDigits = null) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (forceDigits != null) {
    return n.toLocaleString("en-US", {
      minimumFractionDigits: forceDigits,
      maximumFractionDigits: forceDigits,
    });
  }
  if (n >= 1000) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 10) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  if (n >= 1) return n.toFixed(4);
  if (n >= 0.01) return n.toFixed(5);
  return n.toFixed(6);
}

function fmtOrderQty(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 100000) return `${(n / 1000).toFixed(2)}K`;
  if (n >= 100) return n.toFixed(3);
  if (n >= 1) return n.toFixed(5).replace(/0+$/, "").replace(/\.$/, "");
  if (n >= 0.0001) return n.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
  const s = n.toFixed(10).replace(/0+$/, "");
  const m = s.match(/^0\.(0+)(\d+)$/);
  if (m && m[1].length >= 4) {
    return `0.0{${m[1].length}}${m[2].slice(0, 4)}`;
  }
  return s;
}

function fmtCompact(val, prefix = "") {
  const n = Number(val);
  if (!Number.isFinite(n) || n === 0) return "—";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${sign}${prefix}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${prefix}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toFixed(3)}M`;
  if (abs >= 1e3) return `${sign}${prefix}${(abs / 1e3).toFixed(3)}K`;
  return `${sign}${prefix}${abs.toFixed(3)}`;
}

function fmtSupply(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (Number.isInteger(n)) return n.toLocaleString("en-US");
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function fmtSignedPct(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0.00%";
  const sign = n >= 0 ? "+" : "-";
  return `${sign}${Math.abs(n).toFixed(2)}%`;
}

function fmtAxisDate(ts, tf) {
  if (!ts) return "";
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  if (tf === "1d" || tf === "2d" || tf === "3d" || tf === "5d" || tf === "1w" || tf === "1M") {
    return `${mm}-${dd}`;
  }
  return `${mm}-${dd} ${hh}:${mi}`;
}

function fmtTooltipTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const y = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${y}.${mm}.${dd} ${hh}:${mi}`;
}

function fmtCountdown(msLeft) {
  if (!Number.isFinite(msLeft) || msLeft <= 0) return "00:00";
  const totalSec = Math.floor(msLeft / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getPrecisionOptions(price) {
  const p = Number(price || 0);
  if (p >= 1000) return [0.01, 0.1, 1, 10, 50];
  if (p >= 10) return [0.001, 0.01, 0.1, 1];
  if (p >= 1) return [0.0001, 0.001, 0.01, 0.1];
  if (p >= 0.01) return [0.00001, 0.0001, 0.001, 0.01];
  return [0.000001, 0.00001, 0.0001];
}

function groupOrderBook(levels, tick, isBid) {
  if (!Array.isArray(levels) || !levels.length) return [];
  const step = Number(tick) > 0 ? Number(tick) : 0.01;
  const buckets = new Map();
  for (const lv of levels) {
    const p = Number(lv.price || 0);
    const q = Number(lv.qty || 0);
    if (p <= 0 || q <= 0) continue;
    const groupedPrice = isBid
      ? Math.floor(p / step) * step
      : Math.ceil(p / step) * step;
    const key = groupedPrice.toFixed(8);
    const prev = buckets.get(key);
    if (prev) {
      prev.qty += q;
    } else {
      buckets.set(key, { price: Number(groupedPrice.toFixed(8)), qty: q });
    }
  }
  const arr = Array.from(buckets.values());
  arr.sort((a, b) => (isBid ? b.price - a.price : a.price - b.price));
  return arr.slice(0, 20);
}

// ==============================================================================
// TECHNICAL INDICATORS MATH
// ==============================================================================
function calcSMA(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function calcEMA(values, period) {
  const out = new Array(values.length).fill(null);
  if (!values.length) return out;
  const k = 2 / (period + 1);
  let ema = values[0];
  out[0] = ema;
  for (let i = 1; i < values.length; i += 1) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function calcBollinger(closes, period = 20, mult = 2) {
  const mid = calcSMA(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i += 1) {
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / period;
    const sd = Math.sqrt(variance);
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }
  return { upper, mid, lower };
}

function calcPSAR(candles, step = 0.02, maxStep = 0.2) {
  const out = new Array(candles.length).fill(null);
  if (candles.length < 2) return out;
  let isLong = candles[1].close >= candles[0].close;
  let af = step;
  let ep = isLong ? candles[1].high : candles[1].low;
  let sar = isLong ? candles[0].low : candles[0].high;
  out[0] = sar;
  for (let i = 1; i < candles.length; i += 1) {
    const c = candles[i];
    sar = sar + af * (ep - sar);
    if (isLong) {
      if (i >= 1) sar = Math.min(sar, candles[i - 1].low);
      if (i >= 2) sar = Math.min(sar, candles[i - 2].low);
      if (c.low < sar) {
        isLong = false;
        sar = ep;
        ep = c.low;
        af = step;
      } else if (c.high > ep) {
        ep = c.high;
        af = Math.min(maxStep, af + step);
      }
    } else {
      if (i >= 1) sar = Math.max(sar, candles[i - 1].high);
      if (i >= 2) sar = Math.max(sar, candles[i - 2].high);
      if (c.high > sar) {
        isLong = true;
        sar = ep;
        ep = c.high;
        af = step;
      } else if (c.low < ep) {
        ep = c.low;
        af = Math.min(maxStep, af + step);
      }
    }
    out[i] = sar;
  }
  return out;
}

function calcMACD(closes) {
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macdLine = closes.map((_, i) => (ema12[i] ?? 0) - (ema26[i] ?? 0));
  const signalLine = calcEMA(macdLine, 9);
  const hist = macdLine.map((v, i) => v - (signalLine[i] ?? 0));
  return { macdLine, signalLine, hist };
}

function calcKDJ(candles, period = 9) {
  const kArr = [];
  const dArr = [];
  const jArr = [];
  let prevK = 50;
  let prevD = 50;
  for (let i = 0; i < candles.length; i += 1) {
    const slice = candles.slice(Math.max(0, i - period + 1), i + 1);
    const lowMin = Math.min(...slice.map((x) => x.low));
    const highMax = Math.max(...slice.map((x) => x.high));
    const span = highMax - lowMin;
    const rsv = span > 1e-12 ? ((candles[i].close - lowMin) / span) * 100 : 50;
    const k = (2 / 3) * prevK + (1 / 3) * rsv;
    const d = (2 / 3) * prevD + (1 / 3) * k;
    const j = 3 * k - 2 * d;
    prevK = k;
    prevD = d;
    kArr.push(k);
    dArr.push(d);
    jArr.push(j);
  }
  return { kArr, dArr, jArr };
}

function calcRSI(closes, period = 14) {
  const out = new Array(closes.length).fill(50);
  if (closes.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcWR(candles, period = 14) {
  return candles.map((c, i) => {
    const slice = candles.slice(Math.max(0, i - period + 1), i + 1);
    const highMax = Math.max(...slice.map((x) => x.high));
    const lowMin = Math.min(...slice.map((x) => x.low));
    const span = highMax - lowMin;
    return span > 1e-12 ? ((highMax - c.close) / span) * -100 : -50;
  });
}

function CoinBadge({ symbol, image, sizeClass = "w-6 h-6" }) {
  const clean = String(symbol || "CO").toUpperCase();
  const [failed, setFailed] = useState(false);
  const src = image || KNOWN_LOGOS[clean] || `https://assets.coincap.io/assets/icons/${clean.toLowerCase()}@2x.png`;

  useEffect(() => {
    setFailed(false);
  }, [src, clean]);

  if (!src || failed) {
    return (
      <div className={`${sizeClass} rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-amber)] flex items-center justify-center text-[9px] font-extrabold mono shrink-0`}>
        {clean.slice(0, 2)}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={clean}
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full object-cover bg-[var(--ax-s2)] border border-[var(--ax-border)] shrink-0`}
    />
  );
}

// ==============================================================================
// MONEY FLOW DONUT SVG (EXACT MEXC 6-SEGMENT DONUT WITH LEADER LABELS)
// ==============================================================================
function MoneyFlowDonut({ donut, flowInterval, isEn }) {
  const segs = [
    { key: "buy_large", pct: Number(donut?.buy_large_pct || 29), color: "#12B76A" },
    { key: "buy_med", pct: Number(donut?.buy_med_pct || 8), color: "#0D8A52" },
    { key: "buy_small", pct: Number(donut?.buy_small_pct || 14), color: "#095B38" },
    { key: "sell_large", pct: Number(donut?.sell_large_pct || 28), color: "#F6465D" },
    { key: "sell_med", pct: Number(donut?.sell_med_pct || 8), color: "#B83349" },
    { key: "sell_small", pct: Number(donut?.sell_small_pct || 13), color: "#732333" },
  ];

  const total = Math.max(0.01, segs.reduce((a, s) => a + s.pct, 0));
  const cx = 170;
  const cy = 105;
  const outerR = 66;
  const innerR = 42;
  let angle = -Math.PI / 2;

  const arcs = segs.map((seg) => {
    const sweep = (seg.pct / total) * Math.PI * 2;
    const startA = angle;
    const endA = angle + sweep;
    const midA = startA + sweep / 2;
    angle = endA;

    const x1 = cx + outerR * Math.cos(startA);
    const y1 = cy + outerR * Math.sin(startA);
    const x2 = cx + outerR * Math.cos(endA);
    const y2 = cy + outerR * Math.sin(endA);
    const ix1 = cx + innerR * Math.cos(endA);
    const iy1 = cy + innerR * Math.sin(endA);
    const ix2 = cx + innerR * Math.cos(startA);
    const iy2 = cy + innerR * Math.sin(startA);
    const largeArc = sweep > Math.PI ? 1 : 0;

    const pathD = [
      `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      `L ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
      "Z",
    ].join(" ");

    const lx1 = cx + (outerR + 3) * Math.cos(midA);
    const ly1 = cy + (outerR + 3) * Math.sin(midA);
    const lx2 = cx + (outerR + 18) * Math.cos(midA);
    const ly2 = cy + (outerR + 18) * Math.sin(midA);
    const isRight = Math.cos(midA) >= 0;
    const lx3 = isRight ? lx2 + 16 : lx2 - 16;

    return { ...seg, pathD, lx1, ly1, lx2, ly2, lx3, isRight };
  });

  return (
    <div className="w-full flex items-center justify-center py-2">
      <svg width="100%" height="210" viewBox="0 0 340 210" className="max-w-[360px] overflow-visible">
        {arcs.map((a) => (
          <g key={a.key}>
            <path d={a.pathD} fill={a.color} stroke="var(--ax-bg)" strokeWidth="1.5" />
            {a.pct >= 2.5 && (
              <>
                <polyline
                  points={`${a.lx1.toFixed(1)},${a.ly1.toFixed(1)} ${a.lx2.toFixed(1)},${a.ly2.toFixed(1)} ${a.lx3.toFixed(1)},${a.ly2.toFixed(1)}`}
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="0.9"
                />
                <text
                  x={a.isRight ? a.lx3 + 4 : a.lx3 - 4}
                  y={a.ly2 + 3.5}
                  textAnchor={a.isRight ? "start" : "end"}
                  fill="var(--ax-text)"
                  fontSize="10.5"
                  fontWeight="700"
                  className="mono"
                >
                  {a.pct.toFixed(2)}%
                </text>
              </>
            )}
          </g>
        ))}
        <text
          x={cx}
          y={cy + 3}
          textAnchor="middle"
          fill="var(--ax-text3)"
          fontSize="9.5"
          fontWeight="600"
        >
          {isEn ? `Past ${flowInterval} Flow` : `تدفق الأموال السابق ${flowInterval}`}
        </text>
      </svg>
    </div>
  );
}

// ==============================================================================
// MAIN COMPONENT
// ==============================================================================
export default function MarketChart() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { markets = [], isSar, convertVal, fmtVal } = useCrypto();
  const { isEn } = useAuth();

  const initialSymbol = String(searchParams.get("symbol") || "BTC").toUpperCase().replace(/USDT$/, "");
  const [symbol, setSymbol] = useState(initialSymbol);

  // Navigation & Tabs
  const [topTab, setTopTab] = useState("markets"); // markets | info | data
  const [bookTab, setBookTab] = useState("orders"); // orders | liquidity | trades
  const [scrolled, setScrolled] = useState(false);

  // Chart Configuration & Interactive MEXC Viewport States
  const [timeframe, setTimeframe] = useState("1h");
  const [chartType, setChartType] = useState("candles"); // candles | line
  const [activeOverlays, setActiveOverlays] = useState(["MA"]);
  const [subIndicator, setSubIndicator] = useState("VOL");
  const [fullscreen, setFullscreen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_VISIBLE_COUNT);
  const [panOffset, setPanOffset] = useState(DEFAULT_PAN_OFFSET);
  const [yZoom, setYZoom] = useState(1);
  const [yPanPx, setYPanPx] = useState(0);
  const [crosshair, setCrosshair] = useState(null); // null | { globalIdx, svgY }
  const [countdownText, setCountdownText] = useState("00:00");

  // Modals & Drawers
  const [showMoreTfModal, setShowMoreTfModal] = useState(false);
  const [showSymbolModal, setShowSymbolModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showChartTools, setShowChartTools] = useState(false);
  const [showPrecisionMenu, setShowPrecisionMenu] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  // Live Data States
  const [candles, setCandles] = useState([]);
  const [ticker, setTicker] = useState(null);
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [] });
  const [recentTrades, setRecentTrades] = useState([]);
  const [coinInfo, setCoinInfo] = useState(null);
  const [tradeData, setTradeData] = useState(null);
  const [flowInterval, setFlowInterval] = useState("1D");
  const [loadingChart, setLoadingChart] = useState(true);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  // Pair Search Modal State
  const [pairSearch, setPairSearch] = useState("");
  const [mexcSymbolsList, setMexcSymbolsList] = useState([]);

  // Tick Precision & User Lists
  const [selectedTick, setSelectedTick] = useState(null);
  const [favorites, setFavorites] = useState(() => loadJson("aurax_favorites_v1", ["BTC", "ETH", "SOL", "XAUT"]));
  const [recentPairs, setRecentPairs] = useState(() => loadJson("aurax_recent_chart_pairs", ["BTC", "ETH", "XAUT", "ZEC", "SOL"]));
  const [priceAlerts, setPriceAlerts] = useState(() => loadJson("aurax_price_alerts", []));
  const [alertInput, setAlertInput] = useState("");

  const containerRef = useRef(null);
  const mountedRef = useRef(true);

  // Mutable Viewport & Multi-Touch Gesture Refs (60fps native MEXC pinch + free pan + inertia!)
  const viewStateRef = useRef({
    visibleCount: DEFAULT_VISIBLE_COUNT,
    panOffset: DEFAULT_PAN_OFFSET,
    yZoom: 1,
    yPanPx: 0,
    candlesLen: 0,
    svgH: 300,
    crosshairActive: false,
  });

  const gestureRef = useRef({
    mode: "none", // "none" | "pan" | "pinch" | "yscale" | "crosshair"
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    startPan: DEFAULT_PAN_OFFSET,
    startYPan: 0,
    startYZoom: 1,
    pinchStartDist: 0,
    pinchStartDistY: 0,
    pinchStartCount: DEFAULT_VISIBLE_COUNT,
    pinchStartYZoom: 1,
    pinchAnchorGlobalIdx: 0,
    pinchMidRatio: 0.5,
    longPressTimer: null,
    inertiaRaf: null,
    lastTapTime: 0,
    moved: false,
  });

  useEffect(() => {
    const spSym = String(searchParams.get("symbol") || "").toUpperCase().replace(/USDT$/, "");
    if (spSym && spSym !== symbol) {
      setSymbol(spSym);
    }
  }, [searchParams, symbol]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 70);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("aurax_favorites_v1", JSON.stringify(favorites));
    } catch {
      /* ignore */
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem("aurax_recent_chart_pairs", JSON.stringify(recentPairs));
    } catch {
      /* ignore */
    }
  }, [recentPairs]);

  useEffect(() => {
    try {
      localStorage.setItem("aurax_price_alerts", JSON.stringify(priceAlerts));
    } catch {
      /* ignore */
    }
  }, [priceAlerts]);

  const clampPanValue = useCallback((rawPan, totalLen, visCnt) => {
    const minFutureBlank = -Math.max(5, visCnt * 0.65);
    const maxHistorical = Math.max(0, totalLen - 4);
    return Math.max(minFutureBlank, Math.min(maxHistorical, rawPan));
  }, []);

  const handleResetView = useCallback(() => {
    if (gestureRef.current.inertiaRaf) {
      window.cancelAnimationFrame(gestureRef.current.inertiaRaf);
      gestureRef.current.inertiaRaf = null;
    }
    setVisibleCount(DEFAULT_VISIBLE_COUNT);
    setPanOffset(DEFAULT_PAN_OFFSET);
    setYZoom(1);
    setYPanPx(0);
    setCrosshair(null);
  }, []);

  const handleSnapToLive = useCallback(() => {
    if (gestureRef.current.inertiaRaf) {
      window.cancelAnimationFrame(gestureRef.current.inertiaRaf);
      gestureRef.current.inertiaRaf = null;
    }
    setPanOffset(DEFAULT_PAN_OFFSET);
    setYZoom(1);
    setYPanPx(0);
    setCrosshair(null);
  }, []);

  const selectSymbol = useCallback(
    (nextSym) => {
      const clean = String(nextSym || "BTC").toUpperCase().replace(/USDT$/, "");
      if (!clean) return;
      setSymbol(clean);
      setSelectedTick(null);
      setPanOffset(DEFAULT_PAN_OFFSET);
      setYZoom(1);
      setYPanPx(0);
      setCrosshair(null);
      setShowSymbolModal(false);
      setShowHistoryModal(false);
      setRecentPairs((prev) => [clean, ...prev.filter((x) => x !== clean)].slice(0, 12));
      setSearchParams({ symbol: clean }, { replace: true });
    },
    [setSearchParams]
  );

  const isFavorite = favorites.includes(symbol);
  const toggleFavorite = () => {
    setFavorites((prev) =>
      prev.includes(symbol) ? prev.filter((x) => x !== symbol) : [symbol, ...prev]
    );
  };

  // Fetch Klines + Ticker from MEXC Backend Proxy (increased limit=320 for deep smooth panning!)
  const fetchKlines = useCallback(async (sym, tf) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/mexc/klines?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(tf)}&limit=320`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!mountedRef.current) return;
      if (Array.isArray(data.candles) && data.candles.length) {
        setCandles(data.candles);
      }
      if (data.ticker && Number(data.ticker.price) > 0) {
        setTicker(data.ticker);
      }
    } catch {
      /* keep current candles */
    } finally {
      if (mountedRef.current) setLoadingChart(false);
    }
  }, []);

  // Fetch Depth + Live Trades from MEXC Backend Proxy
  const fetchDepth = useCallback(async (sym) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/mexc/depth?symbol=${encodeURIComponent(sym)}&limit=30`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!mountedRef.current) return;
      if (Array.isArray(data.bids) || Array.isArray(data.asks)) {
        setOrderBook({
          bids: data.bids || [],
          asks: data.asks || [],
        });
      }
      if (Array.isArray(data.trades) && data.trades.length) {
        setRecentTrades(data.trades);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // Fetch Coin Info
  const fetchCoinInfo = useCallback(async (sym) => {
    setLoadingInfo(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/mexc/coin-info?symbol=${encodeURIComponent(sym)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (mountedRef.current) setCoinInfo(data);
    } catch {
      /* ignore */
    } finally {
      if (mountedRef.current) setLoadingInfo(false);
    }
  }, []);

  // Fetch Trading Data (Money Flow Donut, 5-Day Bars, 24h Area)
  const fetchTradeData = useCallback(async (sym, iv) => {
    setLoadingData(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/mexc/trade-data?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(iv)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (mountedRef.current) setTradeData(data);
    } catch {
      /* ignore */
    } finally {
      if (mountedRef.current) setLoadingData(false);
    }
  }, []);

  // Fetch Searchable ALL MEXC Symbols when Pair Picker opens
  useEffect(() => {
    if (!showSymbolModal) return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/mexc/symbols?q=${encodeURIComponent(pairSearch)}&limit=80`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.symbols)) {
          setMexcSymbolsList(data.symbols);
        }
      } catch {
        /* ignore */
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSymbolModal, pairSearch]);

  // Main live lifecycle: MEXC backend polling + Binance WS sub-second overlay
  useEffect(() => {
    mountedRef.current = true;
    setLoadingChart(true);
    setPanOffset(DEFAULT_PAN_OFFSET);
    setYZoom(1);
    setYPanPx(0);
    setCrosshair(null);
    fetchKlines(symbol, timeframe);
    fetchDepth(symbol);

    const klineTimer = window.setInterval(() => fetchKlines(symbol, timeframe), 4000);
    const depthTimer = window.setInterval(() => fetchDepth(symbol), 2500);

    let ws = null;
    if (BINANCE_WS_TF.has(timeframe)) {
      try {
        const low = symbol.toLowerCase();
        ws = new WebSocket(`${BINANCE_WS_BASE}/${low}usdt@kline_${timeframe}/${low}usdt@depth20@100ms`);
        ws.onmessage = (evt) => {
          if (!mountedRef.current) return;
          try {
            const payload = JSON.parse(evt.data);
            const k = payload?.k;
            if (k && Number(k.c) > 0) {
              const liveC = {
                time: Number(k.t),
                open: Number(k.o),
                high: Number(k.h),
                low: Number(k.l),
                close: Number(k.c),
                volume: Number(k.v || 0),
                quoteVolume: Number(k.q || 0),
                closeTime: Number(k.T),
              };
              setCandles((prev) => {
                if (!prev.length) return [liveC];
                const last = prev[prev.length - 1];
                if (last.time === liveC.time) {
                  const cp = prev.slice();
                  cp[cp.length - 1] = liveC;
                  return cp;
                }
                if (liveC.time > last.time) {
                  return [...prev.slice(-349), liveC];
                }
                return prev;
              });
              setTicker((prev) => ({
                ...(prev || {}),
                symbol,
                price: Number(k.c),
                high: Math.max(Number(prev?.high || 0), Number(k.h || 0)),
                low:
                  prev?.low && prev.low > 0
                    ? Math.min(Number(prev.low), Number(k.l || prev.low))
                    : Number(k.l || 0),
              }));
            }
            if (Array.isArray(payload?.bids) && Array.isArray(payload?.asks)) {
              setOrderBook({
                bids: payload.bids.slice(0, 25).map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
                asks: payload.asks.slice(0, 25).map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
              });
            }
          } catch {
            /* ignore */
          }
        };
      } catch {
        /* ignore */
      }
    }

    return () => {
      mountedRef.current = false;
      window.clearInterval(klineTimer);
      window.clearInterval(depthTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [symbol, timeframe, fetchKlines, fetchDepth]);

  useEffect(() => {
    if (topTab === "info") {
      fetchCoinInfo(symbol);
    }
  }, [topTab, symbol, fetchCoinInfo]);

  useEffect(() => {
    if (topTab === "data" || showAiModal) {
      fetchTradeData(symbol, flowInterval);
    }
  }, [topTab, showAiModal, symbol, flowInterval, fetchTradeData]);

  // Live Candle Close Countdown Timer
  useEffect(() => {
    const updateTimer = () => {
      const dur = TF_DURATION_MS[timeframe] || 3_600_000;
      const last = candles[candles.length - 1];
      let closeTs = last?.closeTime && last.closeTime > Date.now() ? last.closeTime : 0;
      if (!closeTs) {
        const now = Date.now();
        closeTs = Math.ceil(now / dur) * dur;
      }
      setCountdownText(fmtCountdown(closeTs - Date.now()));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [timeframe, candles]);

  // Derived Price & Stats
  const ctxCoin = useMemo(
    () => (markets || []).find((m) => String(m?.symbol || "").toUpperCase() === symbol) || null,
    [markets, symbol]
  );

  const latestCandle = candles[candles.length - 1] || null;
  const currentPrice =
    Number(ticker?.price) ||
    Number(latestCandle?.close) ||
    Number(ctxCoin?.live_price || ctxCoin?.current_price || 0);

  const changePct =
    ticker && Number.isFinite(Number(ticker.change24h))
      ? Number(ticker.change24h)
      : Number(ctxCoin?.price_change_percentage_24h || 0);

  const isUp = changePct >= 0;
  const high24h = Number(ticker?.high) || Number(ctxCoin?.high_24h) || (currentPrice * 1.02);
  const low24h = Number(ticker?.low) || Number(ctxCoin?.low_24h) || (currentPrice * 0.98);
  const quoteVol24h = Number(ticker?.quoteVolume) || Number(ctxCoin?.total_volume) || 0;
  const baseVol24h =
    Number(ticker?.baseVolume) || (quoteVol24h > 0 && currentPrice > 0 ? quoteVol24h / currentPrice : 0);

  // Precision grouping for Order Book
  const precisionOptions = useMemo(() => getPrecisionOptions(currentPrice), [currentPrice]);
  const activeTick = selectedTick ?? precisionOptions[0];

  const groupedBids = useMemo(() => {
    const g = groupOrderBook(orderBook.bids, activeTick, true);
    if (g.length) return g;
    if (!currentPrice) return [];
    return Array.from({ length: 16 }, (_, i) => ({
      price: Math.max(0.0001, currentPrice - (i + 1) * activeTick),
      qty: Number((0.15 + ((i * 7) % 10) * 0.45).toFixed(5)),
    }));
  }, [orderBook.bids, activeTick, currentPrice]);

  const groupedAsks = useMemo(() => {
    const g = groupOrderBook(orderBook.asks, activeTick, false);
    if (g.length) return g;
    if (!currentPrice) return [];
    return Array.from({ length: 16 }, (_, i) => ({
      price: currentPrice + (i + 1) * activeTick,
      qty: Number((0.12 + ((i * 5) % 10) * 0.42).toFixed(5)),
    }));
  }, [orderBook.asks, activeTick, currentPrice]);

  const depthStats = useMemo(() => {
    let bidCum = 0;
    const bidsWithCum = groupedBids.map((b) => {
      bidCum += b.qty;
      return { ...b, cum: bidCum };
    });
    let askCum = 0;
    const asksWithCum = groupedAsks.map((a) => {
      askCum += a.qty;
      return { ...a, cum: askCum };
    });
    const maxCum = Math.max(0.0001, bidCum, askCum);
    const totalBoth = Math.max(0.0001, bidCum + askCum);
    const buyPct = Number(((bidCum / totalBoth) * 100).toFixed(1));
    const sellPct = Number((100 - buyPct).toFixed(1));
    return { bidsWithCum, asksWithCum, maxCum, bidCum, askCum, buyPct, sellPct };
  }, [groupedBids, groupedAsks]);

  // Indicators Calculation
  const closes = useMemo(() => candles.map((c) => c.close), [candles]);
  const volumes = useMemo(() => candles.map((c) => c.volume || 0), [candles]);

  const indicators = useMemo(() => {
    return {
      ma7: calcSMA(closes, 7),
      ma25: calcSMA(closes, 25),
      ma99: calcSMA(closes, 99),
      ema12: calcEMA(closes, 12),
      ema26: calcEMA(closes, 26),
      boll: calcBollinger(closes, 20, 2),
      sar: calcPSAR(candles),
      volMa5: calcSMA(volumes, 5),
      volMa10: calcSMA(volumes, 10),
      macd: calcMACD(closes),
      kdj: calcKDJ(candles, 9),
      rsi: calcRSI(closes, 14),
      wr: calcWR(candles, 14),
    };
  }, [candles, closes, volumes]);

  // Chart SVG Geometry & Smooth Floating-Point Viewport
  const SVG_H = fullscreen ? 430 : 320;
  const PLOT_H = SVG_H - TIME_H;

  // Keep viewStateRef synced for native touch/mouse listeners
  viewStateRef.current = {
    visibleCount,
    panOffset,
    yZoom,
    yPanPx,
    candlesLen: candles.length,
    svgH: SVG_H,
    crosshairActive: Boolean(crosshair),
  };

  // Continuous float window: rightEdgeFloat is the continuous candle index at the right edge of PLOT_W
  const clampedPan = clampPanValue(panOffset, candles.length, visibleCount);
  const rightEdgeFloat = Math.max(0, candles.length - 1) - clampedPan;
  const leftEdgeFloat = rightEdgeFloat - visibleCount;

  const firstVisIdx = Math.max(0, Math.floor(leftEdgeFloat) - 1);
  const lastVisIdx = Math.min(candles.length - 1, Math.ceil(rightEdgeFloat) + 1);
  const visibleGlobalIndices = useMemo(() => {
    if (!candles.length || lastVisIdx < firstVisIdx) return [];
    const arr = [];
    for (let i = firstVisIdx; i <= lastVisIdx; i += 1) arr.push(i);
    return arr;
  }, [candles.length, firstVisIdx, lastVisIdx]);

  const colStep = PLOT_W / Math.max(1, visibleCount);
  const candleW = Math.max(1.8, Math.min(22, colStep * 0.66));
  const globalIdxToX = useCallback(
    (gIdx) => (gIdx - leftEdgeFloat) * colStep,
    [leftEdgeFloat, colStep]
  );

  // Visible High & Low (only inside the visible plot window)
  const { viewHigh, viewLow, highPt, lowPt } = useMemo(() => {
    if (!visibleGlobalIndices.length) {
      return {
        viewHigh: currentPrice * 1.01 || 100,
        viewLow: currentPrice * 0.99 || 90,
        highPt: null,
        lowPt: null,
      };
    }
    let hiIdx = visibleGlobalIndices[0];
    let loIdx = visibleGlobalIndices[0];
    for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
      const i = visibleGlobalIndices[k];
      const c = candles[i];
      if (!c) continue;
      if (c.high > candles[hiIdx].high) hiIdx = i;
      if (c.low < candles[loIdx].low) loIdx = i;
    }
    let mx = candles[hiIdx].high;
    let mn = candles[loIdx].low;
    if (activeOverlays.includes("BOLL")) {
      for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
        const i = visibleGlobalIndices[k];
        if (indicators.boll.upper[i] != null) mx = Math.max(mx, indicators.boll.upper[i]);
        if (indicators.boll.lower[i] != null) mn = Math.min(mn, indicators.boll.lower[i]);
      }
    }
    return {
      viewHigh: mx,
      viewLow: mn,
      highPt: { globalIdx: hiIdx, value: candles[hiIdx].high },
      lowPt: { globalIdx: loIdx, value: candles[loIdx].low },
    };
  }, [visibleGlobalIndices, candles, currentPrice, activeOverlays, indicators.boll]);

  // Apply MEXC vertical zoom (yZoom) + free vertical pan (yPanPx)
  const baseSpan = Math.max(1e-8, viewHigh - viewLow);
  const midPrice = (viewHigh + viewLow) / 2;
  const scaledSpan = (baseSpan * 1.18) / Math.max(0.3, yZoom);
  const panPriceShift = (yPanPx / Math.max(1, PLOT_H)) * scaledSpan;
  const maxY = midPrice + scaledSpan / 2 + panPriceShift;
  const minY = midPrice - scaledSpan / 2 + panPriceShift;
  const ySpan = Math.max(1e-8, maxY - minY);

  const priceToY = useCallback(
    (p) => 8 + ((maxY - Number(p)) / ySpan) * (PLOT_H - 16),
    [maxY, ySpan, PLOT_H]
  );

  const yToPrice = useCallback(
    (y) => maxY - ((y - 8) / Math.max(1, PLOT_H - 16)) * ySpan,
    [maxY, ySpan, PLOT_H]
  );

  const handleZoomIn = () => setVisibleCount((v) => Math.max(MIN_VISIBLE_COUNT, v * 0.78));
  const handleZoomOut = () => setVisibleCount((v) => Math.min(MAX_VISIBLE_COUNT, v * 1.28));

  // ============================================================================
  // NATIVE NON-PASSIVE TWO-FINGER PINCH-ZOOM + FREE 2D PAN + INERTIA + CROSSHAIR
  // ============================================================================
  useEffect(() => {
    const el = containerRef.current;
    if (!el || topTab !== "markets") return undefined;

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

    const getPlotMetrics = () => {
      const rect = el.getBoundingClientRect();
      const plotRatio = PLOT_W / SVG_W;
      const plotPxW = Math.max(60, rect.width * plotRatio);
      return { rect, plotPxW };
    };

    const setCrosshairFromClient = (clientX, clientY) => {
      const { rect, plotPxW } = getPlotMetrics();
      const vs = viewStateRef.current;
      if (!vs.candlesLen) return;
      const localX = Math.max(0, Math.min(plotPxW, clientX - rect.left));
      const localY = Math.max(0, Math.min(rect.height, clientY - rect.top));
      const rEdge = Math.max(0, vs.candlesLen - 1) - vs.panOffset;
      const lEdge = rEdge - vs.visibleCount;
      const gIdx = Math.max(
        0,
        Math.min(vs.candlesLen - 1, Math.round(lEdge + (localX / plotPxW) * vs.visibleCount))
      );
      const svgY = (localY / Math.max(1, rect.height)) * vs.svgH;
      setCrosshair({ globalIdx: gIdx, svgY: Math.max(10, Math.min(vs.svgH - TIME_H - 6, svgY)) });
    };

    const onTouchStart = (e) => {
      // Allow interactive overlay buttons inside container (AI / Fullscreen / Snap-Back) to work normally
      if (e.target && e.target.closest && e.target.closest("button")) return;

      stopInertia();
      clearLongPress();
      const g = gestureRef.current;
      const vs = viewStateRef.current;
      const { rect, plotPxW } = getPlotMetrics();

      if (e.touches.length === 2) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dx = t1.clientX - t0.clientX;
        const dy = t1.clientY - t0.clientY;
        const dist = Math.hypot(dx, dy);
        const midX = Math.max(0, Math.min(plotPxW, (t0.clientX + t1.clientX) / 2 - rect.left));
        const midRatio = midX / plotPxW;
        const rEdge = Math.max(0, vs.candlesLen - 1) - vs.panOffset;
        const lEdge = rEdge - vs.visibleCount;

        g.mode = "pinch";
        g.pinchStartDist = Math.max(12, dist);
        g.pinchStartDistY = Math.max(14, Math.abs(dy));
        g.pinchStartCount = vs.visibleCount;
        g.pinchStartYZoom = vs.yZoom;
        g.pinchMidRatio = midRatio;
        g.pinchAnchorGlobalIdx = lEdge + midRatio * vs.visibleCount;
        setCrosshair(null);
        return;
      }

      if (e.touches.length === 1) {
        e.preventDefault();
        const t0 = e.touches[0];
        const localX = t0.clientX - rect.left;

        // Double-tap resets zoom & snaps back to live candle
        const now = Date.now();
        if (now - g.lastTapTime < 280) {
          g.lastTapTime = 0;
          handleResetView();
          return;
        }
        g.lastTapTime = now;

        g.startX = t0.clientX;
        g.startY = t0.clientY;
        g.lastX = t0.clientX;
        g.lastTime = performance.now();
        g.velocityX = 0;
        g.moved = false;
        g.startPan = vs.panOffset;
        g.startYPan = vs.yPanPx;
        g.startYZoom = vs.yZoom;

        if (localX >= plotPxW) {
          // Dragging on right price axis zooms Y-scale freely!
          g.mode = "yscale";
        } else {
          g.mode = "pan";
          // Long-press activates exact MEXC crosshair + OHLC tooltip
          g.longPressTimer = window.setTimeout(() => {
            if (!g.moved) {
              g.mode = "crosshair";
              setCrosshairFromClient(t0.clientX, t0.clientY);
              if (navigator.vibrate) {
                try {
                  navigator.vibrate(14);
                } catch {
                  /* ignore */
                }
              }
            }
          }, 250);
        }
      }
    };

    const onTouchMove = (e) => {
      const g = gestureRef.current;
      if (g.mode === "none" && e.touches.length < 2) return;
      const vs = viewStateRef.current;
      const { rect, plotPxW } = getPlotMetrics();

      if (e.touches.length === 2) {
        e.preventDefault();
        clearLongPress();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dx = t1.clientX - t0.clientX;
        const dy = t1.clientY - t0.clientY;
        const dist = Math.hypot(dx, dy);
        const midX = Math.max(0, Math.min(plotPxW, (t0.clientX + t1.clientX) / 2 - rect.left));
        const midRatio = midX / plotPxW;

        if (g.mode !== "pinch") {
          const rEdge = Math.max(0, vs.candlesLen - 1) - vs.panOffset;
          const lEdge = rEdge - vs.visibleCount;
          g.mode = "pinch";
          g.pinchStartDist = Math.max(12, dist);
          g.pinchStartDistY = Math.max(14, Math.abs(dy));
          g.pinchStartCount = vs.visibleCount;
          g.pinchStartYZoom = vs.yZoom;
          g.pinchMidRatio = midRatio;
          g.pinchAnchorGlobalIdx = lEdge + midRatio * vs.visibleCount;
        }

        // Two-finger spread (dist grows) -> fewer visible candles (ZOOM IN)!
        // Two-finger pinch (dist shrinks) -> more visible candles (ZOOM OUT)!
        const scaleRatio = dist / Math.max(12, g.pinchStartDist);
        const nextCount = Math.max(
          MIN_VISIBLE_COUNT,
          Math.min(MAX_VISIBLE_COUNT, g.pinchStartCount / scaleRatio)
        );
        const nextLeftEdge = g.pinchAnchorGlobalIdx - midRatio * nextCount;
        const nextRightEdge = nextLeftEdge + nextCount;
        const rawPan = Math.max(0, vs.candlesLen - 1) - nextRightEdge;
        const nextPan = clampPanValue(rawPan, vs.candlesLen, nextCount);

        setVisibleCount(nextCount);
        setPanOffset(nextPan);

        // If user pinches predominantly vertically, scale Y-axis smoothly too!
        if (Math.abs(dy) > Math.abs(dx) * 1.4 && g.pinchStartDistY > 22) {
          const nextYZ = Math.max(0.35, Math.min(3.8, g.pinchStartYZoom * (Math.abs(dy) / g.pinchStartDistY)));
          setYZoom(nextYZ);
        }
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
          setCrosshairFromClient(t0.clientX, t0.clientY);
          return;
        }

        if (g.mode === "yscale") {
          const factor = Math.exp(-dy * 0.006);
          setYZoom(Math.max(0.35, Math.min(3.8, g.startYZoom * factor)));
          return;
        }

        if (g.mode === "pan") {
          const now = performance.now();
          const dt = Math.max(8, now - g.lastTime);
          const stepDx = t0.clientX - g.lastX;
          g.velocityX = stepDx / dt; // px / ms
          g.lastX = t0.clientX;
          g.lastTime = now;

          const candlesPerPx = vs.visibleCount / plotPxW;
          const nextPan = clampPanValue(g.startPan + dx * candlesPerPx, vs.candlesLen, vs.visibleCount);
          setPanOffset(nextPan);

          // Smooth vertical movement just like MEXC!
          if (Math.abs(vs.yZoom - 1) > 0.04 || Math.abs(dy) > 20) {
            const svgDy = (dy / Math.max(1, rect.height)) * vs.svgH;
            setYPanPx(Math.max(-200, Math.min(200, g.startYPan + svgDy)));
          }
          setCrosshair(null);
        }
      }
    };

    const onTouchEnd = (e) => {
      clearLongPress();
      const g = gestureRef.current;
      const vs = viewStateRef.current;
      const { plotPxW } = getPlotMetrics();

      if (e.touches.length === 1 && g.mode === "pinch") {
        // Seamless transition from 2-finger pinch to 1-finger pan without jumping
        const t0 = e.touches[0];
        g.mode = "pan";
        g.startX = t0.clientX;
        g.startY = t0.clientY;
        g.lastX = t0.clientX;
        g.startPan = vs.panOffset;
        g.startYPan = vs.yPanPx;
        return;
      }

      if (e.touches.length === 0) {
        if (!g.moved && vs.crosshairActive && g.mode !== "crosshair") {
          setCrosshair(null);
        } else if (g.mode === "pan" && Math.abs(g.velocityX) > 0.16) {
          // Kinetic inertia glide
          let velPx = g.velocityX * 15;
          let curPan = vs.panOffset;
          const stepGlide = () => {
            velPx *= 0.91;
            if (Math.abs(velPx) < 0.35) {
              g.inertiaRaf = null;
              return;
            }
            const curVs = viewStateRef.current;
            curPan = clampPanValue(
              curPan + velPx * (curVs.visibleCount / plotPxW),
              curVs.candlesLen,
              curVs.visibleCount
            );
            setPanOffset(curPan);
            g.inertiaRaf = window.requestAnimationFrame(stepGlide);
          };
          g.inertiaRaf = window.requestAnimationFrame(stepGlide);
        }
        g.mode = "none";
      }
    };

    // Desktop Mouse Drag + Wheel Zoom
    const onMouseDown = (e) => {
      if (e.target && e.target.closest && e.target.closest("button")) return;
      stopInertia();
      const { rect, plotPxW } = getPlotMetrics();
      const localX = e.clientX - rect.left;
      const vs = viewStateRef.current;
      const g = gestureRef.current;
      g.mode = localX >= plotPxW ? "yscale" : "pan";
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.startPan = vs.panOffset;
      g.startYPan = vs.yPanPx;
      g.startYZoom = vs.yZoom;
      g.moved = false;
    };

    const onMouseMove = (e) => {
      const g = gestureRef.current;
      if (g.mode === "none") return;
      const vs = viewStateRef.current;
      const { rect, plotPxW } = getPlotMetrics();
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) g.moved = true;

      if (g.mode === "yscale") {
        const factor = Math.exp(-dy * 0.006);
        setYZoom(Math.max(0.35, Math.min(3.8, g.startYZoom * factor)));
      } else if (g.mode === "pan") {
        const nextPan = clampPanValue(
          g.startPan + dx * (vs.visibleCount / plotPxW),
          vs.candlesLen,
          vs.visibleCount
        );
        setPanOffset(nextPan);
        if (Math.abs(vs.yZoom - 1) > 0.04 || Math.abs(dy) > 16) {
          const svgDy = (dy / Math.max(1, rect.height)) * vs.svgH;
          setYPanPx(Math.max(-200, Math.min(200, g.startYPan + svgDy)));
        }
        setCrosshair(null);
      }
    };

    const onMouseUp = () => {
      gestureRef.current.mode = "none";
    };

    const onWheel = (e) => {
      e.preventDefault();
      const { rect, plotPxW } = getPlotMetrics();
      const vs = viewStateRef.current;
      const mouseX = Math.max(0, Math.min(plotPxW, e.clientX - rect.left));
      const ratio = mouseX / plotPxW;
      const rEdge = Math.max(0, vs.candlesLen - 1) - vs.panOffset;
      const lEdge = rEdge - vs.visibleCount;
      const anchor = lEdge + ratio * vs.visibleCount;

      const factor = e.deltaY < 0 ? 0.86 : 1.16;
      const nextCount = Math.max(MIN_VISIBLE_COUNT, Math.min(MAX_VISIBLE_COUNT, vs.visibleCount * factor));
      const nextRightEdge = anchor + (1 - ratio) * nextCount;
      const nextPan = clampPanValue(Math.max(0, vs.candlesLen - 1) - nextRightEdge, vs.candlesLen, nextCount);
      setVisibleCount(nextCount);
      setPanOffset(nextPan);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: false });
    el.addEventListener("touchcancel", onTouchEnd, { passive: false });
    el.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      stopInertia();
      clearLongPress();
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      el.removeEventListener("wheel", onWheel);
    };
  }, [clampPanValue, handleResetView, topTab]);

  const toggleOverlay = (name) => {
    setActiveOverlays((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const priceTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY - t * ySpan);
  const timeTicks = useMemo(() => {
    if (!visibleGlobalIndices.length) return [];
    const step = Math.max(1, Math.round(visibleCount / 4));
    const startT = Math.ceil(firstVisIdx / step) * step;
    const out = [];
    for (let i = startT; i <= lastVisIdx; i += step) {
      if (candles[i]) out.push(i);
    }
    return out;
  }, [visibleGlobalIndices.length, visibleCount, firstVisIdx, lastVisIdx, candles]);

  const overlayLines = useMemo(() => {
    const out = [];
    const build = (arr, color, w = 1.15) => {
      const pts = [];
      for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
        const gIdx = visibleGlobalIndices[k];
        const v = arr[gIdx];
        if (v == null || !Number.isFinite(v)) continue;
        pts.push(`${pts.length === 0 ? "M" : "L"}${globalIdxToX(gIdx).toFixed(1)},${priceToY(v).toFixed(1)}`);
      }
      if (pts.length > 1) out.push({ d: pts.join(" "), color, w });
    };
    if (activeOverlays.includes("MA")) {
      build(indicators.ma7, "#F5B900", 1.15);
      build(indicators.ma25, "#38BDF8", 1.15);
      build(indicators.ma99, "#C084FC", 1.15);
    }
    if (activeOverlays.includes("EMA")) {
      build(indicators.ema12, "#22D3EE", 1.2);
      build(indicators.ema26, "#FB923C", 1.2);
    }
    if (activeOverlays.includes("BOLL")) {
      build(indicators.boll.upper, "#60A5FA", 1.1);
      build(indicators.boll.mid, "#FBBF24", 1.1);
      build(indicators.boll.lower, "#60A5FA", 1.1);
    }
    return out;
  }, [activeOverlays, indicators, visibleGlobalIndices, globalIdxToX, priceToY]);

  const crosshairCandle = crosshair && candles[crosshair.globalIdx] ? candles[crosshair.globalIdx] : null;
  const activeCandle = crosshairCandle || latestCandle;
  const activeTfMeta = ALL_TF_MAP[timeframe];
  const isMoreTfActive = MORE_TIMEFRAMES.some((t) => t.id === timeframe);
  const isScrolledAway = clampedPan > 2.5;
  const isManualY = Math.abs(yZoom - 1) > 0.04 || Math.abs(yPanPx) > 4;

  // Live AI Signal Summary
  const aiSummary = useMemo(() => {
    const lastRsi = indicators.rsi[indicators.rsi.length - 1] ?? 50;
    const lastMacd = indicators.macd.hist[indicators.macd.hist.length - 1] ?? 0;
    const score =
      (lastRsi > 52 ? 1 : -1) +
      (lastMacd >= 0 ? 1 : -1) +
      (depthStats.buyPct >= 50 ? 1 : -1);
    const bullish = score >= 1;
    return {
      rsi: lastRsi.toFixed(1),
      macdHist: lastMacd.toFixed(3),
      buyPressure: depthStats.buyPct,
      verdictAr: bullish ? "تجميع ذكي وإشارة صاعدة" : "ضغط تصريف وحذر قصير المدى",
      verdictEn: bullish ? "Smart Money Accumulation (Bullish)" : "Distribution Pressure (Cautious)",
      bullish,
    };
  }, [indicators.rsi, indicators.macd.hist, depthStats.buyPct]);

  // Sub-indicator Renderer (Synced with exact float globalIdxToX!)
  const renderSubPanel = () => {
    if (!visibleGlobalIndices.length) return null;
    const SUB_W = SVG_W;
    const SUB_H = 74;
    const SUB_PLOT_W = SUB_W - AXIS_W;
    const barW = Math.max(1.6, Math.min(14, colStep * 0.6));
    const lastVis = visibleGlobalIndices[visibleGlobalIndices.length - 1];

    if (subIndicator === "VOL" || subIndicator === "MAVOL") {
      let maxV = 1e-6;
      for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
        const v = candles[visibleGlobalIndices[k]]?.volume || 0;
        if (v > maxV) maxV = v;
      }
      const buildVolPath = (arr) => {
        const pts = [];
        for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
          const gIdx = visibleGlobalIndices[k];
          const v = arr[gIdx];
          if (v == null) continue;
          const x = globalIdxToX(gIdx);
          const y = SUB_H - 4 - (v / maxV) * (SUB_H - 14);
          pts.push(`${pts.length === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
        }
        return pts.join(" ");
      };
      const pathMa5 = subIndicator === "MAVOL" ? buildVolPath(indicators.volMa5) : "";
      const pathMa10 = subIndicator === "MAVOL" ? buildVolPath(indicators.volMa10) : "";

      return (
        <div className="space-y-0.5">
          <div dir="ltr" className="flex items-center gap-3 text-[9.5px] mono px-2 text-[var(--ax-text3)]">
            <span className="text-[var(--ax-text2)] font-bold">VOL: {fmtCompact(candles[lastVis]?.volume || 0)}</span>
            {subIndicator === "MAVOL" && (
              <>
                <span className="text-[#F5B900]">MA5: {fmtCompact(indicators.volMa5[lastVis] || 0)}</span>
                <span className="text-[#C084FC]">MA10: {fmtCompact(indicators.volMa10[lastVis] || 0)}</span>
              </>
            )}
          </div>
          <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
            <defs>
              <clipPath id="subPlotClip">
                <rect x="0" y="0" width={SUB_PLOT_W} height={SUB_H} />
              </clipPath>
            </defs>
            <g clipPath="url(#subPlotClip)">
              {visibleGlobalIndices.map((gIdx) => {
                const c = candles[gIdx];
                if (!c) return null;
                const h = Math.max(1.5, ((c.volume || 0) / maxV) * (SUB_H - 12));
                return (
                  <rect
                    key={c.time}
                    x={globalIdxToX(gIdx) - barW / 2}
                    y={SUB_H - 3 - h}
                    width={barW}
                    height={h}
                    fill={c.close >= c.open ? "#12B76A" : "#F6465D"}
                    opacity="0.72"
                  />
                );
              })}
              {pathMa5 && <path d={pathMa5} fill="none" stroke="#F5B900" strokeWidth="1.15" />}
              {pathMa10 && <path d={pathMa10} fill="none" stroke="#C084FC" strokeWidth="1.15" />}
            </g>
            <text x={SUB_PLOT_W + 6} y={12} fontSize="9" fill="#8B94A6" className="mono">{fmtCompact(maxV)}</text>
          </svg>
        </div>
      );
    }

    if (subIndicator === "MACD") {
      let absMax = 1e-6;
      for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
        const gIdx = visibleGlobalIndices[k];
        absMax = Math.max(
          absMax,
          Math.abs(indicators.macd.hist[gIdx] || 0),
          Math.abs(indicators.macd.macdLine[gIdx] || 0),
          Math.abs(indicators.macd.signalLine[gIdx] || 0)
        );
      }
      const midY = SUB_H / 2;
      const toY = (v) => midY - (v / absMax) * (SUB_H / 2 - 8);
      const pM = visibleGlobalIndices
        .map((gIdx, k) => `${k === 0 ? "M" : "L"}${globalIdxToX(gIdx).toFixed(1)},${toY(indicators.macd.macdLine[gIdx] || 0).toFixed(1)}`)
        .join(" ");
      const pS = visibleGlobalIndices
        .map((gIdx, k) => `${k === 0 ? "M" : "L"}${globalIdxToX(gIdx).toFixed(1)},${toY(indicators.macd.signalLine[gIdx] || 0).toFixed(1)}`)
        .join(" ");
      return (
        <div className="space-y-0.5">
          <div dir="ltr" className="flex items-center gap-3 text-[9.5px] mono px-2 text-[var(--ax-text3)]">
            <span>MACD(12,26,9)</span>
            <span className="text-[#F5B900]">DIF: {(indicators.macd.macdLine[lastVis] || 0).toFixed(2)}</span>
            <span className="text-[#38BDF8]">DEA: {(indicators.macd.signalLine[lastVis] || 0).toFixed(2)}</span>
          </div>
          <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
            <defs>
              <clipPath id="subMacdClip">
                <rect x="0" y="0" width={SUB_PLOT_W} height={SUB_H} />
              </clipPath>
            </defs>
            <line x1="0" y1={midY} x2={SUB_PLOT_W} y2={midY} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <g clipPath="url(#subMacdClip)">
              {visibleGlobalIndices.map((gIdx) => {
                const v = indicators.macd.hist[gIdx] || 0;
                const yv = toY(v);
                return (
                  <rect
                    key={gIdx}
                    x={globalIdxToX(gIdx) - barW / 2}
                    y={Math.min(midY, yv)}
                    width={barW}
                    height={Math.max(1.2, Math.abs(yv - midY))}
                    fill={v >= 0 ? "#12B76A" : "#F6465D"}
                    opacity="0.82"
                  />
                );
              })}
              <path d={pM} fill="none" stroke="#F5B900" strokeWidth="1.2" />
              <path d={pS} fill="none" stroke="#38BDF8" strokeWidth="1.15" />
            </g>
          </svg>
        </div>
      );
    }

    let arr1 = [];
    let arr2 = null;
    let arr3 = null;
    let hdr = "";
    if (subIndicator === "KDJ") {
      arr1 = indicators.kdj.kArr;
      arr2 = indicators.kdj.dArr;
      arr3 = indicators.kdj.jArr;
      hdr = `KDJ(9,3,3) K:${(arr1[lastVis] ?? 50).toFixed(1)} D:${(arr2[lastVis] ?? 50).toFixed(1)} J:${(arr3[lastVis] ?? 50).toFixed(1)}`;
    } else if (subIndicator === "RSI") {
      arr1 = indicators.rsi;
      hdr = `RSI(14): ${(arr1[lastVis] ?? 50).toFixed(2)}`;
    } else {
      arr1 = indicators.wr;
      hdr = `WR(14): ${(arr1[lastVis] ?? -50).toFixed(2)}`;
    }
    const valsAll = [];
    for (let k = 0; k < visibleGlobalIndices.length; k += 1) {
      const gIdx = visibleGlobalIndices[k];
      if (Number.isFinite(arr1[gIdx])) valsAll.push(arr1[gIdx]);
      if (arr2 && Number.isFinite(arr2[gIdx])) valsAll.push(arr2[gIdx]);
      if (arr3 && Number.isFinite(arr3[gIdx])) valsAll.push(arr3[gIdx]);
    }
    const minV = valsAll.length ? Math.min(...valsAll) : 0;
    const maxV = valsAll.length ? Math.max(...valsAll) : 100;
    const spanV = Math.max(1e-6, maxV - minV);
    const mapY = (v) => 8 + ((maxV - v) / spanV) * (SUB_H - 16);
    const toPath = (arr) =>
      visibleGlobalIndices
        .map((gIdx, k) => `${k === 0 ? "M" : "L"}${globalIdxToX(gIdx).toFixed(1)},${mapY(arr[gIdx] ?? minV).toFixed(1)}`)
        .join(" ");

    return (
      <div className="space-y-0.5">
        <div dir="ltr" className="text-[9.5px] mono px-2 text-[var(--ax-amber)] font-bold">{hdr}</div>
        <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
          <defs>
            <clipPath id="subOscClip">
              <rect x="0" y="0" width={SUB_PLOT_W} height={SUB_H} />
            </clipPath>
          </defs>
          <line x1="0" y1={SUB_H / 2} x2={SUB_PLOT_W} y2={SUB_H / 2} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <g clipPath="url(#subOscClip)">
            <path d={toPath(arr1)} fill="none" stroke="#F5B900" strokeWidth="1.25" />
            {arr2 && <path d={toPath(arr2)} fill="none" stroke="#38BDF8" strokeWidth="1.15" />}
            {arr3 && <path d={toPath(arr3)} fill="none" stroke="#C084FC" strokeWidth="1.1" />}
          </g>
          <text x={SUB_PLOT_W + 6} y={13} fontSize="9" fill="#8B94A6" className="mono">{maxV.toFixed(0)}</text>
          <text x={SUB_PLOT_W + 6} y={SUB_H - 4} fontSize="9" fill="#8B94A6" className="mono">{minV.toFixed(0)}</text>
        </svg>
      </div>
    );
  };

  const addPriceAlert = () => {
    const val = Number(alertInput);
    if (!Number.isFinite(val) || val <= 0) return;
    setPriceAlerts((prev) => [
      { id: `${Date.now()}`, symbol, price: val, created: new Date().toLocaleTimeString() },
      ...prev.slice(0, 14),
    ]);
    setAlertInput("");
  };

  const showCompactHeaderPrice = scrolled || topTab !== "markets";

  // Precompute live price Y clamped safely inside main plot
  const liveYRaw = currentPrice > 0 ? priceToY(currentPrice) : PLOT_H / 2;
  const liveYClamped = Math.max(16, Math.min(PLOT_H - 16, liveYRaw));
  const liveYPercent = (liveYClamped / SVG_H) * 100;

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-32 select-none"
    >
      {/* 1. STICKY TOP HEADER & 3 MAIN TABS (EXACT MEXC LAYOUT) */}
      <div
        style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/95 backdrop-blur-md border-b border-[var(--ax-border)]/70"
      >
        <div className="max-w-[560px] mx-auto px-3">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 py-2">
            {/* Right in RTL: Back Chevron + Pair Selector (+ Compact Price when scrolled) */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Back"
                className="p-1 text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition shrink-0"
              >
                {isEn ? <ChevronLeft size={21} /> : <ChevronRight size={21} />}
              </button>

              <button
                type="button"
                onClick={() => setShowSymbolModal(true)}
                className="flex flex-col items-start min-w-0 text-start"
              >
                <div className="flex items-center gap-1">
                  <span dir="ltr" className="text-[17px] font-extrabold mono text-[var(--ax-text)] leading-tight">
                    {symbol}/USDT
                  </span>
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                </div>
                {showCompactHeaderPrice && (
                  <div dir="ltr" className="flex items-center gap-1.5 text-[11px] font-bold mono leading-tight mt-0.5">
                    <span className={isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"}>
                      {fmtPrice(currentPrice)}
                    </span>
                    <span className={isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"}>
                      {fmtSignedPct(changePct)}
                    </span>
                  </div>
                )}
              </button>
            </div>

            {/* Left in RTL: History, Bell, Star */}
            <div className="flex items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                aria-label="Recent Pairs"
                className="text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
              >
                <History size={19} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlertInput(currentPrice > 0 ? String(currentPrice) : "");
                  setShowAlertModal(true);
                }}
                aria-label="Price Alert"
                className="relative text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
              >
                <Bell size={19} />
                {priceAlerts.some((a) => a.symbol === symbol) && (
                  <span className="absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full bg-[var(--ax-amber)]" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleFavorite}
                aria-label="Favorite"
                className="text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
              >
                <Star
                  size={19}
                  className={isFavorite ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]" : "text-[var(--ax-text2)]"}
                />
              </button>
            </div>
          </div>

          {/* 3 Primary Tabs: الأسواق | معلومات | بيانات التداول */}
          <div className="flex items-center gap-6 pt-1 text-[13px] font-bold">
            {[
              { id: "markets", ar: "الأسواق", en: "Markets" },
              { id: "info", ar: "معلومات", en: "Info" },
              { id: "data", ar: "بيانات التداول", en: "Trading Data" },
            ].map((t) => {
              const active = topTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTopTab(t.id)}
                  className={`pb-2.5 relative transition ${
                    active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {isEn ? t.en : t.ar}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[var(--ax-amber)]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ====================================================================== */}
      {/* TAB 1: الأسواق (LIVE CHART + ORDER BOOK / LIQUIDITY / TRADES)          */}
      {/* ====================================================================== */}
      {topTab === "markets" && (
        <div className="max-w-[560px] mx-auto px-3 pt-3 space-y-2.5">
          {/* Hero Price & 24h Stats Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div
                dir="ltr"
                className={`text-[30px] font-extrabold mono leading-none tracking-tight ${
                  isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                }`}
              >
                {fmtPrice(currentPrice)}
              </div>
              <div dir="ltr" className="flex items-center gap-1.5 text-xs mono mt-1.5">
                <span className="text-[var(--ax-text2)]">
                  ≈{isSar ? fmtVal(currentPrice) : `${fmtPrice(convertVal(currentPrice))} USD`}
                </span>
                <span className={`font-bold ${isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"}`}>
                  {fmtSignedPct(changePct)}
                </span>
              </div>
            </div>

            <div className="space-y-1 text-[10.5px] min-w-[165px]">
              {[
                { label: isEn ? "24h High" : "24 ساعة صعود", val: fmtPrice(high24h) },
                { label: isEn ? "24h Low" : "24 ساعة هبوط", val: fmtPrice(low24h) },
                { label: isEn ? `24h Vol(${symbol})` : `حجم (${symbol}) 24h`, val: fmtCompact(baseVol24h) },
                { label: isEn ? "24h Vol(USDT)" : "حجم 24 ساعة (USDT)", val: fmtCompact(quoteVol24h) },
              ].map((r) => (
                <div key={r.label} className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ax-text3)] truncate">{r.label}</span>
                  <span dir="ltr" className="font-bold mono text-[var(--ax-text)] shrink-0">
                    {r.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* AI Smart Money Prompt Row */}
          <button
            type="button"
            onClick={() => setShowAiModal(true)}
            className="w-full py-2 px-1 border-y border-[var(--ax-border)]/50 flex items-center justify-between gap-2 text-xs hover:opacity-85 transition"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-0.5 text-[var(--ax-amber)] font-black text-[11px] shrink-0">
                <Sparkles size={13} />
                <span>AI</span>
              </span>
              <span className="font-semibold text-[var(--ax-text)] truncate">
                {isEn
                  ? `Are smart funds accumulating or distributing ${symbol}?`
                  : `هل تقوم الأموال الذكية بتجميع ${symbol} أم بتصريفه؟`}
              </span>
            </div>
            {isEn ? (
              <ChevronRight size={14} className="text-[var(--ax-text3)] shrink-0" />
            ) : (
              <ChevronLeft size={14} className="text-[var(--ax-text3)] shrink-0" />
            )}
          </button>

          {/* Timeframes Row + Chart Tool Icons */}
          <div className="flex items-center justify-between gap-1.5 text-xs">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {PRIMARY_TIMEFRAMES.map((tf) => {
                const active = tf.isLine ? chartType === "line" : chartType === "candles" && timeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => {
                      if (tf.isLine) {
                        setChartType((prev) => (prev === "line" ? "candles" : "line"));
                      } else {
                        setChartType("candles");
                        setTimeframe(tf.id);
                      }
                    }}
                    className={`px-2 py-1 rounded-lg font-bold whitespace-nowrap transition ${
                      active
                        ? "bg-[var(--ax-s1)] text-[var(--ax-text)] border border-[var(--ax-border)] font-extrabold"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {isEn ? tf.labelEn : tf.labelAr}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowMoreTfModal(true)}
                className={`px-2 py-1 rounded-lg font-bold whitespace-nowrap inline-flex items-center gap-0.5 transition ${
                  isMoreTfActive
                    ? "bg-[var(--ax-s1)] text-[var(--ax-amber)] border border-[var(--ax-amber)]/40 font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                <span>
                  {isMoreTfActive
                    ? isEn
                      ? activeTfMeta?.labelEn
                      : activeTfMeta?.labelAr
                    : isEn
                    ? "More"
                    : "المزيد"}
                </span>
                <ChevronDown size={11} />
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowChartTools((v) => !v)}
                aria-label="Chart Tools"
                className={`p-1 rounded-lg transition ${
                  showChartTools ? "text-[var(--ax-amber)] bg-[var(--ax-s1)]" : "text-[var(--ax-text2)]"
                }`}
              >
                <CandlestickChart size={16} />
              </button>
              <button
                type="button"
                onClick={() => setShowMoreTfModal(true)}
                aria-label="Interval Settings"
                className="p-1 rounded-lg text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>
          </div>

          {/* Optional Quick Zoom/Reset Toolbar */}
          {showChartTools && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)] inline-flex items-center gap-1"
                >
                  <ZoomIn size={12} />
                  <span>{isEn ? "Zoom+" : "تكبير"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)] inline-flex items-center gap-1"
                >
                  <ZoomOut size={12} />
                  <span>{isEn ? "Zoom-" : "تصغير"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)] inline-flex items-center gap-1"
                >
                  <RotateCcw size={12} />
                  <span>{isEn ? "Reset" : "ضبط"}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => fetchKlines(symbol, timeframe)}
                className="text-[var(--ax-amber)] inline-flex items-center gap-1 font-bold"
              >
                <RefreshCw size={12} />
                <span>{isEn ? "Sync" : "مزامنة"}</span>
              </button>
            </div>
          )}

          {/* MAIN INTERACTIVE MEXC CANDLESTICK CHART (FREE 2D PAN + 2-FINGER PINCH ZOOM + LONG-PRESS OHLC) */}
          <div
            ref={containerRef}
            style={{ touchAction: "none" }}
            data-testid="market-chart-interactive-box"
            className="relative w-full rounded-xl bg-[#070A0F] border border-[var(--ax-border)]/70 overflow-hidden cursor-grab active:cursor-grabbing"
          >
            {/* Subtle AuraX Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]">
              <span className="text-3xl font-black tracking-[0.28em] mono text-white">AURAX</span>
            </div>

            {/* Active OHLC Readout (hidden when full MEXC Crosshair Card is open) */}
            {activeCandle && !crosshairCandle && (
              <div
                dir="ltr"
                className="pointer-events-none absolute top-1.5 start-2 z-10 flex flex-wrap items-center gap-2 text-[9.5px] mono bg-[#070A0F]/80 px-1.5 py-0.5 rounded"
              >
                <span className="text-[#8B94A6]">{fmtAxisDate(activeCandle.time, timeframe)}</span>
                <span className="text-[#E2E8F0]">O:{fmtPrice(activeCandle.open)}</span>
                <span className="text-[#12B76A]">H:{fmtPrice(activeCandle.high)}</span>
                <span className="text-[#F6465D]">L:{fmtPrice(activeCandle.low)}</span>
                <span className={activeCandle.close >= activeCandle.open ? "text-[#12B76A] font-bold" : "text-[#F6465D] font-bold"}>
                  C:{fmtPrice(activeCandle.close)}
                </span>
              </div>
            )}

            {/* EXACT MEXC LONG-PRESS OHLC FLOATING CARD (Video Frame 00:06) */}
            {crosshairCandle && (() => {
              const cxSvg = globalIdxToX(crosshair.globalIdx);
              const placeLeft = cxSvg > PLOT_W * 0.48;
              const diff = crosshairCandle.close - crosshairCandle.open;
              const diffPct = crosshairCandle.open > 0 ? (diff / crosshairCandle.open) * 100 : 0;
              const ampPct = crosshairCandle.low > 0 ? ((crosshairCandle.high - crosshairCandle.low) / crosshairCandle.low) * 100 : 0;
              const qVol = crosshairCandle.quoteVolume || crosshairCandle.volume * crosshairCandle.close;
              const rows = [
                { lbl: isEn ? "Time" : "الوقت", val: fmtTooltipTime(crosshairCandle.time), col: "text-[#F1F5F9]" },
                { lbl: isEn ? "Open" : "الفتح", val: fmtPrice(crosshairCandle.open), col: "text-[#F1F5F9]" },
                { lbl: isEn ? "High" : "عالي", val: fmtPrice(crosshairCandle.high), col: "text-[#F1F5F9]" },
                { lbl: isEn ? "Low" : "المنخفض", val: fmtPrice(crosshairCandle.low), col: "text-[#F1F5F9]" },
                { lbl: isEn ? "Close" : "اغلاق", val: fmtPrice(crosshairCandle.close), col: "text-[#F1F5F9]" },
                {
                  lbl: isEn ? "Change" : "التغيير",
                  val: `${diff >= 0 ? "+" : "-"}${fmtPrice(Math.abs(diff))}`,
                  col: diff >= 0 ? "text-[#12B76A]" : "text-[#F6465D]",
                },
                {
                  lbl: isEn ? "Chg%" : "تغيير",
                  val: fmtSignedPct(diffPct),
                  col: diff >= 0 ? "text-[#12B76A]" : "text-[#F6465D]",
                },
                { lbl: isEn ? "Amplitude" : "السعة", val: `${ampPct.toFixed(2)}%`, col: "text-[#F1F5F9]" },
                { lbl: isEn ? "Vol" : "الحجم", val: fmtCompact(crosshairCandle.volume), col: "text-[#F1F5F9]" },
                { lbl: isEn ? "Turnover" : "الحجم", val: fmtCompact(qVol), col: "text-[#F1F5F9]" },
              ];
              return (
                <div
                  dir={isEn ? "ltr" : "rtl"}
                  className={`pointer-events-none absolute top-2 z-20 w-[158px] rounded-xl bg-[#11151E]/95 border border-white/15 px-2.5 py-2 space-y-0.5 text-[10px] shadow-2xl ${
                    placeLeft ? "left-2" : "right-[78px]"
                  }`}
                >
                  {rows.map((r, rIdx) => (
                    <div key={rIdx} className="flex items-center justify-between gap-2 leading-snug">
                      <span className="text-[#8B94A6] font-semibold">{r.lbl}</span>
                      <span dir="ltr" className={`mono font-bold ${r.col}`}>{r.val}</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {loadingChart && !candles.length ? (
              <div className="h-[320px] flex items-center justify-center text-xs text-[var(--ax-text3)]">
                {isEn ? `Loading ${symbol}/USDT MEXC chart…` : `جاري تحميل شارت ${symbol}/USDT المباشر…`}
              </div>
            ) : (
              <svg width="100%" height={SVG_H} viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="block w-full">
                <defs>
                  <clipPath id="mainPlotClip">
                    <rect x="0" y="0" width={PLOT_W} height={PLOT_H} />
                  </clipPath>
                  <linearGradient id="mexcLineGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Price Grid + Right Axis */}
                {priceTicks.map((pv, i) => {
                  const y = priceToY(pv);
                  return (
                    <g key={i}>
                      <line x1="0" y1={y} x2={PLOT_W} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                      <text x={PLOT_W + 6} y={y + 3.5} fontSize="9.5" fill="#7D8798" className="mono">
                        {fmtPrice(pv)}
                      </text>
                    </g>
                  );
                })}

                {/* Vertical Grid */}
                {timeTicks.map((gIdx) => (
                  <line
                    key={`vg-${gIdx}`}
                    x1={globalIdxToX(gIdx)}
                    y1="0"
                    x2={globalIdxToX(gIdx)}
                    y2={PLOT_H}
                    stroke="rgba(255,255,255,0.035)"
                    strokeWidth="1"
                  />
                ))}

                {/* Clipped Main Plot Area (Candles / Line / Overlays / High-Low / Live Dashed Line) */}
                <g clipPath="url(#mainPlotClip)">
                  {chartType === "candles" ? (
                    visibleGlobalIndices.map((gIdx) => {
                      const c = candles[gIdx];
                      if (!c) return null;
                      const cx = globalIdxToX(gIdx);
                      const yH = priceToY(c.high);
                      const yL = priceToY(c.low);
                      const yO = priceToY(c.open);
                      const yC = priceToY(c.close);
                      const bull = c.close >= c.open;
                      const col = bull ? "#12B76A" : "#F6465D";
                      return (
                        <g key={c.time}>
                          <line x1={cx} y1={yH} x2={cx} y2={yL} stroke={col} strokeWidth="1.15" />
                          <rect
                            x={cx - candleW / 2}
                            y={Math.min(yO, yC)}
                            width={candleW}
                            height={Math.max(1.4, Math.abs(yC - yO))}
                            fill={col}
                            rx="0.5"
                          />
                        </g>
                      );
                    })
                  ) : (
                    visibleGlobalIndices.length > 1 && (
                      <>
                        <path
                          d={`M${globalIdxToX(visibleGlobalIndices[0]).toFixed(1)},${PLOT_H} ${visibleGlobalIndices
                            .map((gIdx) => `L${globalIdxToX(gIdx).toFixed(1)},${priceToY(candles[gIdx].close).toFixed(1)}`)
                            .join(" ")} L${globalIdxToX(visibleGlobalIndices[visibleGlobalIndices.length - 1]).toFixed(1)},${PLOT_H} Z`}
                          fill="url(#mexcLineGrad)"
                        />
                        <path
                          d={visibleGlobalIndices
                            .map((gIdx, k) => `${k === 0 ? "M" : "L"}${globalIdxToX(gIdx).toFixed(1)},${priceToY(candles[gIdx].close).toFixed(1)}`)
                            .join(" ")}
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="1.8"
                        />
                      </>
                    )
                  )}

                  {/* Overlay Lines (MA / EMA / BOLL) */}
                  {overlayLines.map((ov, i) => (
                    <path key={i} d={ov.d} fill="none" stroke={ov.color} strokeWidth={ov.w} />
                  ))}

                  {/* SAR Dots */}
                  {activeOverlays.includes("SAR") &&
                    visibleGlobalIndices.map((gIdx) => {
                      const sv = indicators.sar[gIdx];
                      if (sv == null) return null;
                      return <circle key={`sar-${gIdx}`} cx={globalIdxToX(gIdx)} cy={priceToY(sv)} r="1.5" fill="#38BDF8" />;
                    })}

                  {/* Visible High Callout Pointer */}
                  {highPt && (
                    <g>
                      <line
                        x1={globalIdxToX(highPt.globalIdx)}
                        y1={priceToY(highPt.value)}
                        x2={globalIdxToX(highPt.globalIdx) > PLOT_W * 0.62 ? globalIdxToX(highPt.globalIdx) - 20 : globalIdxToX(highPt.globalIdx) + 20}
                        y2={priceToY(highPt.value)}
                        stroke="#94A3B8"
                        strokeWidth="0.9"
                      />
                      <text
                        x={globalIdxToX(highPt.globalIdx) > PLOT_W * 0.62 ? globalIdxToX(highPt.globalIdx) - 24 : globalIdxToX(highPt.globalIdx) + 24}
                        y={priceToY(highPt.value) + 3}
                        textAnchor={globalIdxToX(highPt.globalIdx) > PLOT_W * 0.62 ? "end" : "start"}
                        fontSize="9.5"
                        fill="#E2E8F0"
                        className="mono"
                      >
                        {fmtPrice(highPt.value)}
                      </text>
                    </g>
                  )}

                  {/* Visible Low Callout Pointer */}
                  {lowPt && (
                    <g>
                      <line
                        x1={globalIdxToX(lowPt.globalIdx)}
                        y1={priceToY(lowPt.value)}
                        x2={globalIdxToX(lowPt.globalIdx) > PLOT_W * 0.62 ? globalIdxToX(lowPt.globalIdx) - 20 : globalIdxToX(lowPt.globalIdx) + 20}
                        y2={priceToY(lowPt.value)}
                        stroke="#94A3B8"
                        strokeWidth="0.9"
                      />
                      <text
                        x={globalIdxToX(lowPt.globalIdx) > PLOT_W * 0.62 ? globalIdxToX(lowPt.globalIdx) - 24 : globalIdxToX(lowPt.globalIdx) + 24}
                        y={priceToY(lowPt.value) + 3}
                        textAnchor={globalIdxToX(lowPt.globalIdx) > PLOT_W * 0.62 ? "end" : "start"}
                        fontSize="9.5"
                        fill="#E2E8F0"
                        className="mono"
                      >
                        {fmtPrice(lowPt.value)}
                      </text>
                    </g>
                  )}

                  {/* Live Price Dashed Horizontal Line */}
                  {currentPrice > 0 && (
                    <line
                      x1="0"
                      y1={liveYClamped}
                      x2={PLOT_W}
                      y2={liveYClamped}
                      stroke={isUp ? "#12B76A" : "#F6465D"}
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  )}
                </g>

                {/* Live Price Right-Edge Box with Countdown (shown when near live candle) */}
                {currentPrice > 0 && !isScrolledAway && (
                  <g>
                    <rect
                      x={PLOT_W + 2}
                      y={Math.max(2, Math.min(PLOT_H - 28, liveYClamped - 14))}
                      width={AXIS_W - 4}
                      height="28"
                      rx="3"
                      fill="#141821"
                      stroke={isUp ? "#12B76A" : "#F6465D"}
                      strokeWidth="1"
                    />
                    <text
                      x={PLOT_W + AXIS_W / 2}
                      y={Math.max(13, Math.min(PLOT_H - 17, liveYClamped - 3))}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill={isUp ? "#12B76A" : "#F6465D"}
                      className="mono"
                    >
                      {fmtPrice(currentPrice)}
                    </text>
                    <text
                      x={PLOT_W + AXIS_W / 2}
                      y={Math.max(24, Math.min(PLOT_H - 6, liveYClamped + 9))}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill={isUp ? "#12B76A" : "#F6465D"}
                      className="mono"
                    >
                      {countdownText}
                    </text>
                  </g>
                )}

                {/* EXACT MEXC Long-Press Crosshair Lines + White Price/Time Highlight Pills */}
                {crosshairCandle && (() => {
                  const cx = globalIdxToX(crosshair.globalIdx);
                  const cy = crosshair.svgY;
                  const chPrice = yToPrice(cy);
                  const chPctFromLive = currentPrice > 0 ? ((chPrice - currentPrice) / currentPrice) * 100 : 0;
                  const tBoxW = 76;
                  const tBoxX = Math.max(2, Math.min(PLOT_W - tBoxW - 2, cx - tBoxW / 2));
                  const yBoxTop = Math.max(2, Math.min(PLOT_H - 26, cy - 13));
                  return (
                    <g>
                      <line x1={cx} y1="0" x2={cx} y2={PLOT_H} stroke="rgba(255,255,255,0.48)" strokeWidth="1" strokeDasharray="3 3" />
                      <line x1="0" y1={cy} x2={PLOT_W} y2={cy} stroke="rgba(255,255,255,0.48)" strokeWidth="1" strokeDasharray="3 3" />

                      {/* White Y-Axis Price + % Pill */}
                      <rect x={PLOT_W + 2} y={yBoxTop} width={AXIS_W - 4} height="26" rx="3" fill="#FFFFFF" />
                      <text x={PLOT_W + AXIS_W / 2} y={yBoxTop + 11} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0B0E14" className="mono">
                        {fmtPrice(chPrice)}
                      </text>
                      <text x={PLOT_W + AXIS_W / 2} y={yBoxTop + 22} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0B0E14" className="mono">
                        {fmtSignedPct(chPctFromLive)}
                      </text>

                      {/* White X-Axis Timestamp Pill */}
                      <rect x={tBoxX} y={PLOT_H + 1} width={tBoxW} height={TIME_H - 2} rx="3" fill="#FFFFFF" />
                      <text x={tBoxX + tBoxW / 2} y={SVG_H - 5} textAnchor="middle" fontSize="9" fontWeight="800" fill="#0B0E14" className="mono">
                        {fmtAxisDate(crosshairCandle.time, timeframe)}
                      </text>
                    </g>
                  );
                })()}

                {/* Bottom Time Axis */}
                {timeTicks.map((gIdx) => {
                  const c = candles[gIdx];
                  if (!c) return null;
                  const x = globalIdxToX(gIdx);
                  if (x < 24 || x > PLOT_W - 22) return null;
                  return (
                    <text
                      key={`t-${c.time}`}
                      x={x}
                      y={SVG_H - 5}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#7D8798"
                      className="mono"
                    >
                      {fmtAxisDate(c.time, timeframe)}
                    </text>
                  );
                })}
              </svg>
            )}

            {/* EXACT MEXC Floating Live-Price Snap-Back Pill ("49,039.75 ->") when scrolled into history */}
            {isScrolledAway && currentPrice > 0 && (
              <button
                type="button"
                onClick={handleSnapToLive}
                data-testid="market-chart-snap-live-btn"
                style={{ top: `${Math.max(12, Math.min(78, liveYPercent))}%` }}
                className="absolute right-[78px] -translate-y-1/2 z-20 px-2.5 py-1 rounded-full bg-[#131C1B]/95 border border-[#12B76A] text-[#12B76A] text-[10.5px] font-extrabold mono inline-flex items-center gap-1 shadow-lg hover:scale-105 transition"
              >
                <span dir="ltr">{fmtPrice(currentPrice)}</span>
                <ChevronRight size={12} />
              </button>
            )}

            {/* Reset Auto Y-Scale Pill when manually zoomed/panned vertically */}
            {isManualY && (
              <button
                type="button"
                onClick={handleResetView}
                className="absolute bottom-6 left-11 z-20 px-2 py-1 rounded-full bg-[#151A24]/95 border border-[var(--ax-border)] text-[10px] font-extrabold text-[var(--ax-amber)] inline-flex items-center gap-1 shadow"
              >
                <RotateCcw size={10} />
                <span>{isEn ? "Auto" : "تلقائي"}</span>
              </button>
            )}

            {/* Bottom Inside-Chart Buttons: AI Sparkle (left) + Fullscreen (right) */}
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              aria-label="AI Insight"
              className="absolute bottom-6 left-2 w-7 h-7 rounded-full bg-[#151A24]/90 border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] hover:scale-105 transition"
            >
              <Sparkles size={13} />
            </button>

            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              aria-label="Toggle Fullscreen"
              className="absolute bottom-6 right-2 w-7 h-7 rounded-full bg-[#151A24]/90 border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-amber)] transition"
            >
              {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>

          {/* Sub-Indicator Panel (VOL / MAVOL / MACD / KDJ / RSI / WR) */}
          <div className="rounded-xl bg-[#070A0F] border border-[var(--ax-border)]/70 py-1.5">
            {renderSubPanel()}
          </div>

          {/* Exact MEXC Indicator Strip: VOL MA EMA BOLL SAR | MAVOL MACD KDJ RSI WR */}
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 px-0.5 text-[11.5px] font-bold mono border-b border-[var(--ax-border)]/60">
            <button
              type="button"
              onClick={() => setSubIndicator("VOL")}
              className={subIndicator === "VOL" ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"}
            >
              VOL
            </button>
            {MAIN_OVERLAYS.map((ov) => (
              <button
                key={ov}
                type="button"
                onClick={() => toggleOverlay(ov)}
                className={
                  activeOverlays.includes(ov)
                    ? "text-[var(--ax-amber)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }
              >
                {ov}
              </button>
            ))}
            <span className="text-[var(--ax-border)]">|</span>
            {SUB_INDICATORS.filter((s) => s !== "VOL").map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => setSubIndicator(ind)}
                className={
                  subIndicator === ind
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }
              >
                {ind}
              </button>
            ))}
          </div>

          {/* ORDER BOOK / LIQUIDITY / TRADES SECTION */}
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              {[
                { id: "orders", ar: "الطلبات", en: "Order Book" },
                { id: "liquidity", ar: "السيولة", en: "Depth" },
                { id: "trades", ar: "التداولات", en: "Trades" },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBookTab(b.id)}
                  className={`px-3.5 py-1.5 rounded-full transition ${
                    bookTab === b.id
                      ? "bg-[var(--ax-s1)] text-[var(--ax-text)] border border-[var(--ax-border)] font-extrabold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {isEn ? b.en : b.ar}
                </button>
              ))}
            </div>

            {/* SUB-TAB A: ORDER BOOK (الطلبات) */}
            {bookTab === "orders" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-0.5">
                  <span className="font-bold">{isEn ? "Buy" : "شراء"}</span>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowPrecisionMenu((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px] font-bold mono text-[var(--ax-text)]"
                    >
                      <span>{activeTick}</span>
                      <ChevronDown size={11} />
                    </button>
                    {showPrecisionMenu && (
                      <div className="absolute top-7 left-1/2 -translate-x-1/2 z-30 min-w-[78px] rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-1 shadow-xl">
                        {precisionOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setSelectedTick(opt);
                              setShowPrecisionMenu(false);
                            }}
                            className={`w-full text-center py-1 rounded-lg text-[11px] mono font-bold ${
                              activeTick === opt
                                ? "bg-[var(--ax-amber)] text-[#090D16]"
                                : "text-[var(--ax-text)] hover:bg-[var(--ax-s2)]"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="font-bold">{isEn ? "Sell" : "بيع"}</span>
                </div>

                <div className="grid grid-cols-12 text-[10px] text-[var(--ax-text3)] px-0.5 pb-1 border-b border-[var(--ax-border)]/40">
                  <span className="col-span-4 text-start">{isEn ? `Amount(${symbol})` : `المبلغ (${symbol})`}</span>
                  <span className="col-span-4 text-center">{isEn ? "Price(USDT)" : "السعر (USDT)"}</span>
                  <span className="col-span-4 text-end">{isEn ? `Amount(${symbol})` : `المبلغ (${symbol})`}</span>
                </div>

                <div className="space-y-0.5">
                  {Array.from({ length: Math.max(depthStats.bidsWithCum.length, depthStats.asksWithCum.length, 15) }).map((_, i) => {
                    const bid = depthStats.bidsWithCum[i];
                    const ask = depthStats.asksWithCum[i];
                    const bidW = bid ? Math.min(100, Math.round((bid.cum / depthStats.maxCum) * 100)) : 0;
                    const askW = ask ? Math.min(100, Math.round((ask.cum / depthStats.maxCum) * 100)) : 0;

                    return (
                      <div key={i} className="grid grid-cols-2 gap-1 text-[11px] mono h-[24px]">
                        {/* Buy / Bid Half */}
                        <button
                          type="button"
                          onClick={() => bid && navigate(`/spot?symbol=${symbol}&side=buy&price=${bid.price}`)}
                          className="relative flex items-center justify-between px-1 rounded overflow-hidden hover:bg-white/5"
                        >
                          <span
                            style={{ width: `${bidW}%` }}
                            className="pointer-events-none absolute inset-y-0 end-0 bg-[#12B76A]/16 transition-all duration-200"
                          />
                          <span dir="ltr" className="relative z-10 text-[var(--ax-text)] font-medium truncate">
                            {bid ? fmtOrderQty(bid.qty) : "—"}
                          </span>
                          <span dir="ltr" className="relative z-10 text-[#12B76A] font-bold shrink-0">
                            {bid ? fmtPrice(bid.price) : "—"}
                          </span>
                        </button>

                        {/* Sell / Ask Half */}
                        <button
                          type="button"
                          onClick={() => ask && navigate(`/spot?symbol=${symbol}&side=sell&price=${ask.price}`)}
                          className="relative flex items-center justify-between px-1 rounded overflow-hidden hover:bg-white/5"
                        >
                          <span
                            style={{ width: `${askW}%` }}
                            className="pointer-events-none absolute inset-y-0 start-0 bg-[#F6465D]/16 transition-all duration-200"
                          />
                          <span dir="ltr" className="relative z-10 text-[#F6465D] font-bold shrink-0">
                            {ask ? fmtPrice(ask.price) : "—"}
                          </span>
                          <span dir="ltr" className="relative z-10 text-[var(--ax-text)] font-medium truncate">
                            {ask ? fmtOrderQty(ask.qty) : "—"}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SUB-TAB B: LIQUIDITY / DEPTH WAVE (السيولة) */}
            {bookTab === "liquidity" && (
              <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs font-extrabold mono">
                  <span className="text-[#12B76A]">
                    {isEn ? `Bids ${depthStats.buyPct}%` : `شراء ${depthStats.buyPct}%`}
                  </span>
                  <span className="text-[var(--ax-text3)]">
                    {isEn ? "Market Depth" : "عمق السيولة اللحظي"}
                  </span>
                  <span className="text-[#F6465D]">
                    {isEn ? `Asks ${depthStats.sellPct}%` : `بيع ${depthStats.sellPct}%`}
                  </span>
                </div>

                <svg width="100%" height="140" viewBox="0 0 480 140" className="rounded-xl bg-[#070A0F]">
                  <line x1="240" y1="0" x2="240" y2="140" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
                  {depthStats.bidsWithCum.length > 1 && (
                    <path
                      d={`M 238,132 ${depthStats.bidsWithCum
                        .map((b, i) => {
                          const x = 238 - (i / Math.max(1, depthStats.bidsWithCum.length - 1)) * 228;
                          const y = 128 - (b.cum / depthStats.maxCum) * 110;
                          return `L ${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ")} L 10,132 Z`}
                      fill="rgba(18,183,106,0.22)"
                      stroke="#12B76A"
                      strokeWidth="2"
                    />
                  )}
                  {depthStats.asksWithCum.length > 1 && (
                    <path
                      d={`M 242,132 ${depthStats.asksWithCum
                        .map((a, i) => {
                          const x = 242 + (i / Math.max(1, depthStats.asksWithCum.length - 1)) * 228;
                          const y = 128 - (a.cum / depthStats.maxCum) * 110;
                          return `L ${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(" ")} L 470,132 Z`}
                      fill="rgba(246,70,93,0.22)"
                      stroke="#F6465D"
                      strokeWidth="2"
                    />
                  )}
                </svg>

                <div className="h-2 rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
                  <div style={{ width: `${depthStats.buyPct}%` }} className="bg-[#12B76A] transition-all duration-300" />
                  <div style={{ width: `${depthStats.sellPct}%` }} className="bg-[#F6465D] transition-all duration-300" />
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] mono">
                  <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                    <div className="text-[var(--ax-text3)] text-[10px]">{isEn ? `Total Bids (${symbol})` : `إجمالي الشراء (${symbol})`}</div>
                    <div className="text-[#12B76A] font-extrabold mt-0.5">{fmtOrderQty(depthStats.bidCum)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                    <div className="text-[var(--ax-text3)] text-[10px]">{isEn ? `Total Asks (${symbol})` : `إجمالي البيع (${symbol})`}</div>
                    <div className="text-[#F6465D] font-extrabold mt-0.5">{fmtOrderQty(depthStats.askCum)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB C: LIVE TRADES (التداولات) */}
            {bookTab === "trades" && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 text-[10.5px] text-[var(--ax-text3)] pb-1 border-b border-[var(--ax-border)]/40 px-1">
                  <span>{isEn ? "Time" : "الوقت"}</span>
                  <span className="text-center">{isEn ? "Price (USDT)" : "السعر (USDT)"}</span>
                  <span className="text-end">{isEn ? `Amount (${symbol})` : `المبلغ (${symbol})`}</span>
                </div>

                <div className="space-y-1">
                  {recentTrades.length > 0 ? (
                    recentTrades.slice(0, 25).map((tr) => {
                      const d = new Date(tr.time);
                      const timeStr = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
                      return (
                        <div key={tr.id} className="grid grid-cols-3 text-[11px] mono py-0.5 px-1">
                          <span dir="ltr" className="text-[var(--ax-text3)]">{timeStr}</span>
                          <span dir="ltr" className={`text-center font-bold ${tr.isSell ? "text-[#F6465D]" : "text-[#12B76A]"}`}>
                            {fmtPrice(tr.price)}
                          </span>
                          <span dir="ltr" className="text-end text-[var(--ax-text)]">{fmtOrderQty(tr.qty)}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-8 text-center text-xs text-[var(--ax-text3)]">
                      {isEn ? "Loading live trades…" : "جاري جلب التداولات اللحظية…"}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 2: معلومات (EXACT MEXC COIN INFO)                                  */}
      {/* ====================================================================== */}
      {topTab === "info" && (
        <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-5">
          {loadingInfo && !coinInfo ? (
            <div className="py-16 text-center text-xs text-[var(--ax-text3)]">
              {isEn ? `Loading ${symbol} details…` : `جاري جلب معلومات ${symbol} من MEXC…`}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <CoinBadge symbol={symbol} image={coinInfo?.image || ticker?.image} sizeClass="w-8 h-8" />
                  <div>
                    <div className="text-base font-extrabold mono text-[var(--ax-text)]">{symbol}</div>
                    {coinInfo?.name && coinInfo.name !== symbol && (
                      <div className="text-[11px] text-[var(--ax-text3)]">{coinInfo.name}</div>
                    )}
                  </div>
                </div>

                <div className="text-xs text-[var(--ax-text2)] leading-relaxed">
                  <p className={descExpanded ? "" : "line-clamp-3"}>
                    {isEn ? coinInfo?.description_en : coinInfo?.description_ar}
                  </p>
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[var(--ax-text3)] hover:text-[var(--ax-amber)] font-bold mt-1"
                  >
                    <span>{descExpanded ? (isEn ? "Less" : "أقل") : isEn ? "Expand" : "توسيع"}</span>
                    {descExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                </div>
              </div>

              <div className="space-y-3.5">
                <h2 className="text-sm font-extrabold text-[var(--ax-text)]">
                  {isEn ? "Overview" : "نظرة عامة"}
                </h2>

                <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                  {[
                    {
                      label: isEn ? "Market Cap" : "القيمة السوقية",
                      val: coinInfo?.market_cap ? fmtCompact(coinInfo.market_cap, "$") : "—",
                    },
                    {
                      label: isEn ? "Fully Diluted Market Cap" : "القيمة السوقية المخففة بالكامل",
                      val: coinInfo?.fdv ? fmtCompact(coinInfo.fdv, "$") : "—",
                    },
                    {
                      label: isEn ? "24h Vol / Market Cap" : "حجم التداول/القيمة السوقية (24 ساعة)",
                      val: coinInfo?.vol_mcap_ratio != null ? `${coinInfo.vol_mcap_ratio}%` : "—",
                    },
                    {
                      label: isEn ? "Circulating Supply" : "إجمالي كمية التداول",
                      val: fmtSupply(coinInfo?.circulating_supply),
                    },
                    {
                      label: isEn ? "Max Supply" : "الحد الأقصى للعرض",
                      val: coinInfo?.max_supply ? fmtSupply(coinInfo.max_supply) : "∞",
                    },
                    {
                      label: isEn ? "Total Supply" : "إجمالي العرض",
                      val: fmtSupply(coinInfo?.total_supply || coinInfo?.circulating_supply),
                    },
                    {
                      label: isEn ? "Rank" : "التصنيف",
                      val: coinInfo?.rank ? `No.${coinInfo.rank}` : "—",
                    },
                    {
                      label: isEn ? "Issue Date" : "تاريخ الإصدار",
                      val: coinInfo?.issue_date || "—",
                    },
                    {
                      label: isEn ? "Market Share" : "الحصة السوقية",
                      val: coinInfo?.dominance != null ? `${coinInfo.dominance}%` : "—",
                    },
                    {
                      label: isEn ? "Issue Price" : "سعر الإصدار",
                      val: coinInfo?.issue_price != null ? `$${coinInfo.issue_price}` : "—",
                    },
                    {
                      label: isEn ? "Circulation Rate" : "معدل التداول",
                      val: coinInfo?.circulation_rate != null ? `${coinInfo.circulation_rate}%` : "—",
                    },
                    {
                      label: isEn ? "Public Blockchain" : "البلوكتشين العام",
                      val: coinInfo?.blockchain || symbol,
                    },
                    {
                      label: isEn ? "All-Time Low" : "أدنى سعر",
                      val: coinInfo?.atl ? `$${fmtPrice(coinInfo.atl)}` : "—",
                      sub: coinInfo?.atl_date || "",
                    },
                    {
                      label: isEn ? "All-Time High" : "أعلى مستوى له على الإطلاق",
                      val: coinInfo?.ath ? `$${fmtPrice(coinInfo.ath)}` : "—",
                      sub: coinInfo?.ath_date || "",
                    },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="text-[11px] text-[var(--ax-text3)] leading-tight">{item.label}</div>
                      <div dir="ltr" className="text-[13px] font-extrabold mono text-[var(--ax-text)] break-all">
                        {item.val}
                      </div>
                      {item.sub && (
                        <div dir="ltr" className="text-[10.5px] mono text-[var(--ax-text3)]">
                          {item.sub}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <h3 className="text-sm font-extrabold text-[var(--ax-text)]">
                  {isEn ? "Sectors" : "قطاع"}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {(coinInfo?.sectors || ["Crypto", "MEXC Spot"]).map((sec) => (
                    <span
                      key={sec}
                      className="px-3 py-1 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px] font-bold text-[var(--ax-text2)]"
                    >
                      {sec}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 3: بيانات التداول (EXACT MEXC TRADING DATA)                        */}
      {/* ====================================================================== */}
      {topTab === "data" && (
        <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-6">
          {/* Section 1: Money Flow Analysis Donut + Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--ax-text)]">
                <span>{isEn ? "Money Flow Analysis" : "تحليل تدفق الأموال"}</span>
                <Info size={13} className="text-[var(--ax-text3)]" />
              </div>
              <button
                type="button"
                onClick={() => fetchTradeData(symbol, flowInterval)}
                className="text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              >
                <RefreshCw size={15} className={loadingData ? "animate-spin text-[var(--ax-amber)]" : ""} />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 text-xs font-bold mono">
              {FLOW_INTERVALS.map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setFlowInterval(iv)}
                  className={`px-3 py-1 rounded-full transition ${
                    flowInterval === iv
                      ? "bg-[var(--ax-s1)] text-[var(--ax-text)] border border-[var(--ax-border)] font-extrabold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {iv}
                </button>
              ))}
            </div>

            <MoneyFlowDonut donut={tradeData?.donut} flowInterval={flowInterval} isEn={isEn} />

            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-4 text-[11px] text-[var(--ax-text3)] pb-1.5 border-b border-[var(--ax-border)]/50">
                <span>{isEn ? "Orders" : "الطلبات"}</span>
                <span className="text-center">{isEn ? `Buy (${symbol})` : `شراء (${symbol})`}</span>
                <span className="text-center">{isEn ? `Sell (${symbol})` : `بيع (${symbol})`}</span>
                <span className="text-end">{isEn ? "Net Inflow" : "صافي التدفق"}</span>
              </div>

              {(tradeData?.rows || []).map((row, idx) => {
                const greenDot = idx === 0 ? "#12B76A" : idx === 1 ? "#0D8A52" : "#095B38";
                const redDot = idx === 0 ? "#F6465D" : idx === 1 ? "#B83349" : "#732333";
                const isTotal = row.key === "total";
                return (
                  <div
                    key={row.key}
                    className={`grid grid-cols-4 items-center text-xs py-1 ${
                      isTotal ? "font-extrabold border-t border-[var(--ax-border)]/40 pt-2" : "font-semibold"
                    }`}
                  >
                    <span className="text-[var(--ax-text2)]">{isEn ? row.labelEn : row.labelAr}</span>
                    <span dir="ltr" className="mono text-center inline-flex items-center justify-center gap-1.5">
                      {!isTotal && <span style={{ backgroundColor: greenDot }} className="w-1.5 h-1.5 rounded-full" />}
                      <span>{fmtCompact(row.buy)}</span>
                    </span>
                    <span dir="ltr" className="mono text-center inline-flex items-center justify-center gap-1.5">
                      {!isTotal && <span style={{ backgroundColor: redDot }} className="w-1.5 h-1.5 rounded-full" />}
                      <span>{fmtCompact(row.sell)}</span>
                    </span>
                    <span
                      dir="ltr"
                      className={`mono text-end ${
                        Number(row.net) > 0
                          ? "text-[#12B76A]"
                          : Number(row.net) < 0
                          ? "text-[#F6465D]"
                          : "text-[var(--ax-text)]"
                      }`}
                    >
                      {fmtCompact(row.net)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: 5-Day Large Order Net Inflow Bar Chart */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--ax-border)]/50">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--ax-text)]">
                {isEn
                  ? `5-Day Large Order Net Inflow (${symbol})`
                  : `تدفق صافي الطلبات الكبيرة على مدار 5 أيام الأخيرة (${symbol})`}
              </h3>
              <RefreshCw size={14} className="text-[var(--ax-text3)] shrink-0" />
            </div>

            <div className="text-xs text-[var(--ax-text3)] mono">
              {isEn ? "5-Day Main Net Inflow: " : "صافي التدفق الرئيسي 5 أيام: "}
              <span
                dir="ltr"
                className={`font-extrabold ${
                  Number(tradeData?.five_day_total || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                }`}
              >
                {fmtCompact(tradeData?.five_day_total || 0)}
              </span>
            </div>

            {(() => {
              const bars = tradeData?.five_day_bars?.length
                ? tradeData.five_day_bars
                : [
                    { label: "D-4", value: -120 },
                    { label: "D-3", value: -45 },
                    { label: "D-2", value: -25 },
                    { label: "D-1", value: 90 },
                    { label: "Now", value: 12 },
                  ];
              const maxAbs = Math.max(0.01, ...bars.map((b) => Math.abs(Number(b.value || 0))));
              const midY = 78;
              return (
                <svg width="100%" height="164" viewBox="0 0 360 164" className="overflow-visible">
                  <line x1="12" y1={midY} x2="348" y2={midY} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                  {bars.map((b, i) => {
                    const val = Number(b.value || 0);
                    const isPos = val >= 0;
                    const h = Math.max(5, (Math.abs(val) / maxAbs) * 52);
                    const x = 32 + i * 68;
                    const y = isPos ? midY - h : midY;
                    return (
                      <g key={i}>
                        <rect x={x} y={y} width="22" height={h} rx="2" fill={isPos ? "#12B76A" : "#F6465D"} />
                        <text
                          x={x + 11}
                          y={isPos ? y - 6 : y + h + 13}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill={isPos ? "#12B76A" : "#F6465D"}
                          className="mono"
                        >
                          {fmtCompact(val)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>

          {/* Section 3: 24h Net Money Flow Area Chart */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--ax-border)]/50">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--ax-text)]">
                {isEn
                  ? `24h Net Money Flow (${symbol})`
                  : `تدفق الأموال الصافي على مدار 24 ساعة (${symbol})`}
              </h3>
              <RefreshCw size={14} className="text-[var(--ax-text3)] shrink-0" />
            </div>

            {(() => {
              const pts = tradeData?.flow_24h?.length ? tradeData.flow_24h : [{ time: "00:00", value: 0 }, { time: "24:00", value: 0 }];
              const vals = pts.map((p) => Number(p.value || 0));
              const minV = Math.min(...vals, 0);
              const maxV = Math.max(...vals, 1);
              const span = Math.max(1e-6, maxV - minV);
              const W = 360;
              const H = 148;
              const padL = 42;
              const padR = 10;
              const padT = 14;
              const padB = 24;
              const pW = W - padL - padR;
              const pH = H - padT - padB;
              const toX = (i) => padL + (i / Math.max(1, pts.length - 1)) * pW;
              const toY = (v) => padT + ((maxV - v) / span) * pH;

              const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(" ");
              const areaD = `${lineD} L${toX(pts.length - 1).toFixed(1)},${(H - padB).toFixed(1)} L${padL},${(H - padB).toFixed(1)} Z`;
              const yTicks = [maxV, (maxV + minV) / 2, minV];
              const xTickIdx = [0, Math.floor(pts.length * 0.25), Math.floor(pts.length * 0.5), Math.floor(pts.length * 0.75), pts.length - 1].filter(
                (v, i, arr) => arr.indexOf(v) === i && pts[v]
              );

              return (
                <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
                  <defs>
                    <linearGradient id="flowAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {yTicks.map((yv, idx) => (
                    <g key={idx}>
                      <line x1={padL} y1={toY(yv)} x2={W - padR} y2={toY(yv)} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                      <text x={padL - 5} y={toY(yv) + 3} textAnchor="end" fontSize="9" fill="#7D8798" className="mono">
                        {fmtCompact(yv)}
                      </text>
                    </g>
                  ))}
                  <path d={areaD} fill="url(#flowAreaGrad)" />
                  <path d={lineD} fill="none" stroke="#3B82F6" strokeWidth="1.8" />
                  {xTickIdx.map((idx) => (
                    <text key={idx} x={toX(idx)} y={H - 5} textAnchor="middle" fontSize="9" fill="#7D8798" className="mono">
                      {pts[idx].time}
                    </text>
                  ))}
                </svg>
              );
            })()}
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* FIXED BOTTOM BAR (EXACT MEXC BUY / SELL / QUICK / FUTURES + TRENDING)  */}
      {/* ====================================================================== */}
      <div
        style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}
        className="fixed bottom-0 inset-x-0 z-30 bg-[var(--ax-bg)]/95 backdrop-blur-md border-t border-[var(--ax-border)]"
      >
        <div className="max-w-[560px] mx-auto px-3 pt-2 space-y-2">
          <button
            type="button"
            onClick={() => setShowSymbolModal(true)}
            className="w-full flex items-center justify-between gap-2 text-[11px] text-[var(--ax-text2)] hover:text-[var(--ax-amber)] transition px-0.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center -space-x-1.5 rtl:space-x-reverse shrink-0">
                {["BTC", "ETH", "SOL"].map((s) => (
                  <CoinBadge key={s} symbol={s} sizeClass="w-4 h-4 ring-1 ring-[var(--ax-bg)]" />
                ))}
              </div>
              <span className="truncate font-semibold">
                {isEn
                  ? "5.279K users searching other trending pairs"
                  : "5.279K مستخدم يبحثون عن أزواج رائجة أخرى"}
              </span>
            </div>
            {isEn ? <ChevronRight size={14} className="shrink-0" /> : <ChevronLeft size={14} className="shrink-0" />}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbol}`)}
              className="flex flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-amber)] shrink-0"
            >
              <FileText size={17} />
              <span>{isEn ? "Futures" : "العقود الآجلة"}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbol}`)}
              className="flex flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-amber)] shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] flex items-center justify-center">
                <Plus size={13} strokeWidth={3} />
              </span>
              <span>{isEn ? "Quick" : "سريع"}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbol}&side=buy`)}
              className="flex-1 h-11 rounded-full bg-[#12B76A] hover:brightness-110 text-white text-sm font-extrabold transition"
            >
              {isEn ? "Buy" : "شراء"}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbol}&side=sell`)}
              className="flex-1 h-11 rounded-full bg-[#F6465D] hover:brightness-110 text-white text-sm font-extrabold transition"
            >
              {isEn ? "Sell" : "بيع"}
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================== */}
      {/* MODAL 1: MORE TIMEFRAMES BOTTOM SHEET (الفترات)                        */}
      {/* ====================================================================== */}
      {showMoreTfModal && (
        <div
          onClick={() => setShowMoreTfModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 pb-7 space-y-4"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--ax-text)]">
                {isEn ? "Intervals" : "الفترات"}
              </h3>
              <button
                type="button"
                onClick={() => setShowMoreTfModal(false)}
                className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {MORE_TIMEFRAMES.map((tf) => {
                const active = timeframe === tf.id && chartType === "candles";
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => {
                      setChartType("candles");
                      setTimeframe(tf.id);
                      setShowMoreTfModal(false);
                    }}
                    className={`h-10 rounded-xl text-xs font-extrabold mono transition ${
                      active
                        ? "bg-[var(--ax-amber)] text-[#090D16]"
                        : "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)]/60"
                    }`}
                  >
                    {isEn ? tf.labelEn : tf.labelAr}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowMoreTfModal(false)}
              className="w-full pt-3 border-t border-[var(--ax-border)]/70 flex items-center justify-between text-xs font-bold text-[var(--ax-text2)]"
            >
              <span>{isEn ? "Customize Intervals" : "تخصيص الفترات"}</span>
              {isEn ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 2: ALL MEXC COINS SEARCHABLE PAIR PICKER                         */}
      {/* ====================================================================== */}
      {showSymbolModal && (
        <div
          onClick={() => setShowSymbolModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] h-[78dvh] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--ax-text)]">
                {isEn ? "All MEXC & Binance Pairs" : "جميع عملات MEXC و Binance"}
              </h3>
              <button
                type="button"
                onClick={() => setShowSymbolModal(false)}
                className="w-7 h-7 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text2)]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="relative">
              <Search
                size={15}
                className={`absolute ${isEn ? "left-3" : "right-3"} top-1/2 -translate-y-1/2 text-[var(--ax-text3)]`}
              />
              <input
                type="text"
                value={pairSearch}
                onChange={(e) => setPairSearch(e.target.value)}
                placeholder={isEn ? "Search any MEXC coin (BTC, XAUT, ZEC, KAS…)" : "ابحث عن أي عملة في MEXC (مثل BTC, XAUT, ZEC, KAS…)"}
                className={`w-full h-10 bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-[var(--ax-amber)] rounded-xl ${
                  isEn ? "pl-9 pr-3" : "pr-9 pl-3"
                } text-xs outline-none`}
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/45">
              {(mexcSymbolsList.length > 0
                ? mexcSymbolsList
                : (markets || []).map((m) => ({
                    symbol: String(m.symbol || "").toUpperCase(),
                    price: m.live_price || m.current_price || 0,
                    change24h: m.price_change_percentage_24h || 0,
                    image: m.image || "",
                  }))
              ).map((item) => {
                const s = String(item.symbol || "").toUpperCase();
                const pct = Number(item.change24h || 0);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => selectSymbol(s)}
                    className="w-full py-2.5 px-1.5 flex items-center justify-between hover:bg-[var(--ax-s2)] rounded-xl transition"
                  >
                    <div className="flex items-center gap-2">
                      <CoinBadge symbol={s} image={item.image} sizeClass="w-6 h-6" />
                      <span dir="ltr" className="text-xs font-extrabold mono text-[var(--ax-text)]">
                        {s}/USDT
                      </span>
                    </div>
                    <div dir="ltr" className="flex items-center gap-3 mono">
                      <span className="text-xs font-bold text-[var(--ax-text)]">{fmtPrice(item.price)}</span>
                      <span
                        className={`min-w-[60px] text-center px-1.5 py-0.5 rounded text-[10.5px] font-extrabold ${
                          pct >= 0 ? "bg-[#12B76A]/15 text-[#12B76A]" : "bg-[#F6465D]/15 text-[#F6465D]"
                        }`}
                      >
                        {fmtSignedPct(pct)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 3: AI SMART MONEY ANALYSIS DRAWER                                */}
      {/* ====================================================================== */}
      {showAiModal && (
        <div
          onClick={() => setShowAiModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 pb-6 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--ax-amber)]">
                <Sparkles size={15} />
                <span>{isEn ? `AI Analysis — ${symbol}/USDT` : `تحليل AI الفوري — ${symbol}/USDT`}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="w-7 h-7 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text2)]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-[var(--ax-s2)] border border-[var(--ax-border)] space-y-1.5">
              <div className={`text-sm font-extrabold ${aiSummary.bullish ? "text-[#12B76A]" : "text-[#F6465D]"}`}>
                {isEn ? aiSummary.verdictEn : aiSummary.verdictAr}
              </div>
              <p className="text-xs text-[var(--ax-text2)] leading-relaxed">
                {isEn
                  ? `RSI(14) is at ${aiSummary.rsi}, MACD histogram is ${aiSummary.macdHist}, and order book buy pressure stands at ${aiSummary.buyPressure}%.`
                  : `مؤشر القوة النسبية RSI(14) عند ${aiSummary.rsi}، وزخم MACD عند ${aiSummary.macdHist}، ونسبة ضغط الشراء في دفتر الطلبات ${aiSummary.buyPressure}%.`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center mono text-xs">
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">RSI(14)</div>
                <div className="font-extrabold text-[var(--ax-text)] mt-0.5">{aiSummary.rsi}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">{isEn ? "Buy Depth" : "سيولة الشراء"}</div>
                <div className="font-extrabold text-[#12B76A] mt-0.5">{aiSummary.buyPressure}%</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">{isEn ? "5D Net Flow" : "تدفق 5 أيام"}</div>
                <div
                  dir="ltr"
                  className={`font-extrabold mt-0.5 ${
                    Number(tradeData?.five_day_total || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                  }`}
                >
                  {fmtCompact(tradeData?.five_day_total || 0)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAiModal(false);
                setTopTab("data");
              }}
              className="w-full h-10 rounded-xl btn-gold text-xs font-extrabold"
            >
              {isEn ? "View Full Money Flow Data" : "عرض بيانات تدفق الأموال الكاملة"}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 4: PRICE ALERT MODAL                                             */}
      {/* ====================================================================== */}
      {showAlertModal && (
        <div
          onClick={() => setShowAlertModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[var(--ax-text)]">
                {isEn ? `Price Alert (${symbol}/USDT)` : `تنبيه السعر (${symbol}/USDT)`}
              </span>
              <button type="button" onClick={() => setShowAlertModal(false)} className="text-[var(--ax-text3)]">
                <X size={16} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                step="any"
                value={alertInput}
                onChange={(e) => setAlertInput(e.target.value)}
                placeholder={isEn ? "Target price in USDT" : "السعر المستهدف بـ USDT"}
                className="flex-1 h-10 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 text-xs mono outline-none focus:border-[var(--ax-amber)]"
              />
              <button
                type="button"
                onClick={addPriceAlert}
                className="h-10 px-4 rounded-xl btn-gold text-xs font-extrabold"
              >
                {isEn ? "Add" : "إضافة"}
              </button>
            </div>

            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {priceAlerts
                .filter((a) => a.symbol === symbol)
                .map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--ax-s2)] text-xs mono"
                  >
                    <span className="font-bold text-[var(--ax-amber)]">{fmtPrice(a.price)} USDT</span>
                    <button
                      type="button"
                      onClick={() => setPriceAlerts((prev) => prev.filter((x) => x.id !== a.id))}
                      className="text-[var(--ax-text3)] hover:text-[#F6465D]"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL 5: RECENTLY VIEWED PAIRS                                         */}
      {/* ====================================================================== */}
      {showHistoryModal && (
        <div
          onClick={() => setShowHistoryModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 pb-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[var(--ax-text)]">
                {isEn ? "Recently Viewed Pairs" : "الأزواج التي تمت زيارتها مؤخراً"}
              </span>
              <button type="button" onClick={() => setShowHistoryModal(false)} className="text-[var(--ax-text3)]">
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentPairs.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => selectSymbol(s)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold mono border ${
                    s === symbol
                      ? "bg-[var(--ax-amber)] text-[#090D16] border-transparent"
                      : "bg-[var(--ax-s2)] text-[var(--ax-text)] border-[var(--ax-border)]"
                  }`}
                >
                  {s}/USDT
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
