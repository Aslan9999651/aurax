import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
  Menu,
  SlidersHorizontal,
} from "lucide-react";
import BottomNav from "../components/BottomNav";

export default function Spot() {
  const { markets, preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();
  const initialSide = searchParams.get("side") === "sell" ? "sell" : "buy";

  const [selectedCoin, setSelectedCoin] = useState(() => {
    const found = (markets || []).find((m) => (m.symbol || "").toUpperCase() === initialSymbol);
    return (
      found || {
        id: "bitcoin",
        symbol: "btc",
        name: "Bitcoin",
        live_price: 47187.52,
        price_change_percentage_24h: 7.49,
      }
    );
  });

  const [side, setSide] = useState(initialSide);
  const [orderType, setOrderType] = useState("Market");
  const [priceInput, setPriceInput] = useState("47187.52");
  const [amount, setAmount] = useState("");
  const [totalUsdt, setTotalUsdt] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [slippageEnabled, setSlippageEnabled] = useState(false);
  const [paperTrading, setPaperTrading] = useState(false);

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open");
  const [openOrders, setOpenOrders] = useState([]);
  const [executedOrders, setExecutedOrders] = useState([]);
  const [showChartBar, setShowChartBar] = useState(true);

  useEffect(() => {
    if (!markets?.length) return;
    setSelectedCoin((prev) => {
      const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
      return updated || prev || markets[0];
    });
  }, [markets]);

  const currentPrice = Number(selectedCoin?.live_price || 47187.52);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 7.49);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}/${quoteLabel}`;
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const availableDisplayQuote = convertVal(availableUsdt);
  const availableCoin = Number(user?.balances?.[symbolUpper] ?? 0);

  useEffect(() => {
    if (currentPrice > 0) {
      const disp = convertVal(currentPrice);
      setPriceInput(disp.toFixed(2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate]);

  const filteredMarkets = useMemo(
    () =>
      (markets || []).filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [markets, searchQuery]
  );

  const parsedPriceInput = parseFloat(priceInput);
  const execPriceUsdt =
    orderType === "Limit" && Number.isFinite(parsedPriceInput) && parsedPriceInput > 0
      ? isSar
        ? parsedPriceInput / sarRate
        : parsedPriceInput
      : currentPrice;

  const execPriceDisplay = convertVal(execPriceUsdt);

  const asks = useMemo(
    () => [
      { price: convertVal(currentPrice * 1.00023), amount: 0.25842 },
      { price: convertVal(currentPrice * 1.00021), amount: 0.00011 },
      { price: convertVal(currentPrice * 1.00018), amount: 0.63078 },
      { price: convertVal(currentPrice * 1.00015), amount: 0.00110 },
      { price: convertVal(currentPrice * 1.00012), amount: 2.80929 },
    ],
    [currentPrice, convertVal]
  );

  const bids = useMemo(
    () => [
      { price: convertVal(currentPrice * 0.99998), amount: 0.86183 },
      { price: convertVal(currentPrice * 0.99995), amount: 0.00011 },
      { price: convertVal(currentPrice * 0.99991), amount: 0.00022 },
      { price: convertVal(currentPrice * 0.99988), amount: 0.00011 },
      { price: convertVal(currentPrice * 0.99985), amount: 0.00023 },
    ],
    [currentPrice, convertVal]
  );

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (side === "buy") {
      if (availableUsdt <= 0) {
        toast.error(`رصيد ${quoteLabel} المتاح 0.00`);
        return;
      }
      const usdtAlloc = (availableUsdt * pct) / 100;
      const displayAlloc = convertVal(usdtAlloc);
      setTotalUsdt(displayAlloc.toFixed(2));
      if (execPriceUsdt > 0) {
        setAmount((usdtAlloc / execPriceUsdt).toFixed(4));
      }
    } else {
      if (availableCoin <= 0) {
        toast.error(`رصيد ${symbolUpper} المتاح 0.00`);
        return;
      }
      const coinAlloc = (availableCoin * pct) / 100;
      setAmount(coinAlloc.toFixed(4));
      setTotalUsdt(convertVal(coinAlloc * execPriceUsdt).toFixed(2));
    }
  };

  const handleTotalInput = (val) => {
    setTotalUsdt(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!isNaN(n) && n >= 0 && execPriceDisplay > 0) {
      setAmount((n / execPriceDisplay).toFixed(4));
    } else {
      setAmount("");
    }
  };

  const stepAmount = (dir) => {
    const cur = parseFloat(amount) || 0;
    const next = Math.max(0, cur + dir * 0.01);
    setAmount(next === 0 ? "" : next.toFixed(4));
    if (next > 0 && execPriceDisplay > 0) {
      setTotalUsdt((next * execPriceDisplay).toFixed(2));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!user) {
      toast.error("يرجى تسجيل الدخول أولاً");
      navigate("/login");
      return;
    }
    const qty = parseFloat(amount) || (parseFloat(totalUsdt) > 0 && execPriceDisplay > 0 ? parseFloat(totalUsdt) / execPriceDisplay : 0);
    if (!qty || isNaN(qty) || qty <= 0) {
      toast.error("يرجى إدخال مقدار صحيح أكبر من صفر");
      return;
    }

    const totalUsdtVal = qty * execPriceUsdt;

    const record = {
      id: Date.now(),
      pair: pairLabel,
      side: side === "buy" ? "شراء" : "بيع",
      type: orderType === "Limit" ? "الحد" : "السوق",
      priceUsdt: execPriceUsdt,
      amount: qty,
      totalUsdt: totalUsdtVal,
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

  const maxBuyCoin = execPriceUsdt > 0 ? (availableUsdt / execPriceUsdt).toFixed(3) : "0";

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none">
      <div className="max-w-3xl mx-auto px-3 pt-2.5 space-y-2.5">
        {/* Top Sub-Nav matching screenshot */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-xs">
          <div className="flex items-center gap-4 whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate("/wallet")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              تحويل العملة
            </button>
            <button
              type="button"
              className="text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
            >
              التداول الفوري
            </button>
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              الأسهم
            </button>
            <button
              type="button"
              onClick={() => navigate("/markets")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              توقّع
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم Alpha مفعّل")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] pb-1"
            >
              Alpha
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

        {/* Pair & % Header */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-heading font-extrabold text-lg text-[var(--ax-text)]"
            >
              <ChevronDown size={16} className="text-[var(--ax-text2)]" />
              <span className="mono">{pairLabel}</span>
            </button>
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
              title="فتح صفحة الشارت والشموع"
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

        {/* Paper Trading toggle row */}
        <div className="flex items-center justify-between text-xs py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaperTrading((v) => !v)}
              className={`w-9 h-5 rounded-full transition p-0.5 ${
                paperTrading ? "bg-[#0ECB81]" : "bg-[var(--ax-s3)]"
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  paperTrading ? "-translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
            <span className="text-[var(--ax-text2)] font-medium">التداول الافتراضي</span>
          </div>
        </div>

        {/* Two-column Spot Trading Form + Order Book */}
        <div className="grid grid-cols-12 gap-3 items-start">
          {/* Right/Main Column: Buy/Sell + Order Form */}
          <form onSubmit={handleSubmit} className="col-span-7 space-y-2.5">
            {/* شراء | بيع */}
            <div className="grid grid-cols-2 bg-[var(--ax-s2)] p-0.5 rounded-lg border border-[var(--ax-border)]">
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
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
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "buy"
                    ? "bg-[#0ECB81] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                شراء
              </button>
            </div>

            {/* Order Type Dropdown */}
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] rounded-lg px-3 py-2.5 text-xs font-bold flex items-center justify-between"
            >
              <div className="flex items-center gap-1.5 text-[var(--ax-text3)]">
                <ChevronDown size={14} />
                <Info size={14} />
              </div>
              <span className="text-[var(--ax-text)]">
                {orderType === "Limit" ? "طلب حدي" : "طلب السوق"}
              </span>
            </button>

            {orderType === "Limit" && (
              <div className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-2.5 py-2 flex items-center justify-between gap-1">
                <button type="button" onClick={() => stepAmount(-1)} className="text-[var(--ax-text3)]">
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-transparent text-center text-xs font-extrabold mono text-[var(--ax-text)] outline-none"
                />
                <button type="button" onClick={() => stepAmount(1)} className="text-[var(--ax-text3)]">
                  <Plus size={14} />
                </button>
              </div>
            )}

            {/* Total / Amount Input with quote selector */}
            <div className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus-within:border-[#0ECB81] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowCoinModal(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ax-text)] mono shrink-0"
              >
                <ChevronDown size={13} className="text-[var(--ax-text3)]" />
                <span>{quoteLabel}</span>
              </button>
              <input
                type="number"
                step="any"
                placeholder="الإجمالي"
                value={totalUsdt}
                onChange={(e) => handleTotalInput(e.target.value)}
                className="w-full bg-transparent text-left text-xs font-bold mono text-[var(--ax-text)] placeholder:text-[var(--ax-text3)] outline-none"
              />
            </div>

            {/* Diamond Slider */}
            <div className="px-0.5 py-1">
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

            {/* Slippage Checkbox */}
            <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
              <span>نسبة تحمل الانزلاق</span>
              <input
                type="checkbox"
                checked={slippageEnabled}
                onChange={(e) => setSlippageEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-[var(--ax-border)]"
              />
            </label>

            {/* Balances & Info Lines */}
            <div className="space-y-1.5 text-xs pt-0.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => navigate("/wallet")}
                  className="inline-flex items-center gap-1 font-bold mono text-[var(--ax-text)]"
                >
                  <span className="w-4 h-4 rounded-full bg-[#F0B90B] text-[#1E2329] inline-flex items-center justify-center text-[10px] font-extrabold">
                    +
                  </span>
                  <span>
                    {side === "buy"
                      ? `${fmtPrice(availableDisplayQuote)} ${quoteLabel}`
                      : `${fmtPrice(availableCoin)} ${symbolUpper}`}
                  </span>
                </button>
                <span className="text-[var(--ax-text3)]">متاح ▾</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-bold mono text-[var(--ax-text)]">
                  {availableUsdt > 0 ? maxBuyCoin : 0} {symbolUpper}
                </span>
                <span className="text-[var(--ax-text3)] border-b border-dotted border-[var(--ax-text3)]">
                  الحد الأقصى للشراء
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-bold mono text-[var(--ax-text)]">-- {symbolUpper}</span>
                <span className="text-[var(--ax-text3)] border-b border-dotted border-[var(--ax-text3)]">
                  الرسوم التقديرية
                </span>
              </div>
            </div>

            {/* Primary Green/Red Action Button */}
            <button
              type="submit"
              className={`w-full py-2.5 rounded-lg font-extrabold text-sm text-white transition-all ${
                side === "buy"
                  ? "bg-[#0ECB81] hover:bg-[#0bb874]"
                  : "bg-[#F6465D] hover:bg-[#e0384e]"
              }`}
            >
              {user ? (side === "buy" ? `شراء ${symbolUpper}` : `بيع ${symbolUpper}`) : "وثّق حسابك"}
            </button>
          </form>

          {/* Left Column: Order Book */}
          <div className="col-span-5 space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--ax-text3)] pb-1">
              <div>
                <div>المبلغ ⇄</div>
                <div>({symbolUpper})</div>
              </div>
              <div className="text-left">
                <div>السعر</div>
                <div>({quoteLabel})</div>
              </div>
            </div>

            {/* Asks (Red) */}
            <div className="space-y-0.5">
              {asks.map((ask, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s2)]"
                >
                  <span className="text-[var(--ax-text)]">{ask.amount.toFixed(5).replace(".", ",")}</span>
                  <span className="text-[#F6465D] font-bold">{ask.price.toFixed(2).replace(".", ",")}</span>
                </button>
              ))}
            </div>

            {/* Current Price Center */}
            <div className="py-1.5 my-0.5">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>
                {convertVal(currentPrice).toLocaleString("de-DE", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
              <div className="text-[10px] text-[var(--ax-text3)] mono">
                ≈ ${convertVal(currentPrice).toLocaleString("de-DE", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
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
                    setPriceInput(bid.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[1px] hover:bg-[var(--ax-s2)]"
                >
                  <span className="text-[var(--ax-text)]">{bid.amount.toFixed(5).replace(".", ",")}</span>
                  <span className="text-[#0ECB81] font-bold">{bid.price.toFixed(2).replace(".", ",")}</span>
                </button>
              ))}
            </div>

            {/* Buy / Sell Depth Ratio Bar */}
            <div className="pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-[#F6465D]">79,53%</span>
                <span className="text-[#0ECB81]">20,47%</span>
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden flex">
                <div className="w-[79.53%] bg-[#F6465D]" />
                <div className="w-[20.47%] bg-[#0ECB81]" />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[11px] mono text-[var(--ax-text)]">
                  0,01 ▾
                </span>
                <span className="p-1 rounded bg-[var(--ax-s2)] text-[#0ECB81]">
                  <SlidersHorizontal size={12} />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Orders Tabs Section */}
        <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4">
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
                onClick={() => setActiveTab("positions")}
                className={
                  activeTab === "positions"
                    ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                الأرصدة ({executedOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategies")}
                className={
                  activeTab === "strategies"
                    ? "text-[var(--ax-text)] font-extrabold border-b-2 border-[#F0B90B] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                البوتات
              </button>
            </div>
          </div>

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-5 text-center space-y-2">
              <div className="w-11 h-11 mx-auto rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text3)] text-lg font-bold">
                !
              </div>
              <div className="text-xs font-bold text-[var(--ax-text2)]">لا توجد طلبات مفتوحة</div>
              <div className="text-[11px] text-[var(--ax-text3)]">
                دع أفضل المتداولين يتداولون لصالحك
              </div>
              <button
                type="button"
                onClick={() => navigate("/markets")}
                className="px-4 py-1.5 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-bold text-[var(--ax-text)]"
              >
                تداول النسخ
              </button>
            </div>
          )}

          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.pair}</span> —{" "}
                  <span className={o.side === "شراء" ? "text-[#0ECB81]" : "text-[#F6465D]"}>{o.side}</span>
                  <div className="text-[var(--ax-text3)] mt-0.5">
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount}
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

          {activeTab === "positions" && executedOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">لا توجد أرصدة صفقات منفذة</div>
          )}

          {activeTab === "positions" &&
            executedOrders.map((tr) => (
              <div
                key={tr.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{tr.pair}</span> —{" "}
                  <span className={tr.side === "شراء" ? "text-[#0ECB81]" : "text-[#F6465D]"}>{tr.side}</span>
                  <div className="text-[var(--ax-text3)] mt-0.5">
                    الكمية: {tr.amount} | المجموع: {fmtVal(tr.totalUsdt)}
                  </div>
                </div>
                <span className="text-[var(--ax-text3)]">{tr.time}</span>
              </div>
            ))}

          {activeTab === "strategies" && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">لا توجد بوتات مفعّلة</div>
          )}
        </div>

        {/* Bottom Expandable Chart Bar */}
        {showChartBar && (
          <button
            type="button"
            onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
            className="w-full rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[#F0B90B]"
          >
            <span
              onClick={(e) => {
                e.stopPropagation();
                setShowChartBar(false);
              }}
              className="text-[var(--ax-text3)] font-bold"
            >
              ▴
            </span>
            <span className="font-bold text-[var(--ax-text)] mono">
              رسم {pairLabel} البياني
            </span>
          </button>
        )}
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
              <h3 className="font-bold text-base">اختر زوج التداول</h3>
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
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image && <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />}
                      <span className="font-bold text-sm mono">
                        {(m.symbol || "").toUpperCase()}/{quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div>{fmtVal(m.live_price)}</div>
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
              { id: "Market", label: "طلب السوق (Market)" },
              { id: "Limit", label: "طلب حدي (Limit)" },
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
                    ? "border-[#0ECB81] bg-[#0ECB81]/15 text-[#0ECB81]"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
