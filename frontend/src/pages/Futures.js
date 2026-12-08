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
  ShieldAlert,
  RefreshCw,
  CandlestickChart,
  MoreHorizontal,
  Plus,
  Minus,
  ChevronUp,
  SlidersHorizontal,
  FileText,
  Maximize2,
  Minimize2,
} from "lucide-react";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];
const TIMEFRAMES = ["الخط", "15m", "1h", "4h", "1D", "أسبوع"];
const INDICATORS = ["OBV", "WR", "RSI", "KDJ", "MACD", "VOL", "SAR", "BOLL", "EMA", "MA"];

function buildCandles(basePrice, timeframe) {
  const safeBase = Number(basePrice) > 0 ? Number(basePrice) : 46291.2;
  const tfMultiplier =
    timeframe === "15m"
      ? 0.004
      : timeframe === "1h"
      ? 0.008
      : timeframe === "4h"
      ? 0.015
      : timeframe === "1D"
      ? 0.03
      : timeframe === "أسبوع"
      ? 0.055
      : 0.003;

  const count = 56;
  let current = safeBase * (1 + tfMultiplier * 2.1);
  const candles = [];

  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.42) * 0.65 + Math.cos(i * 0.19) * 0.45;
    const drift = i < 18 ? -0.18 : i < 36 ? 0.05 : -0.14;
    const open = current;
    const deltaPct = (wave + drift) * tfMultiplier;
    const close = Math.max(0.0001, open * (1 + deltaPct));
    const wickUp = Math.max(open, close) * (1 + Math.abs(Math.sin(i * 1.1)) * tfMultiplier * 0.55);
    const wickDown = Math.min(open, close) * (1 - Math.abs(Math.cos(i * 0.9)) * tfMultiplier * 0.55);

    candles.push({
      index: i,
      open,
      close,
      high: wickUp,
      low: wickDown,
      volume: Math.round(120 + Math.abs(Math.sin(i * 0.77)) * 950),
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

export default function Futures() {
  const { markets } = useCrypto();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets?.[0] || {
      id: "bitcoin",
      symbol: "btc",
      name: "Bitcoin",
      live_price: 46291.2,
      price_change_percentage_24h: -0.14,
    }
  );

  const [actionMode, setActionMode] = useState("open"); // open | close
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("200x");
  const [orderType, setOrderType] = useState("Market");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("46291.20");
  const [sliderPct, setSliderPct] = useState(0);
  const [transferPermission, setTransferPermission] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [orderBookStep, setOrderBookStep] = useState("0.1");

  // Chart & Depth Drawer State
  const [chartExpanded, setChartExpanded] = useState(false);
  const [chartSubTab, setChartSubTab] = useState("chart"); // chart | info | data
  const [bottomPanelView, setBottomPanelView] = useState("candles"); // candles | depth | trades
  const [timeframe, setTimeframe] = useState("15m");
  const [activeIndicator, setActiveIndicator] = useState("MA");
  const [fullScreenChart, setFullScreenChart] = useState(false);

  // Modals & Tabs
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [showBanner, setShowBanner] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions"); // positions | open | strategy
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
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

  const livePrice = Number(selectedCoin?.live_price || 46291.2);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT || 0);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 1);

  const high24h = livePrice * 1.036;
  const low24h = livePrice * 0.962;
  const vol24hCoin = ((Number(selectedCoin?.total_volume || 60290000) / Math.max(livePrice, 1)) / 1000).toFixed(1) + "K";
  const vol24hUsdt = ((Number(selectedCoin?.total_volume || 3885400000) / 1000000)).toFixed(2) + "M";

  useEffect(() => {
    if (livePrice > 0) {
      setPriceInput(livePrice.toFixed(livePrice >= 100 ? 2 : 4));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, orderType]);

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

  const asks = useMemo(
    () =>
      [
        { price: livePrice * 1.00018, amount: 17.0385 },
        { price: livePrice * 1.00015, amount: 0.9271 },
        { price: livePrice * 1.00012, amount: 1.0581 },
        { price: livePrice * 1.0001, amount: 1.0767 },
        { price: livePrice * 1.00008, amount: 1.1419 },
        { price: livePrice * 1.00005, amount: 0.8668 },
        { price: livePrice * 1.00003, amount: 1.5598 },
        { price: livePrice * 1.00001, amount: 18.1649 },
      ].reverse(),
    [livePrice]
  );

  const bids = useMemo(
    () => [
      { price: livePrice * 0.99998, amount: 34.2194 },
      { price: livePrice * 0.99995, amount: 0.8652 },
      { price: livePrice * 0.99992, amount: 0.8684 },
      { price: livePrice * 0.9999, amount: 0.8654 },
      { price: livePrice * 0.99987, amount: 0.8651 },
      { price: livePrice * 0.99984, amount: 0.8671 },
      { price: livePrice * 0.9998, amount: 0.8668 },
      { price: livePrice * 0.99976, amount: 16.6752 },
    ],
    [livePrice]
  );

  const candles = useMemo(() => buildCandles(livePrice, timeframe), [livePrice, timeframe]);

  const maxCandleHigh = useMemo(
    () => Math.max(...candles.map((c) => c.high), livePrice * 1.01),
    [candles, livePrice]
  );
  const minCandleLow = useMemo(
    () => Math.min(...candles.map((c) => c.low), livePrice * 0.99),
    [candles, livePrice]
  );
  const highestCandle = useMemo(
    () => candles.reduce((best, c) => (c.high > best.high ? c : best), candles[0] || { high: livePrice }),
    [candles, livePrice]
  );
  const lowestCandle = useMemo(
    () => candles.reduce((best, c) => (c.low < best.low ? c : best), candles[0] || { low: livePrice }),
    [candles, livePrice]
  );

  const execPrice = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;
  const qtyNum = parseFloat(amount) || 0;
  const estimatedMargin = execPrice > 0 && qtyNum > 0 ? (execPrice * qtyNum) / levNum : 0;
  const maxLongQty = execPrice > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPrice : 0;
  const maxShortQty = execPrice > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPrice : 0;

  const applyPercentage = (pct) => {
    setSliderPct(pct);
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error("رصيد USDT المتاح 0.00");
      return;
    }
    if (execPrice > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPrice;
      setAmount(coinQty.toFixed(livePrice >= 1000 ? 4 : 3));
    }
  };

  const stepAmount = (dir) => {
    const current = parseFloat(amount) || 0;
    const step = livePrice >= 1000 ? 0.01 : 0.1;
    const next = Math.max(0, current + dir * step);
    setAmount(next === 0 ? "" : next.toFixed(livePrice >= 1000 ? 4 : 2));
  };

  const stepPrice = (dir) => {
    const current = parseFloat(priceInput) || livePrice;
    const step = livePrice >= 1000 ? 0.5 : 0.01;
    const next = Math.max(0.0001, current + dir * step);
    setPriceInput(next.toFixed(livePrice >= 100 ? 2 : 4));
  };

  const executeOrder = async (direction) => {
    // direction: "buy" (Long) | "sell" (Short)
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }

    if (actionMode === "close") {
      const targetPos = positions.find((p) => {
        const clean = (p.pair || p.symbol || "").replace(/[/_-]?USDT$/i, "").toUpperCase();
        const isLong = ["buy", "long"].includes((p.side || "").toLowerCase());
        return clean === symbolUpper && (direction === "buy" ? isLong : !isLong);
      });
      if (!targetPos) {
        toast.error(`لا توجد صفقة ${direction === "buy" ? "طويلة" : "قصيرة"} مفتوحة لـ ${symbolUpper} لإغلاقها`);
        return;
      }
      await handleClosePosition(targetPos);
      return;
    }

    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال مبلغ / كمية صحيحة أكبر من صفر");
      return;
    }

    const entry = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;
    const apiSide = direction === "buy" ? "long" : "short";

    if (orderType === "Limit") {
      const newOrder = {
        id: Date.now(),
        symbol: `${symbolUpper}USDT`,
        side: direction === "buy" ? "فتح طويل (Long)" : "فتح قصير (Short)",
        leverage,
        price: entry,
        amount: qty,
        marginType,
      };
      setOpenOrders((prev) => [newOrder, ...prev]);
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
        price: entry,
        amount: qty,
        leverage: levNum,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      setActiveTab("positions");
      toast.success(`تم فتح صفقة ${direction === "buy" ? "طويل (Long)" : "قصير (Short)"} وحفظها بنجاح`);
      setAmount("");
      setSliderPct(0);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر فتح الصفقة"));
    } finally {
      setSubmitting(false);
    }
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

  const priceRange = Math.max(maxCandleHigh - minCandleLow, 0.0001);
  const priceToY = (p) => {
    const ratio = (maxCandleHigh - p) / priceRange;
    return Math.max(8, Math.min(92, ratio * 84 + 8));
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07090c] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[920px] mx-auto px-2.5 pt-2 space-y-2">
        {/* Top Market Category Strip (MEXC Style) */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-[#151b23] text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate("/spot")}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              العقود الفورية
            </button>
            <button
              type="button"
              className="text-white font-bold border-b-2 border-[#16c784] py-1"
            >
              العقود الآجلة
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم TradFi والأسهم والمعادن مفعّل ضمن الأسواق")}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              TradFi
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              الأسهم
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              المعادن
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#7d8794] hover:text-white transition-colors py-1"
            >
              Crude Oil
            </button>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#1a170c] text-[#f5b942] border border-[#f5b942]/30 font-bold text-[11px] shrink-0 mono">
            $10M
          </span>
        </div>

        {/* Announcement Banner */}
        {showBanner && (
          <div className="bg-[#11161d] border border-[#1c2430] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 truncate">
              <span className="text-[#16c784] font-bold shrink-0">📣</span>
              <span className="text-[#d7dee8] truncate">
                معركة موسم الأرباح بقيمة $100,000 — تداول {symbolUpper}USDT الآن
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowBanner(false)}
              className="text-[#7d8794] hover:text-white p-0.5 shrink-0"
              aria-label="إغلاق التنبيه"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Pair Header Bar */}
        <div className="flex items-center justify-between gap-2 py-1">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-base sm:text-lg text-white hover:opacity-90"
            >
              <ChevronDown size={16} className="text-[#8e99a8]" />
              <span className="mono">{symbolUpper}USDT</span>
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
            <button
              type="button"
              onClick={() => setChartExpanded((prev) => !prev)}
              title="تبديل الشارت والشموع"
              className={`p-1.5 rounded-lg border transition-colors ${
                chartExpanded
                  ? "bg-[#16c784]/15 border-[#16c784] text-[#16c784]"
                  : "bg-[#11161d] border-[#1c2430] text-[#a7b2c0] hover:text-white"
              }`}
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="p-1.5 rounded-lg bg-[#11161d] border border-[#1c2430] text-[#a7b2c0] hover:text-white"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* Fee Discount Pill */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toast.success("خصم رسوم 50% مفعّل على عقود VIP")}
            className="text-[11px] font-semibold text-[#16c784] bg-[#0d241b] border border-[#16c784]/30 px-2.5 py-0.5 rounded-md flex items-center gap-1"
          >
            <span>خصم رسوم 50% &lt;</span>
          </button>
        </div>

        {/* Collapsible / Expandable Candlestick Chart & Depth Panel */}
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
                    className={`pb-1 font-bold transition-colors ${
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
                  title="ملء الشاشة"
                >
                  {fullScreenChart ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => setChartExpanded(false)}
                  className="p-1 rounded bg-[#121821] text-[#9aa5b4] hover:text-white"
                  title="إغلاق الشارت"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Price & 24h Stats Header (Matches Chart Screenshot) */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-2xl font-extrabold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                  {fmtPrice(livePrice)}
                </div>
                <div className="text-xs text-[#9aa5b4] mono flex items-center gap-1.5 mt-0.5">
                  <span>≈${fmtPrice(livePrice)} USD</span>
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

            {/* Timeframes Bar */}
            <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar border-y border-[#161d27] py-1.5 text-xs">
              <div className="flex items-center gap-2.5 shrink-0">
                {TIMEFRAMES.map((tf) => (
                  <button
                    type="button"
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${
                      timeframe === tf ? "text-white bg-[#17202c]" : "text-[#7d8794] hover:text-white"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[#8e99a8] shrink-0">
                <button
                  type="button"
                  onClick={() => setBottomPanelView("candles")}
                  className={bottomPanelView === "candles" ? "text-[#16c784] font-bold" : ""}
                >
                  شموع
                </button>
                <button
                  type="button"
                  onClick={() => setBottomPanelView("depth")}
                  className={bottomPanelView === "depth" ? "text-[#16c784] font-bold" : ""}
                >
                  عمق
                </button>
              </div>
            </div>

            {/* SVG Candlesticks or Depth Chart */}
            {bottomPanelView === "candles" ? (
              <div className={`relative w-full bg-[#080b0f] rounded-lg border border-[#141b24] overflow-hidden ${fullScreenChart ? "h-80" : "h-56"}`}>
                <div className="absolute top-1.5 right-2 z-10 text-[10px] mono flex items-center gap-2 bg-[#0b0e13]/80 px-2 py-0.5 rounded">
                  <span className="text-[#e6b84c]">MA7: {fmtPrice(livePrice * 1.003)}</span>
                  <span className="text-[#c06cf5]">MA25: {fmtPrice(livePrice * 1.012)}</span>
                  <span className="text-[#38bdf8]">MA99: {fmtPrice(livePrice * 1.024)}</span>
                </div>

                <svg viewBox="0 0 560 220" className="w-full h-full">
                  {/* Horizontal Grid Lines */}
                  {[35, 75, 115, 155, 190].map((y) => (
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

                  {/* High & Low Callouts */}
                  <text x="120" y={priceToY(highestCandle.high) * 2.1} fill="#cbd5e1" fontSize="10" className="mono">
                    ← {fmtPrice(highestCandle.high)}
                  </text>
                  <text x="340" y={priceToY(lowestCandle.low) * 2.1 + 12} fill="#cbd5e1" fontSize="10" className="mono">
                    {fmtPrice(lowestCandle.low)} →
                  </text>

                  {/* Candles */}
                  {candles.map((c, idx) => {
                    const x = 10 + idx * 8.6;
                    const yHigh = (priceToY(c.high) / 100) * 205;
                    const yLow = (priceToY(c.low) / 100) * 205;
                    const yOpen = (priceToY(c.open) / 100) * 205;
                    const yClose = (priceToY(c.close) / 100) * 205;
                    const bull = c.close >= c.open;
                    const color = bull ? "#16c784" : "#f6465d";
                    const bodyTop = Math.min(yOpen, yClose);
                    const bodyHeight = Math.max(2, Math.abs(yClose - yOpen));

                    return (
                      <g key={c.index}>
                        <line x1={x + 2.5} y1={yHigh} x2={x + 2.5} y2={yLow} stroke={color} strokeWidth="1.2" />
                        <rect x={x} y={bodyTop} width="5" height={bodyHeight} fill={color} rx="0.6" />
                      </g>
                    );
                  })}

                  {/* Current Price Dashed Line */}
                  {(() => {
                    const curY = (priceToY(livePrice) / 100) * 205;
                    const badgeColor = chg >= 0 ? "#16c784" : "#f6465d";
                    return (
                      <g>
                        <line
                          x1="0"
                          y1={curY}
                          x2="500"
                          y2={curY}
                          stroke={badgeColor}
                          strokeDasharray="4 3"
                          strokeWidth="1"
                        />
                        <rect x="502" y={curY - 9} width="54" height="18" rx="3" fill={badgeColor} />
                        <text x="529" y={curY + 3.5} textAnchor="middle" fill="#06100c" fontSize="9.5" fontWeight="bold">
                          {fmtPrice(livePrice)}
                        </text>
                      </g>
                    );
                  })()}

                  {/* Right Y-Axis Price Labels */}
                  {[0, 1, 2, 3].map((stepIdx) => {
                    const pVal = maxCandleHigh - (priceRange * stepIdx) / 3;
                    const yPos = 18 + stepIdx * 52;
                    return (
                      <text key={stepIdx} x="504" y={yPos} fill="#7d8794" fontSize="9.5" className="mono">
                        {fmtPrice(pVal)}
                      </text>
                    );
                  })}
                </svg>
              </div>
            ) : (
              /* Depth Chart View (Matches Depth Screenshot) */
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
                <div className="flex justify-between text-[11px] mono text-[#9aa5b4]">
                  <span>{fmtPrice(livePrice * 0.985)}</span>
                  <span className="text-[#16c784]">{fmtPrice(livePrice * 0.9999)}</span>
                  <span className="text-[#f6465d]">{fmtPrice(livePrice * 1.0001)}</span>
                  <span>{fmtPrice(livePrice * 1.015)}</span>
                </div>
              </div>
            )}

            {/* Indicators Strip */}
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

        {/* Main Trading Grid: Right = Order Entry, Left = Order Book (MEXC RTL Layout) */}
        <div className="grid grid-cols-12 gap-2.5 items-start">
          {/* Right Column (7 cols): Margin, Leverage, Open/Close, Type, Price, Amount, Slider, Long/Short */}
          <div className="col-span-12 sm:col-span-7 space-y-2">
            {/* Margin Mode & Leverage Row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[#12161f] hover:bg-[#171d29] border border-[#1e2634] rounded-lg px-3 py-2 text-xs font-bold flex items-center justify-between transition-colors"
              >
                <span>{marginType === "Cross" ? "متبادل" : "معزول"}</span>
                <ChevronDown size={14} className="text-[#8e99a8]" />
              </button>

              <button
                type="button"
                onClick={() => setShowLeverageModal(true)}
                className="bg-[#12161f] hover:bg-[#171d29] border border-[#1e2634] rounded-lg px-3 py-2 text-xs font-extrabold text-white flex items-center justify-between mono transition-colors"
              >
                <ChevronDown size={14} className="text-[#8e99a8]" />
                <span>{leverage.toUpperCase()}</span>
              </button>
            </div>

            {/* Open / Close Segmented Toggle */}
            <div className="grid grid-cols-2 bg-[#11151d] p-0.5 rounded-lg border border-[#1b222f]">
              <button
                type="button"
                onClick={() => setActionMode("open")}
                className={`py-1.5 rounded-md text-xs font-bold transition-all ${
                  actionMode === "open"
                    ? "bg-[#16c784] text-[#05120c]"
                    : "text-[#8e99a8] hover:text-white"
                }`}
              >
                فتح
              </button>
              <button
                type="button"
                onClick={() => setActionMode("close")}
                className={`py-1.5 rounded-md text-xs font-bold transition-all ${
                  actionMode === "close"
                    ? "bg-[#f6465d] text-white"
                    : "text-[#8e99a8] hover:text-white"
                }`}
              >
                إغلاق
              </button>
            </div>

            {/* Available Balance Row */}
            <div className="flex items-center justify-between text-xs px-0.5 py-0.5">
              <span className="text-[#8e99a8]">المتاح</span>
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="font-bold text-white mono flex items-center gap-1 hover:text-[#16c784]"
              >
                <span>{fmtPrice(availableUsdt)} USDT</span>
                <span className="w-4 h-4 rounded-full bg-[#1d2532] text-[#b4becb] inline-flex items-center justify-center text-[10px]">
                  ▾
                </span>
              </button>
            </div>

            {/* Order Type Selector */}
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[#12161f] hover:bg-[#171d29] border border-[#1e2634] rounded-lg px-3 py-2.5 text-xs font-bold flex items-center justify-between transition-colors"
            >
              <span>{orderType === "Market" ? "السوق" : "الحد"}</span>
              <ChevronDown size={14} className="text-[#8e99a8]" />
            </button>

            {/* Price Input (Market Price label or Limit input with +/-) */}
            {orderType === "Market" ? (
              <div className="w-full bg-[#10141c] border border-[#1a212e] rounded-lg px-3 py-2.5 text-xs text-[#6d7785] font-semibold flex items-center justify-between">
                <span>سعر السوق</span>
                <span className="mono text-[11px] text-[#8e99a8]">{fmtPrice(livePrice)}</span>
              </div>
            ) : (
              <div className="w-full bg-[#12161f] border border-[#1e2634] rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => stepPrice(1)}
                  className="p-1 text-[#9aa5b4] hover:text-white"
                >
                  <Plus size={14} />
                </button>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-transparent text-center text-xs font-bold mono text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepPrice(-1)}
                  className="p-1 text-[#9aa5b4] hover:text-white"
                >
                  <Minus size={14} />
                </button>
              </div>
            )}

            {/* Amount Input with + / - and Coin Selector */}
            <div className="w-full bg-[#12161f] border border-[#1e2634] focus-within:border-[#16c784] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowCoinModal(true)}
                className="flex items-center gap-1 text-xs font-extrabold text-white shrink-0 mono"
              >
                <ChevronDown size={12} className="text-[#8e99a8]" />
                <span>{symbolUpper}</span>
              </button>

              <button
                type="button"
                onClick={() => stepAmount(1)}
                className="p-0.5 text-[#9aa5b4] hover:text-white shrink-0"
                aria-label="زيادة الكمية"
              >
                <Plus size={14} />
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

              <button
                type="button"
                onClick={() => stepAmount(-1)}
                className="p-0.5 text-[#9aa5b4] hover:text-white shrink-0"
                aria-label="إنقاص الكمية"
              >
                <Minus size={14} />
              </button>
            </div>

            {/* Percentage Slider Track */}
            <div className="py-1.5 px-1 space-y-1">
              <div className="relative flex items-center">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="25"
                  value={sliderPct}
                  onChange={(e) => applyPercentage(Number(e.target.value))}
                  className="w-full accent-white h-1 bg-[#222b3a] rounded-lg cursor-pointer"
                />
              </div>
              <div className="flex justify-between text-[10px] mono text-[#6d7785] px-0.5">
                {[0, 25, 50, 75, 100].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => applyPercentage(p)}
                    className={sliderPct === p ? "text-white font-bold" : "hover:text-[#b4becb]"}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>

            {/* Transfer Permission & TP/SL Checkboxes */}
            <div className="space-y-2 pt-0.5 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer text-[#d7dee8]">
                <span>رخصة تحويل الأموال</span>
                <input
                  type="checkbox"
                  checked={transferPermission}
                  onChange={(e) => setTransferPermission(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer text-[#d7dee8]">
                <span className="border-b border-dotted border-[#556173]">TP/SL</span>
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446] accent-[#16c784]"
                />
              </label>
            </div>

            {/* Long Metrics & Button */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs mono">
                <span className="text-white font-bold">
                  {maxLongQty > 0 ? maxLongQty.toFixed(3) : "0"} {symbolUpper}
                </span>
                <span className="text-[#8e99a8] font-sans">الحد الأقصى الطويل</span>
              </div>
              <div className="flex items-center justify-between text-xs mono">
                <span className="text-white font-bold">
                  {estimatedMargin > 0 ? `${estimatedMargin.toFixed(2)} USDT` : "0 USDT"}
                </span>
                <span className="text-[#8e99a8] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => executeOrder("buy")}
                className="w-full py-2.5 rounded-full bg-[#16c784] hover:bg-[#19d68f] text-[#05120c] font-extrabold text-sm transition-all disabled:opacity-60"
              >
                {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق طويل" : "فتح طويل"}
              </button>
            </div>

            {/* Short Metrics & Button */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs mono">
                <span className="text-white font-bold">
                  {maxShortQty > 0 ? maxShortQty.toFixed(3) : "0"} {symbolUpper}
                </span>
                <span className="text-[#8e99a8] font-sans">الحد الأقصى القصير</span>
              </div>
              <div className="flex items-center justify-between text-xs mono">
                <span className="text-white font-bold">
                  {estimatedMargin > 0 ? `${estimatedMargin.toFixed(2)} USDT` : "0 USDT"}
                </span>
                <span className="text-[#8e99a8] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => executeOrder("sell")}
                className="w-full py-2.5 rounded-full bg-[#f6465d] hover:bg-[#ff546b] text-white font-extrabold text-sm transition-all disabled:opacity-60"
              >
                {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق قصير" : "فتح قصير"}
              </button>
            </div>
          </div>

          {/* Left Column (5 cols): Funding Countdown + Order Book + Buy/Sell Pressure Bar */}
          <div className="col-span-12 sm:col-span-5 space-y-1.5">
            <div className="text-[11px] leading-tight pb-1">
              <div className="text-[#8e99a8]">التمويل/العد التنازلي</div>
              <div className="font-bold text-white mono mt-0.5">06:51:46/-0.0005%</div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#8e99a8] pb-1 border-b border-[#161d27]">
              <span>المبلغ ({symbolUpper})</span>
              <span>السعر (USDT)</span>
            </div>

            {/* Asks (Red) */}
            <div className="space-y-0.5">
              {asks.map((ask, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(ask.price >= 100 ? 2 : 4));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-0.5 px-1 rounded hover:bg-[#141b24] transition-colors"
                >
                  <span className="text-[#cfd7e3]">{ask.amount.toFixed(4)}</span>
                  <span className="text-[#f6465d] font-semibold">
                    {ask.price.toFixed(livePrice >= 1000 ? 1 : 2)}
                  </span>
                </button>
              ))}
            </div>

            {/* Last Price & Mark Price */}
            <div className="py-1.5 my-1 border-y border-[#161d27] px-1">
              <div
                className={`text-base font-extrabold mono ${
                  chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"
                }`}
              >
                {fmtPrice(livePrice)}
              </div>
              <div className="text-[11px] text-[#8e99a8] underline mono">
                {fmtPrice(livePrice * 1.00008)}
              </div>
            </div>

            {/* Bids (Green) */}
            <div className="space-y-0.5">
              {bids.map((bid, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(bid.price.toFixed(bid.price >= 100 ? 2 : 4));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-0.5 px-1 rounded hover:bg-[#141b24] transition-colors"
                >
                  <span className="text-[#cfd7e3]">{bid.amount.toFixed(4)}</span>
                  <span className="text-[#16c784] font-semibold">
                    {bid.price.toFixed(livePrice >= 1000 ? 1 : 2)}
                  </span>
                </button>
              ))}
            </div>

            {/* Buy / Sell Sentiment Ratio Bar */}
            <div className="pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] mono font-bold">
                <span className="text-[#f6465d]">45% ش</span>
                <span className="text-[#16c784]">55% ب</span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#171e29]">
                <div className="w-[45%] bg-[#f6465d]" />
                <div className="w-[55%] bg-[#16c784]" />
              </div>

              {/* Depth Mode Icons & Step Dropdown */}
              <div className="flex items-center justify-between pt-1">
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
                  title="عرض سجل الأوامر والشارت"
                >
                  <SlidersHorizontal size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Positions / Open Orders / AI Strategy Section (Matches Screenshot) */}
        <div className="bg-[#0b0e13] border border-[#171e29] rounded-xl p-3 space-y-3 mt-2">
          <div className="flex items-center justify-between border-b border-[#161d27] pb-2 gap-2">
            <div className="flex items-center gap-4 text-xs font-bold overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={`pb-1 whitespace-nowrap transition-colors ${
                  activeTab === "positions" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                الصفقات ({visiblePositions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={`pb-1 whitespace-nowrap transition-colors ${
                  activeTab === "open" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={`pb-1 whitespace-nowrap flex items-center gap-1 transition-colors ${
                  activeTab === "strategy" ? "text-white border-b-2 border-white" : "text-[#7d8794]"
                }`}
              >
                <span>استراتيجية AI (0)</span>
                <span className="px-1.5 py-0.2 rounded bg-[#2563eb] text-white text-[9px] font-extrabold">
                  NEW
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadPositions}
                disabled={loadingPos}
                className="text-[#8e99a8] hover:text-white p-1"
                title="تحديث"
              >
                <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
              </button>
              <FileText size={14} className="text-[#8e99a8]" />
            </div>
          </div>

          {/* Hide Other Pairs Checkbox */}
          <label className="flex items-center justify-end gap-2 text-xs text-[#9aa5b4] cursor-pointer">
            <span>إخفاء الأزواج الأخرى</span>
            <input
              type="checkbox"
              checked={hideOtherPairs}
              onChange={(e) => setHideOtherPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[#12161f] border-[#2a3446]"
            />
          </label>

          {/* Tab Content */}
          {activeTab === "positions" && visiblePositions.length === 0 && (
            <div className="py-8 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-xl bg-[#141923] flex items-center justify-center text-[#4a5568] mb-2">
                <ShieldAlert size={22} />
              </div>
              <div className="text-xs text-[#6d7785]">لا توجد صفقات مفتوحة حالياً</div>
            </div>
          )}

          {activeTab === "positions" && visiblePositions.length > 0 && (
            <div className="space-y-2">
              {visiblePositions.map((pos) => {
                const { pnl, roePct, mktPrice, isLong, margin } = calcPositionPnl(pos);
                const isProfit = pnl >= 0;
                const sign = isProfit ? "+" : "";
                const labelSymbol = (pos.pair || pos.symbol || `${symbolUpper}/USDT`).replace("/", "");

                return (
                  <div
                    key={pos.id}
                    className="p-3 rounded-lg bg-[#11161f] border border-[#1d2635] flex flex-wrap justify-between items-center gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-sm mb-1 flex items-center gap-2 flex-wrap">
                        <span className="mono">{labelSymbol}</span>
                        <span className={isLong ? "text-[#16c784]" : "text-[#f6465d]"}>
                          {isLong ? "طويل (Long)" : "قصير (Short)"}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#1a2230] text-[#38bdf8] mono text-[11px]">
                          {pos.leverage || 1}x
                        </span>
                      </div>
                      <div className="text-[#8e99a8] mono">
                        الهامش: ${fmtPrice(margin)} | الدخول: ${fmtPrice(pos.entry_price)} | الحالي: ${fmtPrice(mktPrice)} | الكمية: {pos.amount}
                      </div>
                    </div>

                    <div className="text-left">
                      <div className={`mono font-bold text-sm ${isProfit ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                        {sign}
                        {pnl.toFixed(2)} USDT ({sign}
                        {roePct.toFixed(2)}%)
                      </div>
                      <button
                        type="button"
                        disabled={closingId === pos.id}
                        onClick={() => handleClosePosition(pos)}
                        className="mt-1.5 px-3 py-1 rounded-lg bg-[#f6465d]/15 text-[#f6465d] hover:bg-[#f6465d]/25 font-semibold disabled:opacity-50"
                      >
                        {closingId === pos.id ? "جارٍ الإغلاق…" : "إغلاق الصفقة"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-8 text-center text-xs text-[#6d7785]">لا توجد طلبات معلّقة حالياً</div>
          )}

          {activeTab === "open" && openOrders.length > 0 && (
            <div className="space-y-2">
              {openOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-lg bg-[#11161f] border border-[#1d2635] flex justify-between items-center text-xs"
                >
                  <div>
                    <span className="font-bold mono">{ord.symbol}</span> — <span>{ord.side}</span>
                    <div className="text-[#8e99a8] mono mt-0.5">
                      السعر: ${fmtPrice(ord.price)} | الكمية: {ord.amount} | الرافعة: {ord.leverage}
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

          {activeTab === "strategy" && (
            <div className="py-8 text-center text-xs text-[#6d7785]">
              لا توجد استراتيجيات AI نشطة حالياً
            </div>
          )}
        </div>

        {/* Bottom Chart Drawer Bar ("دائم رسم بياني BTCUSDT | عرض ^") */}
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
            <span>دائم رسم بياني {symbolUpper}USDT</span>
            <CandlestickChart size={15} className="text-[#9aa5b4]" />
          </button>
        </div>
      </div>

      {/* Bottom Navigation Bar (MEXC Style) */}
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
            onClick={() => navigate("/spot")}
            className="flex flex-col items-center gap-1 hover:text-white"
          >
            <span>⇅</span>
            <span>تداول</span>
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-1 text-white font-bold"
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

      {/* Coin Selection Modal */}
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
                        <span className="text-[#7d8794] text-xs">USDT</span>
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
            <h3 className="font-bold text-base mb-4 text-white">اختر الرافعة المالية</h3>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {LEVERAGES.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => {
                    setLeverage(lvl);
                    setShowLeverageModal(false);
                  }}
                  className={`py-2 rounded-xl text-sm font-bold border mono transition-colors ${
                    leverage.toLowerCase() === lvl.toLowerCase()
                      ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                      : "border-[#222c3d] bg-[#0b0e14] text-white hover:border-[#16c784]"
                  }`}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowLeverageModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#18202c] text-sm font-semibold text-white"
            >
              إغلاق
            </button>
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
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-base mb-4 text-white">اختر وضع الهامش</h3>
            <div className="space-y-2 mb-4">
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
                  className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                    marginType === item.id
                      ? "border-[#16c784] bg-[#16c784]/15 text-[#16c784]"
                      : "border-[#222c3d] bg-[#0b0e14] text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowMarginModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#18202c] text-sm font-semibold text-white"
            >
              إغلاق
            </button>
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
                { id: "Market", label: "السوق (Market)" },
                { id: "Limit", label: "الحد (Limit)" },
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
