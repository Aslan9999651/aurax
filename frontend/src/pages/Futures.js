import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
  SlidersHorizontal,
} from "lucide-react";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];

export default function Futures() {
  const { markets } = useCrypto();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();

  const [selectedCoin, setSelectedCoin] = useState(() => {
    const found = (markets || []).find((m) => (m.symbol || "").toUpperCase() === initialSymbol);
    return (
      found || {
        id: "bitcoin",
        symbol: "btc",
        name: "Bitcoin",
        live_price: 46291.2,
        price_change_percentage_24h: -0.14,
      }
    );
  });

  const [actionMode, setActionMode] = useState("open"); // open | close
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("200x");
  const [orderType, setOrderType] = useState("Market");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("46291.20");
  const [sliderPct, setSliderPct] = useState(0);
  const [transferPermission, setTransferPermission] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [showBanner, setShowBanner] = useState(true);
  const [orderBookStep, setOrderBookStep] = useState("0.1");
  const [orderBookMode, setOrderBookMode] = useState("both"); // both | asks | bids

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions"); // positions | open | strategy
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [loadingPos, setLoadingPos] = useState(false);

  useEffect(() => {
    if (!markets?.length) return;
    setSelectedCoin((prev) => {
      const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
      return updated || prev || markets[0];
    });
  }, [markets]);

  const livePrice = Number(selectedCoin?.live_price || 46291.2);
  const chg = Number(selectedCoin?.price_change_percentage_24h || -0.14);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 1);

  useEffect(() => {
    if (livePrice > 0) {
      setPriceInput(livePrice.toFixed(livePrice >= 100 ? 1 : 2));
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
      // Keep current state on transient network error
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

  const execPrice = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;
  const qtyNum = parseFloat(amount) || 0;
  const maxSideQty = execPrice > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPrice : 0;
  const marginRequired = execPrice > 0 && qtyNum > 0 ? (execPrice * qtyNum) / levNum : 0;

  const asks = useMemo(
    () =>
      [
        { price: livePrice * 1.00009, amount: 17.0385 },
        { price: livePrice * 1.00007, amount: 0.9271 },
        { price: livePrice * 1.00005, amount: 1.0581 },
        { price: livePrice * 1.00003, amount: 1.0767 },
        { price: livePrice * 1.00002, amount: 1.1419 },
        { price: livePrice * 1.00001, amount: 0.8668 },
        { price: livePrice * 1.000005, amount: 1.5598 },
        { price: livePrice * 1.000002, amount: 18.1649 },
      ].reverse(),
    [livePrice]
  );

  const bids = useMemo(
    () => [
      { price: livePrice * 0.99998, amount: 34.2194 },
      { price: livePrice * 0.99996, amount: 0.8652 },
      { price: livePrice * 0.99994, amount: 0.8684 },
      { price: livePrice * 0.99992, amount: 0.8654 },
      { price: livePrice * 0.9999, amount: 0.8651 },
      { price: livePrice * 0.99988, amount: 0.8671 },
      { price: livePrice * 0.99986, amount: 0.8668 },
      { price: livePrice * 0.99984, amount: 16.6752 },
    ],
    [livePrice]
  );

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error("رصيد USDT المتاح 0.00");
      return;
    }
    if (execPrice > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPrice;
      setAmount(coinQty.toFixed(4));
    }
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const next = Math.max(0, cur + dir * 0.01);
    setAmount(next === 0 ? "" : next.toFixed(3));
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
      toast.error("يرجى إدخال المبلغ أولاً");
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
    <div dir="rtl" className="min-h-screen bg-[#06080b] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-2.5 pt-2 space-y-2">
        {/* Top Market Category Row: العقود الفورية | العقود الآجلة | TradFi | الأسهم | المعادن | Crude Oil | $10M */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[#141b24] pb-1.5 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbolUpper}`)}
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
          <span className="px-2 py-0.5 rounded bg-[#1b170b] text-[#f5b942] border border-[#f5b942]/35 font-extrabold text-[10px] shrink-0 mono">
            $10M
          </span>
        </div>

        {/* Promo Banner */}
        {showBanner && (
          <div className="bg-[#11161f] border border-[#1b2330] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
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

        {/* Pair Header & Chart Shortcut */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-lg text-white mono"
            >
              <span>{symbolUpper}USDT</span>
              <ChevronDown size={15} className="text-[#8e99a8]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="p-1.5 rounded-lg bg-[#11161f] border border-[#1d2635] text-[#cfd7e3] hover:text-[#16c784]"
              title="فتح صفحة الشارت والشموع"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
              className="p-1.5 rounded-lg bg-[#11161f] border border-[#1d2635] text-[#cfd7e3] hover:text-white"
              title="خيارات إضافية والعمق"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* Fee Discount Pill */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toast.success("خصم رسوم 50% مفعّل")}
            className="text-[11px] font-semibold text-[#16c784] bg-[#0a2118] border border-[#16c784]/30 px-2.5 py-0.5 rounded-md"
          >
            خصم رسوم 50% &lt;
          </button>
        </div>

        {/* Two-Column Core Trading Block (Right: Controls/Inputs/Buttons | Left: Funding + Orderbook) */}
        <div className="grid grid-cols-12 gap-2.5 items-start">
          {/* Right Column (7 cols) */}
          <div className="col-span-7 space-y-2">
            {/* Margin & Leverage Row */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[#12161f] border border-[#1e2736] rounded-md px-2.5 py-2 text-xs font-bold flex items-center justify-between"
              >
                <ChevronDown size={13} className="text-[#8e99a8]" />
                <span>{marginType === "Cross" ? "متبادل" : "معزول"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLeverageModal(true)}
                className="bg-[#12161f] border border-[#1e2736] rounded-md px-2.5 py-2 text-xs font-extrabold mono flex items-center justify-between"
              >
                <ChevronDown size={13} className="text-[#8e99a8]" />
                <span>{leverage.toUpperCase()}</span>
              </button>
            </div>

            {/* Open / Close Switch */}
            <div className="grid grid-cols-2 bg-[#11151d] p-0.5 rounded-md border border-[#1b222f]">
              <button
                type="button"
                onClick={() => setActionMode("close")}
                className={`py-1.5 rounded text-xs font-bold ${
                  actionMode === "close" ? "bg-[#f6465d] text-white" : "text-[#8e99a8]"
                }`}
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => setActionMode("open")}
                className={`py-1.5 rounded text-xs font-extrabold ${
                  actionMode === "open" ? "bg-[#16c784] text-[#05120c]" : "text-[#8e99a8]"
                }`}
              >
                فتح
              </button>
            </div>

            {/* Available USDT */}
            <div className="flex items-center justify-between text-[11px] px-0.5">
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="font-bold text-white mono flex items-center gap-1"
              >
                <span className="text-[9px] text-[#8e99a8]">▾</span>
                <span>{availableUsdt.toFixed(0)} USDT</span>
              </button>
              <span className="text-[#8e99a8]">المتاح</span>
            </div>

            {/* Order Type ("السوق") */}
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[#12161f] border border-[#1e2736] rounded-md px-2.5 py-2 text-xs font-bold flex items-center justify-between"
            >
              <ChevronDown size={13} className="text-[#8e99a8]" />
              <span>{orderType === "Market" ? "السوق" : "الحد"}</span>
            </button>

            {/* Market Price / Limit Price Box */}
            {orderType === "Market" ? (
              <div className="w-full bg-[#10141c] border border-[#19202c] rounded-md px-2.5 py-2 text-xs text-[#6d7785] font-semibold flex items-center justify-between">
                <span className="mono text-[10px]">{fmtPrice(livePrice)}</span>
                <span>سعر السوق</span>
              </div>
            ) : (
              <div className="w-full bg-[#12161f] border border-[#1e2736] rounded-md px-2 py-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setPriceInput((p) => (parseFloat(p || livePrice) - 1).toFixed(1))}
                  className="text-[#9aa5b4]"
                >
                  <Minus size={13} />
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
                  onClick={() => setPriceInput((p) => (parseFloat(p || livePrice) + 1).toFixed(1))}
                  className="text-[#9aa5b4]"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}

            {/* Amount Box (- / المبلغ / + BTC v) */}
            <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-md px-2 py-2 flex items-center justify-between gap-1">
              <button type="button" onClick={() => stepAmount(-1)} className="text-[#9aa5b4] hover:text-white">
                <Minus size={13} />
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
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => stepAmount(1)} className="text-[#9aa5b4] hover:text-white">
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCoinModal(true)}
                  className="text-xs font-extrabold text-white mono flex items-center gap-0.5"
                >
                  <span>{symbolUpper}</span>
                  <ChevronDown size={11} className="text-[#8e99a8]" />
                </button>
              </div>
            </div>

            {/* Percentage Slider */}
            <div className="px-0.5 py-0.5">
              <input
                type="range"
                min="0"
                max="100"
                step="25"
                value={sliderPct}
                onChange={(e) => handlePercent(Number(e.target.value))}
                className="w-full accent-white h-1 bg-[#232c3b] rounded-lg cursor-pointer"
              />
            </div>

            {/* Transfer Permission & TP/SL */}
            <div className="space-y-1.5 text-[11px] pt-0.5">
              <label className="flex items-center justify-between cursor-pointer text-[#d7dee8]">
                <input
                  type="checkbox"
                  checked={transferPermission}
                  onChange={(e) => setTransferPermission(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[#12161f] border-[#2a3446]"
                />
                <span>رخصة تحويل الأموال</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer text-[#d7dee8]">
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[#12161f] border-[#2a3446]"
                />
                <span className="border-b border-dotted border-[#556173]">TP/SL</span>
              </label>
            </div>

            {/* Long Section */}
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-white">
                  {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(2) : "0"}
                </span>
                <span className="text-[#8e99a8] font-sans">الحد الأقصى الطويل</span>
              </div>
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-white">
                  USDT {marginRequired > 0 ? marginRequired.toFixed(2) : "0"}
                </span>
                <span className="text-[#8e99a8] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleExecute("buy")}
                className="w-full py-2.5 rounded-full bg-[#16c784] hover:bg-[#19d68f] text-[#05120c] font-extrabold text-xs transition-all disabled:opacity-60"
              >
                {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق طويل" : "فتح طويل"}
              </button>
            </div>

            {/* Short Section */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-white">
                  {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(2) : "0"}
                </span>
                <span className="text-[#8e99a8] font-sans">الحد الأقصى القصير</span>
              </div>
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-white">
                  USDT {marginRequired > 0 ? marginRequired.toFixed(2) : "0"}
                </span>
                <span className="text-[#8e99a8] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleExecute("sell")}
                className="w-full py-2.5 rounded-full bg-[#f6465d] hover:bg-[#ff556d] text-white font-extrabold text-xs transition-all disabled:opacity-60"
              >
                {submitting ? "جارٍ التنفيذ..." : actionMode === "close" ? "إغلاق قصير" : "فتح قصير"}
              </button>
            </div>
          </div>

          {/* Left Column (5 cols): Funding Countdown + Orderbook + Sentiment Bar */}
          <div className="col-span-5 space-y-1">
            <div className="text-[10px] leading-tight pb-1">
              <div className="text-[#8e99a8]">التمويل/العد التنازلي</div>
              <div className="font-bold text-white mono mt-0.5">06:51:46/-0.0005%</div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#8e99a8] pb-1">
              <div>
                <div>المبلغ</div>
                <div>({symbolUpper})</div>
              </div>
              <div className="text-left">
                <div>السعر</div>
                <div>(USDT)</div>
              </div>
            </div>

            {orderBookMode !== "bids" && (
              <div className="space-y-0.5">
                {asks.map((ask, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(ask.price.toFixed(1));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[#131923]"
                  >
                    <span className="text-[#cfd7e3]">{ask.amount.toFixed(4)}</span>
                    <span className="text-[#f6465d] font-semibold">{ask.price.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Current Price & Mark Price */}
            <div className="py-1 my-0.5">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
                {livePrice.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </div>
              <div className="text-[10px] text-[#8e99a8] underline mono">
                {(livePrice * 1.00008).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </div>
            </div>

            {orderBookMode !== "asks" && (
              <div className="space-y-0.5">
                {bids.map((bid, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      setOrderType("Limit");
                      setPriceInput(bid.price.toFixed(1));
                    }}
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[#131923]"
                  >
                    <span className="text-[#cfd7e3]">{bid.amount.toFixed(4)}</span>
                    <span className="text-[#16c784] font-semibold">{bid.price.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Buy / Sell Sentiment Ratio Bar (45% ش | 55% ب) */}
            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-[#f6465d]">45% ش</span>
                <span className="text-[#16c784]">55% ب</span>
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden flex">
                <div className="w-[45%] bg-[#f6465d]" />
                <div className="w-[55%] bg-[#16c784]" />
              </div>

              {/* Depth Mode Switch + Step Dropdown */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="px-2 py-0.5 rounded bg-[#121720] border border-[#1e2736] text-[11px] mono text-white flex items-center gap-1"
                >
                  <span>{orderBookStep}</span>
                  <ChevronDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => setOrderBookMode((m) => (m === "both" ? "asks" : m === "asks" ? "bids" : "both"))}
                  className="p-1 rounded bg-[#121720] border border-[#1e2736] text-[#16c784]"
                  title="تبديل عرض دفتر الأوامر"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Positions / Open Orders / AI Strategy Section */}
        <div className="bg-[#080b0f] border border-[#151c26] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#141b24] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions" ? "text-white border-b-2 border-white pb-1 whitespace-nowrap" : "text-[#7d8794] pb-1 whitespace-nowrap"
                }
              >
                الصفقات ({visiblePositions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open" ? "text-white border-b-2 border-white pb-1 whitespace-nowrap" : "text-[#7d8794] pb-1 whitespace-nowrap"
                }
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={
                  activeTab === "strategy"
                    ? "text-white border-b-2 border-white pb-1 flex items-center gap-1 whitespace-nowrap"
                    : "text-[#7d8794] pb-1 flex items-center gap-1 whitespace-nowrap"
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
            <div className="py-5 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-xl bg-[#141923] flex items-center justify-center text-[#4a5568] mb-1.5">
                <ShieldAlert size={20} />
              </div>
              <div className="text-xs text-[#6d7785]">لا توجد صفقات مفتوحة حالياً</div>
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

        {/* Bottom Chart Drawer Bar: "دائم رسم بياني BTCUSDT | عرض ^" */}
        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full bg-[#0e1219] border border-[#19212e] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[#253145]"
        >
          <span className="flex items-center gap-1 text-[#a7b2c0] font-semibold">
            <ChevronUp size={14} />
            <span>عرض</span>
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
          <button type="button" onClick={() => navigate(`/chart?symbol=${symbolUpper}`)} className="flex flex-col items-center gap-1">
            <span>📈</span>
            <span>الأسواق</span>
          </button>
          <button type="button" onClick={() => navigate(`/spot?symbol=${symbolUpper}`)} className="flex flex-col items-center gap-1">
            <span>⇅</span>
            <span>تداول</span>
          </button>
          <button type="button" className="flex flex-col items-center gap-1 text-white font-bold">
            <span>📄</span>
            <span>العقود الآجلة</span>
          </button>
          <button type="button" onClick={() => navigate("/wallet")} className="flex flex-col items-center gap-1">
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
            <div className="grid grid-cols-3 gap-2">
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

      {/* Orderbook Step Modal */}
      {showStepModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowStepModal(false)}
        >
          <div
            className="bg-[#11161f] border border-[#202938] rounded-2xl w-full max-w-xs p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-white mb-3">دقة دفتر الأوامر</h3>
            <div className="grid grid-cols-3 gap-2">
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
          </div>
        </div>
      )}
    </div>
  );
}
