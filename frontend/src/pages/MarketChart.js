import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../components/Layout";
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
  Check,
  Send,
  ThumbsUp,
} from "lucide-react";

const API_BASE = String(
  process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || ""
).replace(/\/$/, "");
const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];
const BINANCE_WS_BASE = "wss://stream.binance.com:9443/ws";

function ModalPortal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

// ==============================================================================
// EXACT MEXC TIMEFRAMES (PRIMARY BAR + FULL "المزيد" SHEET)
// ==============================================================================
const DEFAULT_PRIMARY_TFS = ["line", "15m", "1h", "4h", "1d", "1w"];

const ALL_TIMEFRAMES = [
  { id: "line", labelAr: "الخط", labelEn: "Line", isLine: true, fetchIv: "1m", group: 1 },
  { id: "1m", labelAr: "1m", labelEn: "1m", fetchIv: "1m", group: 1 },
  { id: "3m", labelAr: "3m", labelEn: "3m", fetchIv: "3m", group: 1 },
  { id: "5m", labelAr: "5m", labelEn: "5m", fetchIv: "5m", group: 1 },
  { id: "10m", labelAr: "10m", labelEn: "10m", fetchIv: "5m", group: 2 },
  { id: "15m", labelAr: "15m", labelEn: "15m", fetchIv: "15m", group: 1 },
  { id: "30m", labelAr: "30m", labelEn: "30m", fetchIv: "30m", group: 1 },
  { id: "1h", labelAr: "1h", labelEn: "1h", fetchIv: "1h", group: 1 },
  { id: "2h", labelAr: "2h", labelEn: "2h", fetchIv: "2h", group: 1 },
  { id: "4h", labelAr: "4h", labelEn: "4h", fetchIv: "4h", group: 1 },
  { id: "6h", labelAr: "6h", labelEn: "6h", fetchIv: "6h", group: 1 },
  { id: "8h", labelAr: "8h", labelEn: "8h", fetchIv: "8h", group: 1 },
  { id: "12h", labelAr: "12h", labelEn: "12h", fetchIv: "12h", group: 1 },
  { id: "1d", labelAr: "1D", labelEn: "1D", fetchIv: "1d", group: 1 },
  { id: "2d", labelAr: "2D", labelEn: "2D", fetchIv: "1d", group: 2 },
  { id: "3d", labelAr: "3D", labelEn: "3D", fetchIv: "3d", group: 1 },
  { id: "5d", labelAr: "5D", labelEn: "5D", fetchIv: "1d", group: 5 },
  { id: "1w", labelAr: "أسبوع", labelEn: "1W", fetchIv: "1w", group: 1 },
  { id: "1M", labelAr: "شهر", labelEn: "1M", fetchIv: "1M", group: 1 },
];

const ALL_TF_MAP = ALL_TIMEFRAMES.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

const SHEET_TIMEFRAMES = ALL_TIMEFRAMES.filter((t) => !t.isLine);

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

const BINANCE_WS_TF = new Set([
  "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1d", "3d", "1w", "1M",
]);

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

const INITIAL_SQUARE_POSTS = [
  {
    id: "sq_1",
    author: "أبو مزهر للتداول",
    tagAr: "صاعد",
    tagEn: "Bullish",
    isBull: true,
    timeAr: "منذ 10 دقائق",
    timeEn: "10m ago",
    bodyAr: "ثبات قوي فوق الدعم اللحظي مع تزايد أحجام التداول الفوري. راقب إغلاق الشمعة الحالية لتأكيد الانطلاقة.",
    bodyEn: "Strong consolidation above intraday support with rising spot volume. Watch the current candle close for continuation.",
    likes: 48,
  },
  {
    id: "sq_2",
    author: "AuraX Alpha",
    tagAr: "صاعد",
    tagEn: "Bullish",
    isBull: true,
    timeAr: "منذ 34 دقيقة",
    timeEn: "34m ago",
    bodyAr: "صافي تدفقات السيولة الداخلة إيجابي خلال آخر 4 ساعات مع تراجع أوامر البيع عند المقاومة.",
    bodyEn: "Net money inflow turned positive over the last 4h as sell-side pressure fades near resistance.",
    likes: 29,
  },
  {
    id: "sq_3",
    author: "محلل السيولة",
    tagAr: "هابط",
    tagEn: "Bearish",
    isBull: false,
    timeAr: "منذ ساعة",
    timeEn: "1h ago",
    bodyAr: "يفضّل الالتزام بإدارة المخاطر وانتظار اختراق واضح قبل زيادة أحجام الصفقات.",
    bodyEn: "Stick to strict risk management and wait for a clear breakout before scaling positions.",
    likes: 16,
  },
];

// ==============================================================================
// HELPERS & FORMATTERS
// ==============================================================================
function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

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
    return `${d.getFullYear()}-${mm}-${dd}`;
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

// Aggregate candles for non-native Binance intervals (10m, 2d, 5d)
function aggregateCandles(rawCandles, groupSize) {
  if (!groupSize || groupSize <= 1 || !rawCandles.length) return rawCandles;
  const out = [];
  for (let i = 0; i < rawCandles.length; i += groupSize) {
    const chunk = rawCandles.slice(i, i + groupSize);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + (c.volume || 0), 0),
      quoteVolume: chunk.reduce((s, c) => s + (c.quoteVolume || 0), 0),
      closeTime: chunk[chunk.length - 1].closeTime,
    });
  }
  return out;
}

// Build fallback trade-data analytics from real candles if backend proxy isn't reachable
function buildFallbackTradeData(candles, baseVol) {
  const slice = candles.slice(-24);
  let buySum = 0;
  let sellSum = 0;
  slice.forEach((c) => {
    const v = Number(c.volume || 0);
    if (c.close >= c.open) buySum += v;
    else sellSum += v;
  });
  const tot = Math.max(0.01, buySum + sellSum);
  const buyPct = (buySum / tot) * 100;
  const sellPct = 100 - buyPct;
  const totalVol = Math.max(1, Number(baseVol || tot));
  const bLarge = totalVol * (buyPct / 100) * 0.56;
  const bMed = totalVol * (buyPct / 100) * 0.22;
  const bSmall = totalVol * (buyPct / 100) * 0.22;
  const sLarge = totalVol * (sellPct / 100) * 0.56;
  const sMed = totalVol * (sellPct / 100) * 0.22;
  const sSmall = totalVol * (sellPct / 100) * 0.22;

  const bars = Array.from({ length: 5 }, (_, idx) => {
    const seg = candles.slice(Math.max(0, candles.length - (5 - idx) * 10), candles.length - (4 - idx) * 10);
    const net = seg.reduce((acc, c) => acc + (c.close >= c.open ? c.volume : -c.volume) * 0.55, 0);
    return { label: idx === 4 ? "Now" : `D-${4 - idx}`, value: Number(net.toFixed(2)) };
  });
  const fiveTotal = bars.reduce((a, b) => a + b.value, 0);

  let cum = 0;
  const flow24 = slice.map((c) => {
    cum += (c.close >= c.open ? c.volume : -c.volume) * 0.45;
    const d = new Date(c.time);
    return {
      time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
      value: Number(cum.toFixed(2)),
    };
  });

  return {
    donut: {
      buy_large_pct: Number((buyPct * 0.56).toFixed(2)),
      buy_med_pct: Number((buyPct * 0.22).toFixed(2)),
      buy_small_pct: Number((buyPct * 0.22).toFixed(2)),
      sell_large_pct: Number((sellPct * 0.56).toFixed(2)),
      sell_med_pct: Number((sellPct * 0.22).toFixed(2)),
      sell_small_pct: Number((sellPct * 0.22).toFixed(2)),
    },
    rows: [
      { key: "large", labelAr: "كبير", labelEn: "Large", buy: bLarge, sell: sLarge, net: bLarge - sLarge },
      { key: "med", labelAr: "متوسط", labelEn: "Medium", buy: bMed, sell: sMed, net: bMed - sMed },
      { key: "small", labelAr: "صغير", labelEn: "Small", buy: bSmall, sell: sSmall, net: bSmall - sSmall },
      {
        key: "total",
        labelAr: "الإجمالي",
        labelEn: "Total",
        buy: bLarge + bMed + bSmall,
        sell: sLarge + sMed + sSmall,
        net: bLarge + bMed + bSmall - (sLarge + sMed + sSmall),
      },
    ],
    five_day_total: Number(fiveTotal.toFixed(2)),
    five_day_bars: bars,
    flow_24h: flow24.length > 1 ? flow24 : [{ time: "00:00", value: 0 }, { time: "24:00", value: 0 }],
  };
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
  out[0] = { val: sar, bull: isLong };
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
    out[i] = { val: sar, bull: isLong };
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
// MAIN COMPONENT — PIXEL-EXACT MEXC MARKET CHART (60FPS CANVAS + ALL TABS)
// ==============================================================================
export default function MarketChart() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { markets = [], isSar, convertVal, fmtVal, getOverrideInfo } = useCrypto();
  const { isEn } = useAuth();
  const { isDark } = useThemeMode();

  const initialSymbol = String(searchParams.get("symbol") || "BTC").toUpperCase().replace(/USDT$/, "");
  const initialMode = searchParams.get("mode") || "";
  const [symbol, setSymbol] = useState(initialSymbol);

  // 4 Exact MEXC Primary Tabs: الأسواق | معلومات | بيانات التداول | ميدان
  const [topTab, setTopTab] = useState("markets"); // markets | info | data | square
  const [bookTab, setBookTab] = useState(initialMode === "depth" ? "liquidity" : "orders"); // orders | liquidity | trades
  const [scrolled, setScrolled] = useState(false);

  // Exact MEXC Timeframe & Chart Config
  const [timeframe, setTimeframe] = useState("1h");
  const [chartType, setChartType] = useState("candles"); // candles | line
  const [pinnedTfs, setPinnedTfs] = useState(() => loadJson("aurax_pinned_tfs_v1", DEFAULT_PRIMARY_TFS));
  const [customizeTfsMode, setCustomizeTfsMode] = useState(false);
  const [activeOverlays, setActiveOverlays] = useState([]); // Toggleable: MA, EMA, BOLL, SAR
  const [subIndicator, setSubIndicator] = useState(null); // null | VOL | MAVOL | MACD | KDJ | RSI | WR
  const [fullscreen, setFullscreen] = useState(false);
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

  // Square (ميدان) Community Feed State
  const [squarePosts, setSquarePosts] = useState(INITIAL_SQUARE_POSTS);
  const [postDraft, setPostDraft] = useState("");
  const [postBull, setPostBull] = useState(true);

  // Pair Search Modal State
  const [pairSearch, setPairSearch] = useState("");
  const [mexcSymbolsList, setMexcSymbolsList] = useState([]);

  // Tick Precision & User Lists
  const [selectedTick, setSelectedTick] = useState(null);
  const [favorites, setFavorites] = useState(() => loadJson("aurax_favorites_v1", ["BTC", "ETH", "SOL", "XAUT"]));
  const [recentPairs, setRecentPairs] = useState(() => loadJson("aurax_recent_chart_pairs", ["BTC", "ETH", "XAUT", "ZEC", "SOL"]));
  const [priceAlerts, setPriceAlerts] = useState(() => loadJson("aurax_price_alerts", []));
  const [alertInput, setAlertInput] = useState("");

  // 60FPS Native Canvas & Viewport Refs
  const chartWrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const mountedRef = useRef(true);
  const [canvasDims, setCanvasDims] = useState({ width: 390, height: 392 });
  const [isScrolledAway, setIsScrolledAway] = useState(false);
  const [isManualYScale, setIsManualYScale] = useState(false);
  const [snapPillY, setSnapPillY] = useState(170);
  const drawFrameRef = useRef(() => {});

  // Mutable 60fps Viewport State (Zero React lag during 2-finger pinch & 1-finger pan!)
  const viewRef = useRef({
    candleStep: 6.8, // px per candle (min 2.1px zoomed far out -> max 48px zoomed close in)
    rightOffset: 7, // candles of open space on right (>0 future margin, <0 scrolled back into history)
    yScaleZoom: 1, // vertical zoom multiplier
    yPanOffsetPx: 0, // vertical pan offset in px
    crosshair: null, // null | { index, x, y }
  });

  const gestureRef = useRef({
    mode: "none", // "none" | "pan" | "pinch" | "yscale" | "crosshair"
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    startRightOffset: 7,
    startYPan: 0,
    startYScale: 1,
    pinchStartDist: 0,
    pinchStartDistY: 0,
    pinchStartStep: 6.8,
    pinchStartYScale: 1,
    pinchAnchorIdx: 0,
    longPressTimer: null,
    inertiaRaf: null,
    lastTapTime: 0,
    moved: false,
  });

  // Sync URL symbol param
  useEffect(() => {
    const spSym = String(searchParams.get("symbol") || "").toUpperCase().replace(/USDT$/, "");
    if (spSym && spSym !== symbol) {
      setSymbol(spSym);
    }
  }, [searchParams, symbol]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 70);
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

  useEffect(() => {
    try {
      localStorage.setItem("aurax_pinned_tfs_v1", JSON.stringify(pinnedTfs));
    } catch {
      /* ignore */
    }
  }, [pinnedTfs]);

  // Measure canvas responsively
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el || topTab !== "markets") return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const targetH = fullscreen
        ? Math.max(340, window.innerHeight - 132)
        : subIndicator
        ? 445
        : 386;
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
  }, [fullscreen, subIndicator, topTab]);

  // Clamp rightOffset smoothly
  const clampRightOffset = useCallback((offset, totalLen, plotW, step) => {
    const visSlots = plotW / Math.max(2, step);
    const maxFutureBlank = Math.max(8, visSlots * 0.72);
    const minHistorical = -Math.max(0, totalLen - 4);
    return Math.max(minHistorical, Math.min(maxFutureBlank, offset));
  }, []);

  const syncUiFlags = useCallback(() => {
    setIsScrolledAway(viewRef.current.rightOffset < -1.8);
    setIsManualYScale(
      Math.abs(viewRef.current.yScaleZoom - 1) > 0.04 || Math.abs(viewRef.current.yPanOffsetPx) > 4
    );
  }, []);

  const resetViewport = useCallback(() => {
    if (gestureRef.current.inertiaRaf) {
      window.cancelAnimationFrame(gestureRef.current.inertiaRaf);
      gestureRef.current.inertiaRaf = null;
    }
    viewRef.current.candleStep = 6.8;
    viewRef.current.rightOffset = 7;
    viewRef.current.yScaleZoom = 1;
    viewRef.current.yPanOffsetPx = 0;
    viewRef.current.crosshair = null;
    syncUiFlags();
    drawFrameRef.current();
  }, [syncUiFlags]);

  const snapBackToLive = useCallback(() => {
    if (gestureRef.current.inertiaRaf) {
      window.cancelAnimationFrame(gestureRef.current.inertiaRaf);
      gestureRef.current.inertiaRaf = null;
    }
    viewRef.current.rightOffset = 7;
    viewRef.current.yScaleZoom = 1;
    viewRef.current.yPanOffsetPx = 0;
    viewRef.current.crosshair = null;
    syncUiFlags();
    drawFrameRef.current();
  }, [syncUiFlags]);

  const selectSymbol = useCallback(
    (nextSym) => {
      const clean = String(nextSym || "BTC").toUpperCase().replace(/USDT$/, "");
      if (!clean) return;
      setSymbol(clean);
      setSelectedTick(null);
      viewRef.current.rightOffset = 7;
      viewRef.current.yScaleZoom = 1;
      viewRef.current.yPanOffsetPx = 0;
      viewRef.current.crosshair = null;
      syncUiFlags();
      setShowSymbolModal(false);
      setShowHistoryModal(false);
      setRecentPairs((prev) => [clean, ...prev.filter((x) => x !== clean)].slice(0, 12));
      setSearchParams({ symbol: clean }, { replace: true });
    },
    [setSearchParams, syncUiFlags]
  );

  const isFavorite = favorites.includes(symbol);
  const toggleFavorite = () => {
    setFavorites((prev) =>
      prev.includes(symbol) ? prev.filter((x) => x !== symbol) : [symbol, ...prev]
    );
  };

  // ============================================================================
  // HYBRID LIVE DATA FETCHERS (MEXC BACKEND PROXY -> DIRECT BINANCE REST FALLBACK)
  // ============================================================================
  const fetchKlines = useCallback(async (sym, tf) => {
    const tfMeta = ALL_TF_MAP[tf] || ALL_TF_MAP["1h"];
    let gotCandles = null;
    let gotTicker = null;

    // 1. Try user's MEXC Backend Proxy first (supports all MEXC coins!)
    if (API_BASE) {
      try {
        const res = await fetch(
          `${API_BASE}/api/mexc/klines?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(tf)}&limit=500`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.candles) && data.candles.length > 5) {
            gotCandles = data.candles;
          }
          if (data.ticker && Number(data.ticker.price) > 0) {
            gotTicker = data.ticker;
          }
        }
      } catch {
        /* fallback to direct Binance REST */
      }
    }

    // 2. Direct Binance Public REST fallback (ensures 100% uptime & all 18 timeframes!)
    if (!gotCandles) {
      const fetchIv = tfMeta.fetchIv || "1h";
      const groupSize = tfMeta.group || 1;
      const reqLimit = Math.min(1000, 480 * groupSize);
      for (const base of BINANCE_REST_BASES) {
        try {
          const [kRes, tRes] = await Promise.all([
            fetch(`${base}/klines?symbol=${encodeURIComponent(sym)}USDT&interval=${encodeURIComponent(fetchIv)}&limit=${reqLimit}`, {
              cache: "no-store",
            }),
            fetch(`${base}/ticker/24hr?symbol=${encodeURIComponent(sym)}USDT`, { cache: "no-store" }),
          ]);
          if (kRes.ok) {
            const raw = await kRes.json();
            if (Array.isArray(raw) && raw.length > 2) {
              const parsed = raw.map((k) => ({
                time: Number(k[0]),
                open: parseFloat(k[1]),
                high: parseFloat(k[2]),
                low: parseFloat(k[3]),
                close: parseFloat(k[4]),
                volume: parseFloat(k[5]),
                quoteVolume: parseFloat(k[7]),
                closeTime: Number(k[6]),
              }));
              gotCandles = groupSize > 1 ? aggregateCandles(parsed, groupSize) : parsed;
            }
          }
          if (tRes.ok) {
            const td = await tRes.json();
            if (td && parseFloat(td.lastPrice) > 0) {
              gotTicker = {
                symbol: sym,
                price: parseFloat(td.lastPrice),
                change24h: parseFloat(td.priceChangePercent || 0),
                high: parseFloat(td.highPrice || 0),
                low: parseFloat(td.lowPrice || 0),
                baseVolume: parseFloat(td.volume || 0),
                quoteVolume: parseFloat(td.quoteVolume || 0),
              };
            }
          }
          if (gotCandles) break;
        } catch {
          /* try next base */
        }
      }
    }

    if (!mountedRef.current) return;
    if (gotCandles && gotCandles.length) setCandles(gotCandles);
    if (gotTicker) setTicker(gotTicker);
    setLoadingChart(false);
  }, []);

  const fetchDepth = useCallback(async (sym) => {
    let gotDepth = false;
    if (API_BASE) {
      try {
        const res = await fetch(
          `${API_BASE}/api/mexc/depth?symbol=${encodeURIComponent(sym)}&limit=30`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (mountedRef.current && (Array.isArray(data.bids) || Array.isArray(data.asks))) {
            setOrderBook({ bids: data.bids || [], asks: data.asks || [] });
            if (Array.isArray(data.trades) && data.trades.length) {
              setRecentTrades(data.trades);
            }
            gotDepth = true;
          }
        }
      } catch {
        /* fallback */
      }
    }
    if (!gotDepth) {
      for (const base of BINANCE_REST_BASES) {
        try {
          const [dRes, trRes] = await Promise.all([
            fetch(`${base}/depth?symbol=${encodeURIComponent(sym)}USDT&limit=25`, { cache: "no-store" }),
            fetch(`${base}/trades?symbol=${encodeURIComponent(sym)}USDT&limit=25`, { cache: "no-store" }),
          ]);
          if (dRes.ok) {
            const d = await dRes.json();
            if (mountedRef.current && Array.isArray(d.bids) && Array.isArray(d.asks)) {
              setOrderBook({
                bids: d.bids.map(([p, q]) => ({ price: parseFloat(p), qty: parseFloat(q) })),
                asks: d.asks.map(([p, q]) => ({ price: parseFloat(p), qty: parseFloat(q) })),
              });
              gotDepth = true;
            }
          }
          if (trRes.ok) {
            const trs = await trRes.json();
            if (mountedRef.current && Array.isArray(trs)) {
              setRecentTrades(
                trs
                  .slice()
                  .reverse()
                  .map((t) => ({
                    id: t.id,
                    price: parseFloat(t.price),
                    qty: parseFloat(t.qty),
                    time: Number(t.time),
                    isSell: Boolean(t.isBuyerMaker),
                  }))
              );
            }
          }
          if (gotDepth) break;
        } catch {
          /* next base */
        }
      }
    }
  }, []);

  const fetchCoinInfo = useCallback(async (sym) => {
    setLoadingInfo(true);
    let gotInfo = false;
    if (API_BASE) {
      try {
        const res = await fetch(
          `${API_BASE}/api/mexc/coin-info?symbol=${encodeURIComponent(sym)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (mountedRef.current && data) {
            setCoinInfo(data);
            gotInfo = true;
          }
        }
      } catch {
        /* fallback */
      }
    }
    if (!gotInfo && mountedRef.current) {
      setCoinInfo(null);
    }
    if (mountedRef.current) setLoadingInfo(false);
  }, []);

  const fetchTradeData = useCallback(async (sym, iv) => {
    setLoadingData(true);
    let gotData = false;
    if (API_BASE) {
      try {
        const res = await fetch(
          `${API_BASE}/api/mexc/trade-data?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(iv)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (mountedRef.current && data) {
            setTradeData(data);
            gotData = true;
          }
        }
      } catch {
        /* fallback computed in memo below */
      }
    }
    if (!gotData && mountedRef.current) {
      setTradeData(null);
    }
    if (mountedRef.current) setLoadingData(false);
  }, []);

  // Fetch Searchable ALL MEXC Symbols when Pair Picker opens
  useEffect(() => {
    if (!showSymbolModal) return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      if (!API_BASE) return;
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
        /* fallback to markets from CryptoContext */
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showSymbolModal, pairSearch]);

  const getOverrideInfoRef = useRef(getOverrideInfo);
  getOverrideInfoRef.current = getOverrideInfo;

  // Main live lifecycle: polling + sub-second Binance WebSocket (scaled organically when coin is controlled) + 450ms override pulse
  useEffect(() => {
    mountedRef.current = true;
    setLoadingChart(true);
    viewRef.current.rightOffset = 7;
    viewRef.current.yScaleZoom = 1;
    viewRef.current.yPanOffsetPx = 0;
    viewRef.current.crosshair = null;
    syncUiFlags();

    fetchKlines(symbol, timeframe);
    fetchDepth(symbol);

    const klineTimer = window.setInterval(() => fetchKlines(symbol, timeframe), 3000);
    const depthTimer = window.setInterval(() => fetchDepth(symbol), 2200);

    // Instant 450ms organic pulse handler from CryptoContext backend WS so chart candle, wicks & prints animate smoothly
    const onOverridePulse = (evt) => {
      if (!mountedRef.current) return;
      const map = evt?.detail;
      const ov = map && typeof map === "object" ? map[symbol.toUpperCase()] : null;
      if (!ov || !ov.active) return;
      const effP = Number(ov.effective_price || 0);
      if (!Number.isFinite(effP) || effP <= 0) return;

      const buyP = Number(ov.buy_pressure ?? 0.5);
      setCandles((prev) => {
        if (!prev.length) return prev;
        const cp = prev.slice();
        const last = { ...cp[cp.length - 1] };
        last.close = effP;
        if (effP > last.high) last.high = effP;
        if (effP < last.low) last.low = effP;
        cp[cp.length - 1] = last;
        return cp;
      });
      setTicker((prev) => ({
        ...(prev || {}),
        symbol,
        price: effP,
        high: Math.max(Number(prev?.high || 0), effP),
        low: prev?.low && prev.low > 0 ? Math.min(Number(prev.low), effP) : effP,
      }));
      // Inject realistic organic buyer/seller trade print synced to current wave buy_pressure
      const baseQty = effP >= 1000 ? 0.008 + Math.random() * 0.24 : effP >= 1 ? 2 + Math.random() * 48 : 80 + Math.random() * 1400;
      const syntheticPrint = {
        id: `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        price: effP,
        qty: Number(baseQty.toFixed(effP >= 1000 ? 4 : 2)),
        time: Date.now(),
        isSell: Math.random() > buyP,
      };
      setRecentTrades((prev) => [syntheticPrint, ...prev.slice(0, 29)]);
    };
    window.addEventListener("aurax-override-tick", onOverridePulse);

    let ws = null;
    const tfMeta = ALL_TF_MAP[timeframe] || ALL_TF_MAP["1h"];
    const wsTf = tfMeta.group === 1 && BINANCE_WS_TF.has(tfMeta.fetchIv) ? tfMeta.fetchIv : null;

    try {
      const low = symbol.toLowerCase();
      const streams = [
        wsTf ? `${low}usdt@kline_${wsTf}` : null,
        `${low}usdt@depth20@100ms`,
        `${low}usdt@aggTrade`,
      ]
        .filter(Boolean)
        .join("/");

      ws = new WebSocket(`${BINANCE_WS_BASE}/${streams}`);
      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const payload = JSON.parse(evt.data);
          const ov = getOverrideInfoRef.current ? getOverrideInfoRef.current(symbol) : null;
          const isCtrl = Boolean(ov && ov.active);
          const mult = isCtrl ? Number(ov.mult || 1) : 1;
          const buyP = isCtrl ? Number(ov.buy_pressure ?? 0.5) : 0.5;
          const qScale = isCtrl ? Math.max(0.1, Number(ov.liquidity_mult || 1)) : 1;

          const k = payload?.k;
          if (k && Number(k.c) > 0) {
            const scaledClose = Number(k.c) * mult;
            const scaledOpen = Number(k.o) * mult;
            const scaledHigh = Number(k.h) * mult;
            const scaledLow = Number(k.l) * mult;

            setCandles((prev) => {
              if (!prev.length) {
                return [
                  {
                    time: Number(k.t),
                    open: scaledOpen,
                    high: Math.max(scaledHigh, scaledOpen, scaledClose),
                    low: Math.min(scaledLow, scaledOpen, scaledClose),
                    close: scaledClose,
                    volume: Number(k.v || 0) * qScale,
                    quoteVolume: Number(k.q || 0) * qScale,
                    closeTime: Number(k.T),
                  },
                ];
              }
              const last = prev[prev.length - 1];
              if (last.time === Number(k.t)) {
                const cp = prev.slice();
                if (isCtrl) {
                  // Preserve authentic open/wicks built by backend trail while updating live close & extremes
                  cp[cp.length - 1] = {
                    ...last,
                    close: scaledClose,
                    high: Math.max(last.high, scaledClose),
                    low: Math.min(last.low, scaledClose),
                    volume: Math.max(last.volume || 0, Number(k.v || 0) * qScale),
                    quoteVolume: Math.max(last.quoteVolume || 0, Number(k.q || 0) * qScale),
                  };
                } else {
                  cp[cp.length - 1] = {
                    time: Number(k.t),
                    open: Number(k.o),
                    high: Number(k.h),
                    low: Number(k.l),
                    close: Number(k.c),
                    volume: Number(k.v || 0),
                    quoteVolume: Number(k.q || 0),
                    closeTime: Number(k.T),
                  };
                }
                return cp;
              }
              if (Number(k.t) > last.time) {
                const openUse = isCtrl ? last.close : Number(k.o);
                const liveC = {
                  time: Number(k.t),
                  open: openUse,
                  high: Math.max(openUse, scaledClose, isCtrl ? openUse : Number(k.h)),
                  low: Math.min(openUse, scaledClose, isCtrl ? openUse : Number(k.l)),
                  close: scaledClose,
                  volume: Number(k.v || 0) * qScale,
                  quoteVolume: Number(k.q || 0) * qScale,
                  closeTime: Number(k.T),
                };
                return [...prev.slice(-599), liveC];
              }
              return prev;
            });
            setTicker((prev) => ({
              ...(prev || {}),
              symbol,
              price: scaledClose,
              high: Math.max(Number(prev?.high || 0), isCtrl ? scaledClose : Number(k.h || 0)),
              low:
                prev?.low && prev.low > 0
                  ? Math.min(Number(prev.low), isCtrl ? scaledClose : Number(k.l || prev.low))
                  : isCtrl
                  ? scaledClose
                  : Number(k.l || 0),
            }));
          } else if (payload?.e === "aggTrade" && Number(payload.p) > 0) {
            const trPrice = Number(payload.p) * mult;
            const tr = {
              id: payload.a || Date.now() + Math.random(),
              price: trPrice,
              qty: Number(payload.q) * qScale,
              time: Number(payload.T || Date.now()),
              isSell: isCtrl ? Math.random() > buyP : Boolean(payload.m),
            };
            setRecentTrades((prev) => [tr, ...prev.slice(0, 29)]);
            if (!wsTf || isCtrl) {
              // Update last candle close live for both aggregated timeframes and controlled organic waves
              setCandles((prev) => {
                if (!prev.length) return prev;
                const cp = prev.slice();
                const last = { ...cp[cp.length - 1] };
                last.close = tr.price;
                if (tr.price > last.high) last.high = tr.price;
                if (tr.price < last.low) last.low = tr.price;
                cp[cp.length - 1] = last;
                return cp;
              });
              setTicker((prev) => ({ ...(prev || {}), symbol, price: tr.price }));
            }
          } else if (Array.isArray(payload?.bids) && Array.isArray(payload?.asks)) {
            const bidW = isCtrl ? Math.max(0.45, Math.min(2.1, buyP * 2.0)) : 1;
            const askW = isCtrl ? Math.max(0.45, Math.min(2.1, (1 - buyP) * 2.0)) : 1;
            setOrderBook({
              bids: payload.bids
                .slice(0, 25)
                .map(([p, q]) => ({ price: Number(p) * mult, qty: Number(q) * qScale * bidW })),
              asks: payload.asks
                .slice(0, 25)
                .map(([p, q]) => ({ price: Number(p) * mult, qty: Number(q) * qScale * askW })),
            });
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore */
    }

    return () => {
      mountedRef.current = false;
      window.removeEventListener("aurax-override-tick", onOverridePulse);
      window.clearInterval(klineTimer);
      window.clearInterval(depthTimer);
      if (ws) {
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [symbol, timeframe, fetchKlines, fetchDepth, syncUiFlags]);

  useEffect(() => {
    if (topTab === "info") fetchCoinInfo(symbol);
  }, [topTab, symbol, fetchCoinInfo]);

  useEffect(() => {
    if (topTab === "data" || showAiModal) fetchTradeData(symbol, flowInterval);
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

  // Fallback-safe Coin Info & Trade Data objects
  const effectiveCoinInfo = useMemo(() => {
    if (coinInfo) return coinInfo;
    return {
      name: ctxCoin?.name || symbol,
      image: ctxCoin?.image || KNOWN_LOGOS[symbol] || "",
      description_ar: `يُعد ${ctxCoin?.name || symbol} (${symbol}) من الأصول الرقمية الرئيسية المتداولة على منصة AuraX بسيولة عالية في أسواق العقود الفورية والعقود الآجلة الدائمة على مدار الساعة.`,
      description_en: `${ctxCoin?.name || symbol} (${symbol}) is a leading digital asset traded with deep liquidity across AuraX Spot and Perpetual Futures markets 24/7.`,
      market_cap: ctxCoin?.market_cap || null,
      fdv: ctxCoin?.fully_diluted_valuation || ctxCoin?.market_cap || null,
      vol_mcap_ratio:
        ctxCoin?.market_cap && quoteVol24h
          ? Number(((quoteVol24h / ctxCoin.market_cap) * 100).toFixed(2))
          : null,
      circulating_supply: ctxCoin?.circulating_supply || null,
      max_supply: ctxCoin?.max_supply || null,
      total_supply: ctxCoin?.total_supply || ctxCoin?.circulating_supply || null,
      rank: ctxCoin?.market_cap_rank || null,
      ath: ctxCoin?.ath || high24h,
      atl: ctxCoin?.atl || low24h,
      blockchain: symbol,
      sectors: ["Crypto", "MEXC Spot", "Perpetual Futures"],
    };
  }, [coinInfo, ctxCoin, symbol, quoteVol24h, high24h, low24h]);

  const effectiveTradeData = useMemo(() => {
    if (tradeData) return tradeData;
    return buildFallbackTradeData(candles, baseVol24h);
  }, [tradeData, candles, baseVol24h]);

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

  const indicators = useMemo(
    () => ({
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
    }),
    [candles, closes, volumes]
  );

  // ============================================================================
  // 60FPS HIGH-DPI CANVAS CHART RENDERER (PIXEL-PERFECT MEXC VIDEO 00:00..00:21)
  // ============================================================================
  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || topTab !== "markets") return;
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

    const bgCol = isDark ? "#080A0E" : "#FFFFFF";
    const gridCol = isDark ? "rgba(255,255,255,0.045)" : "rgba(15,23,42,0.07)";
    const textMuted = isDark ? "#6E788B" : "#64748B";
    const textStrong = isDark ? "#F1F5F9" : "#0F172A";
    const greenCol = "#12B76A";
    const redCol = "#F6465D";

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    const PRICE_AXIS_W = 68;
    const TIME_AXIS_H = 22;
    const TOP_PAD = activeOverlays.length > 0 ? 18 : 10;
    const SUB_H = subIndicator ? 82 : 0;
    const plotW = Math.max(80, W - PRICE_AXIS_W);
    const mainH = Math.max(160, H - TIME_AXIS_H - SUB_H - TOP_PAD);
    const mainBottom = TOP_PAD + mainH;

    if (!candles.length) {
      ctx.fillStyle = textMuted;
      ctx.font = "600 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        loadingChart
          ? isEn
            ? `Loading ${symbol}/USDT chart…`
            : `جاري تحميل شارت ${symbol}/USDT المباشر…`
          : isEn
          ? "No chart data"
          : "لا توجد بيانات",
        plotW / 2,
        H / 2
      );
      return;
    }

    const step = viewRef.current.candleStep;
    const rightEdgeIdx = candles.length - 1 + viewRef.current.rightOffset;
    const idxToX = (idx) => plotW - (rightEdgeIdx - idx) * step;

    const firstVis = Math.max(0, Math.floor(rightEdgeIdx - plotW / step) - 1);
    const lastVis = Math.min(candles.length - 1, Math.ceil(rightEdgeIdx) + 1);

    // Visible min/max + exact High/Low wick pointers
    let visMax = -Infinity;
    let visMin = Infinity;
    let highIdx = firstVis;
    let lowIdx = firstVis;
    for (let i = firstVis; i <= lastVis; i += 1) {
      const c = candles[i];
      if (!c) continue;
      if (c.high > visMax) {
        visMax = c.high;
        highIdx = i;
      }
      if (c.low < visMin) {
        visMin = c.low;
        lowIdx = i;
      }
      if (activeOverlays.includes("BOLL")) {
        if (indicators.boll.upper[i] != null && indicators.boll.upper[i] > visMax) visMax = indicators.boll.upper[i];
        if (indicators.boll.lower[i] != null && indicators.boll.lower[i] < visMin) visMin = indicators.boll.lower[i];
      }
    }
    if (!Number.isFinite(visMax) || !Number.isFinite(visMin) || visMax <= visMin) {
      const fb = candles[candles.length - 1]?.close || currentPrice || 100;
      visMax = fb * 1.02;
      visMin = fb * 0.98;
    }

    // Apply padding + manual Y-scale & vertical pan
    const rawSpan = visMax - visMin;
    const midP = (visMax + visMin) / 2;
    const scaledSpan = (rawSpan * 1.18) / Math.max(0.3, viewRef.current.yScaleZoom);
    const panDeltaP = (viewRef.current.yPanOffsetPx / mainH) * scaledSpan;
    const topPrice = midP + scaledSpan / 2 + panDeltaP;
    const botPrice = midP - scaledSpan / 2 + panDeltaP;
    const priceToY = (p) => TOP_PAD + ((topPrice - p) / Math.max(1e-9, topPrice - botPrice)) * mainH;
    const yToPrice = (y) => topPrice - ((y - TOP_PAD) / mainH) * (topPrice - botPrice);

    // 1. Horizontal Gridlines + Right Y-Axis Price Labels
    const yTicks = 5;
    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1;
    ctx.font = "500 10.5px monospace";
    ctx.textAlign = "left";
    for (let i = 0; i <= yTicks; i += 1) {
      const y = TOP_PAD + (mainH / yTicks) * i;
      const pv = topPrice - ((topPrice - botPrice) / yTicks) * i;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(plotW, Math.round(y) + 0.5);
      ctx.stroke();

      ctx.fillStyle = textMuted;
      ctx.fillText(fmtPrice(pv), plotW + 5, y + 3.5);
    }

    // 2. Vertical Gridlines + Bottom Time Labels
    const stepCandles = Math.max(1, Math.round(92 / step));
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
      ctx.fillText(fmtAxisDate(candles[i].time, timeframe), x, H - 6);
    }

    // 3. Subtle Centered AuraX Watermark (Exact MEXC style)
    ctx.save();
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.036)" : "rgba(15,23,42,0.045)";
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("AuraX", plotW / 2, TOP_PAD + mainH * 0.53);
    ctx.restore();

    // Clip Main Plot Area
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_PAD, plotW, mainH);
    ctx.clip();

    // 4. Candles OR Line/Area Chart ("الخط")
    if (chartType === "line") {
      ctx.beginPath();
      let started = false;
      let firstX = 0;
      let lastX = 0;
      for (let i = firstVis; i <= lastVis; i += 1) {
        const x = idxToX(i);
        const y = priceToY(candles[i].close);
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
        grad.addColorStop(0, "rgba(59,130,246,0.30)");
        grad.addColorStop(1, "rgba(59,130,246,0.0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
    } else {
      const bodyW = Math.max(1.3, Math.min(28, step * 0.68));
      for (let i = firstVis; i <= lastVis; i += 1) {
        const c = candles[i];
        const x = idxToX(i);
        const yH = priceToY(c.high);
        const yL = priceToY(c.low);
        const yO = priceToY(c.open);
        const yC = priceToY(c.close);
        const col = c.close >= c.open ? greenCol : redCol;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, yH);
        ctx.lineTo(Math.round(x) + 0.5, yL);
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.fillRect(x - bodyW / 2, Math.min(yO, yC), bodyW, Math.max(1.2, Math.abs(yC - yO)));
      }
    }

    // 5. Overlay Indicators (MA, EMA, BOLL, SAR)
    const drawSeries = (arr, color) => {
      ctx.beginPath();
      let st = false;
      for (let i = firstVis; i <= lastVis; i += 1) {
        const v = arr[i];
        if (v == null || !Number.isFinite(v)) continue;
        const x = idxToX(i);
        const y = priceToY(v);
        if (!st) {
          ctx.moveTo(x, y);
          st = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    };

    if (activeOverlays.includes("MA")) {
      drawSeries(indicators.ma7, "#F5B942");
      drawSeries(indicators.ma25, "#EC4899");
      drawSeries(indicators.ma99, "#8B5CF6");
    }
    if (activeOverlays.includes("EMA")) {
      drawSeries(indicators.ema12, "#22D3EE");
      drawSeries(indicators.ema26, "#FB923C");
    }
    if (activeOverlays.includes("BOLL")) {
      drawSeries(indicators.boll.upper, "#F5B942");
      drawSeries(indicators.boll.mid, "#EC4899");
      drawSeries(indicators.boll.lower, "#8B5CF6");
    }
    if (activeOverlays.includes("SAR")) {
      for (let i = firstVis; i <= lastVis; i += 1) {
        const s = indicators.sar[i];
        if (!s) continue;
        ctx.fillStyle = s.bull ? greenCol : redCol;
        ctx.beginPath();
        ctx.arc(idxToX(i), priceToY(s.val), 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Exact MEXC Visible High & Low Pointer Labels (50,694.62 & 47,701.51)
    if (candles[highIdx] && candles[lowIdx]) {
      const drawHL = (idx, pv) => {
        const x = idxToX(idx);
        const y = priceToY(pv);
        if (x < 2 || x > plotW - 2) return;
        const goLeft = x > plotW * 0.54;
        const endX = goLeft ? x - 18 : x + 18;
        ctx.strokeStyle = isDark ? "rgba(255,255,255,0.55)" : "rgba(15,23,42,0.55)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, y);
        ctx.stroke();

        ctx.fillStyle = textStrong;
        ctx.font = "600 10.5px monospace";
        ctx.textAlign = goLeft ? "right" : "left";
        ctx.fillText(fmtPrice(pv), goLeft ? endX - 3 : endX + 3, y + 3.5);
      };
      drawHL(highIdx, candles[highIdx].high);
      if (lowIdx !== highIdx) drawHL(lowIdx, candles[lowIdx].low);
    }

    // 7. Live Last Price Horizontal Dashed Line
    const lastC = candles[candles.length - 1];
    const liveP = currentPrice > 0 ? currentPrice : lastC.close;
    const liveY = Math.max(TOP_PAD + 14, Math.min(mainBottom - 14, priceToY(liveP)));
    const liveCol = lastC.close >= lastC.open ? greenCol : redCol;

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

    // Update snap-back floating pill vertical position when scrolled away
    if (viewRef.current.rightOffset < -1.8) {
      setSnapPillY((prev) => (Math.abs(prev - liveY) > 2 ? Math.round(liveY) : prev));
    }

    // 8. Live Price Tag + Countdown Timer on Right Y-Axis (Exact MEXC Frame 00:00)
    if (viewRef.current.rightOffset >= -1.8) {
      const boxH = 29;
      const boxY = Math.max(TOP_PAD, Math.min(mainBottom - boxH, liveY - boxH / 2));
      ctx.fillStyle = isDark ? (lastC.close >= lastC.open ? "#0E1B16" : "#1F1115") : "#ECFDF5";
      ctx.strokeStyle = liveCol;
      ctx.lineWidth = 1;
      drawRoundRect(ctx, plotW + 2, boxY, PRICE_AXIS_W - 4, boxH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = liveCol;
      ctx.font = "700 10.5px monospace";
      ctx.textAlign = "center";
      ctx.fillText(fmtPrice(liveP), plotW + PRICE_AXIS_W / 2, boxY + 12);
      ctx.font = "600 9.5px monospace";
      ctx.fillText(countdownText, plotW + PRICE_AXIS_W / 2, boxY + 24);
    }

    // 9. Top Overlay Legend Strip (only when MA/EMA/BOLL active)
    const refIdx = viewRef.current.crosshair ? viewRef.current.crosshair.index : candles.length - 1;
    if (activeOverlays.length > 0 && candles[refIdx]) {
      ctx.font = "600 9.5px monospace";
      ctx.textAlign = "left";
      let lx = 6;
      if (activeOverlays.includes("MA")) {
        const items = [
          [`MA7:${indicators.ma7[refIdx] ? fmtPrice(indicators.ma7[refIdx]) : "--"}`, "#F5B942"],
          [`MA25:${indicators.ma25[refIdx] ? fmtPrice(indicators.ma25[refIdx]) : "--"}`, "#EC4899"],
          [`MA99:${indicators.ma99[refIdx] ? fmtPrice(indicators.ma99[refIdx]) : "--"}`, "#8B5CF6"],
        ];
        items.forEach(([txt, col]) => {
          ctx.fillStyle = col;
          ctx.fillText(txt, lx, 12);
          lx += ctx.measureText(txt).width + 8;
        });
      } else if (activeOverlays.includes("EMA")) {
        const items = [
          [`EMA12:${indicators.ema12[refIdx] ? fmtPrice(indicators.ema12[refIdx]) : "--"}`, "#22D3EE"],
          [`EMA26:${indicators.ema26[refIdx] ? fmtPrice(indicators.ema26[refIdx]) : "--"}`, "#FB923C"],
        ];
        items.forEach(([txt, col]) => {
          ctx.fillStyle = col;
          ctx.fillText(txt, lx, 12);
          lx += ctx.measureText(txt).width + 8;
        });
      } else if (activeOverlays.includes("BOLL")) {
        const items = [
          [`UP:${indicators.boll.upper[refIdx] ? fmtPrice(indicators.boll.upper[refIdx]) : "--"}`, "#F5B942"],
          [`MB:${indicators.boll.mid[refIdx] ? fmtPrice(indicators.boll.mid[refIdx]) : "--"}`, "#EC4899"],
          [`DN:${indicators.boll.lower[refIdx] ? fmtPrice(indicators.boll.lower[refIdx]) : "--"}`, "#8B5CF6"],
        ];
        items.forEach(([txt, col]) => {
          ctx.fillStyle = col;
          ctx.fillText(txt, lx, 12);
          lx += ctx.measureText(txt).width + 8;
        });
      }
    }

    // 10. Integrated Sub-Indicator Pane (VOL / MAVOL / MACD / KDJ / RSI / WR)
    if (subIndicator) {
      const subTop = mainBottom + 4;
      const subBot = H - TIME_AXIS_H - 3;
      const subH = Math.max(44, subBot - subTop);
      const barW = Math.max(1.3, Math.min(24, step * 0.66));

      ctx.strokeStyle = gridCol;
      ctx.beginPath();
      ctx.moveTo(0, subTop - 2);
      ctx.lineTo(W, subTop - 2);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, subTop, plotW, subH);
      ctx.clip();

      if (subIndicator === "VOL" || subIndicator === "MAVOL") {
        let maxV = 1e-6;
        for (let i = firstVis; i <= lastVis; i += 1) {
          if ((candles[i].volume || 0) > maxV) maxV = candles[i].volume;
        }
        for (let i = firstVis; i <= lastVis; i += 1) {
          const c = candles[i];
          const bh = ((c.volume || 0) / maxV) * (subH - 16);
          ctx.fillStyle = c.close >= c.open ? "rgba(18,183,106,0.62)" : "rgba(246,70,93,0.62)";
          ctx.fillRect(idxToX(i) - barW / 2, subBot - bh, barW, bh);
        }
        if (subIndicator === "MAVOL") {
          const drawVLine = (arr, col) => {
            ctx.beginPath();
            let st = false;
            for (let i = firstVis; i <= lastVis; i += 1) {
              if (arr[i] == null) continue;
              const x = idxToX(i);
              const y = subBot - (arr[i] / maxV) * (subH - 16);
              if (!st) {
                ctx.moveTo(x, y);
                st = true;
              } else {
                ctx.lineTo(x, y);
              }
            }
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          };
          drawVLine(indicators.volMa5, "#F5B942");
          drawVLine(indicators.volMa10, "#C084FC");
        }
        ctx.restore();
        ctx.fillStyle = textMuted;
        ctx.font = "600 9.5px monospace";
        ctx.textAlign = "left";
        ctx.fillText(`VOL:${fmtCompact(candles[refIdx]?.volume || 0)}`, 6, subTop + 11);
        ctx.fillText(fmtCompact(maxV), plotW + 5, subTop + 11);
      } else if (subIndicator === "MACD") {
        let maxAbs = 1e-6;
        for (let i = firstVis; i <= lastVis; i += 1) {
          maxAbs = Math.max(
            maxAbs,
            Math.abs(indicators.macd.macdLine[i] || 0),
            Math.abs(indicators.macd.signalLine[i] || 0),
            Math.abs(indicators.macd.hist[i] || 0)
          );
        }
        const midY = subTop + subH / 2;
        for (let i = firstVis; i <= lastVis; i += 1) {
          const v = indicators.macd.hist[i] || 0;
          const bh = (Math.abs(v) / maxAbs) * (subH * 0.4);
          ctx.fillStyle = v >= 0 ? "rgba(18,183,106,0.68)" : "rgba(246,70,93,0.68)";
          ctx.fillRect(idxToX(i) - barW / 2, v >= 0 ? midY - bh : midY, barW, bh);
        }
        const drawML = (arr, col) => {
          ctx.beginPath();
          for (let i = firstVis; i <= lastVis; i += 1) {
            const x = idxToX(i);
            const y = midY - ((arr[i] || 0) / maxAbs) * (subH * 0.4);
            if (i === firstVis) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        };
        drawML(indicators.macd.macdLine, "#F5B942");
        drawML(indicators.macd.signalLine, "#38BDF8");
        ctx.restore();
        ctx.fillStyle = "#F5B942";
        ctx.font = "600 9.5px monospace";
        ctx.textAlign = "left";
        ctx.fillText(
          `MACD DIF:${(indicators.macd.macdLine[refIdx] || 0).toFixed(2)} DEA:${(indicators.macd.signalLine[refIdx] || 0).toFixed(2)}`,
          6,
          subTop + 11
        );
      } else {
        const series =
          subIndicator === "KDJ"
            ? [
                [indicators.kdj.kArr, "#F5B942"],
                [indicators.kdj.dArr, "#38BDF8"],
                [indicators.kdj.jArr, "#C084FC"],
              ]
            : subIndicator === "RSI"
            ? [[indicators.rsi, "#F5B942"]]
            : [[indicators.wr, "#F5B942"]];
        const minRange = subIndicator === "WR" ? -100 : 0;
        const maxRange = subIndicator === "WR" ? 0 : 100;
        series.forEach(([arr, col]) => {
          ctx.beginPath();
          for (let i = firstVis; i <= lastVis; i += 1) {
            const clamped = Math.max(minRange, Math.min(maxRange, arr[i] ?? 0));
            const x = idxToX(i);
            const y = subBot - ((clamped - minRange) / (maxRange - minRange)) * (subH - 16);
            if (i === firstVis) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.15;
          ctx.stroke();
        });
        ctx.restore();
        ctx.fillStyle = "#F5B942";
        ctx.font = "600 9.5px monospace";
        ctx.textAlign = "left";
        const lbl =
          subIndicator === "KDJ"
            ? `K:${(indicators.kdj.kArr[refIdx] ?? 50).toFixed(1)} D:${(indicators.kdj.dArr[refIdx] ?? 50).toFixed(1)} J:${(indicators.kdj.jArr[refIdx] ?? 50).toFixed(1)}`
            : subIndicator === "RSI"
            ? `RSI(14): ${(indicators.rsi[refIdx] ?? 50).toFixed(2)}`
            : `WR(14): ${(indicators.wr[refIdx] ?? -50).toFixed(2)}`;
        ctx.fillText(lbl, 6, subTop + 11);
      }
    }

    // 11. EXACT MEXC LONG-PRESS CROSSHAIR + WHITE Y/X PILLS + OHLC FLOATING CARD (Frame 00:05)
    const ch = viewRef.current.crosshair;
    if (ch && candles[ch.index]) {
      const c = candles[ch.index];
      const cx = idxToX(ch.index);
      const cy = Math.max(TOP_PAD, Math.min(mainBottom, ch.y));
      const chPrice = yToPrice(cy);
      const pctFromLive = liveP > 0 ? ((chPrice - liveP) / liveP) * 100 : 0;

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.48)" : "rgba(15,23,42,0.48)";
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
      ctx.fillStyle = isDark ? "#080A0E" : "#FFFFFF";
      ctx.font = "700 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(fmtPrice(chPrice), plotW + PRICE_AXIS_W / 2, yBoxTop + 11);
      ctx.font = "600 9px monospace";
      ctx.fillText(fmtSignedPct(pctFromLive), plotW + PRICE_AXIS_W / 2, yBoxTop + 22);

      // White Highlighted X-Axis Timestamp Pill
      const timeStr = fmtAxisDate(c.time, timeframe);
      const tBoxW = 84;
      const tBoxX = Math.max(2, Math.min(plotW - tBoxW - 2, cx - tBoxW / 2));
      ctx.fillStyle = isDark ? "#FFFFFF" : "#0F172A";
      drawRoundRect(ctx, tBoxX, H - TIME_AXIS_H + 2, tBoxW, 18, 4);
      ctx.fill();
      ctx.fillStyle = isDark ? "#080A0E" : "#FFFFFF";
      ctx.font = "700 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(timeStr, tBoxX + tBoxW / 2, H - 8);

      // Floating Dark Translucent OHLC Card (Exact Frame 00:05)
      const cardW = 152;
      const cardH = 160;
      const cardX = cx > plotW * 0.48 ? 8 : Math.max(8, plotW - cardW - 8);
      const cardY = TOP_PAD + 8;

      ctx.fillStyle = isDark ? "rgba(17, 21, 29, 0.94)" : "rgba(255, 255, 255, 0.96)";
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.16)";
      ctx.lineWidth = 1;
      drawRoundRect(ctx, cardX, cardY, cardW, cardH, 8);
      ctx.fill();
      ctx.stroke();

      const chgDiff = c.close - c.open;
      const chgPctVal = c.open > 0 ? (chgDiff / c.open) * 100 : 0;
      const ampPct = c.low > 0 ? ((c.high - c.low) / c.low) * 100 : 0;
      const qVol = c.quoteVolume || c.volume * c.close;
      const rows = [
        [isEn ? "Time" : "الوقت", fmtTooltipTime(c.time), textStrong],
        [isEn ? "Open" : "الفتح", fmtPrice(c.open), textStrong],
        [isEn ? "High" : "عالي", fmtPrice(c.high), textStrong],
        [isEn ? "Low" : "المنخفض", fmtPrice(c.low), textStrong],
        [isEn ? "Close" : "اغلاق", fmtPrice(c.close), textStrong],
        [
          isEn ? "Change" : "التغيير",
          `${chgDiff >= 0 ? "+" : "-"}${fmtPrice(Math.abs(chgDiff))}`,
          chgDiff >= 0 ? greenCol : redCol,
        ],
        [isEn ? "Chg%" : "تغيير", fmtSignedPct(chgPctVal), chgDiff >= 0 ? greenCol : redCol],
        [isEn ? "Amp" : "السعة", `${ampPct.toFixed(2)}%`, textStrong],
        [isEn ? "Vol" : "الحجم", fmtCompact(c.volume), textStrong],
        [isEn ? "Amt" : "الحجم", fmtCompact(qVol), textStrong],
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
    loadingChart,
    canvasDims,
    indicators,
    chartType,
    timeframe,
    activeOverlays,
    subIndicator,
    currentPrice,
    countdownText,
    isDark,
    isEn,
    symbol,
    topTab,
  ]);

  drawFrameRef.current = drawChart;

  useEffect(() => {
    drawChart();
  }, [drawChart]);

  // Keep latest candles length & width readable inside native touch handlers
  const latestTouchMetaRef = useRef({ candlesLen: 0, width: 390 });
  latestTouchMetaRef.current = { candlesLen: candles.length, width: canvasDims.width };

  // ============================================================================
  // NATIVE 60FPS MULTI-TOUCH GESTURE ENGINE (2-FINGER PINCH + FREE PAN + INERTIA)
  // ============================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || topTab !== "markets") return undefined;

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

    const redrawImmediate = () => {
      drawFrameRef.current();
      syncUiFlags();
    };

    const updateCrosshair = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { candlesLen, width } = latestTouchMetaRef.current;
      if (!candlesLen) return;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const step = viewRef.current.candleStep;
      const rightEdgeIdx = candlesLen - 1 + viewRef.current.rightOffset;
      const idx = Math.max(0, Math.min(candlesLen - 1, Math.round(rightEdgeIdx - (plotW - x) / step)));
      viewRef.current.crosshair = { index: idx, x: Math.max(0, Math.min(plotW, x)), y };
      redrawImmediate();
    };

    const onTouchStart = (e) => {
      stopInertia();
      clearLongPress();
      const rect = canvas.getBoundingClientRect();
      const g = gestureRef.current;
      const { candlesLen, width } = latestTouchMetaRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);

      if (e.touches.length === 2) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dx = t1.clientX - t0.clientX;
        const dy = t1.clientY - t0.clientY;
        const dist = Math.hypot(dx, dy);
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const rightEdgeIdx = candlesLen - 1 + viewRef.current.rightOffset;

        g.mode = "pinch";
        g.pinchStartDist = Math.max(10, dist);
        g.pinchStartDistY = Math.max(12, Math.abs(dy));
        g.pinchStartStep = viewRef.current.candleStep;
        g.pinchStartYScale = viewRef.current.yScaleZoom;
        g.pinchAnchorIdx = rightEdgeIdx - (plotW - midX) / viewRef.current.candleStep;
        viewRef.current.crosshair = null;
        return;
      }

      if (e.touches.length === 1) {
        e.preventDefault();
        const t0 = e.touches[0];
        const localX = t0.clientX - rect.left;

        // Double tap resets view & snaps back to live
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
          g.longPressTimer = window.setTimeout(() => {
            if (!g.moved) {
              g.mode = "crosshair";
              updateCrosshair(t0.clientX, t0.clientY);
              if (navigator.vibrate) {
                try {
                  navigator.vibrate(14);
                } catch {
                  /* ignore */
                }
              }
            }
          }, 240);
        }
      }
    };

    const onTouchMove = (e) => {
      const g = gestureRef.current;
      const rect = canvas.getBoundingClientRect();
      const { candlesLen, width } = latestTouchMetaRef.current;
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
          const rightEdgeIdx = candlesLen - 1 + viewRef.current.rightOffset;
          g.mode = "pinch";
          g.pinchStartDist = Math.max(10, dist);
          g.pinchStartDistY = Math.max(12, Math.abs(dy));
          g.pinchStartStep = viewRef.current.candleStep;
          g.pinchStartYScale = viewRef.current.yScaleZoom;
          g.pinchAnchorIdx = rightEdgeIdx - (plotW - midX) / viewRef.current.candleStep;
        }

        const ratio = dist / Math.max(10, g.pinchStartDist);
        const nextStep = Math.max(2.1, Math.min(48, g.pinchStartStep * ratio));
        viewRef.current.candleStep = nextStep;

        const nextRightEdge = g.pinchAnchorIdx + (plotW - midX) / nextStep;
        viewRef.current.rightOffset = clampRightOffset(nextRightEdge - (candlesLen - 1), candlesLen, plotW, nextStep);

        // Vertical two-finger pinch also zooms Y-axis smoothly
        if (Math.abs(dy) > Math.abs(dx) * 1.4 && g.pinchStartDistY > 22) {
          viewRef.current.yScaleZoom = Math.max(
            0.35,
            Math.min(3.8, g.pinchStartYScale * (Math.abs(dy) / g.pinchStartDistY))
          );
        }
        redrawImmediate();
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
          updateCrosshair(t0.clientX, t0.clientY);
          return;
        }

        if (g.mode === "yscale") {
          const factor = Math.exp(-dy * 0.006);
          viewRef.current.yScaleZoom = Math.max(0.35, Math.min(4.0, g.startYScale * factor));
          redrawImmediate();
          return;
        }

        if (g.mode === "pan") {
          const now = performance.now();
          const dt = Math.max(8, now - g.lastTime);
          g.velocityX = (t0.clientX - g.lastX) / dt;
          g.lastX = t0.clientX;
          g.lastTime = now;

          viewRef.current.rightOffset = clampRightOffset(
            g.startRightOffset - dx / viewRef.current.candleStep,
            candlesLen,
            plotW,
            viewRef.current.candleStep
          );

          // Free vertical movement when Y-zoomed or dragged vertically
          if (Math.abs(viewRef.current.yScaleZoom - 1) > 0.04 || Math.abs(dy) > 22) {
            viewRef.current.yPanOffsetPx = Math.max(-220, Math.min(220, g.startYPan + dy));
          }
          viewRef.current.crosshair = null;
          redrawImmediate();
        }
      }
    };

    const onTouchEnd = (e) => {
      clearLongPress();
      const g = gestureRef.current;
      const { candlesLen, width } = latestTouchMetaRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);

      if (e.touches.length === 1 && g.mode === "pinch") {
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
        if (!g.moved && viewRef.current.crosshair && g.mode !== "crosshair") {
          viewRef.current.crosshair = null;
          redrawImmediate();
        } else if (g.mode === "pan" && Math.abs(g.velocityX) > 0.16) {
          let vel = g.velocityX * 16;
          const glide = () => {
            vel *= 0.92;
            if (Math.abs(vel) < 0.3) {
              g.inertiaRaf = null;
              return;
            }
            const cur = latestTouchMetaRef.current;
            const pW = Math.max(80, cur.width - PRICE_AXIS_W);
            viewRef.current.rightOffset = clampRightOffset(
              viewRef.current.rightOffset - vel / viewRef.current.candleStep,
              cur.candlesLen,
              pW,
              viewRef.current.candleStep
            );
            redrawImmediate();
            g.inertiaRaf = window.requestAnimationFrame(glide);
          };
          g.inertiaRaf = window.requestAnimationFrame(glide);
        }
        g.mode = "none";
      }
    };

    // Desktop Mouse Pan + Wheel Zoom
    const onMouseDown = (e) => {
      stopInertia();
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const { width } = latestTouchMetaRef.current;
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
      const { candlesLen, width } = latestTouchMetaRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) g.moved = true;

      if (g.mode === "yscale") {
        viewRef.current.yScaleZoom = Math.max(0.35, Math.min(4.0, g.startYScale * Math.exp(-dy * 0.006)));
        redrawImmediate();
      } else if (g.mode === "pan") {
        viewRef.current.rightOffset = clampRightOffset(
          g.startRightOffset - dx / viewRef.current.candleStep,
          candlesLen,
          plotW,
          viewRef.current.candleStep
        );
        if (Math.abs(viewRef.current.yScaleZoom - 1) > 0.04 || Math.abs(dy) > 16) {
          viewRef.current.yPanOffsetPx = Math.max(-220, Math.min(220, g.startYPan + dy));
        }
        viewRef.current.crosshair = null;
        redrawImmediate();
      }
    };

    const onMouseUp = () => {
      gestureRef.current.mode = "none";
    };

    const onWheel = (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const { candlesLen, width } = latestTouchMetaRef.current;
      const plotW = Math.max(80, width - PRICE_AXIS_W);
      const oldStep = viewRef.current.candleStep;
      const rightEdgeIdx = candlesLen - 1 + viewRef.current.rightOffset;
      const anchorIdx = rightEdgeIdx - (plotW - mouseX) / oldStep;

      const nextStep = Math.max(2.1, Math.min(48, oldStep * (e.deltaY < 0 ? 1.15 : 0.87)));
      viewRef.current.candleStep = nextStep;
      const nextRightEdge = anchorIdx + (plotW - mouseX) / nextStep;
      viewRef.current.rightOffset = clampRightOffset(nextRightEdge - (candlesLen - 1), candlesLen, plotW, nextStep);
      redrawImmediate();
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
  }, [clampRightOffset, snapBackToLive, syncUiFlags, topTab]);

  // Quick Zoom buttons inside optional tools bar
  const handleZoomIn = () => {
    viewRef.current.candleStep = Math.min(48, viewRef.current.candleStep * 1.25);
    drawFrameRef.current();
  };
  const handleZoomOut = () => {
    viewRef.current.candleStep = Math.max(2.1, viewRef.current.candleStep * 0.8);
    drawFrameRef.current();
  };

  const toggleOverlay = (name) => {
    setActiveOverlays((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const toggleSubIndicator = (name) => {
    setSubIndicator((prev) => (prev === name ? null : name));
  };

  const togglePinTimeframe = (tfId) => {
    setPinnedTfs((prev) => {
      if (prev.includes(tfId)) {
        if (prev.length <= 3) return prev;
        return prev.filter((x) => x !== tfId);
      }
      if (prev.length >= 7) return [...prev.slice(0, 6), tfId];
      return [...prev, tfId];
    });
  };

  const activeTfMeta = ALL_TF_MAP[timeframe] || ALL_TF_MAP["1h"];
  const isMoreTfActive = chartType === "candles" && !pinnedTfs.includes(timeframe);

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

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className={`${
        fullscreen ? "fixed inset-0 z-[1020] overflow-y-auto" : "min-h-[100dvh] pb-32"
      } w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] select-none`}
    >
      {/* ==================================================================== */}
      {/* 1. EXACT MEXC STICKY TOP HEADER & 4 PRIMARY TABS (Frame 00:00)       */}
      {/* ==================================================================== */}
      <div
        style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
        className="sticky top-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md border-b border-[var(--ax-border)]/60"
      >
        <div className="max-w-[560px] mx-auto px-3.5">
          {/* Header Row: > BTC/USDT ▾   |   Bell  Star  History */}
          <div className="flex items-center justify-between gap-2 py-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => (fullscreen ? setFullscreen(false) : navigate(-1))}
                aria-label="Back"
                className="p-1 -ms-1 text-[var(--ax-text)] hover:opacity-80 transition shrink-0"
              >
                {isEn ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
              </button>

              <button
                type="button"
                onClick={() => setShowSymbolModal(true)}
                data-testid="market-chart-pair-btn"
                className="flex flex-col items-start min-w-0 text-start"
              >
                <div className="flex items-center gap-1">
                  <span dir="ltr" className="text-[18px] font-extrabold mono text-[var(--ax-text)] leading-tight">
                    {symbol}/USDT
                  </span>
                  <ChevronDown size={14} className="text-[var(--ax-text2)]" />
                </div>
                {showCompactHeaderPrice && (
                  <div dir="ltr" className="flex items-center gap-1.5 text-[11px] font-bold mono leading-tight mt-0.5">
                    <span className={isUp ? "text-[#12B76A]" : "text-[#F6465D]"}>
                      {fmtPrice(currentPrice)}
                    </span>
                    <span className={isUp ? "text-[#12B76A]" : "text-[#F6465D]"}>
                      {fmtSignedPct(changePct)}
                    </span>
                  </div>
                )}
              </button>
            </div>

            <div className="flex items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                aria-label="Recent Pairs"
                className="text-[var(--ax-text)] hover:opacity-80 transition"
              >
                <History size={19} />
              </button>
              <button
                type="button"
                onClick={toggleFavorite}
                aria-label="Favorite"
                className="text-[var(--ax-text)] hover:opacity-80 transition"
              >
                <Star
                  size={19}
                  className={isFavorite ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]" : "text-[var(--ax-text)]"}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlertInput(currentPrice > 0 ? String(currentPrice) : "");
                  setShowAlertModal(true);
                }}
                aria-label="Price Alert"
                className="relative text-[var(--ax-text)] hover:opacity-80 transition"
              >
                <Bell size={19} />
                {priceAlerts.some((a) => a.symbol === symbol) && (
                  <span className="absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full bg-[var(--ax-amber)]" />
                )}
              </button>
            </div>
          </div>

          {/* 4 Exact MEXC Primary Tabs: الأسواق | معلومات | بيانات التداول | ميدان */}
          {!fullscreen && (
            <div className="flex items-center gap-6 pt-1 text-[13.5px] font-bold overflow-x-auto no-scrollbar">
              {[
                { id: "markets", ar: "الأسواق", en: "Markets" },
                { id: "info", ar: "معلومات", en: "Info" },
                { id: "data", ar: "بيانات التداول", en: "Trading Data" },
                { id: "square", ar: "ميدان", en: "Square" },
              ].map((t) => {
                const active = topTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTopTab(t.id)}
                    data-testid={`mc-tab-${t.id}`}
                    className={`pb-2.5 relative whitespace-nowrap transition ${
                      active ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {isEn ? t.en : t.ar}
                    {active && (
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-[var(--ax-text)]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: الأسواق (EXACT MEXC PRICE + AI + TIMEFRAMES + 60FPS CANVAS)   */}
      {/* ==================================================================== */}
      {topTab === "markets" && (
        <div className="max-w-[560px] mx-auto">
          {/* 2. Hero Price & 24h Stats Block (Exact Frame 00:00) */}
          {!fullscreen && (
            <div className="px-3.5 pt-3 pb-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div
                  dir="ltr"
                  className={`text-[30px] font-extrabold mono leading-none tracking-tight text-right ${
                    isUp ? "text-[#12B76A]" : "text-[#F6465D]"
                  }`}
                >
                  {fmtPrice(currentPrice)}
                </div>
                <div className="flex items-center gap-1.5 text-[11.5px] mono mt-1.5 flex-wrap">
                  <span dir="ltr" className={`font-bold ${isUp ? "text-[#12B76A]" : "text-[#F6465D]"}`}>
                    {fmtSignedPct(changePct)}
                  </span>
                  <span dir="ltr" className="text-[var(--ax-text2)] font-medium">
                    ≈{isSar ? fmtVal(currentPrice) : `${fmtPrice(convertVal(currentPrice))} USD`}
                  </span>
                </div>
              </div>

              <div className="space-y-0.5 text-[10.5px] min-w-[164px] shrink-0">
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
          )}

          {/* 3. AI Smart Prompt Strip (Exact Frame 00:00) */}
          {!fullscreen && (
            <div className="px-3.5 border-y border-[var(--ax-border)]/45">
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                className="w-full py-2 flex items-center justify-between gap-2 text-xs hover:opacity-85 transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-0.5 text-[var(--ax-text)] font-black text-[11px] shrink-0">
                    <Sparkles size={13} className="text-[var(--ax-text)]" />
                    <span>AI</span>
                  </span>
                  <span className="font-semibold text-[var(--ax-text)] truncate">
                    {isEn
                      ? isUp
                        ? `Why is ${symbol} price rising?`
                        : `Why is ${symbol} price dropping?`
                      : isUp
                      ? `لماذا يرتفع سعر ${symbol}؟`
                      : `لماذا ينخفض سعر ${symbol}؟`}
                  </span>
                </div>
                {isEn ? (
                  <ChevronRight size={14} className="text-[var(--ax-text3)] shrink-0" />
                ) : (
                  <ChevronLeft size={14} className="text-[var(--ax-text3)] shrink-0" />
                )}
              </button>
            </div>
          )}

          {/* 4. EXACT MEXC TIMEFRAMES TOOLBAR (الخط | 15m | 1h | 4h | 1D | أسبوع | المزيد ▾) */}
          <div className="px-3.5 py-2 flex items-center justify-between gap-1.5 text-xs border-b border-[var(--ax-border)]/45">
            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar">
              {pinnedTfs.map((tfId) => {
                const tf = ALL_TF_MAP[tfId];
                if (!tf) return null;
                const active = tf.isLine
                  ? chartType === "line"
                  : chartType === "candles" && timeframe === tf.id;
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
                    className={`shrink-0 py-0.5 whitespace-nowrap transition mono ${
                      active
                        ? "text-[var(--ax-text)] font-extrabold"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)] font-semibold"
                    }`}
                  >
                    {isEn ? tf.labelEn : tf.labelAr}
                  </button>
                );
              })}

              {/* المزيد ▾ Button -> Opens FULL All-Timeframes MEXC Sheet */}
              <button
                type="button"
                onClick={() => {
                  setCustomizeTfsMode(false);
                  setShowMoreTfModal(true);
                }}
                data-testid="mc-more-tf-btn"
                className={`shrink-0 py-0.5 whitespace-nowrap inline-flex items-center gap-0.5 transition ${
                  isMoreTfActive
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)] font-semibold"
                }`}
              >
                <span className={isMoreTfActive ? "mono" : ""}>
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

            <div className="flex items-center gap-2.5 shrink-0 text-[var(--ax-text2)]">
              <button
                type="button"
                onClick={() => setShowChartTools((v) => !v)}
                aria-label="Chart Tools"
                className={`p-0.5 transition ${showChartTools ? "text-[var(--ax-text)]" : "text-[var(--ax-text2)]"}`}
              >
                <CandlestickChart size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomizeTfsMode(false);
                  setShowMoreTfModal(true);
                }}
                aria-label="Interval Settings"
                className="p-0.5 hover:text-[var(--ax-text)]"
              >
                <SlidersHorizontal size={15} />
              </button>
            </div>
          </div>

          {/* Optional Quick Zoom/Sync Toolbar */}
          {showChartTools && (
            <div className="mx-3.5 mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)] inline-flex items-center gap-1"
                >
                  <ZoomIn size={12} />
                  <span>{isEn ? "Zoom+" : "تكبير"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)] inline-flex items-center gap-1"
                >
                  <ZoomOut size={12} />
                  <span>{isEn ? "Zoom-" : "تصغير"}</span>
                </button>
                <button
                  type="button"
                  onClick={resetViewport}
                  className="px-2 py-1 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)] inline-flex items-center gap-1"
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

          {/* 5. EDGE-TO-EDGE 60FPS INTERACTIVE MEXC CANVAS (FREE 2D PAN + 2-FINGER PINCH ZOOM) */}
          <div ref={chartWrapperRef} className="relative w-full overflow-hidden">
            <canvas
              ref={canvasRef}
              data-testid="market-chart-canvas"
              style={{
                width: `${canvasDims.width}px`,
                height: `${canvasDims.height}px`,
                touchAction: "none",
                display: "block",
              }}
            />

            {/* Floating Live Snap-Back Pill ("49,039.75 >") — Exact Video Frames 00:11..00:19 */}
            {isScrolledAway && currentPrice > 0 && (
              <button
                type="button"
                onClick={snapBackToLive}
                data-testid="mc-snap-live-btn"
                style={{ top: `${Math.max(36, Math.min(canvasDims.height - 54, snapPillY))}px` }}
                className="absolute right-[72px] -translate-y-1/2 z-20 px-2.5 py-1 rounded-full bg-[#0E1B16]/95 border border-[#12B76A] text-[#12B76A] text-[10.5px] font-extrabold mono inline-flex items-center gap-1 shadow-lg hover:scale-105 transition"
              >
                <span dir="ltr">{fmtPrice(currentPrice)}</span>
                <ChevronRight size={12} />
              </button>
            )}

            {/* Auto Y-Scale Reset Chip when manually zoomed/panned vertically */}
            {isManualYScale && (
              <button
                type="button"
                onClick={snapBackToLive}
                className="absolute bottom-8 left-[74px] z-20 px-2 py-1 rounded-full bg-[#151A24]/95 border border-white/15 text-[10px] font-bold text-[var(--ax-amber)] inline-flex items-center gap-1 shadow"
              >
                <RotateCcw size={10} />
                <span>{isEn ? "Auto" : "تلقائي"}</span>
              </button>
            )}

            {/* Exact MEXC Bottom-Left Inside-Chart Circular Icons: Fullscreen + AI */}
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              aria-label="Toggle Fullscreen"
              className="absolute bottom-7 left-2.5 z-20 w-7 h-7 rounded-full bg-[#181C24]/90 border border-white/10 flex items-center justify-center text-[#CBD5E1] hover:text-white transition"
            >
              {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>

            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              aria-label="AI Insight"
              className="absolute bottom-7 left-11 z-20 w-7 h-7 rounded-full bg-[#181C24]/90 border border-white/10 flex items-center justify-center text-[#CBD5E1] hover:text-white transition text-[10px] font-black"
            >
              AI
            </button>
          </div>

          {/* 6. EXACT MEXC INDICATOR STRIP: VOL | MA | EMA | BOLL | SAR | MAVOL | MACD | KDJ | RSI | WR */}
          <div className="px-3.5 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar border-y border-[var(--ax-border)]/50 text-[11.5px] font-bold mono">
            <button
              type="button"
              onClick={() => toggleSubIndicator("VOL")}
              className={`shrink-0 transition ${
                subIndicator === "VOL" ? "text-[var(--ax-text)] font-extrabold" : "text-[var(--ax-text3)]"
              }`}
            >
              VOL
            </button>
            {MAIN_OVERLAYS.map((ov) => (
              <button
                key={ov}
                type="button"
                onClick={() => toggleOverlay(ov)}
                className={`shrink-0 transition ${
                  activeOverlays.includes(ov)
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {ov}
              </button>
            ))}
            {SUB_INDICATORS.filter((s) => s !== "VOL").map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => toggleSubIndicator(ind)}
                className={`shrink-0 transition ${
                  subIndicator === ind
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {ind}
              </button>
            ))}
          </div>

          {/* 7. LOWER SECTION: ORDER BOOK / LIQUIDITY / TRADES (Exact Frame 00:00) */}
          {!fullscreen && (
            <div className="px-3.5 pt-3 space-y-2.5">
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
                        ? "bg-[var(--ax-s1)] text-[var(--ax-text)] font-extrabold"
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
                                  ? "bg-[var(--ax-text)] text-[var(--ax-bg)]"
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
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: معلومات (EXACT MEXC COIN INFO)                                */}
      {/* ==================================================================== */}
      {topTab === "info" && (
        <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-5">
          {loadingInfo && !effectiveCoinInfo ? (
            <div className="py-16 text-center text-xs text-[var(--ax-text3)]">
              {isEn ? `Loading ${symbol} details…` : `جاري جلب معلومات ${symbol}…`}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <CoinBadge symbol={symbol} image={effectiveCoinInfo?.image || ticker?.image} sizeClass="w-8 h-8" />
                  <div>
                    <div className="text-base font-extrabold mono text-[var(--ax-text)]">{symbol}</div>
                    {effectiveCoinInfo?.name && effectiveCoinInfo.name !== symbol && (
                      <div className="text-[11px] text-[var(--ax-text3)]">{effectiveCoinInfo.name}</div>
                    )}
                  </div>
                </div>

                <div className="text-xs text-[var(--ax-text2)] leading-relaxed">
                  <p className={descExpanded ? "" : "line-clamp-3"}>
                    {isEn ? effectiveCoinInfo?.description_en : effectiveCoinInfo?.description_ar}
                  </p>
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[var(--ax-text3)] hover:text-[var(--ax-text)] font-bold mt-1"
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
                      val: effectiveCoinInfo?.market_cap ? fmtCompact(effectiveCoinInfo.market_cap, "$") : "—",
                    },
                    {
                      label: isEn ? "Fully Diluted Market Cap" : "القيمة السوقية المخففة بالكامل",
                      val: effectiveCoinInfo?.fdv ? fmtCompact(effectiveCoinInfo.fdv, "$") : "—",
                    },
                    {
                      label: isEn ? "24h Vol / Market Cap" : "حجم التداول/القيمة السوقية (24 ساعة)",
                      val: effectiveCoinInfo?.vol_mcap_ratio != null ? `${effectiveCoinInfo.vol_mcap_ratio}%` : "—",
                    },
                    {
                      label: isEn ? "Circulating Supply" : "إجمالي كمية التداول",
                      val: fmtSupply(effectiveCoinInfo?.circulating_supply),
                    },
                    {
                      label: isEn ? "Max Supply" : "الحد الأقصى للعرض",
                      val: effectiveCoinInfo?.max_supply ? fmtSupply(effectiveCoinInfo.max_supply) : "∞",
                    },
                    {
                      label: isEn ? "Total Supply" : "إجمالي العرض",
                      val: fmtSupply(effectiveCoinInfo?.total_supply || effectiveCoinInfo?.circulating_supply),
                    },
                    {
                      label: isEn ? "Rank" : "التصنيف",
                      val: effectiveCoinInfo?.rank ? `No.${effectiveCoinInfo.rank}` : "—",
                    },
                    {
                      label: isEn ? "Issue Date" : "تاريخ الإصدار",
                      val: effectiveCoinInfo?.issue_date || "—",
                    },
                    {
                      label: isEn ? "Market Share" : "الحصة السوقية",
                      val: effectiveCoinInfo?.dominance != null ? `${effectiveCoinInfo.dominance}%` : "—",
                    },
                    {
                      label: isEn ? "Issue Price" : "سعر الإصدار",
                      val: effectiveCoinInfo?.issue_price != null ? `$${effectiveCoinInfo.issue_price}` : "—",
                    },
                    {
                      label: isEn ? "Circulation Rate" : "معدل التداول",
                      val: effectiveCoinInfo?.circulation_rate != null ? `${effectiveCoinInfo.circulation_rate}%` : "—",
                    },
                    {
                      label: isEn ? "Public Blockchain" : "البلوكتشين العام",
                      val: effectiveCoinInfo?.blockchain || symbol,
                    },
                    {
                      label: isEn ? "All-Time Low" : "أدنى سعر",
                      val: effectiveCoinInfo?.atl ? `$${fmtPrice(effectiveCoinInfo.atl)}` : "—",
                      sub: effectiveCoinInfo?.atl_date || "",
                    },
                    {
                      label: isEn ? "All-Time High" : "أعلى مستوى له على الإطلاق",
                      val: effectiveCoinInfo?.ath ? `$${fmtPrice(effectiveCoinInfo.ath)}` : "—",
                      sub: effectiveCoinInfo?.ath_date || "",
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
                  {(effectiveCoinInfo?.sectors || ["Crypto", "MEXC Spot"]).map((sec) => (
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

      {/* ==================================================================== */}
      {/* TAB 3: بيانات التداول (EXACT MEXC TRADING DATA)                      */}
      {/* ==================================================================== */}
      {topTab === "data" && (
        <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--ax-text)]">
                <span>{isEn ? "Money Flow Analysis" : "تحليل تدفق الأموال"}</span>
                <Info size={13} className="text-[var(--ax-text3)]" />
              </div>
              <button
                type="button"
                onClick={() => fetchTradeData(symbol, flowInterval)}
                className="text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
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

            <MoneyFlowDonut donut={effectiveTradeData?.donut} flowInterval={flowInterval} isEn={isEn} />

            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-4 text-[11px] text-[var(--ax-text3)] pb-1.5 border-b border-[var(--ax-border)]/50">
                <span>{isEn ? "Orders" : "الطلبات"}</span>
                <span className="text-center">{isEn ? `Buy (${symbol})` : `شراء (${symbol})`}</span>
                <span className="text-center">{isEn ? `Sell (${symbol})` : `بيع (${symbol})`}</span>
                <span className="text-end">{isEn ? "Net Inflow" : "صافي التدفق"}</span>
              </div>

              {(effectiveTradeData?.rows || []).map((row, idx) => {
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
                  Number(effectiveTradeData?.five_day_total || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                }`}
              >
                {fmtCompact(effectiveTradeData?.five_day_total || 0)}
              </span>
            </div>

            {(() => {
              const bars = effectiveTradeData?.five_day_bars?.length
                ? effectiveTradeData.five_day_bars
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
              const pts = effectiveTradeData?.flow_24h?.length
                ? effectiveTradeData.flow_24h
                : [{ time: "00:00", value: 0 }, { time: "24:00", value: 0 }];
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

      {/* ==================================================================== */}
      {/* TAB 4: ميدان (EXACT MEXC COMMUNITY SQUARE)                           */}
      {/* ==================================================================== */}
      {topTab === "square" && (
        <div className="max-w-[560px] mx-auto px-3.5 pt-4 space-y-4">
          <div className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span>{isEn ? `Share your view on ${symbol}` : `شارك توقعك حول ${symbol}`}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPostBull(true)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    postBull ? "bg-[#12B76A] text-white" : "bg-[var(--ax-s2)] text-[var(--ax-text3)]"
                  }`}
                >
                  {isEn ? "Bullish" : "صاعد"}
                </button>
                <button
                  type="button"
                  onClick={() => setPostBull(false)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    !postBull ? "bg-[#F6465D] text-white" : "bg-[var(--ax-s2)] text-[var(--ax-text3)]"
                  }`}
                >
                  {isEn ? "Bearish" : "هابط"}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={postDraft}
                onChange={(e) => setPostDraft(e.target.value)}
                placeholder={isEn ? `Write your ${symbol} analysis…` : `اكتب تحليلك لـ ${symbol}…`}
                className="flex-1 h-10 rounded-full bg-[var(--ax-bg)] border border-[var(--ax-border)] px-3.5 text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!postDraft.trim()) return;
                  const txt = postDraft.trim();
                  setSquarePosts((prev) => [
                    {
                      id: `sq_${Date.now()}`,
                      author: isEn ? "You" : "أنت",
                      tagAr: postBull ? "صاعد" : "هابط",
                      tagEn: postBull ? "Bullish" : "Bearish",
                      isBull: postBull,
                      timeAr: "الآن",
                      timeEn: "Just now",
                      bodyAr: txt,
                      bodyEn: txt,
                      likes: 1,
                    },
                    ...prev,
                  ]);
                  setPostDraft("");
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
                    <span className="font-extrabold text-[var(--ax-text)]">{p.author}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                        p.isBull ? "bg-[#12B76A]/15 text-[#12B76A]" : "bg-[#F6465D]/15 text-[#F6465D]"
                      }`}
                    >
                      {isEn ? p.tagEn : p.tagAr}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-[var(--ax-text3)]">{isEn ? p.timeEn : p.timeAr}</span>
                </div>
                <p className="text-[var(--ax-text2)] leading-relaxed">{isEn ? p.bodyEn : p.bodyAr}</p>
                <button
                  type="button"
                  onClick={() =>
                    setSquarePosts((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, likes: x.likes + 1 } : x))
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                >
                  <ThumbsUp size={12} />
                  <span className="mono">{p.likes}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FIXED BOTTOM BAR (EXACT MEXC FRAME 00:00)                            */}
      {/* ==================================================================== */}
      {!fullscreen && (
        <div
          style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}
          className="fixed bottom-0 inset-x-0 z-30 bg-[var(--ax-bg)]/96 backdrop-blur-md border-t border-[var(--ax-border)]/70"
        >
          <div className="max-w-[560px] mx-auto px-3.5 pt-2 space-y-2">
            <button
              type="button"
              onClick={() => setShowSymbolModal(true)}
              className="w-full flex items-center justify-between gap-2 text-[11px] text-[var(--ax-text2)] hover:text-[var(--ax-text)] transition px-0.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-center -space-x-1.5 rtl:space-x-reverse shrink-0">
                  {["BTC", "ETH", "SOL"].map((s) => (
                    <CoinBadge key={s} symbol={s} sizeClass="w-4 h-4 ring-1 ring-[var(--ax-bg)]" />
                  ))}
                </div>
                <span className="truncate font-semibold">
                  {isEn
                    ? "5.013K users looking for other great gains"
                    : "5.013K مستخدم يبحثون عن أرباح رائعة أخرى"}
                </span>
              </div>
              {isEn ? <ChevronRight size={14} className="shrink-0" /> : <ChevronLeft size={14} className="shrink-0" />}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(`/futures?symbol=${symbol}`)}
                className="flex flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              >
                <FileText size={17} />
                <span>{isEn ? "Futures" : "العقود"}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate(`/spot?symbol=${symbol}`)}
                className="flex flex-col items-center justify-center gap-0.5 px-2 text-[10px] font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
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
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: EXACT MEXC "المزيد" ALL-TIMEFRAMES SHEET (الفترات الكاملة)  */}
      {/* ==================================================================== */}
      {showMoreTfModal && (
        <ModalPortal>
          <div
            onClick={() => setShowMoreTfModal(false)}
            className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isEn ? "ltr" : "rtl"}
              data-testid="mc-all-timeframes-sheet"
              className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl px-4 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] space-y-4 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[var(--ax-text)]">
                  {customizeTfsMode
                    ? isEn
                      ? "Customize Quick Intervals"
                      : "تخصيص الفريمات السريعة"
                    : isEn
                    ? "All Intervals"
                    : "جميع الفترات الزمنية"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMoreTfModal(false)}
                  className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                >
                  <X size={18} />
                </button>
              </div>

              {customizeTfsMode && (
                <p className="text-[11px] text-[var(--ax-text3)]">
                  {isEn
                    ? "Tap any timeframe to pin or unpin it on the top bar (up to 7)."
                    : "اضغط على أي فريم لتثبيته أو إزالته من الشريط العلوي (حتى 7 فريمات)."}
                </p>
              )}

              {/* COMPLETE 18-TIMEFRAME GRID (1m .. شهر) */}
              <div className="grid grid-cols-4 gap-2.5">
                {SHEET_TIMEFRAMES.map((tf) => {
                  const isActive = timeframe === tf.id && chartType === "candles";
                  const isPinned = pinnedTfs.includes(tf.id);
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => {
                        if (customizeTfsMode) {
                          togglePinTimeframe(tf.id);
                        } else {
                          setChartType("candles");
                          setTimeframe(tf.id);
                          setShowMoreTfModal(false);
                        }
                      }}
                      className={`relative h-10 rounded-xl text-xs font-extrabold mono flex items-center justify-center gap-1 transition ${
                        customizeTfsMode
                          ? isPinned
                            ? "bg-[var(--ax-text)] text-[var(--ax-bg)]"
                            : "bg-[var(--ax-s2)] text-[var(--ax-text2)] border border-[var(--ax-border)]"
                          : isActive
                          ? "bg-[var(--ax-text)] text-[var(--ax-bg)]"
                          : "bg-[var(--ax-s2)] text-[var(--ax-text)] border border-[var(--ax-border)] hover:border-[var(--ax-text)]/40"
                      }`}
                    >
                      <span>{isEn ? tf.labelEn : tf.labelAr}</span>
                      {customizeTfsMode && isPinned && <Check size={12} strokeWidth={3} />}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setCustomizeTfsMode((v) => !v)}
                className="w-full pt-3 border-t border-[var(--ax-border)]/70 flex items-center justify-between text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              >
                <span>
                  {customizeTfsMode
                    ? isEn
                      ? "Done Customizing"
                      : "حفظ التخصيص والعودة"
                    : isEn
                    ? "Customize Intervals"
                    : "تخصيص الفترات"}
                </span>
                {isEn ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: ALL MEXC COINS SEARCHABLE PAIR PICKER                       */}
      {/* ==================================================================== */}
      {showSymbolModal && (
        <ModalPortal>
          <div
            onClick={() => setShowSymbolModal(false)}
            className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isEn ? "ltr" : "rtl"}
              className="w-full max-w-[560px] h-[78dvh] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 flex flex-col gap-3 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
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
                  autoFocus
                  value={pairSearch}
                  onChange={(e) => setPairSearch(e.target.value)}
                  placeholder={isEn ? "Search any coin (BTC, XAUT, ZEC, KAS…)" : "ابحث عن أي عملة (مثل BTC, XAUT, ZEC, KAS…)"}
                  className={`w-full h-10 bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-[var(--ax-text)]/50 rounded-full ${
                    isEn ? "pl-9 pr-3" : "pr-9 pl-3"
                  } text-xs outline-none`}
                />
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]/45">
                {(mexcSymbolsList.length > 0
                  ? mexcSymbolsList
                  : (markets || [])
                      .filter((m) => {
                        const q = pairSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          String(m.symbol || "").toLowerCase().includes(q) ||
                          String(m.name || "").toLowerCase().includes(q)
                        );
                      })
                      .map((m) => ({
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
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: AI SMART MONEY ANALYSIS DRAWER                              */}
      {/* ==================================================================== */}
      {showAiModal && (
        <ModalPortal>
          <div
            onClick={() => setShowAiModal(false)}
            className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isEn ? "ltr" : "rtl"}
              className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--ax-text)]">
                  <Sparkles size={15} className="text-[var(--ax-amber)]" />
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
                      Number(effectiveTradeData?.five_day_total || 0) >= 0 ? "text-[#12B76A]" : "text-[#F6465D]"
                    }`}
                  >
                    {fmtCompact(effectiveTradeData?.five_day_total || 0)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowAiModal(false);
                  setTopTab("data");
                }}
                className="w-full h-11 rounded-full bg-[var(--ax-text)] text-[var(--ax-bg)] text-xs font-extrabold"
              >
                {isEn ? "View Full Money Flow Data" : "عرض بيانات تدفق الأموال الكاملة"}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: PRICE ALERT MODAL                                           */}
      {/* ==================================================================== */}
      {showAlertModal && (
        <ModalPortal>
          <div
            onClick={() => setShowAlertModal(false)}
            className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isEn ? "ltr" : "rtl"}
              className="w-full max-w-[440px] bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-4 space-y-3 text-[var(--ax-text)]"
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
                  className="flex-1 h-10 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl px-3 text-xs mono outline-none focus:border-[var(--ax-text)]/50"
                />
                <button
                  type="button"
                  onClick={addPriceAlert}
                  className="h-10 px-4 rounded-xl bg-[var(--ax-text)] text-[var(--ax-bg)] text-xs font-extrabold"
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
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 5: RECENTLY VIEWED PAIRS                                       */}
      {/* ==================================================================== */}
      {showHistoryModal && (
        <ModalPortal>
          <div
            onClick={() => setShowHistoryModal(false)}
            className="fixed inset-0 z-[1050] bg-black/75 backdrop-blur-sm flex items-end justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isEn ? "ltr" : "rtl"}
              className="w-full max-w-[560px] bg-[var(--ax-s1)] border-t border-[var(--ax-border)] rounded-t-3xl p-4 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 text-[var(--ax-text)]"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--ax-border)] mx-auto" />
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
                        ? "bg-[var(--ax-text)] text-[var(--ax-bg)] border-transparent"
                        : "bg-[var(--ax-s2)] text-[var(--ax-text)] border-[var(--ax-border)]"
                    }`}
                  >
                    {s}/USDT
                  </button>
                ))}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
