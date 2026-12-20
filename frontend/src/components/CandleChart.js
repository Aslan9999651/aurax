import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Search, Activity, Wifi, WifiOff, TrendingUp, TrendingDown } from "lucide-react";

const TIMEFRAMES = [
  { label: "1m", binance: "1m" },
  { label: "5m", binance: "5m" },
  { label: "15m", binance: "15m" },
  { label: "1h", binance: "1h" },
  { label: "4h", binance: "4h" },
  { label: "1D", binance: "1d" },
  { label: "1W", binance: "1w" },
  { label: "1M", binance: "1M" },
];

const QUICK_COINS = ["BTC", "ETH", "BNB", "SOL", "XRP", "DOGE", "TRX", "ADA", "AVAX", "LINK"];

const BINANCE_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

const toBinanceInterval = (tf) => {
  if (!tf) return "1h";
  const raw = String(tf).trim();
  const map = {
    "1": "1m",
    "1m": "1m",
    "5": "5m",
    "5m": "5m",
    "15": "15m",
    "15m": "15m",
    "60": "1h",
    "1h": "1h",
    "1H": "1h",
    "240": "4h",
    "4h": "4h",
    "4H": "4h",
    "1D": "1d",
    "1d": "1d",
    "D": "1d",
    "1W": "1w",
    "1w": "1w",
    "W": "1w",
    "1M": "1M",
    "1mth": "1M",
  };
  return map[raw] || raw.toLowerCase();
};

const toBinancePair = (rawSymbol) => {
  const clean = String(rawSymbol || "BTCUSDT")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!clean) return "BTCUSDT";
  if (clean.endsWith("USDT") || clean.endsWith("BUSD") || clean.endsWith("USDC")) {
    return clean;
  }
  return `${clean}USDT`;
};

const formatLivePrice = (price) => {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return "—";
  if (num >= 1000) return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num >= 1) return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return num.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
};

async function fetchBinanceWithFallback(pathAndQuery) {
  for (const base of BINANCE_REST_BASES) {
    try {
      const res = await fetch(`${base}${pathAndQuery}`, { cache: "no-store" });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // جرّب النقطة البديلة
    }
  }
  throw new Error("تعذر الوصول إلى واجهة Binance");
}

export default function CandleChart({
  candles: externalCandles = [],
  symbol: externalSymbol = "BTCUSDT",
  onSelectSymbol,
  interval: externalInterval,
  onTimeframeChange,
  height = 380,
  showToolbar = true,
  showCoinBar = true,
}) {
  const [internalSymbol, setInternalSymbol] = useState(() => toBinancePair(externalSymbol));
  const [internalTf, setInternalTf] = useState(() => toBinanceInterval(externalInterval || "1h"));
  const [searchQuery, setSearchQuery] = useState("");
  const [tickersMap, setTickersMap] = useState({});
  const [candles, setCandles] = useState(() =>
    Array.isArray(externalCandles) ? externalCandles : []
  );
  const [wsConnected, setWsConnected] = useState(false);
  const [chartLoading, setChartLoading] = useState(true);
  const [hoverIdx, setHoverIdx] = useState(null);

  const pendingTickersRef = useRef({});
  const pendingCandleRef = useRef(null);
  const tickerRafRef = useRef(null);
  const candleRafRef = useRef(null);
  const tickerWsRef = useRef(null);
  const klineWsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (externalSymbol) {
      setInternalSymbol(toBinancePair(externalSymbol));
    }
  }, [externalSymbol]);

  useEffect(() => {
    if (externalInterval) {
      setInternalTf(toBinanceInterval(externalInterval));
    }
  }, [externalInterval]);

  const activePair = toBinancePair(externalSymbol || internalSymbol);
  const activeTf = toBinanceInterval(externalInterval || internalTf);

  const handleChoosePair = useCallback(
    (nextPair) => {
      const normalized = toBinancePair(nextPair);
      setInternalSymbol(normalized);
      setHoverIdx(null);
      if (typeof onSelectSymbol === "function") {
        onSelectSymbol(normalized);
      }
    },
    [onSelectSymbol]
  );

  const handleChooseTf = useCallback(
    (tfCode, tfLabel) => {
      setInternalTf(tfCode);
      setHoverIdx(null);
      if (typeof onTimeframeChange === "function") {
        onTimeframeChange(tfCode, tfLabel);
      }
    },
    [onTimeframeChange]
  );

  // تفريغ تحديثات الأسعار المجمّعة في كل إطار عرض لتفادي أي تعليق
  const flushTickers = useCallback(() => {
    tickerRafRef.current = null;
    const batch = pendingTickersRef.current;
    const keys = Object.keys(batch);
    if (!keys.length) return;
    pendingTickersRef.current = {};

    setTickersMap((prev) => {
      const next = { ...prev };
      for (const sym of keys) {
        const t = batch[sym];
        const prevItem = next[sym] || { symbol: sym };
        const price = Number(t.c ?? prevItem.price ?? 0);
        const openPrice = Number(t.o ?? prevItem.openPrice ?? price);
        const high = Number(t.h ?? prevItem.high ?? price);
        const low = Number(t.l ?? prevItem.low ?? price);
        const quoteVolume = Number(t.q ?? prevItem.quoteVolume ?? 0);
        const pctChange =
          openPrice > 0 ? ((price - openPrice) / openPrice) * 100 : Number(prevItem.pctChange ?? 0);

        next[sym] = {
          symbol: sym,
          base: sym.replace(/USDT$/, ""),
          price,
          openPrice,
          high,
          low,
          quoteVolume,
          pctChange,
        };
      }
      return next;
    });
  }, []);

  // تفريغ تحديثات الشمعة اللحظية عبر requestAnimationFrame
  const flushCandle = useCallback(() => {
    candleRafRef.current = null;
    const inc = pendingCandleRef.current;
    if (!inc) return;
    pendingCandleRef.current = null;

    setCandles((prev) => {
      if (!Array.isArray(prev) || !prev.length) return [inc];
      const copy = prev.slice();
      const last = copy[copy.length - 1];
      if (Number(last[0]) === Number(inc[0])) {
        copy[copy.length - 1] = inc;
      } else if (Number(inc[0]) > Number(last[0])) {
        copy.push(inc);
        if (copy.length > 120) copy.shift();
      }
      return copy;
    });
  }, []);

  // جلب الأسعار الأولية من Binance + فتح WebSocket المباشر لجميع العملات
  useEffect(() => {
    mountedRef.current = true;

    const initTickers = async () => {
      try {
        const list = await fetchBinanceWithFallback("/ticker/24hr");
        if (!mountedRef.current || !Array.isArray(list)) return;

        const map = {};
        for (const item of list) {
          if (!item?.symbol || !item.symbol.endsWith("USDT")) continue;
          const sym = item.symbol.toUpperCase();
          const price = Number(item.lastPrice || 0);
          map[sym] = {
            symbol: sym,
            base: sym.replace(/USDT$/, ""),
            price,
            openPrice: Number(item.openPrice || price),
            high: Number(item.highPrice || price),
            low: Number(item.lowPrice || price),
            quoteVolume: Number(item.quoteVolume || 0),
            pctChange: Number(item.priceChangePercent || 0),
          };
        }
        setTickersMap(map);
      } catch {
        // سيتولى WebSocket التحديث فور الاتصال
      }
    };

    const connectTickerStream = () => {
      if (!mountedRef.current) return;
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
      tickerWsRef.current = ws;

      ws.onopen = () => {
        if (mountedRef.current) setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const parsed = JSON.parse(evt.data);
          const arr = Array.isArray(parsed?.data) ? parsed.data : [];
          for (const tick of arr) {
            if (tick?.s && tick.s.endsWith("USDT")) {
              pendingTickersRef.current[tick.s.toUpperCase()] = tick;
            }
          }
          if (!tickerRafRef.current) {
            tickerRafRef.current = window.requestAnimationFrame(flushTickers);
          }
        } catch {
          // تجاهل الرسائل غير الصالحة
        }
      };

      ws.onerror = () => {
        if (mountedRef.current) setWsConnected(false);
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connectTickerStream, 2000);
      };
    };

    initTickers();
    connectTickerStream();

    return () => {
      mountedRef.current = false;
      if (tickerRafRef.current) window.cancelAnimationFrame(tickerRafRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (tickerWsRef.current) {
        tickerWsRef.current.onclose = null;
        tickerWsRef.current.close();
      }
    };
  }, [flushTickers]);

  // جلب الشموع التاريخية للزوج والفريم المختار + بث الشمعة الحية @kline_
  useEffect(() => {
    let active = true;
    setChartLoading(true);

    const loadKlines = async () => {
      try {
        const raw = await fetchBinanceWithFallback(
          `/klines?symbol=${activePair}&interval=${activeTf}&limit=90`
        );
        if (!active || !Array.isArray(raw)) return;
        const formatted = raw.map((k) => [
          Number(k[0]),
          Number(k[1]),
          Number(k[2]),
          Number(k[3]),
          Number(k[4]),
          Number(k[5]),
        ]);
        setCandles(formatted);
      } catch {
        if (active && Array.isArray(externalCandles) && externalCandles.length) {
          setCandles(externalCandles);
        }
      } finally {
        if (active) setChartLoading(false);
      }
    };

    loadKlines();

    const streamName = `${activePair.toLowerCase()}@kline_${activeTf}`;
    const kWs = new WebSocket(`wss://stream.binance.com:9443/ws/${streamName}`);
    klineWsRef.current = kWs;

    kWs.onmessage = (evt) => {
      if (!active) return;
      try {
        const msg = JSON.parse(evt.data);
        const k = msg?.k;
        if (!k) return;
        pendingCandleRef.current = [
          Number(k.t),
          Number(k.o),
          Number(k.h),
          Number(k.l),
          Number(k.c),
          Number(k.v),
        ];
        if (!candleRafRef.current) {
          candleRafRef.current = window.requestAnimationFrame(flushCandle);
        }
      } catch {
        // تجاهل
      }
    };

    return () => {
      active = false;
      if (candleRafRef.current) window.cancelAnimationFrame(candleRafRef.current);
      if (klineWsRef.current) {
        klineWsRef.current.onclose = null;
        klineWsRef.current.close();
      }
    };
  }, [activePair, activeTf, flushCandle, externalCandles]);

  const currentTicker = tickersMap[activePair] || {
    symbol: activePair,
    base: activePair.replace(/USDT$/, ""),
    price: 0,
    high: 0,
    low: 0,
    quoteVolume: 0,
    pctChange: 0,
  };

  const displayPrice =
    currentTicker.price > 0
      ? currentTicker.price
      : candles.length
      ? Number(candles[candles.length - 1][4])
      : 0;

  const filteredCoins = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    const keys = Object.keys(tickersMap);
    const pool = keys.length ? keys : QUICK_COINS.map((c) => `${c}USDT`);

    const matches = q
      ? pool.filter((s) => s.includes(q) || s.replace(/USDT$/, "").includes(q))
      : pool;

    return [...matches]
      .sort((a, b) => {
        const ba = a.replace(/USDT$/, "");
        const bb = b.replace(/USDT$/, "");
        const ia = QUICK_COINS.indexOf(ba);
        const ib = QUICK_COINS.indexOf(bb);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return (tickersMap[b]?.quoteVolume || 0) - (tickersMap[a]?.quoteVolume || 0);
      })
      .slice(0, 18);
  }, [tickersMap, searchQuery]);

  const visibleCandles = useMemo(() => {
    if (!Array.isArray(candles)) return [];
    return candles.slice(-80);
  }, [candles]);

  const chartGeometry = useMemo(() => {
    if (!visibleCandles.length) return null;
    const W = 900;
    const H = Math.max(240, Number(height) || 380);
    const padL = 10;
    const padR = 68;
    const padT = 14;
    const padB = 24;

    const highs = visibleCandles.map((d) => Number(d[2]));
    const lows = visibleCandles.map((d) => Number(d[3]));
    const maxVal = Math.max(...highs);
    const minVal = Math.min(...lows);
    const range = maxVal - minVal || 1;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const cw = plotW / visibleCandles.length;
    const bodyW = Math.max(2.5, cw * 0.62);

    const yOf = (v) => padT + (1 - (Number(v) - minVal) / range) * plotH;
    const grid = [0, 0.25, 0.5, 0.75, 1].map((p) => ({
      y: padT + p * plotH,
      val: minVal + range * (1 - p),
    }));

    return { W, H, padL, padR, padT, padB, cw, bodyW, yOf, grid, maxVal, minVal };
  }, [visibleCandles, height]);

  const hoveredCandle =
    hoverIdx !== null && visibleCandles[hoverIdx] ? visibleCandles[hoverIdx] : null;
  const isPositive = Number(currentTicker.pctChange || 0) >= 0;
  const numericHeight = Math.max(240, Number(height) || 380);

  return (
    <div
      className="w-full rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 sm:p-4 space-y-3"
      dir="rtl"
      data-testid="aurax-binance-chart-suite"
    >
      {/* شريط العملات والأسعار المباشرة الخاص بتصميم المنصة */}
      {showCoinBar && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="font-heading font-extrabold text-base mono text-[var(--ax-text)]">
                {activePair.replace(/USDT$/, "")}
                <span className="text-xs text-[var(--ax-text3)] font-normal">/USDT</span>
              </span>

              <span className="font-mono font-extrabold text-lg text-[var(--ax-text)]">
                {formatLivePrice(displayPrice)}
              </span>

              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-extrabold mono ${
                  isPositive
                    ? "bg-[var(--ax-green)]/15 text-green"
                    : "bg-[var(--ax-red)]/15 text-red"
                }`}
              >
                {isPositive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {isPositive ? "+" : ""}
                {Number(currentTicker.pctChange || 0).toFixed(2)}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border ${
                  wsConnected
                    ? "bg-[var(--ax-green)]/10 text-green border-[var(--ax-green)]/30"
                    : "bg-[var(--ax-amber)]/10 text-[var(--ax-amber)] border-[var(--ax-amber)]/30"
                }`}
              >
                {wsConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
                {wsConnected ? "Binance مباشر" : "جارٍ المزامنة"}
              </span>

              <div className="relative w-36 sm:w-44">
                <Search
                  size={13}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث عملة..."
                  data-testid="binance-coin-search"
                  className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-1.5 pr-8 pl-2.5 text-xs outline-none focus:border-[var(--ax-amber)]"
                />
              </div>
            </div>
          </div>

          {/* شريط أزرار العملات والأسعار المتناسق مع المنصة */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {filteredCoins.map((sym) => {
              const t = tickersMap[sym];
              const active = sym === activePair;
              const pct = Number(t?.pctChange || 0);
              const px = Number(t?.price || 0);

              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleChoosePair(sym)}
                  data-testid={`coin-chip-${sym}`}
                  className={`shrink-0 px-3 py-1.5 rounded-xl border text-right transition flex items-center gap-2 ${
                    active
                      ? "btn-gold text-[#1E2329] border-transparent font-extrabold"
                      : "bg-[var(--ax-s2)] border-[var(--ax-border)] text-[var(--ax-text)] hover:bg-[var(--ax-s3)]"
                  }`}
                >
                  <span className="font-heading text-xs font-extrabold mono">
                    {sym.replace(/USDT$/, "")}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      active ? "text-[#1E2329]" : "text-[var(--ax-text2)]"
                    }`}
                  >
                    {formatLivePrice(px)}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-extrabold ${
                      active
                        ? "text-[#1E2329]"
                        : pct >= 0
                        ? "text-green"
                        : "text-red"
                    }`}
                  >
                    {pct >= 0 ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* شريط الفريمات ومعلومات الشمعة الخاصة بتصميم المنصة */}
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--ax-border)]/70">
          <div className="flex items-center gap-1 overflow-x-auto">
            <span className="text-[11px] text-[var(--ax-text3)] ml-1 flex items-center gap-1 shrink-0">
              <Activity size={13} className="text-[var(--ax-amber)]" /> الفريم:
            </span>
            {TIMEFRAMES.map((tf) => {
              const selected = activeTf === tf.binance;
              return (
                <button
                  key={tf.label}
                  type="button"
                  onClick={() => handleChooseTf(tf.binance, tf.label)}
                  data-testid={`tf-chip-${tf.label}`}
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold mono transition shrink-0 ${
                    selected
                      ? "btn-gold text-[#1E2329]"
                      : "bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-[var(--ax-text)] hover:bg-[var(--ax-s3)]"
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          {hoveredCandle && (
            <div className="flex items-center gap-3 text-[11px] mono text-[var(--ax-text2)] bg-[var(--ax-s2)] px-2.5 py-1 rounded-xl border border-[var(--ax-border)]">
              <span>O: {formatLivePrice(hoveredCandle[1])}</span>
              <span className="text-green">H: {formatLivePrice(hoveredCandle[2])}</span>
              <span className="text-red">L: {formatLivePrice(hoveredCandle[3])}</span>
              <span>C: {formatLivePrice(hoveredCandle[4])}</span>
            </div>
          )}
        </div>
      )}

      {/* منطقة رسم الشموع الحية من Binance */}
      <div
        className="relative w-full rounded-xl overflow-hidden bg-[var(--ax-bg)] border border-[var(--ax-border)]"
        style={{ height: numericHeight }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {chartLoading && !visibleCandles.length ? (
          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--ax-text3)]">
            جاري تحميل شموع {activePair} المباشرة من Binance…
          </div>
        ) : !chartGeometry ? (
          <div className="w-full h-full flex items-center justify-center text-xs text-[var(--ax-text3)]">
            لا توجد بيانات شموع متاحة حالياً
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${chartGeometry.W} ${chartGeometry.H}`}
            width="100%"
            height={numericHeight}
            preserveAspectRatio="none"
            style={{ display: "block" }}
          >
            {chartGeometry.grid.map((g, idx) => (
              <g key={idx}>
                <line
                  x1={chartGeometry.padL}
                  y1={g.y}
                  x2={chartGeometry.W - chartGeometry.padR}
                  y2={g.y}
                  stroke="rgba(148,163,184,0.14)"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <text
                  x={chartGeometry.W - chartGeometry.padR + 6}
                  y={g.y + 3}
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatLivePrice(g.val)}
                </text>
              </g>
            ))}

            {visibleCandles.map((d, i) => {
              const [, o, h, l, c] = d;
              const openNum = Number(o);
              const highNum = Number(h);
              const lowNum = Number(l);
              const closeNum = Number(c);
              const xCenter = chartGeometry.padL + i * chartGeometry.cw + chartGeometry.cw / 2;
              const up = closeNum >= openNum;
              const color = up ? "#00C076" : "#FF3B5C";
              const yOpen = chartGeometry.yOf(openNum);
              const yClose = chartGeometry.yOf(closeNum);
              const boxTop = Math.min(yOpen, yClose);
              const boxHeight = Math.max(1.5, Math.abs(yClose - yOpen));

              return (
                <g
                  key={d[0] || i}
                  onMouseEnter={() => setHoverIdx(i)}
                  style={{ cursor: "crosshair" }}
                >
                  <line
                    x1={xCenter}
                    y1={chartGeometry.yOf(highNum)}
                    x2={xCenter}
                    y2={chartGeometry.yOf(lowNum)}
                    stroke={color}
                    strokeWidth="1.2"
                  />
                  <rect
                    x={xCenter - chartGeometry.bodyW / 2}
                    y={boxTop}
                    width={chartGeometry.bodyW}
                    height={boxHeight}
                    fill={color}
                    rx="1"
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
