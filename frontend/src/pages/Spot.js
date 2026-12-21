import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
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
  Info,
  ClipboardList,
  ChevronUp,
  Menu,
  ArrowUpDown,
  Sun,
  Moon,
} from "lucide-react";
import { useThemeMode } from "../components/Layout";

const MARKET_REST_BASES = [
  "https://data-api.binance.vision/api/v3",
  "https://api.binance.com/api/v3",
];

function getDepthBarStyle(pct, isBuy) {
  const widthPct = Math.min(100, Math.max(12, Number(pct) || 12));
  const fillColor = isBuy ? "rgba(16, 185, 129, 0.30)" : "rgba(220, 38, 38, 0.32)";
  return {
    backgroundImage: `linear-gradient(to left, ${fillColor}, ${fillColor})`,
    backgroundPosition: "right center",
    backgroundRepeat: "no-repeat",
    backgroundSize: `${widthPct}% 100%`,
    transition: "background-size 180ms ease-out",
  };
}

async function submitWalletTransfer(payload) {
  try {
    return await api.post("/wallet/transfer", payload);
  } catch (err) {
    if (err?.response?.status === 404) {
      return await api.post("/api/wallet/transfer", payload);
    }
    throw err;
  }
}

export default function Spot() {
  const { markets = [], preferredCurrency, sarRate, isSar, convertVal, fmtVal } = useCrypto();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useThemeMode();

  const initialSymbol = (searchParams.get("symbol") || "BTC").toUpperCase();
  const initialSide = searchParams.get("side") === "sell" ? "sell" : "buy";

  const [streamCoins, setStreamCoins] = useState({});
  const [liveDepth, setLiveDepth] = useState({ bids: [], asks: [] });
  const [waveTick, setWaveTick] = useState(0);
  const pendingRef = useRef({});
  const rafRef = useRef(null);
  const wsRef = useRef(null);
  const depthWsRef = useRef(null);
  const reconnectRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWaveTick((t) => (t + 1) % 360);
    }, 320);
    return () => window.clearInterval(timer);
  }, []);

  const flushCoins = useCallback(() => {
    rafRef.current = null;
    const batch = pendingRef.current;
    const pairs = Object.keys(batch);
    if (!pairs.length) return;
    pendingRef.current = {};

    setStreamCoins((prev) => {
      const next = { ...prev };
      for (const pair of pairs) {
        const t = batch[pair];
        const sym = pair.replace(/USDT$/, "").toLowerCase();
        const old = next[pair] || {};
        const price = Number(t.c ?? old.live_price ?? 0);
        const openPrice = Number(t.o ?? old.openPrice ?? price);
        const pct =
          openPrice > 0
            ? ((price - openPrice) / openPrice) * 100
            : Number(old.price_change_percentage_24h ?? 0);

        next[pair] = {
          ...old,
          id: old.id || sym,
          symbol: sym,
          name: old.name || sym.toUpperCase(),
          image: old.image || "",
          live_price: price > 0 ? price : old.live_price || 0,
          openPrice,
          price_change_percentage_24h: pct,
        };
      }
      return next;
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const loadSnapshot = async () => {
      for (const base of MARKET_REST_BASES) {
        try {
          const res = await fetch(`${base}/ticker/24hr`, { cache: "no-store" });
          if (!res.ok) continue;
          const list = await res.json();
          if (!mountedRef.current || !Array.isArray(list)) return;

          const map = {};
          for (const item of list) {
            const pair = String(item?.symbol || "").toUpperCase();
            if (!pair.endsWith("USDT")) continue;
            const sym = pair.replace(/USDT$/, "").toLowerCase();
            const price = Number(item.lastPrice || 0);
            if (!Number.isFinite(price) || price <= 0) continue;
            map[pair] = {
              id: sym,
              symbol: sym,
              name: sym.toUpperCase(),
              image: "",
              live_price: price,
              openPrice: Number(item.openPrice || price),
              price_change_percentage_24h: Number(item.priceChangePercent || 0),
            };
          }
          setStreamCoins(map);
          return;
        } catch {
          // try fallback
        }
      }
    };

    const connectWs = () => {
      if (!mountedRef.current) return;
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=!miniTicker@arr");
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const parsed = JSON.parse(evt.data);
          const arr = Array.isArray(parsed?.data) ? parsed.data : [];
          for (const t of arr) {
            if (t?.s && String(t.s).endsWith("USDT")) {
              pendingRef.current[String(t.s).toUpperCase()] = t;
            }
          }
          if (!rafRef.current) {
            rafRef.current = window.requestAnimationFrame(flushCoins);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        reconnectRef.current = window.setTimeout(connectWs, 2000);
      };
    };

    loadSnapshot();
    connectWs();

    return () => {
      mountedRef.current = false;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (reconnectRef.current) window.clearTimeout(reconnectRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [flushCoins]);

  const liveMarkets = useMemo(() => {
    const map = new Map();
    (markets || []).forEach((m) => {
      const sym = String(m?.symbol || "").toUpperCase();
      if (sym) map.set(`${sym}USDT`, m);
    });
    Object.entries(streamCoins).forEach(([pair, b]) => {
      const prev = map.get(pair);
      map.set(pair, {
        ...(prev || {}),
        ...b,
        name: prev?.name || b.name,
        image: prev?.image || b.image,
      });
    });
    return Array.from(map.values());
  }, [markets, streamCoins]);

  const [selectedSymbol, setSelectedSymbol] = useState(initialSymbol);
  const [side, setSide] = useState(initialSide);
  const [orderType, setOrderType] = useState("Market");
  const [priceInput, setPriceInput] = useState("");
  const [amount, setAmount] = useState("");
  const [totalUsdt, setTotalUsdt] = useState("");
  const [sliderPct, setSliderPct] = useState(0);
  const [slippageEnabled, setSlippageEnabled] = useState(false);
  const [mockTrading, setMockTrading] = useState(false);
  const [bookStep, setBookStep] = useState("0,01");

  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showOrderTypeModal, setShowOrderTypeModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState("spot");
  const [transferTo, setTransferTo] = useState("futures");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [activeTab, setActiveTab] = useState("open");
  const [openOrders, setOpenOrders] = useState([]);
  const [executedOrders, setExecutedOrders] = useState([]);
  const [hideOtherPairs, setHideOtherPairs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedCoin = useMemo(() => {
    return (
      liveMarkets.find((m) => (m.symbol || "").toUpperCase() === selectedSymbol.toUpperCase()) || {
        id: selectedSymbol.toLowerCase(),
        symbol: selectedSymbol.toLowerCase(),
        name: selectedSymbol,
        live_price: 0,
        price_change_percentage_24h: 0,
      }
    );
  }, [liveMarkets, selectedSymbol]);

  const currentPrice = Number(selectedCoin?.live_price || selectedCoin?.current_price || 0);
  const chg = Number(selectedCoin?.price_change_percentage_24h || 0);
  const symbolUpper = (selectedCoin?.symbol || "BTC").toUpperCase();
  const quoteLabel = isSar ? "SAR" : "USDT";
  const pairLabel = `${symbolUpper}/${quoteLabel}`;

  const spotBalances = useMemo(() => {
    if (user?.spot_balances && typeof user.spot_balances === "object") {
      return user.spot_balances;
    }
    return user?.balances || {};
  }, [user]);

  const futuresBalances = useMemo(() => {
    if (user?.futures_balances && typeof user.futures_balances === "object") {
      return user.futures_balances;
    }
    return {};
  }, [user]);

  const availableUsdt = Number(spotBalances?.USDT ?? 0);
  const availableDisplayQuote = convertVal(availableUsdt);
  const availableCoin = Number(spotBalances?.[symbolUpper] ?? 0);

  useEffect(() => {
    setLiveDepth({ bids: [], asks: [] });
    const pairLower = `${symbolUpper.toLowerCase()}usdt`;
    const dWs = new WebSocket(`wss://stream.binance.com:9443/ws/${pairLower}@depth10@100ms`);
    depthWsRef.current = dWs;
    dWs.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        if (data?.bids || data?.asks) {
          setLiveDepth({
            bids: (data.bids || []).slice(0, 5),
            asks: (data.asks || []).slice(0, 5),
          });
        }
      } catch {
        // ignore
      }
    };
    return () => dWs.close();
  }, [symbolUpper]);

  useEffect(() => {
    if (currentPrice > 0) {
      const disp = convertVal(currentPrice);
      setPriceInput(disp.toFixed(disp >= 100 ? 2 : 4));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolUpper, preferredCurrency, sarRate]);

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveMarkets.slice(0, 120);
    return liveMarkets
      .filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [liveMarkets, searchQuery]);

  const parsedPriceInput = parseFloat(priceInput);
  const execPriceUsdt =
    orderType === "Limit" && Number.isFinite(parsedPriceInput) && parsedPriceInput > 0
      ? isSar
        ? parsedPriceInput / sarRate
        : parsedPriceInput
      : currentPrice;

  const execPriceDisplay = convertVal(execPriceUsdt);

  const { asks, bids, buyRatioPct, sellRatioPct } = useMemo(() => {
    const stepUnit = Math.max(0.0001, currentPrice * 0.00004);
    const rawAsks = Array.from({ length: 5 }, (_, idx) => {
      const wsRow = liveDepth.asks[4 - idx];
      const p = wsRow ? parseFloat(wsRow[0]) : currentPrice + (5 - idx) * stepUnit;
      const amt = wsRow ? parseFloat(wsRow[1]) : 0.05 + idx * 0.14;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const rawBids = Array.from({ length: 5 }, (_, idx) => {
      const wsRow = liveDepth.bids[idx];
      const p = wsRow ? parseFloat(wsRow[0]) : Math.max(0.00001, currentPrice - (idx + 1) * stepUnit);
      const amt = wsRow ? parseFloat(wsRow[1]) : 0.06 + idx * 0.16;
      return { price: convertVal(p), amount: Number.isFinite(amt) ? amt : 0 };
    });

    const sumBids = rawBids.reduce((s, r) => s + r.amount, 0);
    const sumAsks = rawAsks.reduce((s, r) => s + r.amount, 0);
    const tot = sumBids + sumAsks;
    const buyPct = tot > 0 ? Math.min(90, Math.max(10, (sumBids / tot) * 100)) : 50;
    const sellPct = 100 - buyPct;

    const maxAskAmt = Math.max(0.0001, ...rawAsks.map((r) => r.amount));
    const maxBidAmt = Math.max(0.0001, ...rawBids.map((r) => r.amount));

    const asksArr = rawAsks.map((r, idx) => {
      const sizeRatio = (r.amount / maxAskAmt) * 58;
      const flowShift = (sellPct - 50) * 0.35;
      const waveMotion = Math.sin(waveTick * 0.45 + idx * 1.1) * 7;
      const depthPct = Math.min(96, Math.max(16, Math.round(24 + sizeRatio + flowShift + waveMotion)));
      return { ...r, depthPct };
    });

    const bidsArr = rawBids.map((r, idx) => {
      const sizeRatio = (r.amount / maxBidAmt) * 58;
      const flowShift = (buyPct - 50) * 0.35;
      const waveMotion = Math.cos(waveTick * 0.45 + idx * 1.1) * 7;
      const depthPct = Math.min(96, Math.max(16, Math.round(24 + sizeRatio + flowShift + waveMotion)));
      return { ...r, depthPct };
    });

    return {
      asks: asksArr,
      bids: bidsArr,
      buyRatioPct: buyPct,
      sellRatioPct: sellPct,
    };
  }, [currentPrice, liveDepth, convertVal, waveTick]);

  const handlePercent = (pct) => {
    setSliderPct(pct);
    if (side === "buy") {
      if (availableUsdt <= 0) {
        toast.error(`رصيد الفوري ${quoteLabel} المتاح 0.00`);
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

  const openTransferDialog = () => {
    if (!user) {
      navigate("/login");
      return;
    }
    setTransferFrom("spot");
    setTransferTo("futures");
    setTransferAmount("");
    setShowTransferModal(true);
  };

  const getSourceTransferUsdt = () => {
    if (transferFrom === "spot") {
      return Number(spotBalances?.USDT ?? 0);
    }
    return Number(futuresBalances?.USDT ?? 0);
  };

  const handleConfirmTransfer = async () => {
    const rawAmt = parseFloat(transferAmount);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      toast.error("يرجى إدخال مبلغ صحيح أكبر من صفر");
      return;
    }
    const usdtAmt = isSar ? rawAmt / sarRate : rawAmt;
    if (usdtAmt > getSourceTransferUsdt() + 1e-9) {
      toast.error("الرصيد المتاح في المحفظة المصدر غير كافٍ");
      return;
    }
    setTransferring(true);
    try {
      await submitWalletTransfer({
        from_account: transferFrom,
        to_account: transferTo,
        currency: "USDT",
        amount: usdtAmt,
      });
      if (typeof refresh === "function") {
        await refresh();
      }
      toast.success("تم التحويل وتحديث الرصيد في المحفظة والفوري والعقود");
      setShowTransferModal(false);
      setTransferAmount("");
    } catch (err) {
      const detail = err?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : err?.response?.status === 404
          ? "مسار التحويل غير موجود في الخادم؛ تأكد من إضافة /wallet/transfer في server.py وإعادة تشغيل الخادم"
          : "تعذر إتمام التحويل";
      toast.error(apiErr(msg));
    } finally {
      setTransferring(false);
    }
  };

  const handleSubmit = async (e) => {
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

    if (!execPriceUsdt || execPriceUsdt <= 0) {
      toast.error("سعر العملة غير متاح حالياً");
      return;
    }

    const totalUsdtVal = effectiveQty * execPriceUsdt;

    if (orderType === "Market") {
      setSubmitting(true);
      try {
        await api.post("/orders", {
          pair: `${symbolUpper}/USDT`,
          symbol: symbolUpper,
          market: "spot",
          side: side === "buy" ? "long" : "short",
          order_type: "market",
          price: execPriceUsdt,
          amount: effectiveQty,
          leverage: 1,
        });
        if (typeof refresh === "function") {
          await refresh();
        }
        setExecutedOrders((prev) => [
          {
            id: Date.now(),
            pair: pairLabel,
            side: side === "buy" ? "شراء" : "بيع",
            type: "السوق",
            priceUsdt: execPriceUsdt,
            amount: effectiveQty,
            totalUsdt: totalUsdtVal,
            time: new Date().toLocaleTimeString("ar-EG"),
          },
          ...prev,
        ]);
        toast.success(`تم تنفيذ أمر ${side === "buy" ? "شراء" : "بيع"} ${symbolUpper} الفوري`);
      } catch (err) {
        toast.error(apiErr(err?.response?.data?.detail || "تعذر تنفيذ الأمر الفوري"));
        return;
      } finally {
        setSubmitting(false);
      }
    } else {
      setOpenOrders((prev) => [
        {
          id: Date.now(),
          pair: pairLabel,
          side: side === "buy" ? "شراء" : "بيع",
          type: "الحد",
          priceUsdt: execPriceUsdt,
          amount: effectiveQty,
          totalUsdt: totalUsdtVal,
          time: new Date().toLocaleTimeString("ar-EG"),
        },
        ...prev,
      ]);
      toast.success("تم تسجيل أمر الحد بنجاح");
    }

    setAmount("");
    setTotalUsdt("");
    setSliderPct(0);
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24 text-right select-none">
      <div className="max-w-[540px] mx-auto px-3 pt-2.5 space-y-2.5">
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
              العقود
            </button>
            <button
              type="button"
              onClick={() => navigate(`/chart?symbol=${symbolUpper}`)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] pb-1"
            >
              الشارت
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

        <div className="grid grid-cols-12 gap-2.5 items-start">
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

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">متاح ▾</span>
                  <button
                    type="button"
                    onClick={openTransferDialog}
                    aria-label="تحويل بين الفوري والعقود"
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
                  <span className="mono font-bold text-[var(--ax-text)]">0 {symbolUpper}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--ax-text3)]">الرسوم التقديرية</span>
                  <span className="mono font-bold text-[var(--ax-text)]">-- {symbolUpper}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-3 rounded-lg font-heading font-extrabold text-sm transition-all mt-1 ${
                  side === "buy"
                    ? "bg-[var(--ax-green)] hover:bg-[var(--ax-green-hover)] text-white"
                    : "bg-[var(--ax-red)] hover:bg-[var(--ax-red-hover)] text-white"
                }`}
              >
                {submitting
                  ? "جارٍ التنفيذ..."
                  : user
                  ? side === "buy"
                    ? `شراء ${symbolUpper}`
                    : `بيع ${symbolUpper}`
                  : "وثّق حسابك"}
              </button>
            </form>
          </div>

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
                  style={getDepthBarStyle(ask.depthPct, false)}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(ask.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[3px] px-1.5 rounded-sm"
                >
                  <span className="text-[var(--ax-text)] font-medium">{ask.amount.toFixed(4)}</span>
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
                  style={getDepthBarStyle(bid.depthPct, true)}
                  onClick={() => {
                    setOrderType("Limit");
                    setPriceInput(bid.price.toFixed(2));
                  }}
                  className="w-full flex items-center justify-between text-[11px] mono py-[3px] px-1.5 rounded-sm"
                >
                  <span className="text-[var(--ax-text)] font-medium">{bid.amount.toFixed(4)}</span>
                  <span className="text-green font-bold">{bid.price.toFixed(2)}</span>
                </button>
              ))}
            </div>

            <div className="pt-1.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] mono font-bold">
                <span className="text-red">{sellRatioPct.toFixed(2)}%</span>
                <span className="text-green">{buyRatioPct.toFixed(2)}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex">
                <div
                  style={{ width: `${sellRatioPct}%` }}
                  className="bg-[var(--ax-red)] transition-all duration-150"
                />
                <div
                  style={{ width: `${buyRatioPct}%` }}
                  className="bg-[var(--ax-green)] transition-all duration-150"
                />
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

      {showTransferModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowTransferModal(false)}
        >
          <div
            className="bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-2xl w-full max-w-sm p-4 space-y-3 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-2">
              <h3 className="font-bold text-sm">تحويل بين الفوري والعقود الآجلة</h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="text-[var(--ax-text3)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-[var(--ax-s2)] border border-[var(--ax-border)] rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--ax-text3)]">من</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {transferFrom === "spot"
                    ? "محفظة التداول الفوري (Spot)"
                    : "محفظة العقود الآجلة (Futures)"}
                </span>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom((prev) => (prev === "spot" ? "futures" : "spot"));
                    setTransferTo((prev) => (prev === "futures" ? "spot" : "futures"));
                    setTransferAmount("");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-[var(--ax-amber)] font-bold text-[11px]"
                >
                  تبديل الاتجاه ⇅
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ax-text3)]">إلى</span>
                <span className="font-bold text-[var(--ax-text)]">
                  {transferTo === "futures"
                    ? "محفظة العقود الآجلة (Futures)"
                    : "محفظة التداول الفوري (Spot)"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--ax-text2)]">
              <span>الرصيد المتاح في المحفظة المحددة:</span>
              <span className="font-bold mono text-[var(--ax-text)]">
                {convertVal(getSourceTransferUsdt()).toFixed(2)} {quoteLabel}
              </span>
            </div>

            <div className="bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <input
                type="number"
                step="any"
                placeholder={`أدخل المبلغ (${quoteLabel})`}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full bg-transparent text-xs font-bold mono outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setTransferAmount(convertVal(getSourceTransferUsdt()).toFixed(2))
                }
                className="text-[11px] font-bold text-[var(--ax-amber)] shrink-0"
              >
                الحد الأقصى
              </button>
            </div>

            <button
              type="button"
              disabled={transferring}
              onClick={handleConfirmTransfer}
              className="w-full py-2.5 rounded-xl bg-[var(--ax-amber)] text-[#1E2329] font-extrabold text-xs"
            >
              {transferring ? "جارٍ التحويل..." : "تأكيد التحويل"}
            </button>
          </div>
        </div>
      )}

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
              <h3 className="font-bold text-base">اختر زوج التداول ({liveMarkets.length})</h3>
              <button type="button" onClick={() => setShowCoinModal(false)} className="p-1 text-[var(--ax-text3)]">
                <X size={18} />
              </button>
            </div>
            <div className="relative mb-3">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)]" />
              <input
                type="text"
                placeholder="ابحث عن أي عملة..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--ax-bg)] border border-[var(--ax-border)] rounded-xl py-2 pr-9 pl-3 text-sm outline-none"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ax-border)]">
              {filteredMarkets.map((m) => {
                const mChg = Number(m.price_change_percentage_24h || 0);
                const mPrice = Number(m.live_price || m.current_price || 0);
                return (
                  <button
                    type="button"
                    key={m.id || m.symbol}
                    onClick={() => {
                      setSelectedSymbol((m.symbol || "BTC").toUpperCase());
                      setShowCoinModal(false);
                      setSearchQuery("");
                    }}
                    className="w-full flex justify-between items-center py-2.5 px-2 hover:bg-[var(--ax-s2)] rounded-lg"
                  >
                    <div className="flex items-center gap-2">
                      {m.image ? (
                        <img src={m.image} alt={m.symbol} className="w-6 h-6 rounded-full" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[var(--ax-s2)] text-[var(--ax-amber)] flex items-center justify-center text-[10px] font-bold mono">
                          {(m.symbol || "").slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-sm mono">
                        {(m.symbol || "").toUpperCase()}/{quoteLabel}
                      </span>
                    </div>
                    <div className="text-left mono text-xs">
                      <div>{fmtVal(mPrice)}</div>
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
