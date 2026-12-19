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
  const { markets, preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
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
  const pairLabel = `${symbolUpper}${isSar ? "SAR" : "USDT"}`;
  const quoteLabel = isSar ? "SAR" : "USDT";
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const availableDisplay = convertVal(availableUsdt);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 1);

  useEffect(() => {
    if (livePrice > 0) {
      const displayBase = convertVal(livePrice);
      setPriceInput(displayBase.toFixed(displayBase >= 100 ? 1 : 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate]);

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
    const clean = (sym || "").replace(/(USDT|SAR)$/i, "").toUpperCase();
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
      const clean = (p.pair || p.symbol || "").replace(/[/_-]?(USDT|SAR)$/i, "").toUpperCase();
      return clean === symbolUpper;
    });
  }, [positions, hideOtherPairs, symbolUpper]);

  const visibleOpenOrders = useMemo(() => {
    if (!hideOtherPairs) return openOrders;
    return openOrders.filter((o) => {
      const clean = (o.symbol || "").replace(/[/_-]?(USDT|SAR)$/i, "").toUpperCase();
      return clean === symbolUpper;
    });
  }, [openOrders, hideOtherPairs, symbolUpper]);

  const parsedInputPrice = parseFloat(priceInput);
  const execPriceUsdt =
    orderType === "Limit" && Number.isFinite(parsedInputPrice) && parsedInputPrice > 0
      ? isSar
        ? parsedInputPrice / sarRate
        : parsedInputPrice
      : livePrice;

  const qtyNum = parseFloat(amount) || 0;
  const maxSideQty =
    execPriceUsdt > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPriceUsdt : 0;
  const marginRequiredUsdt =
    execPriceUsdt > 0 && qtyNum > 0 ? (execPriceUsdt * qtyNum) / levNum : 0;

  const asks = useMemo(
    () =>
      [
        { price: convertVal(livePrice * 1.00009), amount: 17.0385 },
        { price: convertVal(livePrice * 1.00007), amount: 0.9271 },
        { price: convertVal(livePrice * 1.00005), amount: 1.0581 },
        { price: convertVal(livePrice * 1.00003), amount: 1.0767 },
        { price: convertVal(livePrice * 1.00002), amount: 1.1419 },
        { price: convertVal(livePrice * 1.00001), amount: 0.8668 },
        { price: convertVal(livePrice * 1.000005), amount: 1.5598 },
        { price: convertVal(livePrice * 1.000002), amount: 18.1649 },
      ].reverse(),
    [livePrice, convertVal]
  );

  const bids = useMemo(
    () => [
      { price: convertVal(livePrice * 0.99998), amount: 34.2194 },
      { price: convertVal(livePrice * 0.99996), amount: 0.8652 },
      { price: convertVal(livePrice * 0.99994), amount: 0.8684 },
      { price: convertVal(livePrice * 0.99992), amount: 0.8654 },
      { price: convertVal(livePrice * 0.9999), amount: 0.8651 },
      { price: convertVal(livePrice * 0.99988), amount: 0.8671 },
      { price: convertVal(livePrice * 0.99986), amount: 0.8668 },
      { price: convertVal(livePrice * 0.99984), amount: 16.6752 },
    ],
    [livePrice, convertVal]
  );

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error(`رصيد ${quoteLabel} المتاح 0.00`);
      return;
    }
    if (execPriceUsdt > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPriceUsdt;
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
      const pnlVal = convertVal(Number(data?.pnl || 0));
      if (typeof refresh === "function") {
        await refresh();
      }
      await loadPositions();
      const sign = pnlVal >= 0 ? "+" : "";
      toast.success(`تم إغلاق الصفقة وتسوية الرصيد (${sign}${pnlVal.toFixed(2)} ${quoteLabel})`);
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
        const clean = (p.pair || p.symbol || "").replace(/[/_-]?(USDT|SAR)$/i, "").toUpperCase();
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
          symbol: pairLabel,
          side: direction === "buy" ? "فتح طويل (Long)" : "فتح قصير (Short)",
          leverage,
          priceUsdt: execPriceUsdt,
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
        price: execPriceUsdt,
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
    <div dir="rtl" className="min-h-screen bg-[#0B0E11] text-[#EAECEF] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-2.5 pt-2 space-y-2">
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[#2B3139] pb-1.5 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate(`/spot?symbol=${symbolUpper}`)}
              className="text-[#848E9C] hover:text-[#EAECEF] pb-1"
            >
              العقود الفورية
            </button>
            <button
              type="button"
              className="text-[#F0B90B] font-bold border-b-2 border-[#F0B90B] pb-1"
            >
              العقود الآجلة
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم TradFi مفعّل")}
              className="text-[#848E9C] hover:text-[#EAECEF] pb-1"
            >
              TradFi
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#848E9C] hover:text-[#EAECEF] pb-1"
            >
              الأسهم
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#848E9C] hover:text-[#EAECEF] pb-1"
            >
              المعادن
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[#848E9C] hover:text-[#EAECEF] pb-1"
            >
              Crude Oil
            </button>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#1E2329] text-[#F0B90B] border border-[#F0B90B]/40 font-extrabold text-[10px] shrink-0 mono">
            {preferredCurrency}
          </span>
        </div>

        {showBanner && (
          <div className="bg-[#181A20] border border-[#2B3139] rounded-md px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowBanner(false)}
              className="text-[#848E9C] hover:text-white"
            >
              <X size={14} />
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="truncate text-[#EAECEF]">
                معركة موسم الأرباح بقيمة {fmtVal(100000)} - تداول {pairLabel} الآن
              </span>
              <span className="text-[#F0B90B] shrink-0">📣</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-lg text-[#EAECEF] mono"
            >
              <span>{pairLabel}</span>
              <ChevronDown size={15} className="text-[#848E9C]" />
            </button>
            <span
              className={`text-xs font-bold mono ${
                chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"
              }`}
            >
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="p-1.5 rounded-md bg-[#181A20] border border-[#2B3139] text-[#B7BDC6] hover:text-[#F0B90B]"
              title="فتح صفحة الشارت والشموع"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
              className="p-1.5 rounded-md bg-[#181A20] border border-[#2B3139] text-[#B7BDC6] hover:text-white"
              title="خيارات إضافية والعمق"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toast.success("خصم رسوم 50% مفعّل")}
            className="text-[11px] font-semibold text-[#F0B90B] bg-[#1E2329] border border-[#F0B90B]/35 px-2.5 py-0.5 rounded"
          >
            خصم رسوم 50% &lt;
          </button>
        </div>

        <div className="grid grid-cols-12 gap-2.5 items-start">
          <div className="col-span-7 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[#1E2329] border border-[#2B3139] rounded px-2.5 py-2 text-xs font-bold flex items-center justify-between"
              >
                <ChevronDown size={13} className="text-[#848E9C]" />
                <span>{marginType === "Cross" ? "متبادل" : "معزول"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLeverageModal(true)}
                className="bg-[#1E2329] border border-[#2B3139] rounded px-2.5 py-2 text-xs font-extrabold mono text-[#F0B90B] flex items-center justify-between"
              >
                <ChevronDown size={13} className="text-[#848E9C]" />
                <span>{leverage.toUpperCase()}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 bg-[#1E2329] p-0.5 rounded border border-[#2B3139]">
              <button
                type="button"
                onClick={() => setActionMode("close")}
                className={`py-1.5 rounded text-xs font-bold ${
                  actionMode === "close" ? "bg-[#F6465D] text-white" : "text-[#848E9C]"
                }`}
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => setActionMode("open")}
                className={`py-1.5 rounded text-xs font-extrabold ${
                  actionMode === "open" ? "bg-[#0ECB81] text-[#181A20]" : "text-[#848E9C]"
                }`}
              >
                فتح
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] px-0.5">
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="font-bold text-[#EAECEF] mono flex items-center gap-1"
              >
                <span className="text-[9px] text-[#848E9C]">▾</span>
                <span>
                  {availableDisplay.toFixed(2)} {quoteLabel}
                </span>
              </button>
              <span className="text-[#848E9C]">المتاح</span>
            </div>

            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[#1E2329] border border-[#2B3139] rounded px-2.5 py-2 text-xs font-bold flex items-center justify-between"
            >
              <ChevronDown size={13} className="text-[#848E9C]" />
              <span>{orderType === "Market" ? "السوق" : "الحد"}</span>
            </button>

            {orderType === "Market" ? (
              <div className="w-full bg-[#181A20] border border-[#2B3139] rounded px-2.5 py-2 text-xs text-[#848E9C] font-semibold flex items-center justify-between">
                <span className="mono text-[10px]">{fmtVal(livePrice)}</span>
                <span>سعر السوق</span>
              </div>
            ) : (
              <div className="w-full bg-[#1E2329] border border-[#2B3139] rounded px-2 py-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setPriceInput((p) => (parseFloat(p || convertVal(livePrice)) - 1).toFixed(1))
                  }
                  className="text-[#848E9C]"
                >
                  <Minus size={13} />
                </button>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-transparent text-center text-xs font-bold mono text-[#EAECEF] outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPriceInput((p) => (parseFloat(p || convertVal(livePrice)) + 1).toFixed(1))
                  }
                  className="text-[#848E9C]"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}

            <div className="w-full bg-[#1E2329] border border-[#2B3139] focus-within:border-[#F0B90B] rounded px-2 py-2 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => stepAmount(-1)}
                className="text-[#848E9C] hover:text-white"
              >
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
                className="w-full bg-transparent text-center text-xs font-bold mono text-[#EAECEF] placeholder:text-[#848E9C] outline-none"
              />
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => stepAmount(1)}
                  className="text-[#848E9C] hover:text-white"
                >
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCoinModal(true)}
                  className="text-xs font-extrabold text-[#EAECEF] mono flex items-center gap-0.5"
                >
                  <span>{symbolUpper}</span>
                  <ChevronDown size={11} className="text-[#848E9C]" />
                </button>
              </div>
            </div>

            <div className="px-0.5 py-0.5">
              <input
                type="range"
                min="0"
                max="100"
                step="25"
                value={sliderPct}
                onChange={(e) => handlePercent(Number(e.target.value))}
                className="w-full accent-[#F0B90B] h-1 bg-[#2B3139] rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 text-[11px] pt-0.5">
              <label className="flex items-center justify-between cursor-pointer text-[#B7BDC6]">
                <input
                  type="checkbox"
                  checked={transferPermission}
                  onChange={(e) => setTransferPermission(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[#1E2329] border-[#2B3139]"
                />
                <span>رخصة تحويل الأموال</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer text-[#B7BDC6]">
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded bg-[#1E2329] border-[#2B3139]"
                />
                <span className="border-b border-dotted border-[#848E9C]">TP/SL</span>
              </label>
            </div>

            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-[#EAECEF]">
                  {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(2) : "0"}
                </span>
                <span className="text-[#848E9C] font-sans">الحد الأقصى الطويل</span>
              </div>
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-[#EAECEF]">
                  {quoteLabel} {marginRequiredUsdt > 0 ? convertVal(marginRequiredUsdt).toFixed(2) : "0"}
                </span>
                <span className="text-[#848E9C] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleExecute("buy")}
                className="w-full py-2.5 rounded-md bg-[#0ECB81] hover:bg-[#10dc8c] text-[#181A20] font-extrabold text-xs transition-all disabled:opacity-60"
              >
                {submitting
                  ? "جارٍ التنفيذ..."
                  : actionMode === "close"
                  ? "إغلاق طويل"
                  : "فتح طويل"}
              </button>
            </div>

            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-[#EAECEF]">
                  {symbolUpper} {maxSideQty > 0 ? maxSideQty.toFixed(2) : "0"}
                </span>
                <span className="text-[#848E9C] font-sans">الحد الأقصى القصير</span>
              </div>
              <div className="flex items-center justify-between text-[11px] mono">
                <span className="font-bold text-[#EAECEF]">
                  {quoteLabel} {marginRequiredUsdt > 0 ? convertVal(marginRequiredUsdt).toFixed(2) : "0"}
                </span>
                <span className="text-[#848E9C] font-sans">الهامش</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleExecute("sell")}
                className="w-full py-2.5 rounded-md bg-[#F6465D] hover:bg-[#ff566c] text-white font-extrabold text-xs transition-all disabled:opacity-60"
              >
                {submitting
                  ? "جارٍ التنفيذ..."
                  : actionMode === "close"
                  ? "إغلاق قصير"
                  : "فتح قصير"}
              </button>
            </div>
          </div>

          <div className="col-span-5 space-y-1 bg-[#181A20] border border-[#2B3139] rounded-lg p-2">
            <div className="text-[10px] leading-tight pb-1">
              <div className="text-[#848E9C]">التمويل/العد التنازلي</div>
              <div className="font-bold text-[#EAECEF] mono mt-0.5">06:51:46/-0.0005%</div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#848E9C] pb-1 border-b border-[#2B3139]">
              <div>
                <div>المبلغ</div>
                <div>({symbolUpper})</div>
              </div>
              <div className="text-left">
                <div>السعر</div>
                <div>({quoteLabel})</div>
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
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[#1E2329]"
                  >
                    <span className="text-[#EAECEF]">{ask.amount.toFixed(4)}</span>
                    <span className="text-[#F6465D] font-semibold">{ask.price.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="py-1 my-0.5 border-y border-[#2B3139]">
              <div
                className={`text-sm font-extrabold mono ${
                  chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"
                }`}
              >
                {convertVal(livePrice).toLocaleString("en-US", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[10px] text-[#848E9C] underline mono">
                {convertVal(livePrice * 1.00008).toLocaleString("en-US", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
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
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[#1E2329]"
                  >
                    <span className="text-[#EAECEF]">{bid.amount.toFixed(4)}</span>
                    <span className="text-[#0ECB81] font-semibold">{bid.price.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-[#F6465D]">45% ش</span>
                <span className="text-[#0ECB81]">55% ب</span>
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden flex">
                <div className="w-[45%] bg-[#F6465D]" />
                <div className="w-[55%] bg-[#0ECB81]" />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="px-2 py-0.5 rounded bg-[#1E2329] border border-[#2B3139] text-[11px] mono text-[#EAECEF] flex items-center gap-1"
                >
                  <span>{orderBookStep}</span>
                  <ChevronDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOrderBookMode((m) => (m === "both" ? "asks" : m === "asks" ? "bids" : "both"))
                  }
                  className="p-1 rounded bg-[#1E2329] border border-[#2B3139] text-[#F0B90B]"
                  title="تبديل عرض دفتر الأوامر"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#181A20] border border-[#2B3139] rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#2B3139] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[#F0B90B] border-b-2 border-[#F0B90B] pb-1 whitespace-nowrap"
                    : "text-[#848E9C] pb-1 whitespace-nowrap"
                }
              >
                الصفقات ({visiblePositions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open"
                    ? "text-[#F0B90B] border-b-2 border-[#F0B90B] pb-1 whitespace-nowrap"
                    : "text-[#848E9C] pb-1 whitespace-nowrap"
                }
              >
                الطلبات المفتوحة ({visibleOpenOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={
                  activeTab === "strategy"
                    ? "text-[#F0B90B] border-b-2 border-[#F0B90B] pb-1 flex items-center gap-1 whitespace-nowrap"
                    : "text-[#848E9C] pb-1 flex items-center gap-1 whitespace-nowrap"
                }
              >
                <span>استراتيجية AI (0)</span>
                <span className="px-1 py-0.2 rounded bg-[#F0B90B] text-[#181A20] text-[9px] font-extrabold">
                  NEW
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={loadPositions}
              disabled={loadingPos}
              className="text-[#848E9C] hover:text-white"
            >
              <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
            </button>
          </div>

          <label className="flex items-center justify-end gap-2 text-xs text-[#B7BDC6] cursor-pointer">
            <span>إخفاء الأزواج الأخرى</span>
            <input
              type="checkbox"
              checked={hideOtherPairs}
              onChange={(e) => setHideOtherPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[#1E2329] border-[#2B3139]"
            />
          </label>

          {activeTab === "positions" && visiblePositions.length === 0 && (
            <div className="py-5 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-xl bg-[#1E2329] flex items-center justify-center text-[#848E9C] mb-1.5">
                <ShieldAlert size={20} />
              </div>
              <div className="text-xs text-[#848E9C]">لا توجد صفقات مفتوحة حالياً</div>
            </div>
          )}

          {activeTab === "positions" &&
            visiblePositions.map((pos) => {
              const { pnl, roePct, mktPrice, isLong, margin } = calcPositionPnl(pos);
              const isProfit = pnl >= 0;
              const displayPnl = convertVal(pnl);
              return (
                <div
                  key={pos.id}
                  className="p-2.5 rounded bg-[#1E2329] border border-[#2B3139] flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span className="mono">
                        {(pos.pair || pos.symbol || `${symbolUpper}/USDT`).replace("/", "")}
                      </span>
                      <span className={isLong ? "text-[#0ECB81]" : "text-[#F6465D]"}>
                        {isLong ? "طويل (Long)" : "قصير (Short)"}
                      </span>
                      <span className="mono text-[#F0B90B]">{pos.leverage || 1}x</span>
                    </div>
                    <div className="text-[#848E9C] mono mt-0.5">
                      الهامش: {fmtVal(margin)} | الدخول: {fmtVal(pos.entry_price)} | الحالي:{" "}
                      {fmtVal(mktPrice)}
                    </div>
                  </div>
                  <div className="text-left">
                    <div
                      className={`mono font-bold ${
                        isProfit ? "text-[#0ECB81]" : "text-[#F6465D]"
                      }`}
                    >
                      {isProfit ? "+" : ""}
                      {displayPnl.toFixed(2)} {quoteLabel} ({isProfit ? "+" : ""}
                      {roePct.toFixed(2)}%)
                    </div>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos)}
                      className="mt-1 px-2.5 py-1 rounded bg-[#F6465D]/20 text-[#F6465D] font-bold"
                    >
                      {closingId === pos.id ? "جارٍ الإغلاق..." : "إغلاق"}
                    </button>
                  </div>
                </div>
              );
            })}

          {activeTab === "open" && visibleOpenOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[#848E9C]">لا توجد طلبات مفتوحة حالياً</div>
          )}
          {activeTab === "open" &&
            visibleOpenOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded bg-[#1E2329] border border-[#2B3139] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.symbol}</span> — <span>{o.side}</span>
                  <div className="text-[#848E9C] mt-0.5">
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount} | الرافعة: {o.leverage}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))}
                  className="px-2.5 py-1 rounded bg-[#2B3139] text-[#EAECEF]"
                >
                  إلغاء
                </button>
              </div>
            ))}

          {activeTab === "strategy" && (
            <div className="py-5 text-center text-xs text-[#848E9C]">
              لا توجد استراتيجيات AI نشطة حالياً
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full bg-[#181A20] border border-[#2B3139] rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[#F0B90B]/50"
        >
          <span className="flex items-center gap-1 text-[#B7BDC6] font-semibold">
            <ChevronUp size={14} />
            <span>عرض</span>
          </span>
          <span className="flex items-center gap-2 font-bold text-[#EAECEF] mono">
            <span>دائم رسم بياني {pairLabel}</span>
            <CandlestickChart size={15} className="text-[#F0B90B]" />
          </span>
        </button>
      </div>

      {showCoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowCoinModal(false)}
        >
          <div
            className="bg-[#181A20] border border-[#2B3139] rounded-xl w-full max-w-md p-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-[#EAECEF]">اختر عقد التداول</h3>
              <button
                type="button"
                onClick={() => setShowCoinModal(false)}
                className="p-1 text-[#848E9C]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C]"
              />
              <input
                type="text"
                placeholder="ابحث عن عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#1E2329] border border-[#2B3139] rounded-md py-2 pr-9 pl-3 text-sm outline-none text-[#EAECEF]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#2B3139]">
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
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[#1E2329] rounded"
                  >
                    <div className="flex items-center gap-2">
                      {m.image && (
                        <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />
                      )}
                      <span className="font-bold text-sm text-[#EAECEF] mono">
                        {(m.symbol || "").toUpperCase()}
                        {quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div className="text-[#EAECEF]">{fmtVal(m.live_price)}</div>
                      <div className={mChg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"}>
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

      {showLeverageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowLeverageModal(false)}
        >
          <div
            className="bg-[#181A20] border border-[#2B3139] rounded-xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-[#EAECEF] mb-3">اختر الرافعة المالية</h3>
            <div className="grid grid-cols-3 gap-2">
              {LEVERAGES.map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => {
                    setLeverage(lvl);
                    setShowLeverageModal(false);
                  }}
                  className={`py-2 rounded-md text-xs font-bold mono border ${
                    leverage.toLowerCase() === lvl.toLowerCase()
                      ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                      : "border-[#2B3139] bg-[#1E2329] text-[#EAECEF]"
                  }`}
                >
                  {lvl.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showMarginModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowMarginModal(false)}
        >
          <div
            className="bg-[#181A20] border border-[#2B3139] rounded-xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-[#EAECEF] mb-2">اختر وضع الهامش</h3>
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
                className={`w-full py-2.5 rounded-md text-xs font-bold border ${
                  marginType === item.id
                    ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                    : "border-[#2B3139] bg-[#1E2329] text-[#EAECEF]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showOrderTypeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[#181A20] border border-[#2B3139] rounded-xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-[#EAECEF] mb-2">اختر نوع الأمر</h3>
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
                className={`w-full py-2.5 rounded-md text-xs font-bold border ${
                  orderType === item.id
                    ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                    : "border-[#2B3139] bg-[#1E2329] text-[#EAECEF]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showStepModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowStepModal(false)}
        >
          <div
            className="bg-[#181A20] border border-[#2B3139] rounded-xl w-full max-w-xs p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-[#EAECEF] mb-3">دقة دفتر الأوامر</h3>
            <div className="grid grid-cols-3 gap-2">
              {["0.01", "0.1", "1", "10", "50", "100"].map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => {
                    setOrderBookStep(st);
                    setShowStepModal(false);
                  }}
                  className={`py-2 rounded text-xs font-bold mono border ${
                    orderBookStep === st
                      ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                      : "border-[#2B3139] bg-[#1E2329] text-[#EAECEF]"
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
