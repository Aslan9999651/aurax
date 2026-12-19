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
  ClipboardList,
  ChevronUp,
  Menu,
  ArrowUpDown,
  Sun,
  Moon,
} from "lucide-react";
import { useThemeMode } from "../components/Layout";

export default function Spot() {
  const { markets, preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();
  const initialSide = searchParams.get("side") === "sell" ? "sell" : "buy";

  const [selectedCoin, setSelectedCoin] = useState(() => {
    const found = (markets || []).find((m) => (m.symbol || "").toUpperCase() === initialSymbol);
    return (
      found || {
        id: "bitcoin",
        symbol: "btc",
        name: "Bitcoin",
        live_price: 47232.83,
        price_change_percentage_24h: 7.41,
      }
    );
  });

  const [side, setSide] = useState(initialSide); // buy | sell
  const [orderType, setOrderType] = useState("Market"); // Market | Limit
  const [priceInput, setPriceInput] = useState("47232.83");
  const [amount, setAmount] = useState("");
  const [totalUsdt, setTotalUsdt] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [slippageEnabled, setSlippageEnabled] = useState(false);
  const [mockTrading, setMockTrading] = useState(false);
  const [bookStep, setBookStep] = useState("0,01");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open"); // open | balances | bots
  const [openOrders, setOpenOrders] = useState([]);
  const [executedOrders, setExecutedOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);

  useEffect(() => {
    if (!markets?.length) return;
    setSelectedCoin((prev) => {
      const updated = markets.find((m) => m.id === prev?.id || m.symbol === prev?.symbol);
      return updated || prev || markets[0];
    });
  }, [markets]);

  const currentPrice = Number(selectedCoin?.live_price || 47232.83);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 7.41);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}/${quoteLabel}`;
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const availableDisplayQuote = convertVal(availableUsdt);
  const availableCoin = Number(user?.balances?.[symbolUpper] ?? 0);

  useEffect(() => {
    if (currentPrice > 0) {
      const disp = convertVal(currentPrice);
      setPriceInput(disp.toFixed(disp >= 100 ? 2 : 4));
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
      { price: convertVal(currentPrice * 1.00015), amount: 0.00011 },
      { price: convertVal(currentPrice * 1.00012), amount: 0.00022 },
      { price: convertVal(currentPrice * 1.00008), amount: 0.00012 },
      { price: convertVal(currentPrice * 1.00004), amount: 0.00044 },
      { price: convertVal(currentPrice * 1.00001), amount: 0.9561 },
    ],
    [currentPrice, convertVal]
  );

  const bids = useMemo(
    () => [
      { price: convertVal(currentPrice * 0.99998), amount: 3.11743 },
      { price: convertVal(currentPrice * 0.99995), amount: 0.00278 },
      { price: convertVal(currentPrice * 0.9999), amount: 0.00022 },
      { price: convertVal(currentPrice * 0.99985), amount: 0.00011 },
      { price: convertVal(currentPrice * 0.9998), amount: 0.00204 },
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

  const handleAmountInput = (val) => {
    setAmount(val);
    setSliderPct(0);
    const n = parseFloat(val);
    if (!isNaN(n) && n >= 0 && execPriceDisplay > 0) {
      setTotalUsdt((n * execPriceDisplay).toFixed(2));
    } else {
      setTotalUsdt("");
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
    const next = Math.max(0, cur + dir * 0.1);
    setAmount(next === 0 ? "" : next.toFixed(2));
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
    const qty = parseFloat(amount);
    const tot = parseFloat(totalUsdt);
    const effectiveQty = qty > 0 ? qty : tot > 0 && execPriceDisplay > 0 ? tot / execPriceDisplay : 0;

    if (!effectiveQty || isNaN(effectiveQty) || effectiveQty <= 0) {
      toast.error("يرجى إدخال مقدار أو إجمالي صحيح أكبر من صفر");
      return;
    }

    const totalUsdtVal = effectiveQty * execPriceUsdt;
    const record = {
      id: Date.now(),
      pair: pairLabel,
      side: side === "buy" ? "شراء" : "بيع",
      type: orderType === "Limit" ? "الحد" : "السوق",
      priceUsdt: execPriceUsdt,
      amount: effectiveQty,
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

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2.5">
        {/* Top Navigation Bar matching reference */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-1.5 text-xs">
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              type="button"
              onClick={() => navigate("/markets")}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              تحويل العملة
            </button>
            <button
              type="button"
              className="text-[var(--ax-text)] font-extrabold border-b-2 border-[var(--ax-amber)] pb-1"
            >
              التداول الفوري
            </button>
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              الأسهم
            </button>
            <button
              type="button"
              onClick={() => toast.info("قسم توقع مفعّل")}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              توقع
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1 mono"
            >
              Alpha
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="spot-theme-toggle"
              aria-label="تبديل الوضع الليلي والنهاري"
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)]"
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              aria-label="قائمة الأزواج"
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)]"
            >
              <Menu size={14} />
            </button>
          </div>
        </div>

        {/* Pair Header & Chart Icons */}
        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-heading font-extrabold text-lg text-[var(--ax-text)]"
            >
              <span className="mono">{pairLabel}</span>
              <ChevronDown size={16} className="text-[var(--ax-text3)]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-green" : "text-red"}`}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              title="فتح صفحة الشارت والشموع"
            >
              <CandlestickChart size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
              className="p-1.5 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* Mock trading toggle row */}
        <div className="flex items-center justify-between text-xs py-0.5">
          <div className="flex items-center gap-2 text-[var(--ax-text2)]">
            <span>التداول الاقتراضي</span>
            <button
              type="button"
              onClick={() => setMockTrading((v) => !v)}
              className={`w-9 h-5 rounded-full transition-colors p-0.5 ${
                mockTrading ? "bg-[var(--ax-green)]" : "bg-[var(--ax-s3)]"
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  mockTrading ? "-translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
          <span className="text-[11px] text-[var(--ax-text3)] mono">{preferredCurrency}</span>
        </div>

        {/* Main 2-Column Grid: Right Form (col-7) + Left OrderBook (col-5) */}
        <div className="grid grid-cols-12 gap-2.5 items-start">
          {/* Right: Buy / Sell Form */}
          <div className="col-span-7 space-y-2.5">
            <div className="grid grid-cols-2 bg-[var(--ax-s1)] p-0.5 rounded-lg border border-[var(--ax-border)]">
              <button
                type="button"
                onClick={() => setSide("sell")}
                className={`py-2 rounded-md text-xs font-extrabold transition-all ${
                  side === "sell"
                    ? "bg-[var(--ax-red)] text-white"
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
                    ? "bg-[var(--ax-green)] text-white"
                    : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                }`}
              >
                شراء
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-2">
              <button
                type="button"
                onClick={() => setShowOrderTypeModal(true)}
                className="w-full bg-[var(--ax-s1)] hover:bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-lg px-3 py-2.5 text-xs font-bold flex items-center justify-between"
              >
                <div className="flex items-center gap-1 text-[var(--ax-text3)]">
                  <ChevronDown size={13} />
                  <Info size={13} />
                </div>
                <span className="text-[var(--ax-text)]">
                  {orderType === "Market" ? "طلب السوق" : "طلب حدي"}
                </span>
              </button>

              {orderType === "Limit" && (
                <div className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg px-2.5 py-2 flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPriceInput((p) =>
                        Math.max(0.0001, (parseFloat(p) || execPriceDisplay) - 0.1).toFixed(2)
                      )
                    }
                    className="text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                  >
                    <Minus size={13} />
                  </button>
                  <input
                    type="number"
                    step="any"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full bg-transparent text-center text-xs font-extrabold mono text-[var(--ax-text)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPriceInput(((parseFloat(priceInput) || execPriceDisplay) + 0.1).toFixed(2))
                    }
                    className="text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              )}

              {/* Total / Amount Input */}
              <div className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] focus-within:border-[var(--ax-amber)] rounded-lg px-2.5 py-2.5 flex items-center justify-between gap-1.5">
                <input
                  type="number"
                  step="any"
                  placeholder={side === "buy" ? "الإجمالي" : `المبلغ(${symbolUpper})`}
                  value={side === "buy" ? totalUsdt : amount}
                  onChange={(e) =>
                    side === "buy" ? handleTotalInput(e.target.value) : handleAmountInput(e.target.value)
                  }
                  className="w-full bg-transparent text-right text-xs font-bold mono text-[var(--ax-text)] placeholder-[var(--ax-text3)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCoinModal(true)}
                  className="text-xs font-bold text-[var(--ax-text2)] mono flex items-center gap-0.5 shrink-0"
                >
                  <span>{side === "buy" ? quoteLabel : symbolUpper}</span>
                  <ChevronDown size={12} />
                </button>
              </div>

              {/* Percentage Slider with 5 diamond ticks */}
              <div className="space-y-1 px-0.5 pt-0.5">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="25"
                  value={sliderPct}
                  onChange={(e) => handlePercent(Number(e.target.value))}
                  className="w-full accent-[var(--ax-text)] h-1 bg-[var(--ax-s3)] rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] mono text-[var(--ax-text3)]">
                  {[0, 25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handlePercent(pct)}
                      className={sliderPct === pct ? "text-[var(--ax-text)] font-bold" : ""}
                    >
                      ◆
                    </button>
                  ))}
                </div>
              </div>

              {/* Slippage tolerance checkbox */}
              <label className="flex items-center justify-between text-xs text-[var(--ax-text2)] cursor-pointer pt-1">
                <span className="border-b border-dotted border-[var(--ax-text3)]">
                  نسبة تحمل الانزلاق
                </span>
                <input
                  type="checkbox"
                  checked={slippageEnabled}
                  onChange={(e) => setSlippageEnabled(e.target.checked)}
                  className="w-4 h-4 rounded bg-[var(--ax-s1)] border-[var(--ax-border)]"
                />
              </label>

              {/* Available / Max Buy / Est. Fee */}
              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">متاح ▾</span>
                  <button
                    type="button"
                    onClick={() => navigate("/wallet")}
                    className="font-bold mono text-[var(--ax-text)] flex items-center gap-1"
                  >
                    <span className="w-4 h-4 rounded-full bg-[var(--ax-amber)] text-[#1E2329] inline-flex items-center justify-center text-[10px] font-extrabold">
                      +
                    </span>
                    <span>
                      {fmtPrice(availableDisplayQuote)} {quoteLabel}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">الحد الأقصى للشراء</span>
                  <span className="mono font-bold text-[var(--ax-text)]">
                    0 {symbolUpper}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">الرسوم التقديرية</span>
                  <span className="mono font-bold text-[var(--ax-text)]">
                    -- {symbolUpper}
                  </span>
                </div>
              </div>

              {/* Primary Action CTA matching reference green button */}
              <button
                type="submit"
                className={`w-full py-3 rounded-lg font-heading font-extrabold text-sm transition-all mt-1 ${
                  side === "buy"
                    ? "bg-[var(--ax-green)] hover:bg-[var(--ax-green-hover)] text-white"
                    : "bg-[var(--ax-red)] hover:bg-[var(--ax-red-hover)] text-white"
                }`}
              >
                {user
                  ? side === "buy"
                    ? `شراء ${symbolUpper}`
                    : `بيع ${symbolUpper}`
                  : "وثّق حسابك"}
              </button>
            </form>
          </div>

          {/* Left: Order Book (Asks + Mid Price + Bids) */}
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

            <div className="space-y-0.5">
              {asks.map((ask, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[2px] hover:bg-[var(--ax-s1)] rounded"
                >
                  <span className="text-[var(--ax-text2)]">{ask.amount.toFixed(5)}</span>
                  <span className="text-red font-bold">{ask.price.toFixed(2)}</span>
                </button>
              ))}
            </div>

            <div className="py-1.5 my-0.5 border-y border-[var(--ax-border)]/50">
              <div className={`text-sm font-extrabold mono ${chg >= 0 ? "text-green" : "text-red"}`}>
                {fmtPrice(convertVal(currentPrice))}
              </div>
              <div className="text-[10px] text-[var(--ax-text3)] mono">
                ≈ ${fmtPrice(currentPrice)}
              </div>
            </div>

            <div className="space-y-0.5">
              {bids.map((bid, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(bid.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[2px] hover:bg-[var(--ax-s1)] rounded"
                >
                  <span className="text-[var(--ax-text2)]">{bid.amount.toFixed(5)}</span>
                  <span className="text-green font-bold">{bid.price.toFixed(2)}</span>
                </button>
              ))}
            </div>

            {/* Buy / Sell Ratio Bar + Step Selector */}
            <div className="pt-1.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-red">22,98%</span>
                <span className="text-green">77,02%</span>
              </div>
              <div className="h-1 w-full rounded-full overflow-hidden flex">
                <div className="w-[23%] bg-[var(--ax-red)]" />
                <div className="w-[77%] bg-[var(--ax-green)]" />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setBookStep((s) => (s === "0,01" ? "0,1" : "0,01"))}
                  className="px-2 py-0.5 rounded bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[11px] mono text-[var(--ax-text)] flex items-center gap-1"
                >
                  <span>{bookStep}</span>
                  <ChevronDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/chart?symbol=${symbolUpper}&mode=depth`)}
                  className="p-1 rounded bg-[var(--ax-s1)] border border-[var(--ax-border)] text-green"
                  title="عمق السوق"
                >
                  <ArrowUpDown size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Orders / Balances / Bots Section matching reference */}
        <div className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("open")}
                className={
                  activeTab === "open"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                الطلبات المفتوحة ({openOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("balances")}
                className={
                  activeTab === "balances"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                الأرصدة ({executedOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bots")}
                className={
                  activeTab === "bots"
                    ? "text-[var(--ax-text)] border-b-2 border-[var(--ax-amber)] pb-1"
                    : "text-[var(--ax-text3)] pb-1"
                }
              >
                البوتات
              </button>
            </div>
            <ClipboardList size={14} className="text-[var(--ax-text3)]" />
          </div>

          <label className="flex items-center justify-end gap-2 text-xs text-[var(--ax-text2)] cursor-pointer">
            <span>إخفاء الأزواج الأخرى</span>
            <input
              type="checkbox"
              checked={hideOtherPairs}
              onChange={(e) => setHideOtherPairs(e.target.checked)}
              className="w-3.5 h-3.5 rounded bg-[var(--ax-s2)] border-[var(--ax-border)]"
            />
          </label>

          {activeTab === "open" && openOrders.length === 0 && (
            <div className="py-5 flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text3)]">
                <ClipboardList size={20} />
              </div>
              <div className="text-xs font-bold text-[var(--ax-text2)]">لا توجد طلبات مفتوحة</div>
              <div className="text-[11px] text-[var(--ax-text3)]">
                دع أفضل المتداولين يتداولون لصالحك
              </div>
              <button
                type="button"
                onClick={() => navigate("/markets")}
                className="px-4 py-1.5 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] transition"
              >
                تداول النسخ
              </button>
            </div>
          )}

          {activeTab === "open" &&
            openOrders.map((o) => (
              <div
                key={o.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{o.pair}</span> —{" "}
                  <span className={o.side === "شراء" ? "text-green" : "text-red"}>{o.side}</span>
                  <div className="text-[var(--ax-text2)] mt-0.5">
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount} | المجموع: {fmtVal(o.totalUsdt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((item) => item.id !== o.id))}
                  className="px-2.5 py-1 rounded bg-[var(--ax-s3)] text-[var(--ax-text)]"
                >
                  إلغاء
                </button>
              </div>
            ))}

          {activeTab === "balances" && executedOrders.length === 0 && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              لا توجد صفقات منفذة حالياً
            </div>
          )}
          {activeTab === "balances" &&
            executedOrders.map((tr) => (
              <div
                key={tr.id}
                className="p-2.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs mono"
              >
                <div>
                  <span className="font-bold">{tr.pair}</span> —{" "}
                  <span className={tr.side === "شراء" ? "text-green" : "text-red"}>{tr.side}</span>
                  <div className="text-[var(--ax-text2)] mt-0.5">
                    الكمية: {tr.amount} | السعر: {fmtVal(tr.priceUsdt)} | المجموع: {fmtVal(tr.totalUsdt)}
                  </div>
                </div>
                <span className="text-[var(--ax-text3)]">{tr.time}</span>
              </div>
            ))}

          {activeTab === "bots" && (
            <div className="py-5 text-center text-xs text-[var(--ax-text3)]">
              لا توجد بوتات تداول نشطة حالياً
            </div>
          )}
        </div>

        {/* Chart Drawer Bar matching reference */}
        <button
          type="button"
          onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
          className="w-full bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs hover:border-[var(--ax-border-active)]"
        >
          <span className="flex items-center gap-1 text-[var(--ax-text2)] font-semibold">
            <ChevronUp size={14} />
          </span>
          <span className="flex items-center gap-2 font-bold text-[var(--ax-text)] mono">
            <span>رسم {pairLabel} البياني</span>
            <CandlestickChart size={15} className="text-[var(--ax-text2)]" />
          </span>
        </button>
      </div>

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
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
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
                      <div className={mChg >= 0 ? "text-green" : "text-red"}>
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
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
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
                    ? "border-[var(--ax-amber)] bg-[var(--ax-s2)] text-[var(--ax-amber)]"
                    : "border-[var(--ax-border)] bg-[var(--ax-bg)] text-[var(--ax-text)]"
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
