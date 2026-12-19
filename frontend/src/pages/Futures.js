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
  RefreshCw,
  SlidersHorizontal,
  Menu,
} from "lucide-react";
import BottomNav from "../components/BottomNav";

const LEVERAGES = ["10x", "20x", "50x", "75x", "100x", "125x", "200x"];

const DEFAULT_COIN = {
  id: "bitcoin",
  symbol: "btc",
  name: "Bitcoin",
  live_price: 67250.0,
  current_price: 67250.0,
  price_change_percentage_24h: 1.85,
};

const safeNum = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export default function Futures() {
  const cryptoCtx = useCrypto() || {};
  const markets = Array.isArray(cryptoCtx.markets) ? cryptoCtx.markets : [];
  const preferredCurrency = cryptoCtx.preferredCurrency || "USDT";
  const sarRate = safeNum(cryptoCtx.sarRate, 3.75) || 3.75;
  const isSar = Boolean(cryptoCtx.isSar);

  const convertVal = useCallback(
    (val) => {
      const num = safeNum(val, 0);
      if (typeof cryptoCtx.convertVal === "function") {
        const res = safeNum(cryptoCtx.convertVal(num), NaN);
        if (Number.isFinite(res)) return res;
      }
      return isSar ? num * sarRate : num;
    },
    [cryptoCtx.convertVal, isSar, sarRate]
  );

  const fmtVal = useCallback(
    (val) => {
      const num = safeNum(val, 0);
      if (typeof cryptoCtx.fmtVal === "function") {
        const out = cryptoCtx.fmtVal(num);
        if (typeof out === "string" && out.trim()) return out;
      }
      const converted = convertVal(num);
      return `${fmtPrice(converted)} ${isSar ? "SAR" : "USDT"}`;
    },
    [cryptoCtx.fmtVal, convertVal, isSar]
  );

  const { user, refresh } = useAuth() || {};
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();

  const [selectedCoin, setSelectedCoin] = useState(() => {
    const found = markets.find((m) => (m?.symbol || "").toUpperCase() === initialSymbol);
    return found || DEFAULT_COIN;
  });

  const [side, setSide] = useState("buy"); // buy | sell
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("20x");
  const [orderType, setOrderType] = useState("Limit");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("67236.5");
  const [sliderPct, setSliderPct] = useState(0);
  const [reduceOnly, setReduceOnly] = useState(false);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);
  const [orderBookStep, setOrderBookStep] = useState("0,1");
  const [orderBookMode, setOrderBookMode] = useState("both");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [showStepModal, setShowStepModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions");
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [loadingPos, setLoadingPos] = useState(false);

  // Sync selected coin when symbol query changes or markets list updates safely
  useEffect(() => {
    if (!markets.length) return;
    setSelectedCoin((prev) => {
      const targetByQuery = markets.find((m) => (m?.symbol || "").toUpperCase() === initialSymbol);
      const updatedPrev = markets.find(
        (m) =>
          (prev?.id && m?.id === prev.id) ||
          (prev?.symbol && (m?.symbol || "").toUpperCase() === (prev.symbol || "").toUpperCase())
      );
      const next = targetByQuery || updatedPrev || markets[0];
      if (
        prev &&
        next &&
        prev.id === next.id &&
        safeNum(prev.live_price ?? prev.current_price) === safeNum(next.live_price ?? next.current_price) &&
        safeNum(prev.price_change_percentage_24h) === safeNum(next.price_change_percentage_24h)
      ) {
        return prev;
      }
      return next || prev;
    });
  }, [markets, initialSymbol]);

  const rawPrice = safeNum(selectedCoin?.live_price ?? selectedCoin?.current_price, 67250.0);
  const livePrice = rawPrice > 0 ? rawPrice : 67250.0;
  const chg = safeNum(selectedCoin?.price_change_percentage_24h, 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}${quoteLabel}`;
  const availableUsdt = safeNum(user?.balances?.USDT, 0);
  const levNum = Math.max(1, parseInt(String(leverage).replace(/x/i, ""), 10) || 20);

  useEffect(() => {
    if (livePrice > 0) {
      const displayBase = convertVal(livePrice * 0.9998);
      if (Number.isFinite(displayBase) && displayBase > 0) {
        setPriceInput(displayBase.toFixed(displayBase >= 100 ? 1 : 2));
      }
    }
  }, [symbolUpper, preferredCurrency, sarRate, livePrice, convertVal]);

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
      /* noop */
    } finally {
      setLoadingPos(false);
    }
  }, [user]);

  useEffect(() => {
    loadPositions();
  }, [loadPositions]);

  const getMarketPriceForSymbol = useCallback(
    (sym) => {
      const clean = (sym || "").replace(/(USDT|SAR)$/i, "").toUpperCase();
      const found = markets.find((m) => (m?.symbol || "").toUpperCase() === clean);
      const p = safeNum(found?.live_price ?? found?.current_price, 0);
      if (p > 0) return p;
      if (clean === symbolUpper && livePrice > 0) return livePrice;
      return null;
    },
    [markets, symbolUpper, livePrice]
  );

  const calcPositionPnl = (pos) => {
    const entry = safeNum(pos?.entry_price, 0);
    const qty = safeNum(pos?.amount, 0);
    const lev = Math.max(1, safeNum(pos?.leverage, 1));
    const margin = safeNum(pos?.margin, (entry * qty) / lev || 1);
    const mktPrice = getMarketPriceForSymbol(pos?.symbol || pos?.pair) ?? entry;
    const isLong = ["buy", "long"].includes((pos?.side || "").toLowerCase());
    const rawPnl = isLong ? (mktPrice - entry) * qty : (entry - mktPrice) * qty;
    const pnl = Number.isFinite(rawPnl) ? rawPnl : 0;
    const roePct = margin > 0 ? (pnl / margin) * 100 : 0;
    return { pnl, roePct, mktPrice, isLong, margin };
  };

  const filteredMarkets = useMemo(
    () =>
      markets.filter(
        (m) =>
          (m?.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m?.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [markets, searchQuery]
  );

  const parsedInputPrice = parseFloat(priceInput);
  const execPriceUsdt =
    orderType === "Limit" && Number.isFinite(parsedInputPrice) && parsedInputPrice > 0
      ? isSar
        ? parsedInputPrice / sarRate
        : parsedInputPrice
      : livePrice;

  const qtyNum = parseFloat(amount) || 0;
  const maxQty = execPriceUsdt > 0 && availableUsdt > 0 ? (availableUsdt * levNum) / execPriceUsdt : 0;
  const costUsdt = execPriceUsdt > 0 && qtyNum > 0 ? (execPriceUsdt * qtyNum) / levNum : 0;

  const asks = useMemo(
    () =>
      [
        { price: convertVal(livePrice * 1.00008), amount: 0.004 },
        { price: convertVal(livePrice * 1.00006), amount: 0.105 },
        { price: convertVal(livePrice * 1.00004), amount: 0.004 },
        { price: convertVal(livePrice * 1.00002), amount: 0.004 },
        { price: convertVal(livePrice * 1.00001), amount: 5.996 },
      ].reverse(),
    [livePrice, convertVal]
  );

  const bids = useMemo(
    () => [
      { price: convertVal(livePrice * 0.99998), amount: 8.142 },
      { price: convertVal(livePrice * 0.99996), amount: 0.191 },
      { price: convertVal(livePrice * 0.99994), amount: 0.004 },
      { price: convertVal(livePrice * 0.99991), amount: 0.005 },
      { price: convertVal(livePrice * 0.99989), amount: 0.004 },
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
      setAmount(coinQty.toFixed(3));
    }
  };

  const handleClosePosition = async (pos) => {
    if (!pos?.id) return;
    setClosingId(pos.id);
    try {
      const { data } = await api.post(`/positions/${pos.id}/close`);
      const pnlVal = convertVal(safeNum(data?.pnl, 0));
      if (typeof refresh === "function") await refresh();
      await loadPositions();
      toast.success(`تم إغلاق الصفقة (${pnlVal >= 0 ? "+" : ""}${pnlVal.toFixed(2)} ${quoteLabel})`);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر إغلاق الصفقة"));
    } finally {
      setClosingId(null);
    }
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }
    const qty = parseFloat(amount);
    if (!amount || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال المبلغ أولاً");
      return;
    }

    const apiSide = side === "buy" ? "long" : "short";

    if (orderType === "Limit") {
      setOpenOrders((prev) => [
        {
          id: Date.now(),
          symbol: pairLabel,
          side: side === "buy" ? "شراء (Long)" : "بيع (Short)",
          leverage,
          priceUsdt: execPriceUsdt,
          amount: qty,
        },
        ...prev,
      ]);
      toast.success("تم تسجيل الطلب الحدي بنجاح");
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
      if (typeof refresh === "function") await refresh();
      await loadPositions();
      setActiveTab("positions");
      toast.success(`تم فتح صفقة ${side === "buy" ? "شراء (Long)" : "بيع (Short)"}`);
      setAmount("");
      setSliderPct(0);
    } catch (err) {
      toast.error(apiErr(err?.response?.data?.detail || "تعذر فتح الصفقة"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none">
      <div className="max-w-3xl mx-auto px-3 pt-2.5 space-y-2">
        {/* Top Futures Bar */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              className="text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
            >
              USDⓈ-M
            </button>
            <button
              type="button"
              onClick={() => toast.info("عقود COIN-M مفعّلة")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              COIN-M
            </button>
            <button
              type="button"
              onClick={() => toast.info("عقود الخيارات مفعّلة")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              الخيارات
            </button>
            <button
              type="button"
              onClick={() => toast.info("مؤشر Smart Money مفعّل")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1 mono"
            >
              Smart Money
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowCoinModal(true)}
            className="p-1 text-[var(--ax-text)] shrink-0"
            aria-label="القائمة"
          >
            <Menu size={18} />
          </button>
        </div>

        {/* Pair & Chart Icons */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-heading font-extrabold text-lg text-[var(--ax-text)] mono"
            >
              <ChevronDown size={15} className="text-[var(--ax-text2)]" />
              <span>{pairLabel}</span>
            </button>
            <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s2)] text-[11px] font-bold text-[var(--ax-text2)]">
              دائم
            </span>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2).replace(".", ",")}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text)] hover:border-[#F0B90B]"
              title="الشارت"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text)]"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* 2-Column Futures Layout */}
        <div className="grid grid-cols-12 gap-3 items-start">
          {/* Right: Buy/Sell + Margin/Leverage + Inputs */}
          <form onSubmit={handleSubmit} className="col-span-7 space-y-2">
            <div className="grid grid-cols-2 bg-[var(--ax-s2)] p-0.5 rounded-lg border border-[var(--ax-border)]">
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`py-2 rounded-md text-xs font-extrabold transition ${
                  side === "sell"
                    ? "bg-[#F6465D] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                بيع
              </button>
              <button
                type="button"
                onClick={() => setSide("buy")}
                className={`py-2 rounded-md text-xs font-extrabold transition ${
                  side === "buy"
                    ? "bg-[#0ECB81] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                شراء
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setShowMarginModal(true)}
                className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-md px-2.5 py-2 text-xs font-bold"
              >
                {marginType === "Cross" ? "المتبادل" : "معزول"}
              </button>
              <button
                type="button"
                onClick={() => setShowLeverageModal(true)}
                className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-md px-2.5 py-2 text-xs font-extrabold mono"
              >
                {leverage}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-md px-3 py-2 text-xs font-bold flex items-center justify-between"
            >
              <ChevronDown size={13} className="text-[var(--ax-text3)]" />
              <span>{orderType === "Limit" ? "طلب حدي" : "طلب السوق"}</span>
            </button>

            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() => setPriceInput(convertVal(livePrice).toFixed(1))}
                className="col-span-4 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-md py-2 text-xs font-bold mono"
              >
                BBO
              </button>
              <div className="col-span-8 bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-md px-2 py-1.5 flex items-center justify-between">
                <span className="text-[10px] text-[var(--ax-text3)]">سعر ({quoteLabel})</span>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-20 bg-transparent text-left text-xs font-extrabold mono text-[var(--ax-text)] outline-none"
                />
              </div>
            </div>

            <div className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus-within:border-[#0ECB81] rounded-md px-2.5 py-2 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setShowCoinModal(true)}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--ax-text)] mono"
              >
                <ChevronDown size={12} className="text-[var(--ax-text3)]" />
                <span>{symbolUpper}</span>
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
                className="w-full bg-transparent text-left text-xs font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
              />
            </div>

            <div className="px-0.5 py-0.5">
              <input
                type="range"
                min="0"
                max="100"
                step="25"
                value={sliderPct}
                onChange={(e) => handlePercent(Number(e.target.value))}
                className="w-full accent-[#1E2329] h-1 bg-[var(--ax-s3)] rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => navigate("/wallet")}
                  className="inline-flex items-center gap-1 font-bold mono text-[var(--ax-text)]"
                >
                  <span className="w-4 h-4 rounded-full bg-[#F0B90B] text-[#1E2329] inline-flex items-center justify-center text-[10px] font-extrabold">
                    +
                  </span>
                  <span>{availableUsdt > 0 ? fmtPrice(convertVal(availableUsdt)) : "--"}</span>
                </button>
                <span className="text-[var(--ax-text3)]">متاح</span>
              </div>

              <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
                <span>TP / SL</span>
                <input
                  type="checkbox"
                  checked={tpSlEnabled}
                  onChange={(e) => setTpSlEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded"
                />
              </label>

              <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
                <span>تخفيض فقط</span>
                <input
                  type="checkbox"
                  checked={reduceOnly}
                  onChange={(e) => setReduceOnly(e.target.checked)}
                  className="w-3.5 h-3.5 rounded"
                />
              </label>
            </div>

            <div className="space-y-1 text-xs mono pt-0.5">
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  {maxQty > 0 ? maxQty.toFixed(3).replace(".", ",") : "0,000"} {symbolUpper}
                </span>
                <span className="text-[var(--ax-text3)] font-sans">حد أقصى</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  {costUsdt > 0 ? convertVal(costUsdt).toFixed(2).replace(".", ",") : "0,00"} {quoteLabel}
                </span>
                <span className="text-[var(--ax-text3)] font-sans">التكلفة</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full py-2.5 rounded-lg font-extrabold text-sm text-white transition ${
                side === "buy"
                  ? "bg-[#0ECB81] hover:bg-[#0bb874]"
                  : "bg-[#F6465D] hover:bg-[#e0384e]"
              } disabled:opacity-60`}
            >
              {submitting ? "جارٍ التنفيذ..." : user ? (side === "buy" ? "شراء" : "بيع") : "وثّق حسابك"}
            </button>
          </form>

          {/* Left: Funding + Order Book */}
          <div className="col-span-5 space-y-1">
            <div className="text-[10px] leading-tight pb-1">
              <div className="text-[var(--ax-text3)]">التمويل (8 ساعة) / العد التنازلي</div>
              <div className="font-bold mono text-[var(--ax-text)] mt-0.5">02:22:19/0,00691%</div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)] pb-1">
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
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s2)]"
                  >
                    <span className="text-[var(--ax-text)]">{ask.amount.toFixed(3).replace(".", ",")}</span>
                    <span className="text-[#F6465D] font-bold">{ask.price.toFixed(1).replace(".", ",")}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="py-1.5 my-0.5">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>
                {convertVal(livePrice).toLocaleString("de-DE", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </div>
              <div className="text-[10px] text-[var(--ax-text3)] mono">
                {convertVal(livePrice * 1.00002).toLocaleString("de-DE", {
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
                    className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s2)]"
                  >
                    <span className="text-[var(--ax-text)]">{bid.amount.toFixed(3).replace(".", ",")}</span>
                    <span className="text-[#0ECB81] font-bold">{bid.price.toFixed(1).replace(".", ",")}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-[#F6465D]">42,82%</span>
                <span className="text-[#0ECB81]">57,18%</span>
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden flex">
                <div className="w-[42.82%] bg-[#F6465D]" />
                <div className="w-[57.18%] bg-[#0ECB81]" />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[11px] mono font-bold"
                >
                  {orderBookStep} ▾
                </button>
                <button
                  type="button"
                  onClick={() => setOrderBookMode((m) => (m === "both" ? "asks" : m === "asks" ? "bids" : "both"))}
                  className="p-1 rounded bg-[var(--ax-s2)] text-[#0ECB81]"
                >
                  <SlidersHorizontal size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Positions / Open Orders / Bots Section */}
        <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                الصفقات ({positions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open"
                    ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bots")}
                className={
                  activeTab === "bots"
                    ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                البوتات
              </button>
            </div>
            <button type="button" onClick={loadPositions} disabled={loadingPos} className="text-[var(--ax-text3)]">
              <RefreshCw size={13} className={loadingPos ? "animate-spin" : ""} />
            </button>
          </div>

          {activeTab === "positions" && positions.length === 0 && (
            <div className="py-6 text-center space-y-1.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text3)] text-lg font-bold">
                !
              </div>
              <div className="text-xs text-[var(--ax-text3)]">لا توجد صفقات</div>
            </div>
          )}

          {activeTab === "positions" &&
            positions.map((pos) => {
              const { pnl, roePct, mktPrice, isLong, margin } = calcPositionPnl(pos);
              const isProfit = pnl >= 0;
              const displayPnl = convertVal(pnl);
              return (
                <div
                  key={pos.id}
                  className="p-2.5 rounded-lg bg-[var(--ax-s2)] flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span className="mono">{(pos.pair || pos.symbol || `${symbolUpper}/USDT`).replace("/", "")}</span>
                      <span className={isLong ? "text-[#0ECB81]" : "text-[#F6465D]"}>
                        {isLong ? "Long" : "Short"}
                      </span>
                      <span className="mono text-[#F0B90B]">{pos.leverage || 1}x</span>
                    </div>
                    <div className="text-[var(--ax-text3)] mono mt-0.5">
                      الهامش: {fmtVal(margin)} | الدخول: {fmtVal(pos.entry_price)} | الحالي: {fmtVal(mktPrice)}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className={`mono font-bold ${isProfit ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>
                      {isProfit ? "+" : ""}
                      {displayPnl.toFixed(2)} {quoteLabel} ({isProfit ? "+" : ""}
                      {roePct.toFixed(2)}%)
                    </div>
                    <button
                      type="button"
                      disabled={closingId === pos.id}
                      onClick={() => handleClosePosition(pos)}
                      className="mt-1 px-2.5 py-1 rounded bg-[#F6465D]/15 text-[#F6465D] font-bold"
                    >
                      {closingId === pos.id ? "جارٍ الإغلاق..." : "إغلاق"}
                    </button>
                  </div>
                </div>
              );
            })}

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-6 text-center text-xs text-[var(--ax-text3)]">لا توجد طلبات مفتوحة</div>
          )}

          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.symbol}</span> — <span>{o.side}</span>
                  <div className="text-[var(--ax-text3)] mt-0.5">
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount} | الرافعة: {o.leverage}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))}
                  className="px-2.5 py-1 rounded bg-[var(--ax-s3)] text-xs font-bold"
                >
                  إلغاء
                </button>
              </div>
            ))}

          {activeTab === "bots" && (
            <div className="py-6 text-center text-xs text-[var(--ax-text3)]">لا توجد بوتات نشطة حالياً</div>
          )}
        </div>

        {/* Bottom Chart Bar */}
        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[#F0B90B]"
        >
          <span className="text-[var(--ax-text3)] font-bold">▴</span>
          <span className="font-bold text-[var(--ax-text)] mono">
            دائم {pairLabel} الرسم البياني
          </span>
        </button>
      </div>

      {/* Modals */}
      {showCoinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowCoinModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-md p-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base">اختر عقد التداول</h3>
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1 text-[var(--ax-text3)]">
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                type="text"
                placeholder="ابحث عن عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]">
              {filteredMarkets.map((m) => {
                const mChg = safeNum(m?.price_change_percentage_24h, 0);
                return (
                  <button
                    type="button"
                    key={m.id || m.symbol}
                    onClick={() => {
                      setSelectedCoin(m);
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image && <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />}
                      <span className="font-bold text-sm mono">
                        {(m.symbol || "").toUpperCase()}{quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div>{fmtVal(m.live_price ?? m.current_price)}</div>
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
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowLeverageModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-3">اختر الرافعة المالية</h3>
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
                      ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                      : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showMarginModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowMarginModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">اختر وضع الهامش</h3>
            {[
              { id: "Cross", label: "المتبادل (Cross)" },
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
                    ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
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
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowOrderTypeModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-5 text-center space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-2">اختر نوع الأمر</h3>
            {[
              { id: "Limit", label: "طلب حدي (Limit)" },
              { id: "Market", label: "طلب السوق (Market)" },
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
                    ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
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
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowStepModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-xs p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm mb-3">دقة دفتر الأوامر</h3>
            <div className="grid grid-cols-3 gap-2">
              {["0,01", "0,1", "1", "10", "50", "100"].map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => {
                    setOrderBookStep(st);
                    setShowStepModal(false);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold mono border ${
                    orderBookStep === st
                      ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                      : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
