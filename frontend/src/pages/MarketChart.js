import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import {
  ChevronDown,
  ChevronRight,
  Star,
  Bell,
  History,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Info,
  BarChart3,
  Users,
  Plus,
  Layers,
} from "lucide-react";

const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];
const BINANCE_WS_BASE = "wss://stream.binance.com:9443/ws";

const TIMEFRAMES = [
  { id: "1m", labelAr: "1m", labelEn: "1m" },
  { id: "5m", labelAr: "5m", labelEn: "5m" },
  { id: "15m", labelAr: "15m", labelEn: "15m" },
  { id: "1h", labelAr: "1h", labelEn: "1h" },
  { id: "4h", labelAr: "4h", labelEn: "4h" },
  { id: "1d", labelAr: "1D", labelEn: "1D" },
  { id: "1w", labelAr: "1W", labelEn: "1W" },
  { id: "1M", labelAr: "1M", labelEn: "1M" },
];

const OVERLAY_INDICATORS = ["MA", "EMA", "BOLL", "SAR"];
const SUB_INDICATORS = [
  "VOL",
  "MACD",
  "KDJ",
  "RSI",
  "WR",
  "OBV",
  "TRIX",
  "DMI",
  "StochRSI",
  "CCI",
  "ROC",
];

const QUICK_PAIRS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK"];

function fmtNum(n, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "0.00";
  if (v >= 1000) {
    return v.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }
  if (v >= 1) return v.toFixed(Math.max(2, digits));
  if (v >= 0.01) return v.toFixed(4);
  return v.toFixed(6);
}

function fmtQty(q) {
  const n = Number(q);
  if (!Number.isFinite(n) || n <= 0) return "0.000";
  if (n >= 1000) return `${(n / 1000).toFixed(2)}K`;
  if (n >= 10) return n.toFixed(2);
  return n.toFixed(3);
}

function fmtVolCompact(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return "0.00";
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

function calcSMA(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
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
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function calcBollinger(closes, period = 20, mult = 2) {
  const mid = calcSMA(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const variance =
      slice.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / period;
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

  for (let i = 1; i < candles.length; i++) {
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

function calcRSI(closes, period = 14) {
  const out = new Array(closes.length).fill(50);
  if (closes.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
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

  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = candles.slice(start, i + 1);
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

function calcWilliamsR(candles, period = 14) {
  return candles.map((c, i) => {
    const start = Math.max(0, i - period + 1);
    const slice = candles.slice(start, i + 1);
    const highMax = Math.max(...slice.map((x) => x.high));
    const lowMin = Math.min(...slice.map((x) => x.low));
    const span = highMax - lowMin;
    if (span <= 1e-12) return -50;
    return ((highMax - c.close) / span) * -100;
  });
}

function calcOBV(candles) {
  const out = [];
  let obv = 0;
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) obv = candles[i].volume || 0;
    else if (candles[i].close > candles[i - 1].close) obv += candles[i].volume || 0;
    else if (candles[i].close < candles[i - 1].close) obv -= candles[i].volume || 0;
    out.push(obv);
  }
  return out;
}

function calcTRIX(closes, period = 12) {
  const e1 = calcEMA(closes, period);
  const e2 = calcEMA(e1, period);
  const e3 = calcEMA(e2, period);
  return e3.map((v, i) => {
    if (i === 0 || !e3[i - 1]) return 0;
    return ((v - e3[i - 1]) / Math.abs(e3[i - 1])) * 100;
  });
}

function calcDMI(candles, period = 14) {
  const plusDI = [];
  const minusDI = [];
  const adx = [];
  let trSmooth = 0;
  let plusDMSmooth = 0;
  let minusDMSmooth = 0;
  let prevAdx = 25;

  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      plusDI.push(20);
      minusDI.push(20);
      adx.push(25);
      continue;
    }
    const cur = candles[i];
    const prev = candles[i - 1];
    const upMove = cur.high - prev.high;
    const downMove = prev.low - cur.low;
    const pDM = upMove > downMove && upMove > 0 ? upMove : 0;
    const mDM = downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    );

    if (i <= period) {
      trSmooth += tr;
      plusDMSmooth += pDM;
      minusDMSmooth += mDM;
    } else {
      trSmooth = trSmooth - trSmooth / period + tr;
      plusDMSmooth = plusDMSmooth - plusDMSmooth / period + pDM;
      minusDMSmooth = minusDMSmooth - minusDMSmooth / period + mDM;
    }

    const denom = trSmooth > 1e-12 ? trSmooth : 1;
    const pVal = (plusDMSmooth / denom) * 100;
    const mVal = (minusDMSmooth / denom) * 100;
    const diSum = pVal + mVal;
    const dx = diSum > 1e-12 ? (Math.abs(pVal - mVal) / diSum) * 100 : 0;
    prevAdx = i < period ? dx : (prevAdx * (period - 1) + dx) / period;

    plusDI.push(pVal);
    minusDI.push(mVal);
    adx.push(prevAdx);
  }

  return { plusDI, minusDI, adx };
}

function calcStochRSI(closes, period = 14) {
  const rsi = calcRSI(closes, period);
  return rsi.map((val, i) => {
    const start = Math.max(0, i - period + 1);
    const slice = rsi.slice(start, i + 1);
    const minR = Math.min(...slice);
    const maxR = Math.max(...slice);
    const span = maxR - minR;
    return span > 1e-12 ? ((val - minR) / span) * 100 : 50;
  });
}

function calcCCI(candles, period = 14) {
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  const smaTp = calcSMA(tp, period);
  return tp.map((v, i) => {
    if (i < period - 1 || smaTp[i] == null) return 0;
    const slice = tp.slice(i - period + 1, i + 1);
    const mean = smaTp[i];
    const mad = slice.reduce((acc, x) => acc + Math.abs(x - mean), 0) / period;
    return mad > 1e-12 ? (v - mean) / (0.015 * mad) : 0;
  });
}

function calcROC(closes, period = 12) {
  return closes.map((c, i) => {
    if (i < period || !closes[i - period]) return 0;
    return ((c - closes[i - period]) / closes[i - period]) * 100;
  });
}

function formatAxisTime(ts, timeframe) {
  if (!ts) return "";
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  if (timeframe === "1d" || timeframe === "1w" || timeframe === "1M") {
    return `${mm}-${dd}`;
  }
  return `${dd} ${hh}:${mi}`;
}

export default function MarketChart() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { markets = [] } = useCrypto();
  const { isEn } = useAuth();

  const initialSymbol = String(searchParams.get("symbol") || "BTC").toUpperCase();
  const [symbol, setSymbol] = useState(initialSymbol);
  const [timeframe, setTimeframe] = useState("15m");
  const [chartType, setChartType] = useState("candles");
  const [activeOverlays, setActiveOverlays] = useState(["MA"]);
  const [subIndicator, setSubIndicator] = useState("MACD");
  const [activeTopTab, setActiveTopTab] = useState("markets");
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [showMoreTf, setShowMoreTf] = useState(false);
  const [showAiHint, setShowAiHint] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [fullscreenChart, setFullscreenChart] = useState(false);

  const [candles, setCandles] = useState([]);
  const [tickerStats, setTickerStats] = useState(null);
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [] });
  const [loadingChart, setLoadingChart] = useState(true);

  const [visibleCount, setVisibleCount] = useState(64);
  const [panOffset, setPanOffset] = useState(0);
  const [hoverIdx, setHoverIdx] = useState(null);

  const containerRef = useRef(null);
  const dragStateRef = useRef({ active: false, startX: 0, startPan: 0 });
  const mountedRef = useRef(true);

  useEffect(() => {
    const spSym = String(searchParams.get("symbol") || "").toUpperCase();
    if (spSym && spSym !== symbol) {
      setSymbol(spSym);
    }
  }, [searchParams, symbol]);

  const selectSymbol = useCallback(
    (nextSym) => {
      const clean = String(nextSym || "BTC").toUpperCase();
      setSymbol(clean);
      setShowSymbolPicker(false);
      setPanOffset(0);
      setHoverIdx(null);
      setSearchParams({ symbol: clean }, { replace: true });
    },
    [setSearchParams]
  );

  const fetchMarketData = useCallback(async (sym, tf) => {
    const pair = `${sym}USDT`;
    for (const base of BINANCE_REST_BASES) {
      try {
        const [klRes, tkRes, dpRes] = await Promise.all([
          fetch(`${base}/klines?symbol=${pair}&interval=${tf}&limit=240`, {
            cache: "no-store",
          }),
          fetch(`${base}/ticker/24hr?symbol=${pair}`, {
            cache: "no-store",
          }),
          fetch(`${base}/depth?symbol=${pair}&limit=20`, {
            cache: "no-store",
          }),
        ]);
        if (!klRes.ok) continue;
        const klData = await klRes.json();
        const tkData = tkRes.ok ? await tkRes.json() : null;
        const dpData = dpRes.ok ? await dpRes.json() : null;

        if (!mountedRef.current || !Array.isArray(klData)) return;

        const parsed = klData
          .map((row) => ({
            time: Number(row[0]),
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
            volume: Number(row[5] || 0),
            quoteVolume: Number(row[7] || 0),
            closeTime: Number(row[6]),
          }))
          .filter((c) => Number.isFinite(c.close) && c.close > 0);

        setCandles(parsed);
        if (tkData && typeof tkData === "object") {
          setTickerStats({
            lastPrice: Number(tkData.lastPrice || parsed[parsed.length - 1]?.close || 0),
            priceChangePercent: Number(tkData.priceChangePercent || 0),
            highPrice: Number(tkData.highPrice || 0),
            lowPrice: Number(tkData.lowPrice || 0),
            volume: Number(tkData.volume || 0),
            quoteVolume: Number(tkData.quoteVolume || 0),
          });
        }
        if (dpData && Array.isArray(dpData.bids) && Array.isArray(dpData.asks)) {
          setOrderBook({
            bids: dpData.bids.slice(0, 12).map(([p, q]) => ({
              price: Number(p),
              qty: Number(q),
              total: Number(p) * Number(q),
            })),
            asks: dpData.asks.slice(0, 12).map(([p, q]) => ({
              price: Number(p),
              qty: Number(q),
              total: Number(p) * Number(q),
            })),
          });
        }
        setLoadingChart(false);
        return;
      } catch {
        // try next Binance base
      }
    }

    if (mountedRef.current) setLoadingChart(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setLoadingChart(true);
    setPanOffset(0);
    setHoverIdx(null);
    fetchMarketData(symbol, timeframe);

    const lowerSym = symbol.toLowerCase();
    const ws = new WebSocket(
      `${BINANCE_WS_BASE}/${lowerSym}usdt@kline_${timeframe}/${lowerSym}usdt@depth20@100ms`
    );

    ws.onmessage = (evt) => {
      if (!mountedRef.current) return;
      try {
        const payload = JSON.parse(evt.data);
        const k = payload?.k;
        if (k) {
          const liveCandle = {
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
            if (!prev.length) return [liveCandle];
            const last = prev[prev.length - 1];
            if (last.time === liveCandle.time) {
              const copy = prev.slice();
              copy[copy.length - 1] = liveCandle;
              return copy;
            }
            if (liveCandle.time > last.time) {
              return [...prev.slice(-239), liveCandle];
            }
            return prev;
          });

          setTickerStats((prev) => ({
            lastPrice: Number(k.c),
            priceChangePercent: Number(k.P ?? prev?.priceChangePercent ?? 0),
            highPrice: Math.max(Number(prev?.highPrice || 0), Number(k.h || 0)),
            lowPrice:
              prev?.lowPrice && prev.lowPrice > 0
                ? Math.min(Number(prev.lowPrice), Number(k.l || prev.lowPrice))
                : Number(k.l || 0),
            volume: Number(k.v || prev?.volume || 0),
            quoteVolume: Number(k.q || prev?.quoteVolume || 0),
          }));
        }

        if (Array.isArray(payload?.bids) && Array.isArray(payload?.asks)) {
          setOrderBook({
            bids: payload.bids.slice(0, 12).map(([p, q]) => ({
              price: Number(p),
              qty: Number(q),
              total: Number(p) * Number(q),
            })),
            asks: payload.asks.slice(0, 12).map(([p, q]) => ({
              price: Number(p),
              qty: Number(q),
              total: Number(p) * Number(q),
            })),
          });
        }
      } catch {
        // ignore malformed websocket message
      }
    };

    const pollTimer = window.setInterval(() => {
      fetchMarketData(symbol, timeframe);
    }, 30000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(pollTimer);
      ws.close();
    };
  }, [symbol, timeframe, fetchMarketData]);

  const marketMeta = useMemo(() => {
    return (
      (markets || []).find(
        (m) => String(m?.symbol || "").toUpperCase() === symbol.toUpperCase()
      ) || null
    );
  }, [markets, symbol]);

  const latestCandle = candles[candles.length - 1] || null;
  const currentPrice =
    Number(tickerStats?.lastPrice) ||
    Number(latestCandle?.close) ||
    Number(marketMeta?.live_price || marketMeta?.current_price || 0);

  const changePct =
    tickerStats && Number.isFinite(Number(tickerStats.priceChangePercent))
      ? Number(tickerStats.priceChangePercent)
      : Number(marketMeta?.price_change_percentage_24h || 0);

  const isUp = changePct >= 0;

  const high24h =
    Number(tickerStats?.highPrice) ||
    (candles.length ? Math.max(...candles.slice(-96).map((c) => c.high)) : currentPrice * 1.02);

  const low24h =
    Number(tickerStats?.lowPrice) ||
    (candles.length ? Math.min(...candles.slice(-96).map((c) => c.low)) : currentPrice * 0.98);

  const vol24hCoin =
    Number(tickerStats?.volume) || Number(marketMeta?.total_volume || 0);

  const vol24hUsdt =
    Number(tickerStats?.quoteVolume) ||
    (vol24hCoin > 0 && currentPrice > 0 ? vol24hCoin * currentPrice : 0);

  const closes = useMemo(() => candles.map((c) => c.close), [candles]);
  const indicatorsFull = useMemo(() => {
    const ma7 = calcSMA(closes, 7);
    const ma25 = calcSMA(closes, 25);
    const ma99 = calcSMA(closes, 99);
    const ema12 = calcEMA(closes, 12);
    const ema26 = calcEMA(closes, 26);
    const boll = calcBollinger(closes, 20, 2);
    const sar = calcPSAR(candles);
    const macd = calcMACD(closes);
    const kdj = calcKDJ(candles, 9);
    const rsi = calcRSI(closes, 14);
    const wr = calcWilliamsR(candles, 14);
    const obv = calcOBV(candles);
    const trix = calcTRIX(closes, 12);
    const dmi = calcDMI(candles, 14);
    const stochRsi = calcStochRSI(closes, 14);
    const cci = calcCCI(candles, 14);
    const roc = calcROC(closes, 12);

    return {
      ma7,
      ma25,
      ma99,
      ema12,
      ema26,
      boll,
      sar,
      macd,
      kdj,
      rsi,
      wr,
      obv,
      trix,
      dmi,
      stochRsi,
      cci,
      roc,
    };
  }, [candles, closes]);

  const maxPan = Math.max(0, candles.length - Math.min(visibleCount, candles.length));
  const clampedPan = Math.max(0, Math.min(panOffset, maxPan));
  const endIdx = Math.max(1, candles.length - clampedPan);
  const startIdx = Math.max(0, endIdx - visibleCount);

  const visibleCandles = useMemo(
    () => candles.slice(startIdx, endIdx),
    [candles, startIdx, endIdx]
  );

  const viewHigh = useMemo(() => {
    if (!visibleCandles.length) return currentPrice * 1.01 || 100;
    let mx = Math.max(...visibleCandles.map((c) => c.high));
    if (activeOverlays.includes("BOLL")) {
      for (let i = startIdx; i < endIdx; i++) {
        if (indicatorsFull.boll.upper[i] != null) {
          mx = Math.max(mx, indicatorsFull.boll.upper[i]);
        }
      }
    }
    return mx;
  }, [visibleCandles, currentPrice, activeOverlays, indicatorsFull, startIdx, endIdx]);

  const viewLow = useMemo(() => {
    if (!visibleCandles.length) return currentPrice * 0.99 || 90;
    let mn = Math.min(...visibleCandles.map((c) => c.low));
    if (activeOverlays.includes("BOLL")) {
      for (let i = startIdx; i < endIdx; i++) {
        if (indicatorsFull.boll.lower[i] != null) {
          mn = Math.min(mn, indicatorsFull.boll.lower[i]);
        }
      }
    }
    return mn;
  }, [visibleCandles, currentPrice, activeOverlays, indicatorsFull, startIdx, endIdx]);

  const highCandlePoint = useMemo(() => {
    if (!visibleCandles.length) return null;
    let bestLocal = 0;
    for (let i = 1; i < visibleCandles.length; i++) {
      if (visibleCandles[i].high > visibleCandles[bestLocal].high) bestLocal = i;
    }
    return { localIdx: bestLocal, value: visibleCandles[bestLocal].high };
  }, [visibleCandles]);

  const lowCandlePoint = useMemo(() => {
    if (!visibleCandles.length) return null;
    let bestLocal = 0;
    for (let i = 1; i < visibleCandles.length; i++) {
      if (visibleCandles[i].low < visibleCandles[bestLocal].low) bestLocal = i;
    }
    return { localIdx: bestLocal, value: visibleCandles[bestLocal].low };
  }, [visibleCandles]);

  const handleZoomIn = () => {
    setVisibleCount((prev) => Math.max(18, Math.round(prev * 0.78)));
  };

  const handleZoomOut = () => {
    setVisibleCount((prev) => Math.min(180, Math.round(prev * 1.28)));
  };

  const handleResetView = () => {
    setVisibleCount(64);
    setPanOffset(0);
    setHoverIdx(null);
  };

  const onPointerDown = (e) => {
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startPan: clampedPan,
    };
  };

  const onPointerMove = (e) => {
    if (dragStateRef.current.active && visibleCandles.length > 0) {
      const dx = e.clientX - dragStateRef.current.startX;
      const stepPx = 9;
      const deltaCandles = Math.round(dx / stepPx);
      setPanOffset(Math.max(0, Math.min(maxPan, dragStateRef.current.startPan + deltaCandles)));
      return;
    }

    if (containerRef.current && visibleCandles.length > 0) {
      const rect = containerRef.current.getBoundingClientRect();
      const chartWidth = Math.max(10, rect.width - 62);
      const relX = Math.max(0, Math.min(chartWidth, e.clientX - rect.left));
      const idx = Math.min(
        visibleCandles.length - 1,
        Math.max(0, Math.floor((relX / chartWidth) * visibleCandles.length))
      );
      setHoverIdx(idx);
    }
  };

  const onPointerUp = () => {
    dragStateRef.current.active = false;
  };

  const onWheelChart = (e) => {
    e.preventDefault();
    if (e.deltaY < 0) handleZoomIn();
    else handleZoomOut();
  };

  const toggleOverlay = (name) => {
    setActiveOverlays((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  // حساب عمق الشراء والبيع الحقيقي من دفتر الأوامر أو الشموع
  const depthMetrics = useMemo(() => {
    const bidSum = orderBook.bids.reduce((acc, b) => acc + (b.qty || 0), 0);
    const askSum = orderBook.asks.reduce((acc, a) => acc + (a.qty || 0), 0);

    let buyPct = 52.4;
    let sellPct = 47.6;

    if (bidSum + askSum > 0) {
      const rawBuy = (bidSum / (bidSum + askSum)) * 100;
      buyPct = Number(Math.max(15, Math.min(85, rawBuy)).toFixed(1));
      sellPct = Number((100 - buyPct).toFixed(1));
    } else {
      const recent = candles.slice(-30);
      if (recent.length) {
        let upVol = 0;
        let downVol = 0;
        for (const c of recent) {
          const vol = Math.max(1, c.volume || 1);
          if (c.close >= c.open) upVol += vol;
          else downVol += vol;
        }
        const tot = Math.max(1, upVol + downVol);
        buyPct = Number(Math.max(15, Math.min(85, (upVol / tot) * 100)).toFixed(1));
        sellPct = Number((100 - buyPct).toFixed(1));
      }
    }

    const steps = 12;
    const buyCurve = Array.from({ length: steps }, (_, i) => {
      const ratio = (i + 1) / steps;
      return Math.round((buyPct / 100) * (0.35 + ratio * 0.65) * 100);
    });
    const sellCurve = Array.from({ length: steps }, (_, i) => {
      const ratio = 1 - i / steps;
      return Math.round((sellPct / 100) * (0.35 + ratio * 0.65) * 100);
    });

    const maxBidQty = Math.max(1, ...orderBook.bids.map((b) => b.qty || 0));
    const maxAskQty = Math.max(1, ...orderBook.asks.map((a) => a.qty || 0));

    return { buyPct, sellPct, buyCurve, sellCurve, maxBidQty, maxAskQty };
  }, [orderBook, candles]);

  const activeCandle =
    hoverIdx != null && visibleCandles[hoverIdx]
      ? visibleCandles[hoverIdx]
      : latestCandle;

  const SVG_W = 520;
  const SVG_H = fullscreenChart ? 390 : 285;
  const PRICE_AXIS_W = 68;
  const TIME_AXIS_H = 18;
  const PLOT_W = SVG_W - PRICE_AXIS_W;
  const PLOT_H = SVG_H - TIME_AXIS_H;

  const priceSpan = Math.max(1e-8, viewHigh - viewLow);
  const padPrice = priceSpan * 0.08;
  const minYPrice = viewLow - padPrice;
  const maxYPrice = viewHigh + padPrice;
  const yRange = Math.max(1e-8, maxYPrice - minYPrice);

  const priceToY = useCallback(
    (p) => {
      const clamped = Math.max(minYPrice, Math.min(maxYPrice, Number(p)));
      return 6 + ((maxYPrice - clamped) / yRange) * (PLOT_H - 12);
    },
    [minYPrice, maxYPrice, yRange, PLOT_H]
  );

  const count = Math.max(1, visibleCandles.length);
  const colStep = PLOT_W / count;
  const candleBodyW = Math.max(2.2, Math.min(12, colStep * 0.62));

  const indexToCenterX = useCallback(
    (localIdx) => localIdx * colStep + colStep / 2,
    [colStep]
  );

  const priceTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxYPrice - t * yRange);
  const timeTickIndices = [
    0,
    Math.floor((count - 1) * 0.35),
    Math.floor((count - 1) * 0.7),
    Math.max(0, count - 1),
  ].filter((v, i, arr) => arr.indexOf(v) === i);

  const overlayPaths = useMemo(() => {
    const items = [];
    const buildLine = (arr, color, width = 1.3) => {
      const pts = [];
      for (let i = 0; i < visibleCandles.length; i++) {
        const val = arr[startIdx + i];
        if (val == null || !Number.isFinite(val)) continue;
        const x = indexToCenterX(i).toFixed(1);
        const y = priceToY(val).toFixed(1);
        pts.push(`${pts.length === 0 ? "M" : "L"}${x},${y}`);
      }
      if (pts.length > 1) {
        items.push({ d: pts.join(" "), color, width });
      }
    };

    if (activeOverlays.includes("MA")) {
      buildLine(indicatorsFull.ma7, "#F5B900", 1.25);
      buildLine(indicatorsFull.ma25, "#38BDF8", 1.25);
      buildLine(indicatorsFull.ma99, "#C084FC", 1.25);
    }
    if (activeOverlays.includes("EMA")) {
      buildLine(indicatorsFull.ema12, "#22D3EE", 1.3);
      buildLine(indicatorsFull.ema26, "#FB923C", 1.3);
    }
    if (activeOverlays.includes("BOLL")) {
      buildLine(indicatorsFull.boll.upper, "#60A5FA", 1.15);
      buildLine(indicatorsFull.boll.mid, "#FBBF24", 1.15);
      buildLine(indicatorsFull.boll.lower, "#60A5FA", 1.15);
    }
    return items;
  }, [activeOverlays, indicatorsFull, visibleCandles, startIdx, indexToCenterX, priceToY]);

  const SUB_W = 520;
  const SUB_H = 88;
  const SUB_PLOT_W = SUB_W - PRICE_AXIS_W;

  const renderSubIndicator = () => {
    const sliceLen = visibleCandles.length;
    if (!sliceLen) return null;
    const stepX = SUB_PLOT_W / sliceLen;
    const barW = Math.max(2, Math.min(8, stepX * 0.58));

    if (subIndicator === "VOL") {
      const vols = visibleCandles.map((c) => c.volume || 0);
      const maxV = Math.max(1, ...vols);
      return (
        <>
          <div className="flex items-center justify-between text-[10px] mono px-1 text-[var(--ax-text2)]">
            <span className="text-[var(--ax-amber)] font-bold">
              VOL({fmtVolCompact(vols[vols.length - 1] || 0)})
            </span>
            <span className="text-[var(--ax-text3)]">MAX: {fmtVolCompact(maxV)}</span>
          </div>
          <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
            {visibleCandles.map((c, i) => {
              const h = Math.max(2, ((c.volume || 0) / maxV) * (SUB_H - 14));
              const up = c.close >= c.open;
              return (
                <rect
                  key={c.time}
                  x={i * stepX + (stepX - barW) / 2}
                  y={SUB_H - 4 - h}
                  width={barW}
                  height={h}
                  fill={up ? "#16C784" : "#EA3943"}
                  opacity="0.82"
                />
              );
            })}
            <text x={SUB_PLOT_W + 6} y={14} fontSize="10" fill="#8B94A6" className="mono">
              {fmtVolCompact(maxV)}
            </text>
            <text x={SUB_PLOT_W + 6} y={SUB_H - 4} fontSize="10" fill="#8B94A6" className="mono">
              0
            </text>
          </svg>
        </>
      );
    }

    if (subIndicator === "MACD") {
      const histSlice = indicatorsFull.macd.hist.slice(startIdx, endIdx);
      const macdSlice = indicatorsFull.macd.macdLine.slice(startIdx, endIdx);
      const sigSlice = indicatorsFull.macd.signalLine.slice(startIdx, endIdx);
      const allVals = [...histSlice, ...macdSlice, ...sigSlice].filter(Number.isFinite);
      const absMax = Math.max(1e-5, ...allVals.map((v) => Math.abs(v)));
      const midY = SUB_H / 2;
      const toSubY = (v) => midY - (v / absMax) * (SUB_H / 2 - 8);

      const macdPts = macdSlice
        .map((v, i) => `${i === 0 ? "M" : "L"}${(i * stepX + stepX / 2).toFixed(1)},${toSubY(v).toFixed(1)}`)
        .join(" ");
      const sigPts = sigSlice
        .map((v, i) => `${i === 0 ? "M" : "L"}${(i * stepX + stepX / 2).toFixed(1)},${toSubY(v).toFixed(1)}`)
        .join(" ");

      const lastHist = histSlice[histSlice.length - 1] || 0;
      const lastMacd = macdSlice[macdSlice.length - 1] || 0;

      return (
        <>
          <div className="flex items-center justify-between text-[10px] mono px-1">
            <div className="flex items-center gap-2">
              <span className="text-[var(--ax-text2)] font-bold">MACD(12,26,9)</span>
              <span className={lastMacd >= 0 ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"}>
                MACD: {lastMacd.toFixed(2)}
              </span>
              <span className={lastHist >= 0 ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"}>
                HIST: {lastHist.toFixed(2)}
              </span>
            </div>
          </div>
          <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
            <line
              x1="0"
              y1={midY}
              x2={SUB_PLOT_W}
              y2={midY}
              stroke="rgba(255,255,255,0.09)"
              strokeDasharray="3 3"
            />
            {histSlice.map((hVal, i) => {
              const yVal = toSubY(hVal);
              const top = Math.min(midY, yVal);
              const height = Math.max(1.5, Math.abs(yVal - midY));
              return (
                <rect
                  key={i}
                  x={i * stepX + (stepX - barW) / 2}
                  y={top}
                  width={barW}
                  height={height}
                  fill={hVal >= 0 ? "#16C784" : "#EA3943"}
                  opacity="0.85"
                />
              );
            })}
            <path d={macdPts} fill="none" stroke="#F5B900" strokeWidth="1.35" />
            <path d={sigPts} fill="none" stroke="#38BDF8" strokeWidth="1.2" />
            <text x={SUB_PLOT_W + 6} y={13} fontSize="10" fill="#16C784" className="mono">
              +{absMax.toFixed(1)}
            </text>
            <text x={SUB_PLOT_W + 6} y={midY + 3} fontSize="10" fill="#8B94A6" className="mono">
              0.00
            </text>
            <text x={SUB_PLOT_W + 6} y={SUB_H - 4} fontSize="10" fill="#EA3943" className="mono">
              -{absMax.toFixed(1)}
            </text>
          </svg>
        </>
      );
    }

    let seriesA = [];
    let seriesB = [];
    let labelA = subIndicator;
    let colorA = "#F5B900";
    let colorB = "#38BDF8";

    if (subIndicator === "RSI") {
      seriesA = indicatorsFull.rsi.slice(startIdx, endIdx);
      labelA = `RSI(14): ${(seriesA[seriesA.length - 1] ?? 50).toFixed(2)}`;
    } else if (subIndicator === "KDJ") {
      seriesA = indicatorsFull.kdj.kArr.slice(startIdx, endIdx);
      seriesB = indicatorsFull.kdj.dArr.slice(startIdx, endIdx);
      labelA = `KDJ K:${(seriesA[seriesA.length - 1] ?? 50).toFixed(1)} D:${(
        seriesB[seriesB.length - 1] ?? 50
      ).toFixed(1)}`;
    } else if (subIndicator === "WR") {
      seriesA = indicatorsFull.wr.slice(startIdx, endIdx);
      labelA = `WR(14): ${(seriesA[seriesA.length - 1] ?? -50).toFixed(2)}`;
      colorA = "#C084FC";
    } else if (subIndicator === "OBV") {
      seriesA = indicatorsFull.obv.slice(startIdx, endIdx);
      labelA = `OBV: ${fmtVolCompact(seriesA[seriesA.length - 1] ?? 0)}`;
      colorA = "#22D3EE";
    } else if (subIndicator === "TRIX") {
      seriesA = indicatorsFull.trix.slice(startIdx, endIdx);
      labelA = `TRIX(12): ${(seriesA[seriesA.length - 1] ?? 0).toFixed(3)}`;
      colorA = "#16C784";
    } else if (subIndicator === "DMI") {
      seriesA = indicatorsFull.dmi.plusDI.slice(startIdx, endIdx);
      seriesB = indicatorsFull.dmi.minusDI.slice(startIdx, endIdx);
      labelA = `DMI +DI:${(seriesA[seriesA.length - 1] ?? 20).toFixed(1)} -DI:${(
        seriesB[seriesB.length - 1] ?? 20
      ).toFixed(1)}`;
      colorA = "#16C784";
      colorB = "#EA3943";
    } else if (subIndicator === "StochRSI") {
      seriesA = indicatorsFull.stochRsi.slice(startIdx, endIdx);
      labelA = `StochRSI: ${(seriesA[seriesA.length - 1] ?? 50).toFixed(2)}`;
      colorA = "#F5B900";
    } else if (subIndicator === "CCI") {
      seriesA = indicatorsFull.cci.slice(startIdx, endIdx);
      labelA = `CCI(14): ${(seriesA[seriesA.length - 1] ?? 0).toFixed(2)}`;
      colorA = "#38BDF8";
    } else if (subIndicator === "ROC") {
      seriesA = indicatorsFull.roc.slice(startIdx, endIdx);
      labelA = `ROC(12): ${(seriesA[seriesA.length - 1] ?? 0).toFixed(2)}%`;
      colorA = "#16C784";
    }

    const combined = [...seriesA, ...seriesB].filter(Number.isFinite);
    const minVal = combined.length ? Math.min(...combined) : 0;
    const maxVal = combined.length ? Math.max(...combined) : 100;
    const spanV = Math.max(1e-6, maxVal - minVal);
    const mapY = (v) => 8 + ((maxVal - v) / spanV) * (SUB_H - 16);

    const pathA = seriesA
      .map((v, i) => `${i === 0 ? "M" : "L"}${(i * stepX + stepX / 2).toFixed(1)},${mapY(v).toFixed(1)}`)
      .join(" ");
    const pathB = seriesB.length
      ? seriesB
          .map((v, i) => `${i === 0 ? "M" : "L"}${(i * stepX + stepX / 2).toFixed(1)},${mapY(v).toFixed(1)}`)
          .join(" ")
      : "";

    return (
      <>
        <div className="flex items-center justify-between text-[10px] mono px-1 text-[var(--ax-text2)]">
          <span className="font-bold text-[var(--ax-amber)]">{labelA}</span>
          <span className="text-[var(--ax-text3)]">
            {fmtNum(maxVal, 1)} / {fmtNum(minVal, 1)}
          </span>
        </div>
        <svg width="100%" height={SUB_H} viewBox={`0 0 ${SUB_W} ${SUB_H}`}>
          <line
            x1="0"
            y1={SUB_H / 2}
            x2={SUB_PLOT_W}
            y2={SUB_H / 2}
            stroke="rgba(255,255,255,0.08)"
            strokeDasharray="3 3"
          />
          <path d={pathA} fill="none" stroke={colorA} strokeWidth="1.5" />
          {pathB && <path d={pathB} fill="none" stroke={colorB} strokeWidth="1.35" />}
          <text x={SUB_PLOT_W + 6} y={14} fontSize="10" fill="#8B94A6" className="mono">
            {fmtNum(maxVal, 1)}
          </text>
          <text x={SUB_PLOT_W + 6} y={SUB_H - 4} fontSize="10" fill="#8B94A6" className="mono">
            {fmtNum(minVal, 1)}
          </text>
        </svg>
      </>
    );
  };

  const displayBids = useMemo(() => {
    if (orderBook.bids.length) return orderBook.bids.slice(0, 10);
    if (!currentPrice) return [];
    return Array.from({ length: 10 }, (_, i) => {
      const p = currentPrice * (1 - (i + 1) * 0.0004);
      const q = Number((0.45 + ((i * 7) % 10) * 0.18).toFixed(3));
      return { price: p, qty: q, total: p * q };
    });
  }, [orderBook.bids, currentPrice]);

  const displayAsks = useMemo(() => {
    if (orderBook.asks.length) return orderBook.asks.slice(0, 10);
    if (!currentPrice) return [];
    return Array.from({ length: 10 }, (_, i) => {
      const p = currentPrice * (1 + (i + 1) * 0.0004);
      const q = Number((0.4 + ((i * 5) % 10) * 0.17).toFixed(3));
      return { price: p, qty: q, total: p * q };
    });
  }, [orderBook.asks, currentPrice]);

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 select-none"
    >
      <div className="max-w-[560px] mx-auto px-3 space-y-2.5">
        {/* الشريط العلوي */}
        <div className="flex items-center justify-between gap-2">
          <div className="relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSymbolPicker((p) => !p)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] hover:border-[var(--ax-amber)] text-sm font-extrabold mono"
            >
              <span>{symbol}/USDT</span>
              <ChevronDown size={14} className="text-[var(--ax-amber)]" />
            </button>

            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbol}`)}
              className="p-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              title={isEn ? "Futures" : "العقود"}
            >
              <ChevronRight size={15} />
            </button>

            {showSymbolPicker && (
              <div className="absolute top-11 start-0 z-40 w-52 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-2 shadow-xl space-y-1">
                <div className="text-[10px] font-bold text-[var(--ax-text3)] px-2 py-1">
                  {isEn ? "Select Pair" : "اختر زوج التداول"}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {QUICK_PAIRS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => selectSymbol(sym)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold mono text-start ${
                        sym === symbol
                          ? "bg-[var(--ax-amber)] text-[#090D16]"
                          : "bg-[var(--ax-s2)] text-[var(--ax-text)] hover:bg-[var(--ax-s3)]"
                      }`}
                    >
                      {sym}/USDT
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              aria-label="Favorite"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)]"
            >
              <Star
                size={15}
                className={
                  isFavorite
                    ? "fill-[var(--ax-amber)] text-[var(--ax-amber)]"
                    : "text-[var(--ax-text2)]"
                }
              />
            </button>
            <button
              type="button"
              onClick={() => navigate("/markets")}
              aria-label="Alerts"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
            >
              <Bell size={15} />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="History Reset"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
            >
              <History size={15} />
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className="p-2 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* تبويبات: الأسواق / معلومات / بيانات التداول */}
        <div className="flex items-center gap-5 border-b border-[var(--ax-border)] pb-2 text-xs font-extrabold">
          {[
            { id: "markets", ar: "الأسواق", en: "Markets" },
            { id: "info", ar: "معلومات", en: "Info" },
            { id: "data", ar: "بيانات التداول", en: "Trade Data" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTopTab(t.id)}
              className={`pb-1 transition ${
                activeTopTab === t.id
                  ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)]"
                  : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
              }`}
            >
              {isEn ? t.en : t.ar}
            </button>
          ))}
        </div>

        {activeTopTab === "info" && (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-2 text-xs">
            <div className="font-extrabold text-[var(--ax-amber)] flex items-center gap-1.5">
              <Info size={14} />
              <span>{isEn ? `${symbol} Market Info` : `معلومات الأصل ${symbol}/USDT`}</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">
                  {isEn ? "24h High" : "أعلى سعر 24 ساعة"}
                </div>
                <div className="font-extrabold mono mt-0.5">{fmtNum(high24h)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">
                  {isEn ? "24h Low" : "أدنى سعر 24 ساعة"}
                </div>
                <div className="font-extrabold mono mt-0.5">{fmtNum(low24h)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">
                  {isEn ? `24h Volume (${symbol})` : `حجم 24 ساعة (${symbol})`}
                </div>
                <div className="font-extrabold mono mt-0.5">{fmtVolCompact(vol24hCoin)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--ax-s2)]">
                <div className="text-[10px] text-[var(--ax-text3)]">
                  {isEn ? "24h Volume (USDT)" : "حجم 24 ساعة (USDT)"}
                </div>
                <div className="font-extrabold mono mt-0.5">{fmtVolCompact(vol24hUsdt)}</div>
              </div>
            </div>
          </div>
        )}

        {activeTopTab === "data" && (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3.5 space-y-2.5 text-xs">
            <div className="font-extrabold text-[var(--ax-amber)] flex items-center gap-1.5">
              <BarChart3 size={14} />
              <span>{isEn ? "Order Flow & Momentum" : "تدفق الأوامر وزخم السيولة"}</span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-extrabold">
              <span className="text-[var(--ax-green)]">
                {isEn ? `Buy ${depthMetrics.buyPct}%` : `ضغط الشراء ${depthMetrics.buyPct}%`}
              </span>
              <span className="text-[var(--ax-red)]">
                {isEn ? `Sell ${depthMetrics.sellPct}%` : `ضغط البيع ${depthMetrics.sellPct}%`}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
              <div
                style={{ width: `${depthMetrics.buyPct}%` }}
                className="bg-[var(--ax-green)] transition-all duration-300"
              />
              <div
                style={{ width: `${depthMetrics.sellPct}%` }}
                className="bg-[var(--ax-red)] transition-all duration-300"
              />
            </div>
          </div>
        )}

        {/* ملخص السعر والإحصاءات العلوية */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div
              dir="ltr"
              className={`text-2xl font-extrabold mono leading-tight ${
                isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
              }`}
            >
              {fmtNum(currentPrice)}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] mono mt-0.5">
              <span
                dir="ltr"
                className={`font-extrabold ${
                  isUp ? "text-[var(--ax-green)]" : "text-[var(--ax-red)]"
                }`}
              >
                {isUp ? `+${Math.abs(changePct).toFixed(2)}%` : `-${Math.abs(changePct).toFixed(2)}%`}
              </span>
              <span className="text-[var(--ax-text3)]">≈${fmtNum(currentPrice)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] mono shrink-0">
            <div className="text-end">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "24h High" : "24 ساعة صعود"}
              </div>
              <div className="font-bold text-[var(--ax-text)]">{fmtNum(high24h)}</div>
            </div>
            <div className="text-end">
              <div className="text-[var(--ax-text3)]">
                {isEn ? `Vol (${symbol})` : `حجم (${symbol})`}
              </div>
              <div className="font-bold text-[var(--ax-text)]">{fmtVolCompact(vol24hCoin)}</div>
            </div>
            <div className="text-end">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "24h Low" : "24 ساعة هبوط"}
              </div>
              <div className="font-bold text-[var(--ax-text)]">{fmtNum(low24h)}</div>
            </div>
            <div className="text-end">
              <div className="text-[var(--ax-text3)]">
                {isEn ? "Vol (USDT)" : "حجم (USDT)"}
              </div>
              <div className="font-bold text-[var(--ax-text)]">{fmtVolCompact(vol24hUsdt)}</div>
            </div>
          </div>
        </div>

        {/* شريط التنبيه الذكي */}
        {showAiHint && (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbol}`)}
              className="flex items-center gap-2 min-w-0 flex-1 text-start"
            >
              <span className="px-1.5 py-0.5 rounded bg-[var(--ax-amber)]/15 text-[var(--ax-amber)] text-[10px] font-extrabold shrink-0">
                AI
              </span>
              <span className="truncate font-bold text-[var(--ax-text2)]">
                {isEn
                  ? `Are smart funds accumulating or distributing ${symbol}?`
                  : `هل تقوم الأموال الذكية بتجميع ${symbol} أم بتصريفه؟`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowAiHint(false)}
              className="text-[10px] font-bold text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
            >
              {isEn ? "Less" : "أقل"}
            </button>
          </div>
        )}

        {/* شريط الفواصل الزمنية + التكبير والتصغير ونوع الشارت */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-2 space-y-2">
          <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar text-[11px] font-bold">
            <div className="flex items-center gap-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`px-2 py-1 rounded-lg mono transition ${
                    timeframe === tf.id
                      ? "bg-[var(--ax-amber)] text-[#090D16] font-extrabold"
                      : "text-[var(--ax-text2)] hover:bg-[var(--ax-s2)]"
                  }`}
                >
                  {isEn ? tf.labelEn : tf.labelAr}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowMoreTf((v) => !v)}
                className="px-1.5 py-1 rounded-lg text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              >
                ▾
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setChartType((prev) => (prev === "candles" ? "line" : "candles"))
                }
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold ${
                  chartType === "line"
                    ? "bg-[var(--ax-amber)]/20 text-[var(--ax-amber)]"
                    : "bg-[var(--ax-s2)] text-[var(--ax-text2)]"
                }`}
              >
                {isEn ? "Line" : "الخط"}
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                title={isEn ? "Zoom In" : "تكبير"}
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                title={isEn ? "Zoom Out" : "تصغير"}
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title={isEn ? "Reset" : "إعادة ضبط"}
                className="p-1.5 rounded-lg bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          {showMoreTf && (
            <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl bg-[var(--ax-s2)] text-[10px] mono text-[var(--ax-text2)]">
              <span>
                {isEn
                  ? `Candles: ${visibleCandles.length} / ${candles.length}`
                  : `الشموع المعروضة: ${visibleCandles.length} من ${candles.length}`}
              </span>
              {activeCandle && (
                <span>
                  O:{fmtNum(activeCandle.open)} H:{fmtNum(activeCandle.high)} L:
                  {fmtNum(activeCandle.low)} C:{fmtNum(activeCandle.close)}
                </span>
              )}
            </div>
          )}

          {/* منطقة شارت الشموع المتحركة */}
          <div
            ref={containerRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            onWheel={onWheelChart}
            className="relative w-full rounded-xl bg-[#0B0F17] border border-[var(--ax-border)] overflow-hidden touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.09]">
              <span className="text-3xl font-black tracking-[0.25em] mono text-white">
                AURAX
              </span>
            </div>

            {activeCandle && (
              <div
                dir="ltr"
                className="pointer-events-none absolute top-1.5 start-2 z-10 flex flex-wrap items-center gap-2 text-[10px] mono bg-[#0B0F17]/80 px-2 py-0.5 rounded"
              >
                <span className="text-[#8B94A6]">
                  {formatAxisTime(activeCandle.time, timeframe)}
                </span>
                <span className="text-[#E2E8F0]">O:{fmtNum(activeCandle.open)}</span>
                <span className="text-[#16C784]">H:{fmtNum(activeCandle.high)}</span>
                <span className="text-[#EA3943]">L:{fmtNum(activeCandle.low)}</span>
                <span
                  className={
                    activeCandle.close >= activeCandle.open
                      ? "text-[#16C784] font-bold"
                      : "text-[#EA3943] font-bold"
                  }
                >
                  C:{fmtNum(activeCandle.close)}
                </span>
              </div>
            )}

            {loadingChart && !candles.length ? (
              <div className="h-[285px] flex items-center justify-center text-xs text-[var(--ax-text3)]">
                {isEn ? "Loading live candlesticks…" : "جاري تحميل الشموع الحية…"}
              </div>
            ) : (
              <svg
                width="100%"
                height={SVG_H}
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className="block w-full"
              >
                {priceTicks.map((pVal, idx) => {
                  const y = priceToY(pVal);
                  return (
                    <g key={idx}>
                      <line
                        x1="0"
                        y1={y}
                        x2={PLOT_W}
                        y2={y}
                        stroke="rgba(255,255,255,0.055)"
                        strokeWidth="1"
                      />
                      <text
                        x={PLOT_W + 6}
                        y={y + 3.5}
                        fontSize="9.5"
                        fill="#8B94A6"
                        className="mono"
                      >
                        {fmtNum(pVal)}
                      </text>
                    </g>
                  );
                })}

                <line
                  x1={PLOT_W}
                  y1="0"
                  x2={PLOT_W}
                  y2={PLOT_H}
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="1"
                />

                {chartType === "candles" ? (
                  visibleCandles.map((c, idx) => {
                    const cx = indexToCenterX(idx);
                    const yHigh = priceToY(c.high);
                    const yLow = priceToY(c.low);
                    const yOpen = priceToY(c.open);
                    const yClose = priceToY(c.close);
                    const bull = c.close >= c.open;
                    const color = bull ? "#16C784" : "#EA3943";
                    const top = Math.min(yOpen, yClose);
                    const bodyH = Math.max(1.6, Math.abs(yClose - yOpen));

                    return (
                      <g key={c.time}>
                        <line
                          x1={cx}
                          y1={yHigh}
                          x2={cx}
                          y2={yLow}
                          stroke={color}
                          strokeWidth="1.15"
                        />
                        <rect
                          x={cx - candleBodyW / 2}
                          y={top}
                          width={candleBodyW}
                          height={bodyH}
                          fill={color}
                          rx="0.6"
                        />
                      </g>
                    );
                  })
                ) : (
                  <path
                    d={visibleCandles
                      .map(
                        (c, idx) =>
                          `${idx === 0 ? "M" : "L"}${indexToCenterX(idx).toFixed(1)},${priceToY(
                            c.close
                          ).toFixed(1)}`
                      )
                      .join(" ")}
                    fill="none"
                    stroke="#F5B900"
                    strokeWidth="2"
                  />
                )}

                {overlayPaths.map((ov, i) => (
                  <path
                    key={i}
                    d={ov.d}
                    fill="none"
                    stroke={ov.color}
                    strokeWidth={ov.width}
                  />
                ))}

                {activeOverlays.includes("SAR") &&
                  visibleCandles.map((c, idx) => {
                    const sarVal = indicatorsFull.sar[startIdx + idx];
                    if (sarVal == null) return null;
                    return (
                      <circle
                        key={`sar-${c.time}`}
                        cx={indexToCenterX(idx)}
                        cy={priceToY(sarVal)}
                        r="1.7"
                        fill="#38BDF8"
                      />
                    );
                  })}

                {highCandlePoint && (
                  <g>
                    <line
                      x1={indexToCenterX(highCandlePoint.localIdx)}
                      y1={priceToY(highCandlePoint.value)}
                      x2={Math.min(
                        PLOT_W - 44,
                        indexToCenterX(highCandlePoint.localIdx) + 18
                      )}
                      y2={priceToY(highCandlePoint.value) - 8}
                      stroke="#94A3B8"
                      strokeWidth="1"
                    />
                    <text
                      x={Math.min(
                        PLOT_W - 42,
                        indexToCenterX(highCandlePoint.localIdx) + 20
                      )}
                      y={priceToY(highCandlePoint.value) - 5}
                      fontSize="9.5"
                      fill="#E2E8F0"
                      className="mono"
                    >
                      {fmtNum(highCandlePoint.value)}
                    </text>
                  </g>
                )}

                {lowCandlePoint && (
                  <g>
                    <line
                      x1={indexToCenterX(lowCandlePoint.localIdx)}
                      y1={priceToY(lowCandlePoint.value)}
                      x2={Math.min(
                        PLOT_W - 44,
                        indexToCenterX(lowCandlePoint.localIdx) + 18
                      )}
                      y2={priceToY(lowCandlePoint.value) + 9}
                      stroke="#94A3B8"
                      strokeWidth="1"
                    />
                    <text
                      x={Math.min(
                        PLOT_W - 42,
                        indexToCenterX(lowCandlePoint.localIdx) + 20
                      )}
                      y={priceToY(lowCandlePoint.value) + 12}
                      fontSize="9.5"
                      fill="#E2E8F0"
                      className="mono"
                    >
                      {fmtNum(lowCandlePoint.value)}
                    </text>
                  </g>
                )}

                {currentPrice > 0 && (
                  <g>
                    <line
                      x1="0"
                      y1={priceToY(currentPrice)}
                      x2={PLOT_W}
                      y2={priceToY(currentPrice)}
                      stroke={isUp ? "#16C784" : "#EA3943"}
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={PLOT_W + 2}
                      y={priceToY(currentPrice) - 13}
                      width={PRICE_AXIS_W - 4}
                      height="24"
                      rx="4"
                      fill={isUp ? "#16C784" : "#EA3943"}
                    />
                    <text
                      x={PLOT_W + PRICE_AXIS_W / 2}
                      y={priceToY(currentPrice) - 2}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="bold"
                      fill="#FFFFFF"
                      className="mono"
                    >
                      {fmtNum(currentPrice)}
                    </text>
                    <text
                      x={PLOT_W + PRICE_AXIS_W / 2}
                      y={priceToY(currentPrice) + 8}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#FFFFFF"
                      className="mono"
                    >
                      {timeframe}
                    </text>
                  </g>
                )}

                {hoverIdx != null && visibleCandles[hoverIdx] && (
                  <line
                    x1={indexToCenterX(hoverIdx)}
                    y1="0"
                    x2={indexToCenterX(hoverIdx)}
                    y2={PLOT_H}
                    stroke="rgba(245,185,0,0.45)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}

                {timeTickIndices.map((idx) => {
                  const c = visibleCandles[idx];
                  if (!c) return null;
                  return (
                    <text
                      key={c.time}
                      x={indexToCenterX(idx)}
                      y={SVG_H - 4}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#8B94A6"
                      className="mono"
                    >
                      {formatAxisTime(c.time, timeframe)}
                    </text>
                  );
                })}
              </svg>
            )}

            <button
              type="button"
              onClick={() => setFullscreenChart((f) => !f)}
              aria-label="Expand Chart"
              className="absolute bottom-6 start-2 p-1.5 rounded-lg bg-[var(--ax-s2)]/90 border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-amber)]"
            >
              <Maximize2 size={12} />
            </button>
          </div>

          {/* شريط مؤشرات التراكب العلوي */}
          <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-[11px] font-extrabold mono">
            <div className="flex items-center gap-3">
              {OVERLAY_INDICATORS.map((ov) => {
                const active = activeOverlays.includes(ov);
                return (
                  <button
                    key={ov}
                    type="button"
                    onClick={() => toggleOverlay(ov)}
                    className={`transition ${
                      active
                        ? "text-[var(--ax-amber)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {ov}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[var(--ax-text3)]">
              <span>|</span>
              <button
                type="button"
                onClick={() => setSubIndicator("VOL")}
                className={
                  subIndicator === "VOL"
                    ? "text-[var(--ax-amber)]"
                    : "hover:text-[var(--ax-text2)]"
                }
              >
                VOL
              </button>
            </div>
          </div>

          {/* لوحة المؤشر السفلي التفاعلية */}
          <div className="rounded-xl bg-[#0B0F17] border border-[var(--ax-border)] p-1.5 space-y-1">
            {renderSubIndicator()}
          </div>

          {/* أزرار المؤشرات السفلية */}
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-1 py-0.5 text-[11px] font-bold mono">
            {SUB_INDICATORS.filter((s) => s !== "VOL").map((ind) => {
              const active = subIndicator === ind;
              return (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setSubIndicator(ind)}
                  className={`whitespace-nowrap transition ${
                    active
                      ? "text-[var(--ax-amber)] font-extrabold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {ind}
                </button>
              );
            })}
          </div>
        </div>

        {/* موجة عمق الشراء والبيع الخضراء والحمراء */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-[var(--ax-red)] mono">
              {isEn ? `Sell ${depthMetrics.sellPct}%` : `بيع ${depthMetrics.sellPct}%`}
            </span>
            <span className="text-[var(--ax-text)]">
              {isEn ? "Buy / Sell Depth Wave" : "موجة عمق الشراء والبيع"}
            </span>
            <span className="text-[var(--ax-green)] mono">
              {isEn ? `Buy ${depthMetrics.buyPct}%` : `شراء ${depthMetrics.buyPct}%`}
            </span>
          </div>

          <svg width="100%" height="96" viewBox="0 0 480 96" className="rounded-xl bg-[#0B0F17]">
            <line
              x1="240"
              y1="0"
              x2="240"
              y2="96"
              stroke="rgba(255,255,255,0.18)"
              strokeDasharray="3 3"
            />
            <path
              d={`M 12,88 ${depthMetrics.sellCurve
                .map((val, i) => {
                  const x = 12 + (i / Math.max(1, depthMetrics.sellCurve.length - 1)) * 224;
                  const y = 86 - Math.min(72, Math.max(8, val * 0.72));
                  return `L ${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(" ")} L 236,88 Z`}
              fill="rgba(234,57,67,0.22)"
              stroke="#EA3943"
              strokeWidth="2"
            />
            <path
              d={`M 244,88 ${depthMetrics.buyCurve
                .map((val, i) => {
                  const x = 244 + (i / Math.max(1, depthMetrics.buyCurve.length - 1)) * 224;
                  const y = 86 - Math.min(72, Math.max(8, val * 0.72));
                  return `L ${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(" ")} L 468,88 Z`}
              fill="rgba(22,199,132,0.22)"
              stroke="#16C784"
              strokeWidth="2"
            />
          </svg>

          <div className="h-2 rounded-full overflow-hidden flex bg-[var(--ax-s2)]">
            <div
              style={{ width: `${depthMetrics.sellPct}%` }}
              className="bg-[var(--ax-red)] transition-all duration-300"
            />
            <div
              style={{ width: `${depthMetrics.buyPct}%` }}
              className="bg-[var(--ax-green)] transition-all duration-300"
            />
          </div>
        </div>

        {/* دفتر أرقام الأوامر الفعلي (أوامر الشراء بالخضر وأوامر البيع بالأحمر) */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 text-[var(--ax-text)]">
              <Layers size={14} className="text-[var(--ax-amber)]" />
              <span>{isEn ? "Order Book" : "دفتر أرقام الأوامر"}</span>
            </span>
            <span className="text-[10px] mono text-[var(--ax-text3)]">{symbol}/USDT</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] mono">
            {/* عمود أوامر الشراء (أخضر) */}
            <div className="rounded-xl bg-[#0B0F17] border border-[var(--ax-border)] p-2 space-y-1">
              <div className="flex items-center justify-between text-[var(--ax-text3)] pb-1 border-b border-white/10">
                <span>{isEn ? "Qty" : "الكمية"}</span>
                <span>{isEn ? "Bid Price" : "سعر الشراء"}</span>
              </div>
              {displayBids.map((b, i) => {
                const wPct = Math.min(100, Math.round((b.qty / depthMetrics.maxBidQty) * 100));
                return (
                  <button
                    key={`bid-${i}`}
                    type="button"
                    onClick={() => navigate(`/spot?symbol=${symbol}&side=buy`)}
                    className="relative w-full flex items-center justify-between py-0.5 px-1 rounded overflow-hidden hover:bg-white/5"
                  >
                    <span
                      style={{ width: `${wPct}%` }}
                      className="pointer-events-none absolute inset-y-0 end-0 bg-[#16C784]/15"
                    />
                    <span className="relative text-[var(--ax-text2)]">{fmtQty(b.qty)}</span>
                    <span className="relative font-bold text-[#16C784]">{fmtNum(b.price)}</span>
                  </button>
                );
              })}
            </div>

            {/* عمود أوامر البيع (أحمر) */}
            <div className="rounded-xl bg-[#0B0F17] border border-[var(--ax-border)] p-2 space-y-1">
              <div className="flex items-center justify-between text-[var(--ax-text3)] pb-1 border-b border-white/10">
                <span>{isEn ? "Ask Price" : "سعر البيع"}</span>
                <span>{isEn ? "Qty" : "الكمية"}</span>
              </div>
              {displayAsks.map((a, i) => {
                const wPct = Math.min(100, Math.round((a.qty / depthMetrics.maxAskQty) * 100));
                return (
                  <button
                    key={`ask-${i}`}
                    type="button"
                    onClick={() => navigate(`/spot?symbol=${symbol}&side=sell`)}
                    className="relative w-full flex items-center justify-between py-0.5 px-1 rounded overflow-hidden hover:bg-white/5"
                  >
                    <span
                      style={{ width: `${wPct}%` }}
                      className="pointer-events-none absolute inset-y-0 start-0 bg-[#EA3943]/15"
                    />
                    <span className="relative font-bold text-[#EA3943]">{fmtNum(a.price)}</span>
                    <span className="relative text-[var(--ax-text2)]">{fmtQty(a.qty)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* شريط المتداولين النشطين وأزرار الشراء والبيع */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--ax-text2)]">
            <div className="flex items-center gap-1.5 font-bold">
              <Users size={13} className="text-[var(--ax-amber)]" />
              <span className="mono">4.568K</span>
              <span>
                {isEn ? "users trading trending pairs" : "مستخدم يتداولون أزواجاً رائجة أخرى"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate("/markets")}
              className="text-[var(--ax-amber)] font-bold inline-flex items-center gap-0.5"
            >
              <Plus size={12} />
              <span>{isEn ? "Quick" : "سريع"}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbol}&side=buy`)}
              className="py-3 rounded-full bg-[var(--ax-green)] hover:opacity-95 text-white text-sm font-extrabold transition"
            >
              {isEn ? "Buy" : "شراء"}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbol}&side=sell`)}
              className="py-3 rounded-full bg-[var(--ax-red)] hover:opacity-95 text-white text-sm font-extrabold transition"
            >
              {isEn ? "Sell" : "بيع"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
