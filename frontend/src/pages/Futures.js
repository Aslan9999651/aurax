import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { ChevronDown, X, Search, ShieldAlert, Wallet } from "lucide-react";

const LEVERAGES = ["5x", "10x", "20x", "50x", "75x", "100x", "125x"];

export default function Futures() {
  const { markets } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets[0] || { id: "bitcoin", symbol: "btc", name: "Bitcoin", live_price: 85887.1, price_change_percentage_24h: -0.46 }
  );
  const [side, setSide] = useState("buy");
  const [marginType, setMarginType] = useState("Cross");
  const [leverage, setLeverage] = useState("20x");
  const [orderType, setOrderType] = useState("Market");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("85887.10");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLeverageModal, setShowLeverageModal] = useState(false);
  const [showMarginModal, setShowMarginModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("positions");
  const [positions, setPositions] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);

  useEffect(() => {
    if (markets?.length) {
      const updated = markets.find((m) => m.id === selectedCoin?.id || m.symbol === selectedCoin?.symbol) || markets[0];
      setSelectedCoin(updated);
    }
  }, [markets]);

  const livePrice = Number(selectedCoin?.live_price || 85887.1);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT || 0);

  useEffect(() => {
    if (livePrice > 0) {
      setPriceInput(livePrice.toFixed(livePrice >= 100 ? 2 : 4));
    }
  }, [symbolUpper, orderType]);

  const filteredMarkets = (markets || []).filter(
    (m) =>
      (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const asks = [
    { price: livePrice * 1.0005, amount: 0.582 },
    { price: livePrice * 1.0004, amount: 0.142 },
    { price: livePrice * 1.0003, amount: 0.583 },
    { price: livePrice * 1.0002, amount: 0.504 },
    { price: livePrice * 1.0001, amount: 9.106 },
  ].reverse();

  const bids = [
    { price: livePrice * 0.9999, amount: 2.182 },
    { price: livePrice * 0.9998, amount: 0.315 },
    { price: livePrice * 0.9997, amount: 0.420 },
    { price: livePrice * 0.9996, amount: 0.804 },
    { price: livePrice * 0.9995, amount: 1.250 },
  ];

  const handlePercentFill = (pct) => {
    if (!availableUsdt || availableUsdt <= 0) {
      toast.error("رصيد USDT المتاح 0.00");
      return;
    }
    const levNum = parseFloat(leverage.replace("x", "")) || 1;
    const execPrice = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;
    if (execPrice > 0) {
      const usdtAlloc = (availableUsdt * pct) / 100;
      const coinQty = (usdtAlloc * levNum) / execPrice;
      setAmount(coinQty.toFixed(4));
    }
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
      toast.error("يرجى إدخال كمية صحيحة أكبر من صفر");
      return;
    }

    const entry = orderType === "Limit" ? parseFloat(priceInput) || livePrice : livePrice;

    if (orderType === "Limit") {
      const newOrder = {
        id: Date.now(),
        symbol: `${symbolUpper}USDT`,
        side: side === "buy" ? "شراء (Long)" : "بيع (Short)",
        leverage,
        price: entry,
        amount: qty,
      };
      setOpenOrders((prev) => [newOrder, ...prev]);
      toast.success("تم تسجيل الطلب المعلق بنجاح");
      setAmount("");
      return;
    }

    const newPosition = {
      id: Date.now(),
      symbol: `${symbolUpper}USDT`,
      side: side === "buy" ? "شراء / طويل (Long)" : "بيع / قصير (Short)",
      isLong: side === "buy",
      leverage,
      marginType,
      entryPrice: entry,
      amount: qty,
      pnlText: "+0.00 USDT (0.00%)",
    };

    setPositions((prev) => [newPosition, ...prev]);
    toast.success("تم فتح صفقة العقود الآجلة بنجاح");
    setAmount("");
  };

  return (
    <div dir="rtl" className="max-w-[1400px] mx-auto px-2 sm:px-4 py-4 text-right space-y-3">
      {/* Top Bar */}
      <div className="panel p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowCoinModal(true)}
          className="flex items-center gap-2.5 text-right hover:opacity-90 transition-opacity"
        >
          {selectedCoin?.image && (
            <img src={selectedCoin.image} alt={symbolUpper} className="w-7 h-7 rounded-full shrink-0" />
          )}
          <div>
            <div className="font-heading font-bold text-base sm:text-lg flex items-center gap-1.5">
              <span>{symbolUpper}USDT</span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--ax-s2)] text-[var(--ax-gold)] border border-[var(--ax-gold)]/20">
                دائم
              </span>
              <ChevronDown size={16} className="text-[var(--ax-text3)]" />
            </div>
            <div className="flex items-center gap-2 text-xs mono">
              <span className={chg >= 0 ? "text-green" : "text-red"}>
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
              <span className="text-[var(--ax-text3)]">معدل التمويل: 0.0159%-</span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-cyan mono">
            USDⓈ-M
          </span>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Order Book */}
        <div className="lg:col-span-5 panel p-3.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-[var(--ax-text3)] mb-2 pb-1.5 border-b border-[var(--ax-border)]">
              <span>السعر (USDT)</span>
              <span>الكمية ({symbolUpper})</span>
            </div>

            <div className="space-y-1 mb-2">
              {asks.map((ask, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(ask.price >= 100 ? 2 : 4));
                  }}
                  className="w-full flex justify-between text-xs mono text-red hover:bg-[var(--ax-s2)] px-1.5 py-0.5 rounded transition-colors"
                >
                  <span>{ask.price.toFixed(ask.price >= 100 ? 2 : 4)}</span>
                  <span className="text-[var(--ax-text2)]">{ask.amount.toFixed(3)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="py-2.5 my-1.5 border-y border-[var(--ax-border)] flex justify-between items-center bg-[var(--ax-s2)] px-3 rounded-lg">
            <span className={`font-heading font-extrabold text-base mono ${chg >= 0 ? "text-green" : "text-red"}`}>
              ${fmtPrice(livePrice)}
            </span>
            <span className="text-[11px] text-[var(--ax-text3)] mono">Mark: ${fmtPrice(livePrice)}</span>
          </div>

          <div className="space-y-1 mt-1">
            {bids.map((bid, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => {
                  setOrderType("Limit");
                  setPriceInput(bid.price.toFixed(bid.price >= 100 ? 2 : 4));
                }}
                className="w-full flex justify-between text-xs mono text-green hover:bg-[var(--ax-s2)] px-1.5 py-0.5 rounded transition-colors"
              >
                <span>{bid.price.toFixed(bid.price >= 100 ? 2 : 4)}</span>
                <span className="text-[var(--ax-text2)]">{bid.amount.toFixed(3)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Order Form */}
        <div className="lg:col-span-7 panel p-4">
          <div className="grid grid-cols-2 gap-2 mb-3">
            <button
              type="button"
              onClick={() => setSide("buy")}
              className={`py-2.5 rounded-xl font-bold text-sm transition-all ${
                side === "buy"
                  ? "bg-[var(--ax-green)] text-[#041016]"
                  : "bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-white"
              }`}
            >
              شراء / طويل (Long)
            </button>
            <button
              type="button"
              onClick={() => setSide("sell")}
              className={`py-2.5 rounded-xl font-bold text-sm transition-all ${
                side === "sell"
                  ? "bg-[var(--ax-red)] text-white"
                  : "bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-white"
              }`}
            >
              بيع / قصير (Short)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3.5">
            <button
              type="button"
              onClick={() => setShowMarginModal(true)}
              className="p-2.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] hover:border-[var(--ax-cyan)] text-xs flex justify-between items-center transition-colors"
            >
              <span>{marginType === "Cross" ? "متبادل (Cross)" : "معزول (Isolated)"}</span>
              <ChevronDown size={14} className="text-[var(--ax-text3)]" />
            </button>

            <button
              type="button"
              onClick={() => setShowLeverageModal(true)}
              className="p-2.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] hover:border-[var(--ax-cyan)] text-xs flex justify-between items-center font-bold text-cyan transition-colors"
            >
              <span>الرافعة: {leverage}</span>
              <ChevronDown size={14} />
            </button>
          </div>

          <div className="mb-3.5">
            <div className="text-xs text-[var(--ax-text3)] mb-1">نوع الأمر</div>
            <button
              type="button"
              onClick={() => setShowOrderTypeModal(true)}
              className="w-full p-2.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] hover:border-[var(--ax-cyan)] text-sm flex justify-between items-center transition-colors"
            >
              <span>{orderType === "Market" ? "أمر السوق (Market)" : "أمر حدي (Limit)"}</span>
              <ChevronDown size={15} className="text-[var(--ax-text3)]" />
            </button>
          </div>

          <form onSubmit={handleTrade} className="space-y-3">
            {orderType === "Limit" && (
              <div>
                <div className="text-xs text-[var(--ax-text3)] mb-1">السعر (USDT)</div>
                <input
                  type="number"
                  step="any"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-[var(--ax-cyan)] rounded-xl px-3 py-2 text-sm mono outline-none text-right"
                />
              </div>
            )}

            <div>
              <div className="text-xs text-[var(--ax-text3)] mb-1">الكمية ({symbolUpper})</div>
              <div className="relative">
                <input
                  type="number"
                  step="any"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-[var(--ax-cyan)] rounded-xl px-3 py-2.5 text-sm mono outline-none text-right pl-14"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--ax-text3)] mono">
                  {symbolUpper}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    type="button"
                    key={pct}
                    onClick={() => handlePercentFill(pct)}
                    className="py-1 rounded-lg bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[11px] mono text-[var(--ax-text2)] hover:text-cyan transition-colors"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-[var(--ax-text3)] flex justify-between items-center pt-1">
              <span className="flex items-center gap-1 mono">
                <Wallet size={13} className="text-cyan" />
                متاح: {fmtPrice(availableUsdt)} USDT
              </span>
              <button
                type="button"
                onClick={() => navigate("/wallet")}
                className="text-cyan font-semibold hover:underline"
              >
                إيداع
              </button>
            </div>

            <button
              type="submit"
              className={`w-full py-3 rounded-xl font-bold text-sm transition-opacity hover:opacity-95 ${
                side === "buy" ? "bg-[var(--ax-green)] text-[#041016]" : "bg-[var(--ax-red)] text-white"
              }`}
            >
              {user
                ? side === "buy"
                  ? `فتح صفقة شراء ${symbolUpper} (Long)`
                  : `فتح صفقة بيع ${symbolUpper} (Short)`
                : "تسجيل الدخول للتداول"}
            </button>
          </form>
        </div>
      </div>

      {/* Bottom Tabs */}
      <div className="panel p-4">
        <div className="flex border-b border-[var(--ax-border)] gap-6 text-sm font-semibold mb-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("positions")}
            className={`pb-2 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "positions" ? "border-[var(--ax-cyan)] text-cyan" : "border-transparent text-[var(--ax-text3)]"
            }`}
          >
            الصفقات ({positions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("open")}
            className={`pb-2 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "open" ? "border-[var(--ax-cyan)] text-cyan" : "border-transparent text-[var(--ax-text3)]"
            }`}
          >
            الطلبات المفتوحة ({openOrders.length})
          </button>
        </div>

        {activeTab === "positions" && positions.length === 0 && (
          <div className="py-10 text-center">
            <ShieldAlert size={26} className="mx-auto mb-2 text-[var(--ax-text3)]" />
            <div className="text-sm text-[var(--ax-text2)] mb-1">لا توجد صفقات مفتوحة حالياً</div>
            <div className="text-xs text-[var(--ax-text3)]">اختر الاتجاه والرافعة المالية لبدء فتح صفقة</div>
          </div>
        )}

        {activeTab === "positions" && positions.length > 0 && (
          <div className="space-y-2">
            {positions.map((pos) => (
              <div
                key={pos.id}
                className="p-3.5 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex flex-wrap justify-between items-center gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-sm mb-1 flex items-center gap-2">
                    <span>{pos.symbol}</span>
                    <span className={pos.isLong ? "text-green" : "text-red"}>{pos.side}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--ax-s3)] text-cyan mono text-[11px]">
                      {pos.leverage}
                    </span>
                  </div>
                  <div className="text-[var(--ax-text3)] mono">
                    الهامش: {pos.marginType} | الدخول: ${fmtPrice(pos.entryPrice)} | الكمية: {pos.amount}
                  </div>
                </div>
                <div className="text-left">
                  <div className="mono font-bold text-green">{pos.pnlText}</div>
                  <button
                    type="button"
                    onClick={() => setPositions((prev) => prev.filter((p) => p.id !== pos.id))}
                    className="mt-1.5 px-3 py-1 rounded-lg bg-[var(--ax-red)]/15 text-red hover:bg-[var(--ax-red)]/25 font-semibold"
                  >
                    إغلاق الصفقة
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === "open" && openOrders.length === 0 && (
          <div className="py-10 text-center text-sm text-[var(--ax-text3)]">لا توجد طلبات معلّقة</div>
        )}

        {activeTab === "open" && openOrders.length > 0 && (
          <div className="space-y-2">
            {openOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs"
              >
                <div>
                  <span className="font-bold">{ord.symbol}</span> — <span>{ord.side}</span>
                  <div className="text-[var(--ax-text3)] mono mt-0.5">
                    السعر: ${fmtPrice(ord.price)} | الكمية: {ord.amount} | الرافعة: {ord.leverage}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((o) => o.id !== ord.id))}
                  className="px-2.5 py-1 rounded-lg bg-[var(--ax-s3)] text-[var(--ax-text2)] hover:text-white"
                >
                  إلغاء
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Coin Selector Modal */}
      {showCoinModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowCoinModal(false)}>
          <div className="panel w-full max-w-md p-4 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-heading font-bold text-base">اختر عقد التداول</h3>
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1.5 rounded-lg hover:bg-[var(--ax-s2)]">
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
                className="w-full bg-[var(--ax-s2)] border border-[var(--ax-border)] focus:border-[var(--ax-cyan)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none text-right"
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
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg transition-colors text-right"
                  >
                    <div className="flex items-center gap-2.5">
                      {m.image && <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />}
                      <span className="font-bold text-sm">
                        {(m.symbol || "").toUpperCase()}
                        <span className="text-[var(--ax-text3)] text-xs">/USDT</span>
                      </span>
                    </div>
                    <div className="text-left mono text-sm">
                      <div>${fmtPrice(m.live_price)}</div>
                      <div className={`text-xs ${mChg >= 0 ? "text-green" : "text-red"}`}>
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowLeverageModal(false)}>
          <div className="panel w-full max-w-xs p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-heading font-bold text-base mb-4">اختر الرافعة المالية</h3>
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
                    leverage === lvl
                      ? "border-[var(--ax-cyan)] bg-[var(--ax-cyan)]/15 text-cyan"
                      : "border-[var(--ax-border)] bg-[var(--ax-s2)] hover:border-[var(--ax-cyan)]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setShowLeverageModal(false)} className="w-full py-2.5 rounded-xl bg-[var(--ax-s2)] text-sm font-semibold">
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Margin Type Modal */}
      {showMarginModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowMarginModal(false)}>
          <div className="panel w-full max-w-xs p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-heading font-bold text-base mb-4">اختر وضع الهامش</h3>
            <div className="space-y-2 mb-4">
              <button
                type="button"
                onClick={() => {
                  setMarginType("Cross");
                  setShowMarginModal(false);
                }}
                className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                  marginType === "Cross"
                    ? "border-[var(--ax-cyan)] bg-[var(--ax-cyan)]/15 text-cyan"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                }`}
              >
                متبادل (Cross)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarginType("Isolated");
                  setShowMarginModal(false);
                }}
                className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                  marginType === "Isolated"
                    ? "border-[var(--ax-cyan)] bg-[var(--ax-cyan)]/15 text-cyan"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                }`}
              >
                معزول (Isolated)
              </button>
            </div>
            <button type="button" onClick={() => setShowMarginModal(false)} className="w-full py-2.5 rounded-xl bg-[var(--ax-s2)] text-sm font-semibold">
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Order Type Modal */}
      {showOrderTypeModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowOrderTypeModal(false)}>
          <div className="panel w-full max-w-xs p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-heading font-bold text-base mb-4">اختر نوع الأمر</h3>
            <div className="space-y-2 mb-4">
              <button
                type="button"
                onClick={() => {
                  setOrderType("Market");
                  setShowOrderTypeModal(false);
                }}
                className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                  orderType === "Market"
                    ? "border-[var(--ax-cyan)] bg-[var(--ax-cyan)]/15 text-cyan"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                }`}
              >
                أمر السوق (Market)
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType("Limit");
                  setShowOrderTypeModal(false);
                }}
                className={`w-full py-3 rounded-xl text-sm font-bold border transition-colors ${
                  orderType === "Limit"
                    ? "border-[var(--ax-cyan)] bg-[var(--ax-cyan)]/15 text-cyan"
                    : "border-[var(--ax-border)] bg-[var(--ax-s2)]"
                }`}
              >
                أمر حدي (Limit)
              </button>
            </div>
            <button type="button" onClick={() => setShowOrderTypeModal(false)} className="w-full py-2.5 rounded-xl bg-[var(--ax-s2)] text-sm font-semibold">
              إغلاق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
