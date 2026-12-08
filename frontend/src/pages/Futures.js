import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import api, { apiErr } from "../lib/api";
import { toast } from "sonner";
import {
  ChevronDown,
  X,
  Search,
  CandlestickChart,
  MoreHorizontal,
  Plus,
  Minus,
  ShieldAlert,
  RefreshCw,
  ChevronUp,
} from "lucide-react";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];
const TIMEFRAMES = ["الخط", "15m", "1h", "4h", "1D", "أسبوع"];

function buildFuturesCandles(basePrice, timeframe) {
  const safeBase = Number(basePrice) > 0 ? Number(basePrice) : 46525.02;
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

export default function Futures() {
  const { markets } = useCrypto();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets?.[0] || {
      id: "bitcoin",
      symbol: "btc",
      name: "Bitcoin",
      live_price: 46525.02,
      price_change_percentage_24h: -2.21,
    }
  );

  const [actionMode, setActionMode] = useState("open"); // open | close
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("200x");
  const [orderType, setOrderType] = useState("Market");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("46525.02");
  const [sliderPct, setSliderPct] = useState(0);
  const [transferPermission, setTransferPermission] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [showBanner, setShowBanner] = useState(true);

  const [chartExpanded, setChartExpanded] = useState(false);
  const [chartMode, setChartMode] = useState("candles"); // candles | depth
  const [timeframe, setTimeframe] = useState("15m");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions"); // positions | open | strategy
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [loadingPos, setLoadingPos] = useState(false);

  useEffect(() => {
    if (markets?.length) {
      setSelectedCoin((prev) => {
        const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
        return updated || markets[0];
      });
    }
  }, [markets]);

  const livePrice = Number(selectedCoin?.live_price || 46525.02);
  const chg = Number(selectedCoin?.price_change_percentage_24h || -2.21);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT ?? 1000000);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 1);

  useEffect(() => {
    if (livePrice > 0) {
      setPriceInput(livePrice.toFixed(2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper]);

  const loadPositions = useCallback(async () => {
    if (!user) {
      setPositions([]);
      return;
    }
    setLoadingPos(true);
    try {
      const { data } = await api.get("/positions");
      setPositions(Array.isArray(data) ? data : []);
    } catch {
      // Keep current state on transient network errors
    } finally {
      setLoadingPos(false);
    }
  }, [user]);

  useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const getMarketPriceForSymbol = (sym) => {
    const clean = (sym || "").replace(/USDT$/i, "").toUpperCase();
    const found = (markets || []).find((m) => (m.symbol || "").toUpperCase() === clean);
    if (found?.live_price) return Number(found.live_price);
    if (clean === symbolUpper && livePrice > 0) return livePrice;
    return null;
  };

  const calcPositionPnl = (pos) => {
    const entry = Number(pos.entry_price || 0);
    const qty = Number(pos.amount || 0);
    const lev = Math.max(1, Number(pos.leverage || 1));
    const margin = Number(pos.margin || (entry * qty) / lev || 1);
    const mktPrice = getMarketPriceForSymbol(pos.symbol || pos.pair) ?? entry;
    const isLong = ["buy", "long"].includes((pos.side || "").toLowerCase());
    const rawPnl = isLong ? (mktPrice - entry) * qty : (entry - mktPrice) * qty;
    const pnl = Number.isFinite(rawPnl) ? rawPnl : 0;
    const roePct = margin > 0 ? (pnl / margin) * 100 : 0;
    return { pnl, roePct, mktPrice, isLong, margin };
  };

  const filteredMarkets = useMemo(
    () =>
      (markets || []).filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [markets, searchQuery]
  );

  const visiblePositions = useMemo(() => {
    if (!hideOtherPairs) return positions;
    return positions.filter((p) => {
      const clean = (p.pair || p.symbol || "").replace(/[/_-]?USDT$/i, "").toUpperCase();
      return clean === symbolUpper;
    });
  }, [positions, hideOtherPairs, symbolUpper]);

  const candles = useMemo(() => buildFuturesCandles(livePrice, timeframe), [livePrice, timeframe]);
  const maxHigh = useMemo(() => Math.max(...candles.map((c) => c.high), livePrice * 1.01), [candles, livePrice]);
  const minLow = useMemo(() => Math.min(...candles.map((c) => c.low), livePrice * 0.99), [candles, livePrice]);
  const span = Math.max(maxHigh - minLow, 0.0001);

  const execPrice = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;
  const qtyNum = parseFloat(amount) || 0;
  const maxSideQty = execPrice > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPrice : 0;
  const marginRequired = execPrice > 0 && qtyNum > 0 ? (execPrice * qtyNum) / levNum : 0;

  const asks = useMemo(
    () => [
      { price: livePrice * 1.00025, amount: 14.210 },
      { price: livePrice * 1.0001, amount: 8.645 },
    ],
    [livePrice]
  );

  const bids = useMemo(
    () => [
      { price: livePrice * 0.9999, amount: 11.830 },
      { price: livePrice * 0.99975, amount: 19.402 },
    ],
    [livePrice]
  );

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (availableUsdt <= 0) {
      toast.error("رصيد USDT المتاح 0.00");
      return;
    }
    if (execPrice > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPrice;
      setAmount(coinQty.toFixed(3));
    }
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const next = Math.max(0, cur + dir * 0.5);
    setAmount(next === 0 ? "" : next.toFixed(2));
    setSliderPct(0);
  };

  const handleClosePosition = async (pos) => {
    if (!pos?.id) return;
    setClosingId(pos.id);
    try {
      const { data } = await api.post(`/positions/${pos.id}/close`);
      const pnlVal = Number(data?.pnl || 0);
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      const sign = pnlVal >= 0 ? "+" : "";
      toast.success(`تم إغلاق الصفقة وتسوية الرصيد (${sign}${pnlVal.toFixed(2)} USDT)`);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إغلاق الصفقة"));
    } finally {
      setClosingId(null);
    }
  };

  const handleExecute = async (direction) => {
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }

    if (actionMode === "close") {
      const target = positions.find((p) => {
        const clean = (p.pair || p.symbol || "").replace(/[/_-]?USDT$/i, "").toUpperCase();
        const isLong = ["buy", "long"].includes((p.side || "").toLowerCase());
        return clean === symbolUpper && (direction === "buy" ? isLong : !isLong);
      });
      if (!target) {
        toast.error("لا توجد صفقة مطابقة مفتوحة لإغلاقها");
        return;
      }
      await handleClosePosition(target);
      return;
    }

    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }

    const apiSide = direction === "buy" ? "long" : "short";

    if (orderType === "Limit") {
      setOpenOrders((prev) => [
        {
          id: Date.now(),
          symbol: `${symbolUpper}USDT`,
          side: direction === "buy" ? "فتح طويل (Long)" : "فتح قصير (Short)",
          leverage,
          price: execPrice,
          amount: qty,
        },
        ...prev,
      ]);
      toast.success("تم تسجيل الطلب المعلق بنجاح");
      setAmount("");
      setSliderPct(0);
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/orders", {
        pair: `${symbolUpper}/USDT`,
        market: "futures",
        side: apiSide,
        order_type: "market",
        price: execPrice,
        amount: qty,
        leverage: levNum,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      setActiveTab("positions");
      toast.success(`تم فتح صفقة ${direction === "buy" ? "طويل (Long)" : "قصير (Short)"} بنجاح`);
      setAmount("");
      setSliderPct(0);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر فتح الصفقة"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07090c] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2.5">
        {/* Top Market Category Tabs */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[#141b24] pb-1.5 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate("/spot")}
              className="text-[#8e99a8] hover:text-white pb-1"
            >
              العقود الفورية
            </button>
            <button type="button" className="text-white font-bold border-b-2 border-[#16c784] pb-1">
              العقود الآجلة
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم TradFi مفعّل")}
              className="text-[#8e99a8] hover:text-white pb-1"
            >
              TradFi
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#8e99a8] hover:text-white pb-1"
            >
              الأسهم
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#8e99a8] hover:text-white pb-1"
            >
              المعادن
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#8e99a8] hover:text-white pb-1"
            >
              Crude Oil
            </button>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#1a170c] text-[#f5b942] border border-[#f5b942]/30 font-bold text-[10px] shrink-0 mono">
            $10M
          </span>
        </div>

        {/* Promo Banner */}
        {showBanner && (
          <div className="bg-[#11161f] border border-[#1d2635] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <button type="button" onClick={() => setShowBanner(false)} className="text-[#8e99a8] hover:text-white">
              <X size={14} />
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="truncate text-[#eef2f6]">
                معركة موسم الأرباح بقيمة $100,000 - تداول {symbolUpper}USDT الآن
              </span>
              <span className="text-[#16c784] shrink-0">📣</span>
            </div>
          </div>
        )}

        {/* Pair Header */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-lg text-white"
            >
              <span className="mono">{symbolUpper}USDT</span>
              <ChevronDown size={16} className="text-[#8e99a8]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {chg.toFixed(2)}%{chg < 0 ? "-" : "+"}
            </span>
          </div>

          <div className="flex items-center gap-2">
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

        {/* Fee Discount Badge */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toast.success("خصم رسوم 50% مفعّل")}
            className="text-[11px] font-semibold text-[#16c784] bg-[#0c2219] border border-[#16c784]/30 px-2.5 py-0.5 rounded-md"
          >
            خصم رسوم 50% &lt;
          </button>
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
          </div>
        )}

        {/* Margin & Leverage Row (متبادل | 200X) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowMarginModal(true)}
            className="bg-[#12161f] hover:bg-[#171d29] border border-[#1e2736] rounded-lg px-3.5 py-2.5 text-xs font-bold flex items-center justify-between"
          >
            <ChevronDown size={14} className="text-[#8e99a8]" />
            <span>{marginType === "Cross" ? "متبادل" : "معزول"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLeverageModal(true)}
            className="bg-[#12161f] hover:bg-[#171d29] border border-[#1e2736] rounded-lg px-3.5 py-2.5 text-xs font-extrabold mono flex items-center justify-between"
          >
            <ChevronDown size={14} className="text-[#8e99a8]" />
            <span>{leverage.toUpperCase()}</span>
          </button>
        </div>

        {/* Open / Close Segmented Toggle */}
        <div className="grid grid-cols-2 bg-[#11151d] p-0.5 rounded-lg border border-[#1c2430]">
          <button
            type="button"
            onClick={() => setActionMode("close")}
            className={`py-2.5 rounded-md text-xs font-bold transition-all ${
              actionMode === "close" ? "bg-[#f6465d] text-white" : "text-[#8e99a8] hover:text-white"
            }`}
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={() => setActionMode("open")}
            className={`py-2.5 rounded-md text-xs font-extrabold transition-all ${
              actionMode === "open" ? "bg-[#16c784] text-[#05120c]" : "text-[#8e99a8] hover:text-white"
            }`}
          >
            فتح
          </button>
        </div>

        {/* Available USDT Row */}
        <div className="flex items-center justify-between text-xs px-0.5">
          <button
            type="button"
            onClick={() => navigate("/wallet")}
            className="font-bold text-white mono flex items-center gap-1 hover:text-[#16c784]"
          >
            <span className="text-[10px] text-[#8e99a8]">▾</span>
            <span>USDT {availableUsdt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </button>
          <span className="text-[#8e99a8]">المتاح</span>
        </div>

        {/* Order Type Dropdown ("السوق") */}
        <button
          type="button"
          onClick={() => setShowOrderTypeModal(true)}
          className="w-full bg-[#12161f] hover:bg-[#171d29] border border-[#1e2736] rounded-lg px-3.5 py-2.5 text-xs font-bold flex items-center justify-between"
        >
          <ChevronDown size={14} className="text-[#8e99a8]" />
          <span>{orderType === "Market" ? "السوق" : "الحد"}</span>
        </button>

        {/* Market Price / Limit Price Box */}
        {orderType === "Market" ? (
          <div className="w-full bg-[#10141c] border border-[#1a222f] rounded-lg px-3.5 py-2.5 text-xs flex items-center justify-between">
            <span className="mono font-bold text-[#9aa5b4]">{fmtPrice(livePrice)}</span>
            <span className="text-[#6d7785] font-semibold">سعر السوق</span>
          </div>
        ) : (
          <div className="w-full bg-[#12161f] border border-[#1e2736] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <button type="button" onClick={() => setPriceInput((p) => (parseFloat(p || livePrice) - 1).toFixed(2))} className="text-[#9aa5b4]">
              <Minus size={14} />
            </button>
            <input
              type="number"
              step="any"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              className="w-full bg-transparent text-center text-xs font-extrabold mono text-white outline-none"
            />
            <button type="button" onClick={() => setPriceInput((p) => (parseFloat(p || livePrice) + 1).toFixed(2))} className="text-[#9aa5b4]">
              <Plus size={14} />
            </button>
          </div>
        )}

        {/* Amount Input (- / المبلغ / + BTC v) */}
        <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
          <button type="button" onClick={() => stepAmount(-1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
            <Minus size={14} />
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
            className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={() => stepAmount(1)} className="p-0.5 text-[#9aa5b4] hover:text-white">
              <Plus size={14} />
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-xs font-extrabold text-white mono flex items-center gap-0.5"
            >
              <span>{symbolUpper}</span>
              <ChevronDown size={12} className="text-[#8e99a8]" />
            </button>
          </div>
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

        {/* Transfer Permission & TP/SL Checkboxes */}
        <div className="space-y-2 pt-0.5 text-xs">
          <label className="flex items-center justify-between cursor-pointer text-[#d7dee8]">
            <input
              type="checkbox"
              checked={transferPermission}
              onChange={(e) => setTransferPermission(e.target.checked)}
              className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
            />
            <span>رخصة تحويل الأموال</span>
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[#d7dee8]">
            <input
              type="checkbox"
              checked={tpSlEnabled}
              onChange={(e) => setTpSlEnabled(e.target.checked)}
              className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
            />
            <span className="border-b border-dotted border-[#556173]">TP/SL</span>
          </label>
        </div>

        {/* Max Long & Margin + "فتح طويل" CTA */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs mono">
            <span className="font-bold text-white">
              {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(3) : "4298.762"}
            </span>
            <span className="text-[#8e99a8] font-sans">الحد الأقصى الطويل</span>
          </div>
          <div className="flex items-center justify-between text-xs mono">
            <span className="font-bold text-white">
              USDT {marginRequired > 0 ? marginRequired.toFixed(2) : "0"}
            </span>
            <span className="text-[#8e99a8] font-sans">الهامش</span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleExecute("buy")}
            className="w-full py-3 rounded-full bg-[#16c784] hover:bg-[#19d68f] text-[#05120c] font-extrabold text-sm transition-all disabled:opacity-60"
          >
            {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق طويل" : "فتح طويل"}
          </button>
        </div>

        {/* Max Short & Margin + "فتح قصير" CTA */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs mono">
            <span className="font-bold text-white">
              {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(3) : "4298.762"}
            </span>
            <span className="text-[#8e99a8] font-sans">الحد الأقصى القصير</span>
          </div>
          <div className="flex items-center justify-between text-xs mono">
            <span className="font-bold text-white">
              USDT {marginRequired > 0 ? marginRequired.toFixed(2) : "0"}
            </span>
            <span className="text-[#8e99a8] font-sans">الهامش</span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleExecute("sell")}
            className="w-full py-3 rounded-full bg-[#f6465d] hover:bg-[#ff546b] text-white font-extrabold text-sm transition-all disabled:opacity-60"
          >
            {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق قصير" : "فتح قصير"}
          </button>
        </div>

        {/* Order Book Below Buttons */}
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
              <span className="text-[#eef2f6]">{ask.amount.toFixed(3)}</span>
            </button>
          ))}

          <div className="py-1.5 my-1 border-y border-[#141b24] flex items-center justify-between px-1 text-xs mono">
            <span className={`font-extrabold text-sm ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {fmtPrice(livePrice)}
            </span>
            <span className="text-[#8e99a8]">Mark: {fmtPrice(livePrice * 1.00005)}</span>
          </div>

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
              <span className="text-[#eef2f6]">{bid.amount.toFixed(3)}</span>
            </button>
          ))}
        </div>

        {/* Positions / Open Orders / AI Strategy Section */}
        <div className="bg-[#0b0e13] border border-[#161d27] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#141b24] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={activeTab === "positions" ? "text-white border-b-2 border-white pb-1" : "text-[#7d8794] pb-1"}
              >
                الصفقات ({visiblePositions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={activeTab === "open" ? "text-white border-b-2 border-white pb-1" : "text-[#7d8794] pb-1"}
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={
                  activeTab === "strategy"
                    ? "text-white border-b-2 border-white pb-1 flex items-center gap-1"
                    : "text-[#7d8794] pb-1 flex items-center gap-1"
                }
              >
                <span>استراتيجية AI (0)</span>
                <span className="px-1 py-0.2 rounded bg-[#2563eb] text-white text-[9px] font-extrabold">NEW</span>
              </button>
            </div>
            <button type="button" onClick={loadPositions} disabled={loadingPos} className="text-[#8e99a8] hover:text-white">
              <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
            </button>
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

          {activeTab === "positions" && visiblePositions.length === 0 && (
            <div className="py-5 text-center text-xs text-[#6d7785]">
              <ShieldAlert size={20} className="mx-auto mb-1 text-[#4a5568]" />
              لا توجد صفقات مفتوحة حالياً
            </div>
          )}

          {activeTab === "positions" &&
            visiblePositions.map((pos) => {
              const { pnl, roePct, mktPrice, isLong, margin } = calcPositionPnl(pos);
              const isProfit = pnl >= 0;
              return (
                <div
                  key={pos.id}
                  className="p-2.5 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span className="mono">{(pos.pair || pos.symbol || `${symbolUpper}/USDT`).replace("/", "")}</span>
                      <span className={isLong ? "text-[#16c784]" : "text-[#f6465d]"}>
                        {isLong ? "طويل (Long)" : "قصير (Short)"}
                      </span>
                      <span className="mono text-[#38bdf8]">{pos.leverage || 1}x</span>
                    </div>
                    <div className="text-[#8e99a8] mono mt-0.5">
                      الهامش: ${fmtPrice(margin)} | الدخول: ${fmtPrice(pos.entry_price)} | الحالي: ${fmtPrice(mktPrice)}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className={`mono font-bold ${isProfit ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                      {isProfit ? "+" : ""}
                      {pnl.toFixed(2)} ({isProfit ? "+" : ""}
                      {roePct.toFixed(2)}%)
                    </div>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos)}
                      className="mt-1 px-2.5 py-1 rounded bg-[#f6465d]/15 text-[#f6465d] font-bold"
                    >
                      {closingId === pos.id ? "جارٍ الإغلاق..." : "إغلاق"}
                    </button>
                  </div>
                </div>
              );
            })}

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[#6d7785]">لا توجد طلبات مفتوحة حالياً</div>
          )}
          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.symbol}</span> — <span>{o.side}</span>
                  <div className="text-[#8e99a8] mt-0.5">
                    السعر: ${fmtPrice(o.price)} | الكمية: {o.amount} | الرافعة: {o.leverage}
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

          {activeTab === "strategy" && (
            <div className="py-5 text-center text-xs text-[#6d7785]">لا توجد استراتيجيات AI نشطة حالياً</div>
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
            <span>دائم رسم بياني {symbolUpper}USDT</span>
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
          <button type="button" onClick={() => navigate("/spot")} className="flex flex-col items-center gap-1">
            <span>↻</span>
            <span>تداول</span>
          </button>
          <button type="button" className="flex flex-col items-center gap-1 text-white font-bold">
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
              <h3 className="font-bold text-base text-white">اختر عقد التداول</h3>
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
                      <span className="font-bold text-sm text-white mono">{(m.symbol || "").toUpperCase()}USDT</span>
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

      {/* Leverage Modal */}
      {showLeverageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowLeverageModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-white mb-3">اختر الرافعة المالية</h3>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {LEVERAGES.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => {
                    setLeverage(lvl);
                    setShowLeverageModal(false);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold mono border ${
                    leverage.toLowerCase() === lvl.toLowerCase()
                      ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                      : "border-[#222c3d] bg-[#0b0e14] text-white"
                  }`}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Margin Modal */}
      {showMarginModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowMarginModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-white mb-2">اختر وضع الهامش</h3>
            {[
              { id: "Cross", label: "متبادل (Cross)" },
              { id: "Isolated", label: "معزول (Isolated)" },
            ].map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  setMarginType(item.id);
                  setShowMarginModal(false);
                }}
                className={`w-full py-2.5 rounded-xl text-xs font-bold border ${
                  marginType === item.id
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
              { id: "Market", label: "السوق (Market)" },
              { id: "Limit", label: "الحد (Limit)" },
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
