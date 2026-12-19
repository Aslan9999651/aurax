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
} from "lucide-react";

export default function Spot() {
  const { markets, preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSymbol = (searchParams.get("symbol") || "SOL").toUpperCase();
  const initialSide = searchParams.get("side") === "sell" ? "sell" : "buy";

  const [selectedCoin, setSelectedCoin] = useState(() => {
    const found = (markets || []).find((m) => (m.symbol || "").toUpperCase() === initialSymbol);
    return (
      found || {
        id: "solana",
        symbol: "sol",
        name: "Solana",
        live_price: 59.09,
        price_change_percentage_24h: 0.52,
      }
    );
  });

  const [side, setSide] = useState(initialSide); // buy | sell
  const [orderType, setOrderType] = useState("Limit"); // Limit | Market
  const [priceInput, setPriceInput] = useState("59.08");
  const [amount, setAmount] = useState("");
  const [totalUsdt, setTotalUsdt] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [tpSlEnabled, setTpSlEnabled] = useState(false);

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open"); // open | positions | strategies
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

  const currentPrice = Number(selectedCoin?.live_price || 59.09);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0.52);
  const symbolUpper = (selectedCoin?.symbol || "SOL").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}/${quoteLabel}`;
  const availableUsdt = Number(user?.balances?.USDT ?? 0);
  const availableDisplayQuote = convertVal(availableUsdt);
  const availableCoin = Number(user?.balances?.[symbolUpper] ?? 0);

  useEffect(() => {
    if (currentPrice > 0) {
      const disp = convertVal(currentPrice);
      setPriceInput(disp.toFixed(disp >= 100 ? 2 : 2));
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
      { price: convertVal(currentPrice * 1.0005), amount: 326.682 },
      { price: convertVal(currentPrice * 1.0002), amount: 186.478 },
    ],
    [currentPrice, convertVal]
  );

  const bids = useMemo(
    () => [
      { price: convertVal(currentPrice * 0.9998), amount: 412.190 },
      { price: convertVal(currentPrice * 0.9995), amount: 785.410 },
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

  const stepPrice = (dir) => {
    const cur = parseFloat(priceInput) || execPriceDisplay;
    const step = cur >= 100 ? 1 : 0.02;
    setPriceInput(Math.max(0.01, cur + dir * step).toFixed(2));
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
    if (!amount || isNaN(qty) || qty <= 0) {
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

  return (
    <div dir="rtl" className="min-h-screen bg-[#06080b] text-[#eef2f6] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2.5">
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-[#141b24] pb-1.5 text-xs">
          <button type="button" className="text-white font-bold border-b-2 border-[#16c784] pb-1 whitespace-nowrap">
            العقود الفورية
          </button>
          <button
            type="button"
            onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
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

        <div className="flex items-center justify-between gap-2 py-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCoinModal(true)}
              className="flex items-center gap-1.5 font-extrabold text-lg text-white"
            >
              <span className="mono">{pairLabel}</span>
              <ChevronDown size={16} className="text-[#8e99a8]" />
            </button>
            <span className={`text-xs font-bold mono ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/futures?symbol=${symbolUpper}`)}
              className="px-2.5 py-1 rounded-md bg-[#121720] border border-[#1d2635] text-xs font-extrabold text-white mono flex items-center gap-1"
            >
              <span>200X</span>
              <span>◀</span>
            </button>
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
              className="p-1.5 rounded-lg bg-[#11161f] border border-[#1d2635] text-[#cfd7e3]"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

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
                {fmtVal(execPriceUsdt * 0.999)}
              </div>
            </div>
          ) : (
            <div className="w-full bg-[#10141c] border border-[#1a222f] rounded-lg px-3.5 py-2.5 text-xs text-[#7d8794] font-semibold flex items-center justify-between">
              <span className="mono">{fmtVal(currentPrice)}</span>
              <span>سعر السوق</span>
            </div>
          )}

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

          <div className="w-full bg-[#12161f] border border-[#1e2736] focus-within:border-[#16c784] rounded-lg px-3.5 py-2.5">
            <input
              type="number"
              step="any"
              placeholder={`المجموع(${quoteLabel})`}
              value={totalUsdt}
              onChange={(e) => handleTotalInput(e.target.value)}
              className="w-full bg-transparent text-center text-xs font-bold mono text-white placeholder:text-[#6d7785] outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#d7dee8] cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={tpSlEnabled}
              onChange={(e) => setTpSlEnabled(e.target.checked)}
              className="w-4 h-4 rounded bg-[#12161f] border-[#2a3446]"
            />
            <span className="border-b border-dotted border-[#556173]">TP/SL</span>
          </label>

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
                  {side === "buy"
                    ? `${quoteLabel} ${fmtPrice(availableDisplayQuote)}`
                    : `${symbolUpper} ${fmtPrice(availableCoin)}`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPriceInput(convertVal(currentPrice * 1.02).toFixed(2))}
                className="font-bold text-white block hover:text-[#16c784]"
              >
                {quoteLabel} {convertVal(currentPrice * 1.02).toFixed(2)}
              </button>
            </div>

            <div className="space-y-1 text-[#8e99a8] text-right">
              <div className="border-b border-dotted border-[#4b5565] inline-block">المتاح</div>
              <div>
                <span className="border-b border-dotted border-[#4b5565]">أفضل عرض</span>
              </div>
            </div>
          </div>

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

        <div className="bg-[#080b0f] border border-[#161d27] rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8e99a8] pb-1.5 border-b border-[#141b24]">
            <div>
              <div>السعر</div>
              <div>({quoteLabel})</div>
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
              <span className="text-[#eef2f6] font-semibold">{ask.amount.toFixed(3)}</span>
            </button>
          ))}

          <div className="py-1.5 my-1 border-y border-[#141b24] flex items-center justify-between px-1 text-xs mono">
            <span className={`font-extrabold text-sm ${chg >= 0 ? "text-[#16c784]" : "text-[#f6465d]"}`}>
              {fmtVal(currentPrice)}
            </span>
            <span className="text-[#8e99a8]">≈ ${fmtPrice(currentPrice)}</span>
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
              <span className="text-[#eef2f6] font-semibold">{bid.amount.toFixed(3)}</span>
            </button>
          ))}
        </div>

        <div className="bg-[#080b0f] border border-[#161d27] rounded-xl p-3 space-y-2.5">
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
                    السعر: {fmtVal(o.priceUsdt)} | الكمية: {o.amount} | المجموع: {fmtVal(o.totalUsdt)}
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
                    الكمية: {tr.amount} | السعر: {fmtVal(tr.priceUsdt)} | المجموع: {fmtVal(tr.totalUsdt)}
                  </div>
                </div>
                <span className="text-[#7d8794]">{tr.time}</span>
              </div>
            ))}

          {activeTab === "strategies" && (
            <div className="py-4 text-center text-xs text-[#6d7785]">لا توجد استراتيجيات مفعّلة</div>
          )}
        </div>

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
            <span>رسم بياني {pairLabel}</span>
            <CandlestickChart size={15} className="text-[#9aa5b4]" />
          </span>
        </button>
      </div>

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
          <button type="button" className="flex flex-col items-center gap-1 text-white font-bold">
            <span>↻</span>
            <span>تداول</span>
          </button>
          <button type="button" onClick={() => navigate(`/futures?symbol=${symbolUpper}`)} className="flex flex-col items-center gap-1">
            <span>📄</span>
            <span>العقود</span>
          </button>
          <button type="button" onClick={() => navigate("/wallet")} className="flex flex-col items-center gap-1">
            <span>👛</span>
            <span>الأصول</span>
          </button>
        </div>
      </div>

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
                      <span className="font-bold text-sm text-white mono">
                        {(m.symbol || "").toUpperCase()}/{quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div className="text-white">{fmtVal(m.live_price)}</div>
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
