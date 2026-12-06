import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { ChevronDown, X, Search, Wallet, ClipboardList } from "lucide-react";

export default function Spot() {
  const { markets } = useCrypto();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedCoin, setSelectedCoin] = useState(
    markets[0] || { id: "bitcoin", symbol: "btc", name: "Bitcoin", live_price: 86009.4, price_change_percentage_24h: 0.51 }
  );
  const [side, setSide] = useState("buy");
  const [orderType, setOrderType] = useState("Market");
  const [amount, setAmount] = useState("");
  const [priceInput, setPriceInput] = useState("86009.40");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeTab, setActiveTab] = useState("open");
  const [openOrders, setOpenOrders] = useState([]);

  useEffect(() => {
    if (markets?.length) {
      const updated = markets.find((m) => m.id === selectedCoin?.id || m.symbol === selectedCoin?.symbol) || markets[0];
      setSelectedCoin(updated);
    }
  }, [markets]);

  const currentPrice = Number(selectedCoin?.live_price || 86009.4);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const availableUsdt = Number(user?.balances?.USDT || 0);
  const availableCoin = Number(user?.balances?.[symbolUpper] || 0);

  useEffect(() => {
    if (currentPrice > 0) {
      setPriceInput(currentPrice.toFixed(currentPrice >= 100 ? 2 : 4));
    }
  }, [symbolUpper, orderType]);

  const filteredMarkets = (markets || []).filter(
    (m) =>
      (m.symbol || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const asks = [
    { price: currentPrice * 1.0005, amount: 0.15169 },
    { price: currentPrice * 1.0004, amount: 0.31689 },
    { price: currentPrice * 1.0003, amount: 1.06523 },
    { price: currentPrice * 1.0002, amount: 0.00012 },
    { price: currentPrice * 1.0001, amount: 9.82684 },
  ].reverse();

  const bids = [
    { price: currentPrice * 0.9999, amount: 0.47684 },
    { price: currentPrice * 0.9998, amount: 0.00049 },
    { price: currentPrice * 0.9997, amount: 0.04959 },
    { price: currentPrice * 0.9996, amount: 0.00007 },
    { price: currentPrice * 0.9995, amount: 0.00007 },
  ];

  const handlePercentFill = (pct) => {
    const execPrice = orderType === "Limit" ? parseFloat(priceInput) || currentPrice : currentPrice;
    if (side === "buy") {
      if (!availableUsdt || availableUsdt <= 0) {
        toast.error("رصيد USDT المتاح 0.00");
        return;
      }
      if (execPrice > 0) {
        const usdtAlloc = (availableUsdt * pct) / 100;
        setAmount((usdtAlloc / execPrice).toFixed(5));
      }
    } else {
      if (!availableCoin || availableCoin <= 0) {
        toast.error(`رصيد ${symbolUpper} المتاح 0.00`);
        return;
      }
      const coinAlloc = (availableCoin * pct) / 100;
      setAmount(coinAlloc.toFixed(5));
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

    const execPrice = orderType === "Limit" ? parseFloat(priceInput) || currentPrice : currentPrice;

    const newOrder = {
      id: Date.now(),
      symbol: `${symbolUpper}/USDT`,
      side: side === "buy" ? "شراء" : "بيع",
      type: orderType,
      price: execPrice,
      amount: qty,
      time: new Date().toLocaleTimeString("ar-EG"),
    };

    setOpenOrders((prev) => [newOrder, ...prev]);
    toast.success("تم تسجيل أمر التداول الفوري بنجاح");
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
              <span>{symbolUpper}/USDT</span>
              <ChevronDown size={16} className="text-[var(--ax-text3)]" />
            </div>
            <div className="text-xs mono">
              <span className={chg >= 0 ? "text-green" : "text-red"}>
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-[var(--ax-s2)] border border-[var(--ax-border)] text-xs font-bold text-cyan">
            التداول الفوري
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
              {asks.map((ask, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(ask.price >= 100 ? 2 : 4));
                  }}
                  className="w-full flex justify-between text-xs mono text-red hover:bg-[var(--ax-s2)] px-1.5 py-0.5 rounded transition-colors"
                >
                  <span>{ask.price.toFixed(ask.price >= 100 ? 2 : 4)}</span>
                  <span className="text-[var(--ax-text2)]">{ask.amount.toFixed(5)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="py-2.5 my-1.5 border-y border-[var(--ax-border)] flex justify-between items-center bg-[var(--ax-s2)] px-3 rounded-lg">
            <span className={`font-heading font-extrabold text-base mono ${chg >= 0 ? "text-green" : "text-red"}`}>
              ${fmtPrice(currentPrice)}
            </span>
            <span className="text-[11px] text-[var(--ax-text3)] mono">≈ ${fmtPrice(currentPrice)}</span>
          </div>

          <div className="space-y-1 mt-1">
            {bids.map((bid, i) => (
              <button
                type="button"
                key={i}
                onClick={() => {
                  setOrderType("Limit");
                  setPriceInput(bid.price.toFixed(bid.price >= 100 ? 2 : 4));
                }}
                className="w-full flex justify-between text-xs mono text-green hover:bg-[var(--ax-s2)] px-1.5 py-0.5 rounded transition-colors"
              >
                <span>{bid.price.toFixed(bid.price >= 100 ? 2 : 4)}</span>
                <span className="text-[var(--ax-text2)]">{bid.amount.toFixed(5)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Order Form */}
        <div className="lg:col-span-7 panel p-4">
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={() => setSide("buy")}
              className={`py-2.5 rounded-xl font-bold text-sm transition-all ${
                side === "buy"
                  ? "bg-[var(--ax-green)] text-[#041016]"
                  : "bg-[var(--ax-s2)] text-[var(--ax-text2)] hover:text-white"
              }`}
            >
              شراء {symbolUpper}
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
              بيع {symbolUpper}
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
                {side === "buy"
                  ? `متاح: ${fmtPrice(availableUsdt)} USDT`
                  : `متاح: ${fmtPrice(availableCoin)} ${symbolUpper}`}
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
                  ? `شراء ${symbolUpper}`
                  : `بيع ${symbolUpper}`
                : "تسجيل الدخول للتداول"}
            </button>
          </form>
        </div>
      </div>

      {/* Bottom Section */}
      <div className="panel p-4">
        <div className="flex border-b border-[var(--ax-border)] gap-6 text-sm font-semibold mb-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("open")}
            className={`pb-2 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "open" ? "border-[var(--ax-cyan)] text-cyan" : "border-transparent text-[var(--ax-text3)]"
            }`}
          >
            الأوامر المفتوحة ({openOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("assets")}
            className={`pb-2 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === "assets" ? "border-[var(--ax-cyan)] text-cyan" : "border-transparent text-[var(--ax-text3)]"
            }`}
          >
            الأرصدة
          </button>
        </div>

        {activeTab === "open" && openOrders.length === 0 && (
          <div className="py-10 text-center">
            <ClipboardList size={26} className="mx-auto mb-2 text-[var(--ax-text3)]" />
            <div className="text-sm text-[var(--ax-text2)] mb-1">لا توجد أوامر مفتوحة حالياً</div>
            <div className="text-xs text-[var(--ax-text3)]">اختر الزوج والكمية لتنفيذ أمر فوري</div>
          </div>
        )}

        {activeTab === "open" && openOrders.length > 0 && (
          <div className="space-y-2">
            {openOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-3 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] flex justify-between items-center text-xs"
              >
                <div>
                  <div className="font-bold text-sm mb-1 flex items-center gap-2">
                    <span>{ord.symbol}</span>
                    <span className={ord.side === "شراء" ? "text-green" : "text-red"}>{ord.side}</span>
                    <span className="text-[11px] text-[var(--ax-text3)] mono">{ord.time}</span>
                  </div>
                  <div className="text-[var(--ax-text3)] mono">
                    النوع: {ord.type} | السعر: ${fmtPrice(ord.price)} | الكمية: {ord.amount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenOrders((prev) => prev.filter((o) => o.id !== ord.id))}
                  className="px-3 py-1 rounded-lg bg-[var(--ax-red)]/15 text-red hover:bg-[var(--ax-red)]/25 font-semibold"
                >
                  إلغاء
                </button>
              </div>
            ))}
          </div>
        )}

        {activeTab === "assets" && (
          <div className="py-6 text-center text-sm text-[var(--ax-text2)] mono">
            رصيد USDT المتاح: <span className="text-cyan font-bold">{fmtPrice(availableUsdt)} USDT</span>
          </div>
        )}
      </div>

      {/* Coin Selector Modal */}
      {showCoinModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowCoinModal(false)}>
          <div className="panel w-full max-w-md p-4 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-heading font-bold text-base">اختر زوج التداول</h3>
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
                طلب حدي (Limit)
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
