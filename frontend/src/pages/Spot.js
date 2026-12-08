import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import {
  ChevronDown,
  X,
  Search,
  ClipboardList,
  CandlestickChart,
  MoreHorizontal,
  Plus,
  Minus,
  ChevronUp,
  SlidersHorizontal,
  Info,
  Maximize2,
  Minimize2,
} from "lucide-react";

const TIMEFRAMES = ["الخط", "15m", "1h", "4h", "1D", "أسبوع"];
const INDICATORS = ["OBV", "WR", "RSI", "KDJ", "MACD", "VOL", "SAR", "BOLL", "EMA", "MA"];

function buildSpotCandles(basePrice, timeframe) {
  const safeBase = Number(basePrice) > 0 ? Number(basePrice) : 59.1;
  const tfMultiplier =
    timeframe === "15m"
      ? 0.006
      : timeframe === "1h"
      ? 0.011
      : timeframe === "4h"
      ? 0.02
      : timeframe === "1D"
      ? 0.036
      : timeframe === "أسبوع"
      ? 0.065
      : 0.004;

  const count = 58;
  let current = safeBase * (1 + tfMultiplier * 5.2);
  const candles = [];

  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.48) * 0.7 + Math.cos(i * 0.23) * 0.45;
    const trend = i < 10 ? 0.14 : i < 24 ? -0.26 : i < 42 ? -0.05 : -0.16;
    const open = current;
    const close = Math.max(0.0001, open * (1 + (wave + trend) * tfMultiplier));
    const high = Math.max(open, close) * (1 + Math.abs(Math.sin(i * 1.25)) * tfMultiplier * 0.5);
    const low = Math.min(open, close) * (1 - Math.abs(Math.cos(i * 0.85)) * tfMultiplier * 0.5);

    candles.push({
      index: i,
      open,
      close,
      high,
      low,
      volume: Math.round(250 + Math.abs(Math.sin(i * 0.91)) * 1400),
    });

    current = close;
  }

  if (candles.length > 0) {
    const last = candles[candles.length - 1];
    last.close = safeBase;
    last.high = Math.max(last.high, last.open, safeBase);
    last.low = Math.min(last.low, last.open, safeBase);
  }

  return candles;
}

export default function Spot() {
  const { markets } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets?.[0] || {
      id: "solana",
      symbol: "sol",
      name: "Solana",
      live_price: 59.1,
      price_change_percentage_24h: 0.52,
    }
  );

  const [side, setSide] = useState("buy"); // buy | sell
  const [orderType, setOrderType] = useState("Limit"); // Limit | Market
  const [amount, setAmount] = useState("");
  const [totalUsdtInput, setTotalUsdtInput] = useState("");
  const [priceInput, setPriceInput] = useState("59.08");
  const [sliderPct, setSliderPct] = useState(0);
  const [tpSlChecked, setTpSlChecked] = useState(false);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [orderBookStep, setOrderBookStep] = useState("0.01");

  // Chart & Depth Section State
  const [chartExpanded, setChartExpanded] = useState(false);
  const [chartSubTab, setChartSubTab] = useState("chart"); // chart | info | data
  const [chartMode, setChartMode] = useState("candles"); // candles | depth | trades
  const [timeframe, setTimeframe] = useState("15m");
  const [activeIndicator, setActiveIndicator] = useState("MA");
  const [fullScreenChart, setFullScreenChart] = useState(false);

  // Modals & Bottom Tabs
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open"); // open | positions | strategies
  const [openOrders, setOpenOrders] = useState([]);
  const [executedTrades, setExecutedTrades] = useState([]);

  useEffect(() => {
    if (markets?.length) {
      setSelectedCoin((prev) => {
        const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
        return updated || markets[0];
      });
    }
  }, [markets]);

  const currentPrice = Number(selectedCoin?.live_price || 59.1);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "SOL").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT || 0);
  const availableCoin = Number(user?.balances?.[symbolUpper] || 0);

  const high24h = currentPrice * 1.033;
  const low24h = currentPrice * 0.993;
  const vol24hCoin = "1.303M";
  const vol24hUsdt = "77.708M";

  useEffect(() => {
    if (currentPrice > 0) {
      setPriceInput(currentPrice.toFixed(currentPrice >= 100 ? 2 : 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper]);

  const filteredMarkets = useMemo(
    () =>
      (markets || []).filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [markets, searchQuery]
  );

  const asks = useMemo(
    () =>
      [
        { price: currentPrice * 1.001, amount: 1750.749 },
        { price: currentPrice * 1.0008, amount: 1111.378 },
        { price: currentPrice * 1.0007, amount: 1794.985 },
        { price: currentPrice * 1.0005, amount: 775.03 },
        { price: currentPrice * 1.0003, amount: 733.73 },
        { price: currentPrice * 1.0002, amount: 326.682 },
        { price: currentPrice * 1.0, amount: 186.478 },
      ].reverse(),
    [currentPrice]
  );

  const bids = useMemo(
    () => [
      { price: currentPrice * 0.9998, amount: 156.871 },
      { price: currentPrice * 0.9997, amount: 898.886 },
      { price: currentPrice * 0.9995, amount: 616.612 },
      { price: currentPrice * 0.9993, amount: 1374.011 },
      { price: currentPrice * 0.9992, amount: 951.519 },
      { price: currentPrice * 0.999, amount: 903.421 },
      { price: currentPrice * 0.9988, amount: 596.583 },
    ],
    [currentPrice]
  );

  const candles = useMemo(() => buildSpotCandles(currentPrice, timeframe), [currentPrice, timeframe]);
  const maxHigh = useMemo(() => Math.max(...candles.map((c) => c.high), currentPrice * 1.02), [candles, currentPrice]);
  const minLow = useMemo(() => Math.min(...candles.map((c) => c.low), currentPrice * 0.98), [candles, currentPrice]);
  const priceSpan = Math.max(maxHigh - minLow, 0.0001);

  const highestCandle = useMemo(
    () => candles.reduce((a, b) => (b.high > a.high ? b : a), candles[0] || { high: currentPrice }),
    [candles, currentPrice]
  );
  const lowestCandle = useMemo(
    () => candles.reduce((a, b) => (b.low < a.low ? b : a), candles[0] || { low: currentPrice }),
    [candles, currentPrice]
  );

  const execPrice = orderType === "Limit" ? parseFloat(priceInput) || currentPrice : currentPrice;

  const handlePercentFill = (pct) => {
    setSliderPct(pct);
    if (side === "buy") {
      if (!availableUsdt || availableUsdt <= 0) {
        toast.error("رصيد USDT المتاح 0.00");
        return;
      }
      if (execPrice > 0) {
        const usdtAlloc = (availableUsdt * pct) / 100;
        const qty = usdtAlloc / execPrice;
        setAmount(qty.toFixed(4));
        setTotalUsdtInput(usdtAlloc.toFixed(2));
      }
    } else {
      if (!availableCoin || availableCoin <= 0) {
        toast.error(`رصيد ${symbolUpper} المتاح 0.00`);
        return;
      }
      const coinAlloc = (availableCoin * pct) / 100;
      setAmount(coinAlloc.toFixed(4));
      setTotalUsdtInput((coinAlloc * execPrice).toFixed(2));
    }
  };

  const handleAmountChange = (val) => {
    setAmount(val);
    setSliderPct(0);
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0 && execPrice > 0) {
      setTotalUsdtInput((num * execPrice).toFixed(2));
    } else {
      setTotalUsdtInput("");
    }
  };

  const handleTotalChange = (val) => {
    setTotalUsdtInput(val);
    setSliderPct(0);
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0 && execPrice > 0) {
      setAmount((num / execPrice).toFixed(4));
    } else {
      setAmount("");
    }
  };

  const stepPrice = (dir) => {
    const cur = parseFloat(priceInput) || currentPrice;
    const step = cur >= 100 ? 0.5 : 0.02;
    const next = Math.max(0.0001, cur + dir * step);
    setPriceInput(next.toFixed(2));
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const step = 0.1;
    const next = Math.max(0, cur + dir * step);
    setAmount(next === 0 ? "" : next.toFixed(2));
  };

  const handleTrade = (e) => {
    e.preventDefault();
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }

    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال مقدار صحيح أكبر من صفر");
      return;
    }

    const newOrder = {
      id: Date.now(),
      symbol: `${symbolUpper}/USDT`,
      side: side === "buy" ? "شراء" : "بيع",
      type: orderType === "Market" ? "السوق" : "الحد",
      price: execPrice,
      amount: qty,
      total: (qty * execPrice).toFixed(2),
      time: new Date().toLocaleTimeString("ar-EG"),
    };

    if (orderType === "Market") {
      setExecutedTrades((prev) => [newOrder, ...prev]);
      toast.success(`تم تنفيذ أمر ${side === "buy" ? "شراء" : "بيع"} ${symbolUpper} الفوري بنجاح`);
    } else {
      setOpenOrders((prev) => [newOrder, ...prev]);
      toast.success("تم تسجيل طلب الحد الفوري بنجاح");
    }

    setAmount("");
    setTotalUsdtInput("");
    setSliderPct(0);
  };

  const priceToSvgY = (p) => {
    const ratio = (maxHigh - p) / priceSpan;
    return Math.max(12, Math.min(188, ratio * 170 + 12));
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07090c] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[920px] mx-auto px-2.5 pt-2 space-y-2">
        {/* Top Market Tabs (Matches Spot Screenshot) */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-[#151b23] text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              className="text-white font-bold border-b-2 border-[#16c784] py-1"
            >
              العقود الفورية
            </button>
            <button
              type="button"
              onClick={() => navigate("/futures")}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              العقود الآجلة
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم التوقعات مفعّل")}
              className="text-[#7d8794] hover:text-white transition-colors py-1 relative flex items-center gap-1"
            >
              <span>التوقعات</span>
              <span className="px-1 py-0.2 rounded bg-[#2563eb] text-white text-[9px] font-extrabold">
                NEW
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/wallet")}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              تحويل
            </button>
            <button
              type="button"
              onClick={() => toast.info("عروض DUO المتاحة في المحفظة")}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              اربح DUO
            </button>
          </div>
        </div>

        {/* Pair Header Bar */}
        <div className="flex items-center justify-between gap-2 py-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-base sm:text-lg text-white hover:opacity-90"
            >
              <ChevronDown size={16} className="text-[#8e99a8]" />
              <span className="mono">{symbolUpper}/USDT</span>
            </button>
            <span
              className={`text-xs font-bold mono px-1.5 py-0.5 rounded ${
                chg >= 0 ? "text-[#16c784] bg-[#16c784]/10" : "text-[#f6465d] bg-[#f6465d]/10"
              }`}
            >
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-[#121720] border border-[#1d2635] text-xs font-extrabold text-white mono">
              ◀ 200X
            </span>
            <button
              type="button"
              onClick={() => setChartExpanded((v) => !v)}
              className={`p-1.5 rounded-lg border transition-colors ${
                chartExpanded
                  ? "bg-[#16c784]/15 border-[#16c784] text-[#16c784]"
                  : "bg-[#11161f] border-[#1c2430] text-[#a7b2c0] hover:text-white"
              }`}
              title="الشارت والشموع"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="p-1.5 rounded-lg bg-[#11161f] border border-[#1c2430] text-[#a7b2c0] hover:text-white"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* Expandable Candlestick Chart & Depth Section */}
        {chartExpanded && (
          <div className="bg-[#0b0e13] border border-[#1a222d] rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#161d27] pb-2 text-xs">
              <div className="flex items-center gap-4">
                {[
                  { id: "chart", label: "الأسواق" },
                  { id: "info", label: "معلومات" },
                  { id: "data", label: "بيانات التداول" },
                ].map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setChartSubTab(t.id)}
                    className={`pb-1 font-bold ${
                      chartSubTab === t.id ? "text-white border-b-2 border-[#16c784]" : "text-[#7d8794]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFullScreenChart((v) => !v)}
                  className="p-1 rounded bg-[#121821] text-[#9aa5b4] hover:text-white"
                >
                  {fullScreenChart ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => setChartExpanded(false)}
                  className="p-1 rounded bg-[#121821] text-[#9aa5b4] hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Price & 24h High/Low/Volume */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-2xl font-extrabold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                  {fmtPrice(currentPrice)}
                </div>
                <div className="text-xs text-[#9aa5b4] mono flex items-center gap-1.5 mt-0.5">
                  <span>≈${fmtPrice(currentPrice * 0.999)} USD</span>
                  <span className={chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}>
                    {chg >= 0 ? "+" : ""}
                    {chg.toFixed(2)}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] mono">
                <div className="flex justify-between gap-2">
                  <span className="text-[#7d8794]">24 ساعة صعود</span>
                  <span className="text-white font-semibold">{fmtPrice(high24h)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#7d8794]">حجم 24h ({symbolUpper})</span>
                  <span className="text-white font-semibold">{vol24hCoin}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#7d8794]">24 ساعة هبوط</span>
                  <span className="text-white font-semibold">{fmtPrice(low24h)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#7d8794]">حجم 24 ساعة (USDT)</span>
                  <span className="text-white font-semibold">{vol24hUsdt}</span>
                </div>
              </div>
            </div>

            {/* Smart Money Strip */}
            <div className="flex items-center justify-between text-xs bg-[#0f141c] border border-[#192230] rounded-lg px-2.5 py-1.5">
              <span className="text-[#d7dee8]">
                هل تقوم الأموال الذكية بتجميع <strong className="mono">{symbolUpper}</strong> أم بتصريفه؟
              </span>
              <span className="text-[#7d8794]">&lt;</span>
            </div>

            {/* Timeframes & Mode Toggle */}
            <div className="flex items-center justify-between gap-2 border-y border-[#161d27] py-1.5 text-xs">
              <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                {TIMEFRAMES.map((tf) => (
                  <button
                    type="button"
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ${
                      timeframe === tf ? "text-white bg-[#17202c]" : "text-[#7d8794] hover:text-white"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setChartMode("candles")}
                  className={chartMode === "candles" ? "text-[#16c784] font-bold" : "text-[#8e99a8]"}
                >
                  شموع
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("depth")}
                  className={chartMode === "depth" ? "text-[#16c784] font-bold" : "text-[#8e99a8]"}
                >
                  عمق
                </button>
              </div>
            </div>

            {/* Candlesticks or Depth Chart */}
            {chartMode === "candles" ? (
              <div className={`relative w-full bg-[#080b0f] rounded-lg border border-[#141b24] overflow-hidden ${fullScreenChart ? "h-80" : "h-56"}`}>
                <svg viewBox="0 0 560 210" className="w-full h-full">
                  {[35, 75, 115, 155, 185].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="500"
                      y2={y}
                      stroke="#141c26"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                  ))}

                  <text x="90" y={priceToSvgY(highestCandle.high)} fill="#cbd5e1" fontSize="10" className="mono">
                    ← {fmtPrice(highestCandle.high)}
                  </text>
                  <text x="415" y={priceToSvgY(lowestCandle.low)} fill="#cbd5e1" fontSize="10" className="mono">
                    {fmtPrice(lowestCandle.low)} →
                  </text>

                  {candles.map((c, idx) => {
                    const x = 10 + idx * 8.3;
                    const yHigh = priceToSvgY(c.high);
                    const yLow = priceToSvgY(c.low);
                    const yOpen = priceToSvgY(c.open);
                    const yClose = priceToSvgY(c.close);
                    const bull = c.close >= c.open;
                    const color = bull ? "#16c784" : "#f6465d";
                    const top = Math.min(yOpen, yClose);
                    const h = Math.max(2, Math.abs(yClose - yOpen));

                    return (
                      <g key={c.index}>
                        <line x1={x + 2.5} y1={yHigh} x2={x + 2.5} y2={yLow} stroke={color} strokeWidth="1.2" />
                        <rect x={x} y={top} width="5" height={h} fill={color} rx="0.6" />
                      </g>
                    );
                  })}

                  {(() => {
                    const curY = priceToSvgY(currentPrice);
                    const badgeBg = chg >= 0 ? "#16c784" : "#f6465d";
                    return (
                      <g>
                        <line
                          x1="0"
                          y1={curY}
                          x2="500"
                          y2={curY}
                          stroke={badgeBg}
                          strokeDasharray="4 3"
                          strokeWidth="1"
                        />
                        <rect x="502" y={curY - 10} width="54" height="20" rx="3" fill={badgeBg} />
                        <text x="529" y={curY + 3.5} textAnchor="middle" fill="#06100c" fontSize="9.5" fontWeight="bold">
                          {fmtPrice(currentPrice)}
                        </text>
                      </g>
                    );
                  })()}

                  {[0, 1, 2, 3].map((k) => {
                    const val = maxHigh - (priceSpan * k) / 3;
                    const yPos = 18 + k * 52;
                    return (
                      <text key={k} x="504" y={yPos} fill="#7d8794" fontSize="9.5" className="mono">
                        {fmtPrice(val)}
                      </text>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="bg-[#080b0f] rounded-lg border border-[#141b24] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-white">عمق</span>
                  <div className="flex items-center gap-3 mono">
                    <span className="flex items-center gap-1 text-[#16c784]">
                      <span className="w-2 h-2 rounded-xs bg-[#16c784] inline-block" /> شراء
                    </span>
                    <span className="flex items-center gap-1 text-[#f6465d]">
                      <span className="w-2 h-2 rounded-xs bg-[#f6465d] inline-block" /> بيع
                    </span>
                  </div>
                </div>
                <svg viewBox="0 0 400 120" className="w-full h-32">
                  <polygon
                    points="10,105 55,82 95,88 135,64 175,95 198,105 10,105"
                    fill="rgba(22, 199, 132, 0.22)"
                    stroke="#16c784"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="202,105 235,76 285,68 335,42 388,36 388,105 202,105"
                    fill="rgba(246, 70, 93, 0.22)"
                    stroke="#f6465d"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[11px] mono pt-1">
              {INDICATORS.map((ind) => (
                <button
                  type="button"
                  key={ind}
                  onClick={() => setActiveIndicator(ind)}
                  className={`px-1.5 py-0.5 rounded ${
                    activeIndicator === ind ? "text-[#16c784] bg-[#16c784]/10 font-bold" : "text-[#7d8794]"
                  }`}
                >
                  {ind}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Grid: Right = Buy/Sell Form, Left = Order Book (MEXC RTL Layout) */}
        <div className="grid grid-cols-12 gap-2.5 items-start">
          {/* Right Column (7 cols): Buy/Sell Switch, Order Type, Price, Amount, Total, TP/SL, Available, Submit */}
          <div className="col-span-12 sm:col-span-7 space-y-2.5">
            {/* Buy / Sell Segmented Toggle */}
            <div className="grid grid-cols-2 bg-[#11151d] p-0.5 rounded-lg border border-[#1b222f]">
              <button
                type="button"
                onClick={() => setSide("buy")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "buy"
                    ? "bg-[#16c784] text-[#05120c]"
                    : "text-[#8e99a8] hover:text-white"
                }`}
              >
                شراء
              </button>
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "sell"
                    ? "bg-[#f6465d] text-white"
                    : "text-[#8e99a8] hover:text-white"
                }`}
              >
                بيع
              </button>
            </div>

            <form onSubmit={handleTrade} className="space-y-2.5">
              {/* Order Type Selector ("الحد") */}
              <button
                type="button"
                onClick={() => setShowOrderTypeModal(true)}
                className="w-full bg-[#12161f] hover:bg-[#171d29] border border-[#1e2634] rounded-lg px-3 py-2.5 text-xs font-bold flex items-center justify-between transition-colors"
              >
                <span>{orderType === "Limit" ? "الحد" : "السوق"}</span>
                <div className="flex items-center gap-1.5 text-[#8e99a8]">
                  <Info size={13} />
                  <ChevronDown size={14} />
                </div>
              </button>

              {/* Price Input with + and - */}
              {orderType === "Limit" ? (
                <div>
                  <div className="w-full bg-[#12161f] border border-[#1e2634] focus-within:border-[#16c784] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => stepPrice(1)}
                      className="p-0.5 text-[#9aa5b4] hover:text-white"
                    >
                      <Plus size={14} />
                    </button>
                    <input
                      type="number"
                      step="any"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="w-full bg-transparent text-center text-xs font-extrabold mono text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepPrice(-1)}
                      className="p-0.5 text-[#9aa5b4] hover:text-white"
                    >
                      <Minus size={14} />
                    </button>
                  </div>
                  <div className="text-left text-[11px] mono text-[#8e99a8] mt-1">
                    ${fmtPrice(execPrice * 0.999)}
                  </div>
                </div>
              ) : (
                <div className="w-full bg-[#10141c] border border-[#1a212e] rounded-lg px-3 py-2.5 text-xs text-[#6d7785] font-semibold flex items-center justify-between">
                  <span>سعر السوق</span>
                  <span className="mono text-[11px] text-[#8e99a8]">{fmtPrice(currentPrice)}</span>
                </div>
              )}

              {/* Amount Input ("مقدار(SOL)") with + and - */}
              <div className="w-full bg-[#12161f] border border-[#1e2634] focus-within:border-[#16c784] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => stepAmount(1)}
                  className="p-0.5 text-[#9aa5b4] hover:text-white"
                >
                  <Plus size={14} />
                </button>
                <input
                  type="number"
                  step="any"
                  placeholder={`مقدار(${symbolUpper})`}
                  value={amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepAmount(-1)}
                  className="p-0.5 text-[#9aa5b4] hover:text-white"
                >
                  <Minus size={14} />
                </button>
              </div>

              {/* Percentage Slider Track */}
              <div className="py-1 px-1 space-y-1">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="25"
                  value={sliderPct}
                  onChange={(e) => handlePercentFill(Number(e.target.value))}
                  className="w-full accent-white h-1 bg-[#222b3a] rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] mono text-[#6d7785] px-0.5">
                  {[0, 25, 50, 75, 100].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handlePercentFill(p)}
                      className={sliderPct === p ? "text-white font-bold" : "hover:text-[#b4becb]"}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Total USDT Input ("المجموع(USDT)") */}
              <div className="w-full bg-[#12161f] border border-[#1e2634] focus-within:border-[#16c784] rounded-lg px-3 py-2.5">
                <input
                  type="number"
                  step="any"
                  placeholder="المجموع(USDT)"
                  value={totalUsdtInput}
                  onChange={(e) => handleTotalChange(e.target.value)}
                  className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
                />
              </div>

              {/* TP/SL Checkbox */}
              <label className="flex items-center justify-end gap-2 text-xs text-[#d7dee8] cursor-pointer pt-0.5">
                <span className="border-b border-dotted border-[#556173]">TP/SL</span>
                <input
                  type="checkbox"
                  checked={tpSlChecked}
                  onChange={(e) => setTpSlChecked(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
                />
              </label>

              {/* Available & Best Offer Info */}
              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#8e99a8] border-b border-dotted border-[#4b5565]">المتاح</span>
                  <button
                    type="button"
                    onClick={() => navigate("/wallet")}
                    className="font-bold text-white mono flex items-center gap-1 hover:text-[#16c784]"
                  >
                    <span>
                      {side === "buy"
                        ? `${fmtPrice(availableUsdt)} USDT`
                        : `${fmtPrice(availableCoin)} ${symbolUpper}`}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-[#1d2532] text-[#b4becb] inline-flex items-center justify-center text-[10px]">
                      ⊕
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#8e99a8] border-b border-dotted border-[#4b5565]">أفضل عرض</span>
                  <button
                    type="button"
                    onClick={() => setPriceInput((currentPrice * 1.02).toFixed(2))}
                    className="font-bold text-white mono hover:text-[#16c784]"
                  >
                    {(currentPrice * 1.02).toFixed(2)} USDT
                  </button>
                </div>
              </div>

              {/* Primary Submit Button ("شراء SOL" / "بيع SOL") */}
              <button
                type="submit"
                className={`w-full py-3 rounded-full font-extrabold text-sm transition-all mt-2 ${
                  side === "buy"
                    ? "bg-[#16c784] hover:bg-[#19d68f] text-[#05120c]"
                    : "bg-[#f6465d] hover:bg-[#ff546b] text-white"
                }`}
              >
                {side === "buy" ? `شراء ${symbolUpper}` : `بيع ${symbolUpper}`}
              </button>
            </form>
          </div>

          {/* Left Column (5 cols): Order Book (Asks Red / Last Price / Bids Green + Precision Step) */}
          <div className="col-span-12 sm:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#8e99a8] pb-1 border-b border-[#161d27]">
              <div>
                <div>المبلغ</div>
                <div>({symbolUpper})</div>
              </div>
              <div className="text-left">
                <div>السعر</div>
                <div>(USDT)</div>
              </div>
            </div>

            {/* Asks */}
            <div className="space-y-0.5">
              {asks.map((ask, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-0.5 px-1 rounded hover:bg-[#141b24] transition-colors"
                >
                  <span className="text-[#cfd7e3]">{ask.amount.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</span>
                  <span className="text-[#f6465d] font-semibold">{ask.price.toFixed(2)}</span>
                </button>
              ))}
            </div>

            {/* Current Price Center */}
            <div className="py-1.5 my-1 border-y border-[#161d27] px-1">
              <div className={`text-base font-extrabold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                {fmtPrice(currentPrice)}
              </div>
              <div className="text-[11px] text-[#8e99a8] mono">
                ${fmtPrice(currentPrice * 0.999)}
              </div>
            </div>

            {/* Bids */}
            <div className="space-y-0.5">
              {bids.map((bid, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(bid.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-0.5 px-1 rounded hover:bg-[#141b24] transition-colors"
                >
                  <span className="text-[#cfd7e3]">{bid.amount.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</span>
                  <span className="text-[#16c784] font-semibold">{bid.price.toFixed(2)}</span>
                </button>
              ))}
            </div>

            {/* Precision Step & Depth Toggle */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setShowStepModal(true)}
                className="px-2.5 py-1 rounded bg-[#121720] border border-[#1e2736] text-xs mono text-white flex items-center gap-1.5"
              >
                <span>{orderBookStep}</span>
                <ChevronDown size={12} className="text-[#8e99a8]" />
              </button>
              <button
                type="button"
                onClick={() => setChartExpanded((v) => !v)}
                className="p-1.5 rounded bg-[#121720] border border-[#1e2736] text-[#16c784]"
              >
                <SlidersHorizontal size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Promo Card ("تقاسم حوض الجوائز 200,000 USDT") */}
        <div className="bg-[#12161f] border border-[#1d2635] rounded-xl px-3.5 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(user ? "/wallet" : "/login")}
            className="px-3.5 py-1.5 rounded-full bg-white text-[#07090c] font-extrabold text-xs shrink-0 hover:opacity-90"
          >
            {user ? "إيداع الآن" : "التسجيل الآن"}
          </button>

          <div className="flex items-center gap-2.5 text-right">
            <div>
              <div className="text-xs font-bold text-white">تقاسم حوض الجوائز 200,000 USDT</div>
              <div className="text-xs font-extrabold text-[#d7dee8] mt-0.5">حمّى Quantum &lt;</div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-[#192130] flex items-center justify-center text-sm shrink-0">
              🔒
            </div>
          </div>
        </div>

        {/* Open Orders / Positions / Strategies Section */}
        <div className="bg-[#0b0e13] border border-[#171e29] rounded-xl p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[#161d27] pb-2">
            <div className="flex items-center gap-4 text-xs font-bold overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={`pb-1 whitespace-nowrap ${
                  activeTab === "open" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={`pb-1 whitespace-nowrap ${
                  activeTab === "positions" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                الصفقات ({executedTrades.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategies")}
                className={`pb-1 whitespace-nowrap ${
                  activeTab === "strategies" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                الاستراتيجيات (0)
              </button>
            </div>
            <ClipboardList size={14} className="text-[#8e99a8] shrink-0" />
          </div>

          <label className="flex items-center justify-end gap-2 text-xs text-[#9aa5b4] cursor-pointer">
            <span>إخفاء الأزواج الأخرى</span>
            <input
              type="checkbox"
              checked={hideOtherPairs}
              onChange={(e) => setHideOtherPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[#12161f] border-[#2a3446]"
            />
          </label>

          <div className="flex items-center justify-between text-[11px] text-[#7d8794] border-b border-[#141b24] pb-2">
            <div className="flex items-center gap-3">
              <span>الحد | السوق (0)</span>
              <span>TP/SL (0)</span>
              <span>OCO (0)</span>
              <span>الإيقاف المتحرك (0)</span>
            </div>
          </div>

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-6 text-center text-xs text-[#6d7785]">لا توجد طلبات مفتوحة حالياً</div>
          )}

          {activeTab === "open" && openOrders.length > 0 && (
            <div className="space-y-2">
              {openOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold mono">
                      {ord.symbol}{" "}
                      <span className={ord.side === "شراء" ? "text-[#16c784]" : "text-[#f6465d]"}>{ord.side}</span>
                    </div>
                    <div className="text-[#8e99a8] mono mt-0.5">
                      {ord.type} | السعر: ${fmtPrice(ord.price)} | الكمية: {ord.amount} | المجموع: ${ord.total}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenOrders((prev) => prev.filter((o) => o.id !== ord.id))}
                    className="px-2.5 py-1 rounded bg-[#1b2331] text-[#cfd7e3] hover:text-white"
                  >
                    إلغاء
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === "positions" && executedTrades.length === 0 && (
            <div className="py-6 text-center text-xs text-[#6d7785]">لا توجد صفقات منفذة حالياً</div>
          )}

          {activeTab === "positions" && executedTrades.length > 0 && (
            <div className="space-y-2">
              {executedTrades.map((tr) => (
                <div
                  key={tr.id}
                  className="p-3 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs mono"
                >
                  <div>
                    <span className="font-bold text-white">{tr.symbol}</span> —{" "}
                    <span className={tr.side === "شراء" ? "text-[#16c784]" : "text-[#f6465d]"}>{tr.side}</span>
                    <div className="text-[#8e99a8] mt-0.5">
                      الكمية: {tr.amount} | السعر: ${fmtPrice(tr.price)} | المجموع: ${tr.total}
                    </div>
                  </div>
                  <span className="text-[#7d8794]">{tr.time}</span>
                </div>
              ))}
            </div>
          )}

          {activeTab === "strategies" && (
            <div className="py-6 text-center text-xs text-[#6d7785]">لا توجد استراتيجيات مفعّلة</div>
          )}
        </div>

        {/* Bottom Chart Drawer Bar ("رسم بياني SOL/USDT | عرض ^") */}
        <div className="bg-[#0e1219] border border-[#19212e] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setChartExpanded((v) => !v)}
            className="flex items-center gap-1.5 text-[#a7b2c0] hover:text-white font-semibold"
          >
            <span>{chartExpanded ? "إخفاء" : "عرض"}</span>
            {chartExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setChartExpanded((v) => !v)}
            className="flex items-center gap-2 font-bold text-white mono"
          >
            <span>رسم بياني {symbolUpper}/USDT</span>
            <CandlestickChart size={15} className="text-[#9aa5b4]" />
          </button>
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-[#0b0e14]/95 backdrop-blur border-t border-[#171f2b]">
        <div className="max-w-[920px] mx-auto grid grid-cols-5 py-2 text-[10px] font-semibold text-[#7d8794]">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <span>🏠</span>
            <span>الرئيسية</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCoinModal(true)}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <span>📈</span>
            <span>الأسواق</span>
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-1 text-white font-bold"
          >
            <span>⇅</span>
            <span>تداول</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/futures")}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <span>📄</span>
            <span>العقود الآجلة</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/wallet")}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <span>👛</span>
            <span>المحفظة</span>
          </button>
        </div>
      </div>

      {/* Coin Modal */}
      {showCoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowCoinModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-md p-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-white">اختر زوج التداول</h3>
              <button
                type="button"
                onClick={() => setShowCoinModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#19212e] text-[#9aa5b4]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7d8794]" />
              <input
                type="text"
                placeholder="ابحث عن عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#0b0e14] border border-[#202938] focus:border-[#16c784] rounded-xl py-2 pr-9 pl-3 text-sm outline-none text-right text-white"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#18202c]">
              {filteredMarkets.map((m) => {
                const mChg = Number(m.price_change_percentage_24h || 0);
                return (
                  <button
                    type="button"
                    key={m.id || m.symbol}
                    onClick={() => {
                      setSelectedCoin(m);
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[#161d29] rounded-lg transition-colors text-right"
                  >
                    <div className="flex items-center gap-2.5">
                      {m.image && <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />}
                      <span className="font-bold text-sm text-white mono">
                        {(m.symbol || "").toUpperCase()}
                        <span className="text-[#7d8794] text-xs">/USDT</span>
                      </span>
                    </div>
                    <div className="text-left mono text-sm">
                      <div className="text-white">${fmtPrice(m.live_price)}</div>
                      <div className={`text-xs ${mChg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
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

      {/* Order Type Modal */}
      {showOrderTypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-base mb-4 text-white">اختر نوع الأمر</h3>
            <div className="space-y-2 mb-4">
              {[
                { id: "Limit", label: "الحد (Limit)" },
                { id: "Market", label: "السوق (Market)" },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    setOrderType(t.id);
                    setShowOrderTypeModal(false);
                  }}
                  className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                    orderType === t.id
                      ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                      : "border-[#222c3d] bg-[#0b0e14] text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#18202c] text-sm font-semibold text-white"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Order Book Precision Step Modal */}
      {showStepModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowStepModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-3 text-white">دقة دفتر الأوامر</h3>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {["0.01", "0.1", "1", "10", "50", "100"].map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => {
                    setOrderBookStep(st);
                    setShowStepModal(false);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold mono border ${
                    orderBookStep === st
                      ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                      : "border-[#222c3d] bg-[#0b0e14] text-white"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowStepModal(false)}
              className="w-full py-2 rounded-lg bg-[#18202c] text-xs font-bold text-white"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
