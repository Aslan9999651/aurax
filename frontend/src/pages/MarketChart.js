import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { getSavedAppTheme } from "../App";
import {
  ChevronDown,
  ArrowRight,
  Star,
  Bell,
  History,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  TrendingUp,
  Layers,
  X,
  Search,
} from "lucide-react";
import { toast } from "sonner";

const TIMEFRAMES = [
  { id: "الخط", label: "الخط", count: 68, volScale: 0.0045, stepMs: 2 * 60 * 1000 },
  { id: "15m", label: "15m", count: 72, volScale: 0.0085, stepMs: 15 * 60 * 1000 },
  { id: "1h", label: "1h", count: 72, volScale: 0.015, stepMs: 60 * 60 * 1000 },
  { id: "4h", label: "4h", count: 72, volScale: 0.025, stepMs: 4 * 60 * 60 * 1000 },
  { id: "1D", label: "1D", count: 72, volScale: 0.042, stepMs: 24 * 60 * 60 * 1000 },
  { id: "أسبوع", label: "أسبوع", count: 64, volScale: 0.075, stepMs: 7 * 24 * 60 * 60 * 1000 },
  { id: "المزيد", label: "المزيد", count: 72, volScale: 0.015, stepMs: 60 * 60 * 1000 },
];

const BOTTOM_INDICATORS = ["OBV", "WR", "RSI", "KDJ", "MACD", "VOL"];
const OVERLAY_INDICATORS = ["SAR", "BOLL", "EMA", "MA"];

function hashSymbolSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 10000;
}

function formatAxisTime(ts, timeframe) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "--:--";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  if (timeframe === "1D" || timeframe === "أسبوع") {
    return `${mm}-${dd}`;
  }
  return `${mm}-${dd} ${hh}:${min}`;
}

function buildChartSeries(basePrice, timeframe, symbolKey, liveTickPrice) {
  const safeBase =
    Number.isFinite(Number(basePrice)) && Number(basePrice) > 0 ? Number(basePrice) : 59.1;
  const liveTarget =
    Number.isFinite(Number(liveTickPrice)) && Number(liveTickPrice) > 0
      ? Number(liveTickPrice)
      : safeBase;

  const tfConfig = TIMEFRAMES.find((t) => t.id === timeframe) || TIMEFRAMES[1];
  const volScale = tfConfig.volScale;
  const total = tfConfig.count;
  const seed = hashSymbolSeed(`${symbolKey}-${timeframe}`);

  let price = safeBase * (1 + Math.sin(seed * 0.13) * volScale * 4.2);
  const items = [];
  const nowMs = Date.now();

  for (let i = 0; i < total; i++) {
    const phase = i + seed * 0.37;
    const waveA = Math.sin(phase * 0.58) * 0.62;
    const waveB = Math.cos(phase * 0.29) * 0.42;
    const trendWave = Math.sin((i / Math.max(1, total)) * Math.PI * 2 + (seed % 7)) * 0.25;

    const open = price;
    const deltaPct = (waveA + waveB + trendWave) * volScale;
    const close = Math.max(0.0001, open * (1 + deltaPct));

    const upperFactor = (0.25 + Math.abs(Math.sin(phase * 1.37)) * 0.75) * volScale * 0.65;
    const lowerFactor = (0.25 + Math.abs(Math.cos(phase * 1.13)) * 0.75) * volScale * 0.65;

    const high = Math.max(open, close) * (1 + upperFactor);
    const low = Math.max(0.0001, Math.min(open, close) * (1 - lowerFactor));
    const ts = nowMs - (total - 1 - i) * tfConfig.stepMs;

    items.push({ index: i, open, close, high, low, ts });
    price = close;
  }

  if (items.length > 0) {
    const last = items[items.length - 1];
    const prevClose = items.length > 1 ? items[items.length - 2].close : last.open;
    last.open = prevClose;
    last.close = liveTarget;
    last.high = Math.max(last.high, last.open, liveTarget);
    last.low = Math.max(0.0001, Math.min(last.low, last.open, liveTarget));
    last.ts = nowMs;
  }

  return items;
}

export default function MarketChart() {
  const { markets } = useCrypto();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const querySymbol = (searchParams.get("symbol") || "SOL").toUpperCase();
  const queryMode = searchParams.get("mode") === "depth" ? "depth" : "candles";

  const [themeMode, setThemeMode] = useState(() => getSavedAppTheme());
  const [selectedSymbol, setSelectedSymbol] = useState(querySymbol);
  const [topTab, setTopTab] = useState("markets");
  const [timeframe, setTimeframe] = useState("15m");
  const [viewMode, setViewMode] = useState(queryMode);
  const [depthSubTab, setDepthSubTab] = useState("depth");
  const [activeIndicator, setActiveIndicator] = useState("MA");
  const [isFavorite, setIsFavorite] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [stepSize, setStepSize] = useState("0.01");
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [tickPulse, setTickPulse] = useState(0);

  useEffect(() => {
    const syncTheme = (e) => {
      const next =
        e?.detail === "light" || e?.detail === "dark" ? e.detail : getSavedAppTheme();
      setThemeMode(next);
    };
    syncTheme();
    window.addEventListener("aurax-theme-change", syncTheme);
    return () => window.removeEventListener("aurax-theme-change", syncTheme);
  }, []);

  useEffect(() => {
    setSelectedSymbol(querySymbol);
  }, [querySymbol]);

  useEffect(() => {
    setViewMode(queryMode);
  }, [queryMode]);

  const selectedCoin = useMemo(() => {
    const found = (markets || []).find(
      (m) => (m.symbol || "").toUpperCase() === selectedSymbol.toUpperCase()
    );
    return (
      found || {
        id: selectedSymbol.toLowerCase(),
        symbol: selectedSymbol.toLowerCase(),
        name: selectedSymbol,
        live_price: 59.1,
        price_change_percentage_24h: 0.54,
      }
    );
  }, [markets, selectedSymbol]);

  const rawPrice = Number(selectedCoin?.live_price ?? selectedCoin?.current_price);
  const baseMarketPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 59.1;

  // نبضة سعرية حية تتفاعل مع تغير السعر الحقيقي أو حركة السوق اللحظية
  useEffect(() => {
    setTickPulse(0);
  }, [baseMarketPrice, selectedSymbol, timeframe]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTickPulse((p) => (p + 1) % 1000);
    }, 1200);
    return () => clearInterval(timer);
  }, []);

  const livePrice = useMemo(() => {
    const microOscillation =
      Math.sin(tickPulse * 1.15 + hashSymbolSeed(selectedSymbol)) * 0.0008;
    const computed = baseMarketPrice * (1 + microOscillation);
    return Number.isFinite(computed) && computed > 0 ? computed : baseMarketPrice;
  }, [baseMarketPrice, tickPulse, selectedSymbol]);

  const chg = Number(selectedCoin?.price_change_percentage_24h ?? 0.54);
  const symbolUpper = (selectedCoin?.symbol || "SOL").toUpperCase();

  const decimals = useMemo(() => {
    if (stepSize === "1") return 0;
    if (stepSize === "0.1") return 1;
    if (livePrice >= 10) return 2;
    if (livePrice >= 1) return 3;
    return 4;
  }, [stepSize, livePrice]);

  const high24h = Math.max(Number(selectedCoin?.high_24h) || livePrice * 1.033, livePrice);
  const low24h = Math.min(Number(selectedCoin?.low_24h) || livePrice * 0.993, livePrice);

  const candles = useMemo(
    () => buildChartSeries(baseMarketPrice, timeframe, symbolUpper, livePrice),
    [baseMarketPrice, timeframe, symbolUpper, livePrice]
  );

  const chartSpacing = useMemo(() => {
    const total = Math.max(1, candles.length);
    const plotWidth = 366;
    const stepX = plotWidth / total;
    const bodyWidth = Math.max(2.2, Math.min(5.2, stepX * 0.66));
    return { stepX, bodyWidth };
  }, [candles.length]);

  const peakCandle = useMemo(
    () =>
      candles.reduce(
        (max, c) => (c.high > max.high ? c : max),
        candles[0] || { high: livePrice * 1.04, index: 8 }
      ),
    [candles, livePrice]
  );

  const troughCandle = useMemo(
    () =>
      candles.reduce(
        (min, c) => (c.low < min.low ? c : min),
        candles[0] || { low: livePrice * 0.99, index: 66 }
      ),
    [candles, livePrice]
  );

  const yMax = Math.max(peakCandle.high * 1.01, livePrice * 1.025);
  const yMin = Math.max(0.0001, Math.min(troughCandle.low * 0.99, livePrice * 0.975));
  const ySpan = Math.max(yMax - yMin, 0.0001);

  const toY = (val) => 14 + ((yMax - val) / ySpan) * 242;

  const stepNum = Number(stepSize) || 0.01;

  const depthRows = useMemo(() => {
    const bidSizes = [
      "200.133",
      "171.654",
      "1.617K",
      "951.519",
      "903.421",
      "596.583",
      "958.453",
      "1.912K",
      "3.721K",
      "0.423",
    ];
    const askSizes = [
      "229.962",
      "843.416",
      "798.103",
      "792.448",
      "775.030",
      "1.794K",
      "3.685K",
      "0.508",
      "1.906K",
      "245.461",
    ];

    return Array.from({ length: 10 }, (_, idx) => ({
      bidSize: bidSizes[idx],
      bidPrice: Math.max(0.0001, livePrice - idx * stepNum).toFixed(decimals),
      askPrice: (livePrice + (idx + 1) * stepNum).toFixed(decimals),
      askSize: askSizes[idx],
    }));
  }, [livePrice, stepNum, decimals]);

  const recentTrades = useMemo(
    () =>
      Array.from({ length: 10 }, (_, idx) => {
        const isBuy = idx % 2 === 0;
        const delta = ((idx - 4) * stepNum) / 2;
        return {
          id: idx,
          side: isBuy ? "شراء" : "بيع",
          isBuy,
          price: Math.max(0.0001, livePrice + delta).toFixed(decimals),
          amount: (12.4 + idx * 7.85).toFixed(2),
          time: `16:0${idx}:1${idx}`,
        };
      }),
    [livePrice, stepNum, decimals]
  );

  const filteredMarkets = useMemo(
    () =>
      (markets || []).filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [markets, searchQuery]
  );

  const handleSelectSymbol = (sym) => {
    const upper = (sym || "SOL").toUpperCase();
    setSelectedSymbol(upper);
    navigate(`/chart?symbol=${upper}&mode=${viewMode}`, { replace: true });
    setShowCoinModal(false);
    setSearchQuery("");
  };

  const gridLineStroke = themeMode === "light" ? "#E5E7EB" : "#111720";
  const axisTextFill = themeMode === "light" ? "#64748B" : "#6d7785";
  const extLabelFill = themeMode === "light" ? "#334155" : "#e2e8f0";
  const lineSeriesStroke = themeMode === "light" ? "#0284C7" : "#38bdf8";

  const linePoints = useMemo(
    () =>
      candles
        .map((c) => {
          const x = 8 + c.index * chartSpacing.stepX + chartSpacing.bodyWidth / 2;
          const y = toY(c.close);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" "),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candles, chartSpacing, yMax, yMin]
  );

  const timeLabels = useMemo(() => {
    if (!candles.length) return [];
    const first = candles[0];
    const mid = candles[Math.floor(candles.length / 2)];
    const last = candles[candles.length - 1];
    return [
      { x: 45, text: formatAxisTime(first.ts, timeframe) },
      { x: 195, text: formatAxisTime(mid.ts, timeframe) },
      { x: 335, text: formatAxisTime(last.ts, timeframe) },
    ];
  }, [candles, timeframe]);

  return (
    <div
      dir="rtl"
      data-theme={themeMode}
      className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none transition-colors duration-200"
    >
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2">
        {/* الشريط العلوي */}
        <div className="flex items-center justify-between gap-2 py-1">
          <div className="flex items-center gap-3 text-[var(--ax-text2)]">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-1 hover:text-[var(--ax-text)]"
              title="رجوع"
            >
              <ArrowRight size={18} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === "candles" ? "depth" : "candles"))}
              className="p-1 hover:text-[var(--ax-text)]"
              title="السجل / العمق"
            >
              <History size={17} />
            </button>
            <button
              type="button"
              onClick={() => toast.info(`تنبيه السعر لزوج ${symbolUpper}/USDT قيد التفعيل`)}
              className="p-1 hover:text-[var(--ax-text)]"
              title="تنبيه السعر"
            >
              <Bell size={17} />
            </button>
            <button
              type="button"
              onClick={() => setIsFavorite((f) => !f)}
              className={`p-1 ${isFavorite ? "text-[#f5b942]" : "hover:text-[var(--ax-text)]"}`}
              title="المفضلة"
            >
              <Star size={17} fill={isFavorite ? "#f5b942" : "none"} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCoinModal(true)}
            className="flex items-center gap-1.5 font-extrabold text-lg text-[var(--ax-text)] mono"
          >
            <span>{symbolUpper}/USDT</span>
            <ChevronDown size={16} className="text-[var(--ax-text3)]" />
          </button>
        </div>

        {/* التبويبات العلوية */}
        <div className="flex items-center justify-end gap-6 border-b border-[var(--ax-border)] text-xs font-bold">
          <button
            type="button"
            onClick={() => setTopTab("data")}
            className={`pb-2 ${
              topTab === "data"
                ? "text-[var(--ax-text)] border-b-2 border-[#2563eb]"
                : "text-[var(--ax-text3)]"
            }`}
          >
            بيانات التداول
          </button>
          <button
            type="button"
            onClick={() => setTopTab("info")}
            className={`pb-2 ${
              topTab === "info"
                ? "text-[var(--ax-text)] border-b-2 border-[#2563eb]"
                : "text-[var(--ax-text3)]"
            }`}
          >
            معلومات
          </button>
          <button
            type="button"
            onClick={() => setTopTab("markets")}
            className={`pb-2 ${
              topTab === "markets"
                ? "text-[var(--ax-text)] border-b-2 border-[#2563eb]"
                : "text-[var(--ax-text3)]"
            }`}
          >
            الأسواق
          </button>
        </div>

        {/* ملخص السعر وأحجام 24 ساعة */}
        <div className="flex items-start justify-between gap-3 py-1">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] mono">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--ax-text)] font-bold">{high24h.toFixed(decimals)}</span>
              <span className="text-[var(--ax-text3)] font-sans">24 ساعة صعود</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--ax-text)] font-bold">1.303M</span>
              <span className="text-[var(--ax-text3)] font-sans">حجم 24h ({symbolUpper})</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--ax-text)] font-bold">{low24h.toFixed(decimals)}</span>
              <span className="text-[var(--ax-text3)] font-sans">24 ساعة هبوط</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--ax-text)] font-bold">77.708M</span>
              <span className="text-[var(--ax-text3)] font-sans">حجم 24 ساعة (USDT)</span>
            </div>
          </div>

          <div className="text-left shrink-0">
            <div
              className={`text-2xl font-extrabold mono ${
                chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"
              }`}
            >
              {livePrice.toFixed(decimals)}
            </div>
            <div className="text-xs mono text-[var(--ax-text2)] mt-0.5">
              ≈{livePrice.toFixed(3)} USD{" "}
              <span className={chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}>
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
            </div>
          </div>
        </div>

        {/* شريط الذكاء الاصطناعي */}
        <div className="flex items-center justify-between text-xs py-1 border-b border-[var(--ax-border)] text-[var(--ax-text2)]">
          <span className="text-[var(--ax-text3)]">أقل</span>
          <div className="flex items-center gap-1.5">
            <span>
              هل تقوم الأموال الذكية بتجميع <strong className="mono">{symbolUpper}</strong> أم بتصريفه؟
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[#0284c7] dark:text-[#38bdf8] text-[10px] font-bold">
              AI
            </span>
          </div>
        </div>

        {topTab === "info" ? (
          <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-4 space-y-2.5 text-xs">
            <div className="font-bold text-sm text-[var(--ax-text)]">
              معلومات الأصل: {selectedCoin?.name || symbolUpper} ({symbolUpper})
            </div>
            <div className="flex justify-between text-[var(--ax-text2)]">
              <span>الرمز</span>
              <span className="text-[var(--ax-text)] mono">{symbolUpper}/USDT</span>
            </div>
            <div className="flex justify-between text-[var(--ax-text2)]">
              <span>السعر الحالي</span>
              <span className="text-[var(--ax-text)] mono">${fmtPrice(livePrice)}</span>
            </div>
            <div className="flex justify-between text-[var(--ax-text2)]">
              <span>التغير خلال 24 ساعة</span>
              <span className={chg >= 0 ? "text-[#16c784] mono" : "text-[#f6465d] mono"}>
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
            </div>
          </div>
        ) : (
          <>
            {/* شريط الأطر الزمنية وأنماط العرض */}
            <div className="flex items-center justify-between gap-1 text-xs py-1 border-b border-[var(--ax-border)]">
              <div className="flex items-center gap-2 text-[var(--ax-text3)] shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === "candles" ? "depth" : "candles"))}
                  className="p-1 hover:text-[var(--ax-text)]"
                  title="تبديل العرض"
                >
                  <SlidersHorizontal size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("depth")}
                  className={`p-1 ${viewMode === "depth" ? "text-[#16c784]" : "hover:text-[var(--ax-text)]"}`}
                  title="العمق"
                >
                  <Layers size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("candles")}
                  className={`p-1 ${viewMode === "candles" ? "text-[#16c784]" : "hover:text-[var(--ax-text)]"}`}
                  title="الشموع"
                >
                  <TrendingUp size={14} />
                </button>
              </div>

              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                {TIMEFRAMES.map((tf) => {
                  const active = timeframe === tf.id && viewMode === "candles";
                  return (
                    <button
                      type="button"
                      key={tf.id}
                      onClick={() => {
                        if (tf.id === "المزيد") {
                          setViewMode((m) => (m === "candles" ? "depth" : "candles"));
                        } else {
                          setTimeframe(tf.id);
                          setViewMode("candles");
                        }
                      }}
                      className={`px-1.5 py-0.5 font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? "text-[#0284c7] dark:text-[#38bdf8] border-b-2 border-[#0284c7] dark:border-[#38bdf8]"
                          : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                      }`}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {topTab === "data" && (
              <div className="flex items-center justify-between bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-3 py-2 text-[11px] mono">
                <span className="text-[var(--ax-text2)]">المؤشر النشط: {activeIndicator}</span>
                <span className="text-[#0284c7] dark:text-[#38bdf8]">الإطار الزمني: {timeframe}</span>
              </div>
            )}

            {viewMode === "candles" ? (
              <div className="space-y-1.5">
                <div
                  className={`relative w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-md overflow-hidden ${
                    isExpanded ? "h-96" : "h-72"
                  }`}
                >
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] text-2xl font-black tracking-widest mono">
                    AURAX
                  </div>

                  <svg viewBox="0 0 430 285" className="w-full h-full">
                    {[35, 85, 135, 185, 235].map((yVal) => (
                      <line
                        key={yVal}
                        x1="0"
                        y1={yVal}
                        x2="375"
                        y2={yVal}
                        stroke={gridLineStroke}
                        strokeWidth="1"
                      />
                    ))}

                    {(() => {
                      const px = 8 + peakCandle.index * chartSpacing.stepX;
                      const py = toY(peakCandle.high);
                      return (
                        <g>
                          <line
                            x1={px + 2}
                            y1={py}
                            x2={Math.min(350, px + 28)}
                            y2={py}
                            stroke="#94a3b8"
                            strokeWidth="1"
                          />
                          <text
                            x={Math.min(353, px + 31)}
                            y={py + 3.5}
                            fill={extLabelFill}
                            fontSize="9.5"
                            className="mono"
                          >
                            {peakCandle.high.toFixed(decimals)}
                          </text>
                        </g>
                      );
                    })()}

                    {(() => {
                      const lx = 8 + troughCandle.index * chartSpacing.stepX;
                      const ly = toY(troughCandle.low);
                      return (
                        <g>
                          <text
                            x={Math.max(12, lx - 34)}
                            y={ly + 3.5}
                            fill={extLabelFill}
                            fontSize="9.5"
                            className="mono"
                          >
                            {troughCandle.low.toFixed(decimals)}
                          </text>
                          <line
                            x1={Math.max(8, lx - 4)}
                            y1={ly}
                            x2={lx + 2}
                            y2={ly}
                            stroke="#94a3b8"
                            strokeWidth="1"
                          />
                        </g>
                      );
                    })()}

                    {timeframe === "الخط" ? (
                      <polyline
                        fill="none"
                        stroke={lineSeriesStroke}
                        strokeWidth="1.8"
                        points={linePoints}
                      />
                    ) : (
                      candles.map((c) => {
                        const x = 8 + c.index * chartSpacing.stepX;
                        const yHigh = toY(c.high);
                        const yLow = toY(c.low);
                        const yOpen = toY(c.open);
                        const yClose = toY(c.close);
                        const isBull = c.close >= c.open;
                        const color = isBull ? "#16c784" : "#f6465d";
                        const bodyTop = Math.min(yOpen, yClose);
                        const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
                        const centerX = x + chartSpacing.bodyWidth / 2;

                        return (
                          <g key={c.index}>
                            <line
                              x1={centerX}
                              y1={yHigh}
                              x2={centerX}
                              y2={yLow}
                              stroke={color}
                              strokeWidth="1.1"
                            />
                            <rect
                              x={x}
                              y={bodyTop}
                              width={chartSpacing.bodyWidth}
                              height={bodyH}
                              fill={color}
                              rx="0.4"
                            />
                          </g>
                        );
                      })
                    )}

                    {(() => {
                      const curY = toY(livePrice);
                      const badgeFill = chg >= 0 ? "#16c784" : "#f6465d";
                      return (
                        <g>
                          <line
                            x1="0"
                            y1={curY}
                            x2="375"
                            y2={curY}
                            stroke={badgeFill}
                            strokeDasharray="3 3"
                            strokeWidth="1"
                          />
                          <rect
                            x="377"
                            y={curY - 12}
                            width="50"
                            height="22"
                            rx="2"
                            fill={badgeFill}
                          />
                          <text
                            x="402"
                            y={curY - 1}
                            textAnchor="middle"
                            fill="#05110c"
                            fontSize="9"
                            fontWeight="bold"
                          >
                            {livePrice.toFixed(decimals)}
                          </text>
                          <text
                            x="402"
                            y={curY + 8}
                            textAnchor="middle"
                            fill="#05110c"
                            fontSize="8"
                            fontWeight="bold"
                          >
                            {timeframe}
                          </text>
                        </g>
                      );
                    })()}

                    {[0, 1, 2, 3, 4].map((step) => {
                      const priceLabel = yMax - (ySpan * step) / 4;
                      const yPos = 22 + step * 56;
                      return (
                        <text
                          key={step}
                          x="380"
                          y={yPos}
                          fill={axisTextFill}
                          fontSize="9"
                          className="mono"
                        >
                          {priceLabel.toFixed(decimals)}
                        </text>
                      );
                    })}

                    {timeLabels.map((lbl, i) => (
                      <text
                        key={i}
                        x={lbl.x}
                        y="278"
                        textAnchor="middle"
                        fill={axisTextFill}
                        fontSize="9"
                        className="mono"
                      >
                        {lbl.text}
                      </text>
                    ))}
                  </svg>

                  <button
                    type="button"
                    onClick={() => setIsExpanded((e) => !e)}
                    className="absolute bottom-7 left-2 p-1.5 rounded bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                    title="توسيع الشارت"
                  >
                    {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  </button>
                </div>

                {/* شريط المؤشرات الفنية */}
                <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[10px] mono pt-1 border-t border-[var(--ax-border)]">
                  <div className="flex items-center gap-2.5 shrink-0">
                    {BOTTOM_INDICATORS.map((ind) => (
                      <button
                        type="button"
                        key={ind}
                        onClick={() => setActiveIndicator(ind)}
                        className={
                          activeIndicator === ind
                            ? "text-[#0284c7] dark:text-[#38bdf8] font-bold"
                            : "text-[var(--ax-text3)]"
                        }
                      >
                        {ind}
                      </button>
                    ))}
                  </div>
                  <span className="text-[var(--ax-border)]">|</span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {OVERLAY_INDICATORS.map((ind) => (
                      <button
                        type="button"
                        key={ind}
                        onClick={() => setActiveIndicator(ind)}
                        className={
                          activeIndicator === ind
                            ? "text-[#0284c7] dark:text-[#38bdf8] font-bold"
                            : "text-[var(--ax-text3)]"
                        }
                      >
                        {ind}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-end gap-5 text-xs font-bold border-b border-[var(--ax-border)] pb-1.5">
                  <button
                    type="button"
                    onClick={() => setDepthSubTab("trades")}
                    className={
                      depthSubTab === "trades"
                        ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-text)] pb-1"
                        : "text-[var(--ax-text3)] pb-1"
                    }
                  >
                    التداولات
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepthSubTab("depth")}
                    className={
                      depthSubTab === "depth"
                        ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-text)] pb-1"
                        : "text-[var(--ax-text3)] pb-1"
                    }
                  >
                    عمق
                  </button>
                </div>

                {depthSubTab === "depth" ? (
                  <>
                    <div className="flex items-center justify-center gap-6 text-[11px]">
                      <span className="flex items-center gap-1.5 text-[var(--ax-text2)]">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#16c784] inline-block" /> شراء
                      </span>
                      <span className="flex items-center gap-1.5 text-[var(--ax-text2)]">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f6465d] inline-block" /> بيع
                      </span>
                    </div>

                    <div className="w-full h-44 bg-[var(--ax-s1)] rounded-md border border-[var(--ax-border)] relative overflow-hidden">
                      <svg viewBox="0 0 430 165" className="w-full h-full">
                        <polygon
                          points="5,142 52,135 52,102 108,102 108,85 152,85 152,98 188,98 188,125 212,142 5,142"
                          fill="rgba(22, 199, 132, 0.25)"
                          stroke="#16c784"
                          strokeWidth="1.5"
                        />
                        <polygon
                          points="216,142 238,118 274,118 274,92 318,92 318,62 356,62 356,42 385,42 385,142 216,142"
                          fill="rgba(246, 70, 93, 0.25)"
                          stroke="#f6465d"
                          strokeWidth="1.5"
                        />

                        {["48.174K", "38.579K", "28.985K", "19.390K", "9.795K"].map(
                          (volLbl, idx) => (
                            <text
                              key={volLbl}
                              x="424"
                              y={20 + idx * 28}
                              textAnchor="end"
                              fill={axisTextFill}
                              fontSize="9.5"
                              className="mono"
                            >
                              {volLbl}
                            </text>
                          )
                        )}

                        <text x="12" y="158" fill={axisTextFill} fontSize="10" className="mono">
                          {(livePrice * 0.973).toFixed(decimals)}
                        </text>
                        <text
                          x="188"
                          y="158"
                          textAnchor="end"
                          fill="#16c784"
                          fontSize="10"
                          fontWeight="bold"
                          className="mono"
                        >
                          {Math.max(0.0001, livePrice - stepNum * 2).toFixed(decimals)}
                        </text>
                        <text
                          x="234"
                          y="158"
                          textAnchor="start"
                          fill="#f6465d"
                          fontSize="10"
                          fontWeight="bold"
                          className="mono"
                        >
                          {(livePrice + stepNum).toFixed(decimals)}
                        </text>
                        <text x="422" y="158" textAnchor="end" fill={axisTextFill} fontSize="10" className="mono">
                          {(livePrice * 1.024).toFixed(decimals)}
                        </text>
                      </svg>
                    </div>

                    <div className="space-y-1 pt-1">
                      <div className="grid grid-cols-4 text-[11px] text-[var(--ax-text3)] pb-1">
                        <div className="text-right font-bold text-[var(--ax-text2)]">شراء</div>
                        <div className="text-center font-bold text-[var(--ax-text2)]">بيع</div>
                        <div className="text-right"></div>
                        <div className="text-left">
                          <button
                            type="button"
                            onClick={() =>
                              setStepSize((s) =>
                                s === "0.01" ? "0.1" : s === "0.1" ? "1" : "0.01"
                              )
                            }
                            className="px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[var(--ax-text)] mono font-bold inline-flex items-center gap-1"
                          >
                            <span>{stepSize}</span>
                            <ChevronDown size={11} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 text-[11px] text-[var(--ax-text3)] pb-1 border-b border-[var(--ax-border)]">
                        <div className="text-right">المبلغ({symbolUpper})</div>
                        <div className="text-center">السعر(USDT)</div>
                        <div className="text-center">السعر(USDT)</div>
                        <div className="text-left">المبلغ({symbolUpper})</div>
                      </div>

                      <div className="space-y-1 mono text-xs">
                        {depthRows.map((row, idx) => (
                          <div key={idx} className="grid grid-cols-4 items-center py-0.5">
                            <span className="text-right text-[var(--ax-text2)]">{row.bidSize}</span>
                            <span className="text-center text-[#16c784] font-bold">
                              {row.bidPrice}
                            </span>
                            <span className="text-center text-[#f6465d] font-bold">
                              {row.askPrice}
                            </span>
                            <span className="text-left text-[var(--ax-text2)]">{row.askSize}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 mono text-xs">
                    <div className="grid grid-cols-3 text-[11px] text-[var(--ax-text3)] pb-1 border-b border-[var(--ax-border)]">
                      <div className="text-right">السعر(USDT)</div>
                      <div className="text-center">الكمية({symbolUpper})</div>
                      <div className="text-left">الوقت</div>
                    </div>
                    {recentTrades.map((tr) => (
                      <div key={tr.id} className="grid grid-cols-3 items-center py-1">
                        <span
                          className={`text-right font-bold ${
                            tr.isBuy ? "text-[#16c784]" : "text-[#f6465d]"
                          }`}
                        >
                          {tr.price}
                        </span>
                        <span className="text-center text-[var(--ax-text2)]">{tr.amount}</span>
                        <span className="text-left text-[var(--ax-text3)]">{tr.time}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* الشريط السفلي للتداول */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-[var(--ax-s1)]/95 backdrop-blur border-t border-[var(--ax-border)] px-3 py-2.5">
        <div className="max-w-[540px] mx-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(`/spot?symbol=${symbolUpper}&side=sell`)}
            className="flex-1 py-3 rounded-full bg-[#f6465d] hover:bg-[#ff556d] text-white font-extrabold text-sm transition-all"
          >
            بيع
          </button>

          <button
            type="button"
            onClick={() => navigate(`/spot?symbol=${symbolUpper}&side=buy`)}
            className="flex-1 py-3 rounded-full bg-[#16c784] hover:bg-[#19d68f] text-[#05120c] font-extrabold text-sm transition-all"
          >
            شراء
          </button>

          <button
            type="button"
            onClick={() => navigate(`/spot?symbol=${symbolUpper}`)}
            className="flex flex-col items-center justify-center px-2 text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
          >
            <span className="w-5 h-5 rounded-full border border-[var(--ax-text3)] flex items-center justify-center text-xs font-bold">
              +
            </span>
            <span className="text-[10px] mt-0.5">سريع</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
            className="flex flex-col items-center justify-center px-2 text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
          >
            <span className="text-sm leading-none">📄</span>
            <span className="text-[10px] mt-0.5 whitespace-nowrap">العقود الآجلة</span>
          </button>
        </div>
      </div>

      {/* نافذة اختيار العملة */}
      {showCoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowCoinModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-md p-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-[var(--ax-text)]">اختر زوج الرسم البياني</h3>
              <button
                type="button"
                onClick={() => setShowCoinModal(false)}
                className="p-1 text-[var(--ax-text3)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]"
              />
              <input
                type="text"
                placeholder="ابحث عن عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none text-[var(--ax-text)]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]">
              {filteredMarkets.map((m) => {
                const mChg = Number(m.price_change_percentage_24h || 0);
                return (
                  <button
                    type="button"
                    key={m.id || m.symbol}
                    onClick={() => handleSelectSymbol(m.symbol)}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image && (
                        <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />
                      )}
                      <span className="font-bold text-sm text-[var(--ax-text)] mono">
                        {(m.symbol || "").toUpperCase()}/USDT
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div className="text-[var(--ax-text)]">${fmtPrice(m.live_price)}</div>
                      <div className={mChg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}>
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
      )}
    </div>
  );
}
