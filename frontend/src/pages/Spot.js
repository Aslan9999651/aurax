import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import {
  ChevronDown,
  X,
  Search,
  CandlestickChart,
  MoreHorizontal,
  Plus,
  Minus,
  Info,
  ClipboardList,
  ChevronUp,
} from "lucide-react";

const TIMEFRAMES = ["الخط", "15m", "1h", "4h", "1D", "أسبوع"];
const INDICATORS = ["OBV", "WR", "RSI", "KDJ", "MACD", "VOL", "SAR", "BOLL", "EMA", "MA"];

function buildCandles(basePrice, timeframe) {
  const safeBase = Number(basePrice) > 0 ? Number(basePrice) : 46490.47;
  const mult =
    timeframe === "15m"
      ? 0.005
      : timeframe === "1h"
      ? 0.01
      : timeframe === "4h"
      ? 0.018
      : timeframe === "1D"
      ? 0.032
      : timeframe === "أسبوع"
      ? 0.06
      : 0.003;

  let cur = safeBase * (1 + mult * 3);
  return Array.from({ length: 48 }, (_, i) => {
    const wave = Math.sin(i * 0.45) * 0.6 + Math.cos(i * 0.22) * 0.4;
    const open = cur;
    const close = Math.max(0.0001, open * (1 + (wave - 0.08) * mult));
    const high = Math.max(open, close) * (1 + Math.abs(Math.sin(i)) * mult * 0.5);
    const low = Math.min(open, close) * (1 - Math.abs(Math.cos(i)) * mult * 0.5);
    cur = close;
    return { index: i, open, close, high, low };
  });
}

export default function Spot() {
  const { markets } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets?.[0] || {
      id: "bitcoin",
      symbol: "btc",
      name: "Bitcoin",
      live_price: 46490.47,
      price_change_percentage_24h: -2.21,
    }
  );

  const [side, setSide] = useState("buy"); // buy | sell
  const [orderType, setOrderType] = useState("Limit"); // Limit | Market
  const [priceInput, setPriceInput] = useState("46490.47");
  const [amount, setAmount] = useState("");
  const [totalUsdt, setTotalUsdt] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);

  const [chartExpanded, setChartExpanded] = useState(false);
  const [chartMode, setChartMode] = useState("candles"); // candles | depth
  const [timeframe, setTimeframe] = useState("15m");
  const [activeIndicator, setActiveIndicator] = useState("MA");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open"); // open | positions | strategies
  const [openOrders, setOpenOrders] = useState([]);
  const [executedOrders, setExecutedOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);

  useEffect(() => {
    if (markets?.length) {
      setSelectedCoin((prev) => {
        const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
        return updated || markets[0];
      });
    }
  }, [markets]);

  const currentPrice = Number(selectedCoin?.live_price || 46490.47);
  const chg = Number(selectedCoin?.price_change_percentage_24h || -2.21);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT ?? 1000000);
  const availableCoin = Number(user?.balances?.[symbolUpper] ?? 0);

  useEffect(() => {
    if (currentPrice > 0) {
      setPriceInput(currentPrice.toFixed(2));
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

  const execPrice = orderType === "Limit" ? parseFloat(priceInput) || currentPrice : currentPrice;

  const asks = useMemo(
    () => [
      { price: currentPrice * 1.00032, amount: 326.682 },
      { price: currentPrice * 1.00012, amount: 186.478 },
    ],
    [currentPrice]
  );

  const bids = useMemo(
    () => [
      { price: currentPrice * 0.99985, amount: 412.190 },
      { price: currentPrice * 0.99962, amount: 785.410 },
    ],
    [currentPrice]
  );

  const candles = useMemo(() => buildCandles(currentPrice, timeframe), [currentPrice, timeframe]);
  const maxHigh = useMemo(() => Math.max(...candles.map((c) => c.high), currentPrice * 1.01), [candles, currentPrice]);
  const minLow = useMemo(() => Math.min(...candles.map((c) => c.low), currentPrice * 0.99), [candles, currentPrice]);
  const span = Math.max(maxHigh - minLow, 0.0001);

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (side === "buy") {
      if (availableUsdt <= 0) {
        toast.error("رصيد USDT المتاح 0.00");
        return;
      }
      const usdtAlloc = (availableUsdt * pct) / 100;
      setTotalUsdt(usdtAlloc.toFixed(2));
      if (execPrice > 0) {
        setAmount((usdtAlloc / execPrice).toFixed(4));
      }
    } else {
      if (availableCoin <= 0) {
        toast.error(`رصيد ${symbolUpper} المتاح 0.00`);
        return;
      }
      const coinAlloc = (availableCoin * pct) / 100;
      setAmount(coinAlloc.toFixed(4));
      setTotalUsdt((coinAlloc * execPrice).toFixed(2));
    }
  };

  const handleAmountInput = (val) => {
    setAmount(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!isNaN(n) && n >= 0 && execPrice > 0) {
      setTotalUsdt((n * execPrice).toFixed(2));
    } else {
      setTotalUsdt("");
    }
  };

  const handleTotalInput = (val) => {
    setTotalUsdt(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!isNaN(n) && n >= 0 && execPrice > 0) {
      setAmount((n / execPrice).toFixed(4));
    } else {
      setAmount("");
    }
  };

  const stepPrice = (dir) => {
    const cur = parseFloat(priceInput) || currentPrice;
    const step = cur >= 100 ? 1 : 0.05;
    setPriceInput(Math.max(0.01, cur + dir * step).toFixed(2));
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const next = Math.max(0, cur + dir * 0.1);
    setAmount(next === 0 ? "" : next.toFixed(2));
    if (next > 0 && execPrice > 0) {
      setTotalUsdt((next * execPrice).toFixed(2));
    }
  };

  const handleSubmit = (e) => {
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

    const record = {
      id: Date.now(),
      pair: `${symbolUpper}/USDT`,
      side: side === "buy" ? "شراء" : "بيع",
      type: orderType === "Limit" ? "الحد" : "السوق",
      price: execPrice,
      amount: qty,
      total: (qty * execPrice).toFixed(2),
      time: new Date().toLocaleTimeString("ar-EG"),
    };

    if (orderType === "Market") {
      setExecutedOrders((prev) => [record, ...prev]);
      toast.success(`تم تنفيذ أمر ${record.side} ${symbolUpper} الفوري`);
    } else {
      setOpenOrders((prev) => [record, ...prev]);
      toast.success("تم تسجيل أمر الحد بنجاح");
    }

    setAmount("");
    setTotalUsdt("");
    setSliderPct(0);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07090c] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2.5">
        {/* Top Market Tabs */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-[#141b24] pb-1.5 text-xs">
          <button type="button" className="text-white font-bold border-b-2 border-[#16c784] pb-1 whitespace-nowrap">
            العقود الفورية
          </button>
          <button
            type="button"
            onClick={() => navigate("/futures")}
            className="text-[#8e99a8] hover:text-white pb-1 whitespace-nowrap"
          >
            العقود الآجلة
          </button>
          <button
            type="button"
            onClick={() => toast.info("قسم التوقعات مفعّل")}
            className="text-[#8e99a8] hover:text-white pb-1 whitespace-nowrap flex items-center gap-1"
          >
            <span>التوقعات</span>
            <span className="px-1 py-0.2 rounded bg-[#2563eb] text-white text-[9px] font-extrabold">NEW</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/wallet")}
            className="text-[#8e99a8] hover:text-white pb-1 whitespace-nowrap"
          >
            تحويل
          </button>
          <button
            type="button"
            onClick={() => toast.info("عروض DUO متاحة في المحفظة")}
            className="text-[#8e99a8] hover:text-white pb-1 whitespace-nowrap"
          >
            اربح DUO
          </button>
        </div>

        {/* Pair Header: BTC/USDT + Change + 200X + Chart + More */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-lg text-white"
            >
              <span className="mono">{symbolUpper}/USDT</span>
              <ChevronDown size={16} className="text-[#8e99a8]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {chg.toFixed(2)}%{chg < 0 ? "-" : "+"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/futures")}
              className="px-2.5 py-1 rounded-md bg-[#121720] border border-[#1d2635] text-xs font-extrabold text-white mono flex items-center gap-1"
            >
              <span>200X</span>
              <span>◀</span>
            </button>
            <button
              type="button"
              onClick={() => setChartExpanded((v) => !v)}
              className={`p-1.5 rounded-lg border ${
                chartExpanded
                  ? "bg-[#16c784]/15 border-[#16c784] text-[#16c784]"
                  : "bg-[#11161f] border-[#1d2635] text-[#a7b2c0]"
              }`}
              title="الشارت والشموع"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="p-1.5 rounded-lg bg-[#11161f] border border-[#1d2635] text-[#a7b2c0]"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* Expandable Candlestick / Depth Chart */}
        {chartExpanded && (
          <div className="bg-[#0b0e13] border border-[#1a222d] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs border-b border-[#161d27] pb-1.5">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {TIMEFRAMES.map((tf) => (
                  <button
                    type="button"
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-1.5 py-0.5 rounded font-semibold ${
                      timeframe === tf ? "bg-[#18202c] text-white" : "text-[#7d8794]"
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
                <button type="button" onClick={() => setChartExpanded(false)} className="text-[#8e99a8]">
                  <X size={14} />
                </button>
              </div>
            </div>

            {chartMode === "candles" ? (
              <div className="h-48 w-full bg-[#080b0f] rounded-lg border border-[#141b24] p-1">
                <svg viewBox="0 0 440 175" className="w-full h-full">
                  {[30, 70, 110, 150].map((y) => (
                    <line key={y} x1="0" y1={y} x2="440" y2={y} stroke="#141c26" strokeDasharray="3 3" />
                  ))}
                  {candles.map((c, i) => {
                    const x = 6 + i * 8.8;
                    const yH = 12 + ((maxHigh - c.high) / span) * 150;
                    const yL = 12 + ((maxHigh - c.low) / span) * 150;
                    const yO = 12 + ((maxHigh - c.open) / span) * 150;
                    const yC = 12 + ((maxHigh - c.close) / span) * 150;
                    const bull = c.close >= c.open;
                    const col = bull ? "#16c784" : "#f6465d";
                    return (
                      <g key={c.index}>
                        <line x1={x + 2.5} y1={yH} x2={x + 2.5} y2={yL} stroke={col} strokeWidth="1.2" />
                        <rect
                          x={x}
                          y={Math.min(yO, yC)}
                          width="5"
                          height={Math.max(2, Math.abs(yC - yO))}
                          fill={col}
                          rx="0.6"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="h-44 w-full bg-[#080b0f] rounded-lg border border-[#141b24] p-2">
                <svg viewBox="0 0 400 120" className="w-full h-full">
                  <polygon
                    points="10,105 60,80 115,86 165,60 198,105 10,105"
                    fill="rgba(22,199,132,0.22)"
                    stroke="#16c784"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="202,105 245,74 300,62 355,38 390,32 390,105 202,105"
                    fill="rgba(246,70,93,0.22)"
                    stroke="#f6465d"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-[10px] mono">
              {INDICATORS.map((ind) => (
                <button
                  type="button"
                  key={ind}
                  onClick={() => setActiveIndicator(ind)}
                  className={activeIndicator === ind ? "text-[#16c784] font-bold" : "text-[#7d8794]"}
                >
                  {ind}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Buy / Sell Full-Width Switch */}
        <div className="grid grid-cols-2 bg-[#11151d] p-0.5 rounded-lg border border-[#1c2430]">
          <button
            type="button"
            onClick={() => setSide("sell")}
            className={`py-2.5 rounded-md text-sm font-extrabold transition-all ${
              side === "sell" ? "bg-[#f6465d] text-white" : "text-[#8e99a8] hover:text-white"
            }`}
          >
            بيع
          </button>
          <button
            type="button"
            onClick={() => setSide("buy")}
            className={`py-2.5 rounded-md text-sm font-extrabold transition-all ${
              side === "buy" ? "bg-[#16c784] text-[#05120c]" : "text-[#8e99a8] hover:text-white"
            }`}
          >
            شراء
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* Order Type Dropdown ("الحد") */}
          <button
            type="button"
            onClick={() => setShowOrderTypeModal(true)}
            className="w-full bg-[#12161f] hover:bg-[#171d29] border border-[#1e2736] rounded-lg px-3.5 py-2.5 text-xs font-bold flex items-center justify-between"
          >
            <div className="flex items-center gap-1.5 text-[#8e99a8]">
              <ChevronDown size={14} />
              <Info size={14} />
            </div>
            <span className="text-white">{orderType === "Limit" ? "الحد" : "السوق"}</span>
          </button>

          {/* Price Input (- / Price / +) + Dollar Equivalent */}
          {orderType === "Limit" ? (
            <div>
              <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
                <button type="button" onClick={() => stepPrice(-1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
                  <Minus size={15} />
                </button>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-transparent text-center text-sm font-extrabold mono text-white outline-none"
                />
                <button type="button" onClick={() => stepPrice(1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
                  <Plus size={15} />
                </button>
              </div>
              <div className="text-xs mono text-[#8e99a8] mt-1 px-0.5">
                ${fmtPrice(execPrice * 0.999)}
              </div>
            </div>
          ) : (
            <div className="w-full bg-[#10141c] border border-[#1a222f] rounded-lg px-3.5 py-2.5 text-xs text-[#7d8794] font-semibold flex items-center justify-between">
              <span className="mono">{fmtPrice(currentPrice)}</span>
              <span>سعر السوق</span>
            </div>
          )}

          {/* Amount Input (- / مقدار(BTC) / +) */}
          <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
            <button type="button" onClick={() => stepAmount(-1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
              <Minus size={15} />
            </button>
            <input
              type="number"
              step="any"
              placeholder={`مقدار(${symbolUpper})`}
              value={amount}
              onChange={(e) => handleAmountInput(e.target.value)}
              className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
            />
            <button type="button" onClick={() => stepAmount(1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
              <Plus size={15} />
            </button>
          </div>

          {/* Slider & Percentage Markers (100% -> 0% RTL) */}
          <div className="space-y-1 px-0.5">
            <input
              type="range"
              min="0"
              max="100"
              step="25"
              value={sliderPct}
              onChange={(e) => handlePercent(Number(e.target.value))}
              className="w-full accent-white h-1 bg-[#222b3a] rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] mono text-[#7d8794]">
              {[100, 75, 50, 25, 0].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handlePercent(pct)}
                  className={sliderPct === pct ? "text-white font-bold" : "hover:text-[#cfd7e3]"}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          {/* Total USDT Input ("المجموع(USDT)") */}
          <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-lg px-3.5 py-2.5">
            <input
              type="number"
              step="any"
              placeholder="المجموع(USDT)"
              value={totalUsdt}
              onChange={(e) => handleTotalInput(e.target.value)}
              className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
            />
          </div>

          {/* TP/SL Checkbox */}
          <label className="flex items-center gap-2 text-xs text-[#d7dee8] cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={tpSlEnabled}
              onChange={(e) => setTpSlEnabled(e.target.checked)}
              className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
            />
            <span className="border-b border-dotted border-[#556173]">TP/SL</span>
          </label>

          {/* Available & Best Offer Row */}
          <div className="flex items-start justify-between text-xs pt-0.5">
            <div className="space-y-1 mono">
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="font-bold text-white flex items-center gap-1 hover:text-[#16c784]"
              >
                <span className="w-4 h-4 rounded-full bg-[#1c2432] text-[#b4becb] inline-flex items-center justify-center text-[10px]">
                  ⊕
                </span>
                <span>
                  USDT {side === "buy" ? availableUsdt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : availableCoin.toFixed(4)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPriceInput((currentPrice * 1.02).toFixed(2))}
                className="font-bold text-white block hover:text-[#16c784]"
              >
                USDT {(currentPrice * 1.02).toFixed(2)}
              </button>
            </div>

            <div className="space-y-1 text-[#8e99a8] text-right">
              <div className="border-b border-dotted border-[#4b5565] inline-block">المتاح</div>
              <div>
                <span className="border-b border-dotted border-[#4b5565]">أفضل عرض</span>
              </div>
            </div>
          </div>

          {/* Main Buy / Sell CTA Button */}
          <button
            type="submit"
            className={`w-full py-3 rounded-full font-extrabold text-sm transition-all ${
              side === "buy"
                ? "bg-[#16c784] hover:bg-[#19d68f] text-[#05120c]"
                : "bg-[#f6465d] hover:bg-[#ff546b] text-white"
            }`}
          >
            {side === "buy" ? `شراء ${symbolUpper}` : `بيع ${symbolUpper}`}
          </button>
        </form>

        {/* Order Book Below Button (المبلغ / السعر) */}
        <div className="bg-[#0b0e13] border border-[#161d27] rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8e99a8] pb-1.5 border-b border-[#141b24]">
            <div>
              <div>السعر</div>
              <div>(USDT)</div>
            </div>
            <div className="text-left">
              <div>المبلغ</div>
              <div>({symbolUpper})</div>
            </div>
          </div>

          <div className="space-y-1">
            {asks.map((ask, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => {
                  setOrderType("Limit");
                  setPriceInput(ask.price.toFixed(2));
                }}
                className="w-full flex items-center justify-between text-xs mono py-1 px-1 rounded hover:bg-[#131923]"
              >
                <span className="text-[#f6465d] font-bold">{ask.price.toFixed(2)}</span>
                <span className="text-[#eef2f6] font-semibold">{ask.amount.toFixed(3)}</span>
              </button>
            ))}
          </div>

          <div className="py-1.5 my-1 border-y border-[#141b24] flex items-center justify-between px-1 text-xs mono">
            <span className={`font-extrabold text-sm ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {fmtPrice(currentPrice)}
            </span>
            <span className="text-[#8e99a8]">≈ ${fmtPrice(currentPrice)}</span>
          </div>

          <div className="space-y-1">
            {bids.map((bid, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => {
                  setOrderType("Limit");
                  setPriceInput(bid.price.toFixed(2));
                }}
                className="w-full flex items-center justify-between text-xs mono py-1 px-1 rounded hover:bg-[#131923]"
              >
                <span className="text-[#16c784] font-bold">{bid.price.toFixed(2)}</span>
                <span className="text-[#eef2f6] font-semibold">{bid.amount.toFixed(3)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Orders / Trades Drawer */}
        <div className="bg-[#0b0e13] border border-[#161d27] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#141b24] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={activeTab === "open" ? "text-white border-b-2 border-white pb-1" : "text-[#7d8794] pb-1"}
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions" ? "text-white border-b-2 border-white pb-1" : "text-[#7d8794] pb-1"
                }
              >
                الصفقات ({executedOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategies")}
                className={
                  activeTab === "strategies" ? "text-white border-b-2 border-white pb-1" : "text-[#7d8794] pb-1"
                }
              >
                الاستراتيجيات (0)
              </button>
            </div>
            <ClipboardList size={14} className="text-[#8e99a8]" />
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

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-4 text-center text-xs text-[#6d7785]">لا توجد طلبات مفتوحة حالياً</div>
          )}
          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold text-white">{o.pair}</span> —{" "}
                  <span className={o.side === "شراء" ? "text-[#16c784]" : "text-[#f6465d]"}>{o.side}</span>
                  <div className="text-[#8e99a8] mt-0.5">
                    السعر: ${fmtPrice(o.price)} | الكمية: {o.amount} | المجموع: ${o.total}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))}
                  className="px-2.5 py-1 rounded bg-[#1b2331] text-white"
                >
                  إلغاء
                </button>
              </div>
            ))}

          {activeTab === "positions" && executedOrders.length === 0 && (
            <div className="py-4 text-center text-xs text-[#6d7785]">لا توجد صفقات منفذة حالياً</div>
          )}
          {activeTab === "positions" &&
            executedOrders.map((tr) => (
              <div
                key={tr.id}
                className="p-2.5 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold text-white">{tr.pair}</span> —{" "}
                  <span className={tr.side === "شراء" ? "text-[#16c784]" : "text-[#f6465d]"}>{tr.side}</span>
                  <div className="text-[#8e99a8] mt-0.5">
                    الكمية: {tr.amount} | السعر: ${fmtPrice(tr.price)} | المجموع: ${tr.total}
                  </div>
                </div>
                <span className="text-[#7d8794]">{tr.time}</span>
              </div>
            ))}

          {activeTab === "strategies" && (
            <div className="py-4 text-center text-xs text-[#6d7785]">لا توجد استراتيجيات مفعّلة</div>
          )}
        </div>

        {/* Bottom Chart Drawer Bar */}
        <button
          type="button"
          onClick={() => setChartExpanded((v) => !v)}
          className="w-full bg-[#0e1219] border border-[#19212e] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
        >
          <span className="flex items-center gap-1 text-[#a7b2c0] font-semibold">
            {chartExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            <span>{chartExpanded ? "إخفاء" : "عرض"}</span>
          </span>
          <span className="flex items-center gap-2 font-bold text-white mono">
            <span>رسم بياني {symbolUpper}/USDT</span>
            <CandlestickChart size={15} className="text-[#9aa5b4]" />
          </span>
        </button>
      </div>

      {/* Bottom Navigation Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-[#0b0e14]/95 backdrop-blur border-t border-[#171f2b]">
        <div className="max-w-[540px] mx-auto grid grid-cols-5 py-2 text-[10px] font-semibold text-[#7d8794]">
          <button type="button" onClick={() => navigate("/")} className="flex flex-col items-center gap-1">
            <span>🏠</span>
            <span>الرئيسية</span>
          </button>
          <button type="button" onClick={() => setShowCoinModal(true)} className="flex flex-col items-center gap-1">
            <span>📈</span>
            <span>الأسواق</span>
          </button>
          <button type="button" className="flex flex-col items-center gap-1 text-white font-bold">
            <span>↻</span>
            <span>تداول</span>
          </button>
          <button type="button" onClick={() => navigate("/futures")} className="flex flex-col items-center gap-1">
            <span>📄</span>
            <span>العقود</span>
          </button>
          <button type="button" onClick={() => navigate("/wallet")} className="flex flex-col items-center gap-1">
            <span>👛</span>
            <span>الأصول</span>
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
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1 text-[#9aa5b4]">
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
                className="w-full bg-[#0b0e14] border border-[#202938] rounded-xl py-2 pr-9 pl-3 text-sm outline-none text-white"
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
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[#161d29] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image && <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />}
                      <span className="font-bold text-sm text-white mono">{(m.symbol || "").toUpperCase()}/USDT</span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div className="text-white">${fmtPrice(m.live_price)}</div>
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

      {/* Order Type Modal */}
      {showOrderTypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-white mb-2">اختر نوع الأمر</h3>
            {[
              { id: "Limit", label: "الحد (Limit)" },
              { id: "Market", label: "السوق (Market)" },
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setOrderType(item.id);
                  setShowOrderTypeModal(false);
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border ${
                  orderType === item.id
                    ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                    : "border-[#222c3d] bg-[#0b0e14] text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
