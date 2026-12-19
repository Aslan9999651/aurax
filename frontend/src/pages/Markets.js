import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, SlidersHorizontal, ArrowUpDown, MoreHorizontal } from "lucide-react";
import { useCrypto } from "../context/CryptoContext";
import BottomNav from "../components/BottomNav";

const MAIN_TABS = ["المفضلات", "العملات الرقمية", "التمويل التقليدي", "Alpha", "توقع"];
const MODE_TABS = ["التداول الفوري", "USDⓈ-M", "COIN-M", "الخيارات"];
const FILTER_CHIPS = ["الكل", "bStocks", "tCommodities", "Solana", "WA"];

const getMarketPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const formatComma = (num) => {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return "0,00";
  if (n >= 1000) {
    return n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (n >= 1) {
    return n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  return n.toLocaleString("de-DE", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
};

const formatVol = (vol) => {
  const n = Number(vol || 0);
  if (!Number.isFinite(n) || n <= 0) return "1,20B";
  if (n >= 1e9) return `${(n / 1e9).toLocaleString("de-DE", { maximumFractionDigits: 2 })}B`;
  if (n >= 1e6) return `${(n / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 2 })}M`;
  return n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
};

export default function Markets() {
  const { markets = [], isSar } = useCrypto();
  const [q, setQ] = useState("");
  const [mainTab, setMainTab] = useState("العملات الرقمية");
  const [modeTab, setModeTab] = useState("التداول الفوري");
  const [chip, setChip] = useState("الكل");
  const [quoteCur, setQuoteCur] = useState("USDT");
  const [sortBy, setSortBy] = useState("default");
  const nav = useNavigate();

  const quoteSuffix = isSar ? "SAR" : quoteCur;

  const list = useMemo(() => {
    let items = Array.isArray(markets) ? [...markets] : [];

    if (chip === "Solana") {
      items = items.filter((m) => ["solana", "sol"].includes((m.id || m.symbol || "").toLowerCase()));
      if (!items.length) items = Array.isArray(markets) ? [...markets] : [];
    } else if (chip === "bStocks") {
      items = items.slice(0, 8);
    } else if (chip === "tCommodities") {
      items = items.slice(2, 10);
    } else if (chip === "WA") {
      items = items.slice(1, 9);
    }

    if (q.trim()) {
      const term = q.trim().toLowerCase();
      items = items.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(term) ||
          (m.name || "").toLowerCase().includes(term)
      );
    }

    if (sortBy === "price") {
      items.sort((a, b) => getMarketPrice(b) - getMarketPrice(a));
    } else if (sortBy === "change") {
      items.sort(
        (a, b) =>
          Number(b.price_change_percentage_24h || 0) - Number(a.price_change_percentage_24h || 0)
      );
    }

    return items;
  }, [markets, chip, q, sortBy]);

  const openPair = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (modeTab === "USDⓈ-M" || modeTab === "COIN-M") {
      nav(`/futures?symbol=${sym}`);
    } else {
      nav(`/spot?symbol=${sym}&coin=${m.id}`);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      <div className="max-w-3xl mx-auto px-3.5 pt-3 space-y-3">
        {/* Top Search Row */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 relative">
            <Search
              size={16}
              className="text-[var(--ax-text3)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              data-testid="markets-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث عن العملات والاتجاهات"
              className="w-full h-9 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] pr-9 pl-4 text-xs text-right text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[#F0B90B] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === "default" ? "change" : "default"))}
            aria-label="خيارات"
            className="text-[var(--ax-text)] hover:text-[#F0B90B] p-1"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        {/* Main Category Tabs */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-sm">
          {MAIN_TABS.map((t) => {
            const active = mainTab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setMainTab(t)}
                data-testid={`market-tab-${t}`}
                className={`relative pb-1 whitespace-nowrap transition ${
                  active
                    ? "font-extrabold text-[var(--ax-text)]"
                    : "font-medium text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {t}
                {active && (
                  <span className="absolute -bottom-2 right-1/2 translate-x-1/2 w-4 h-[3px] rounded-full bg-[#F0B90B]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Mode Sub-Tabs */}
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar text-xs">
          {MODE_TABS.map((mTab) => {
            const active = modeTab === mTab;
            return (
              <button
                key={mTab}
                type="button"
                onClick={() => setModeTab(mTab)}
                className={`whitespace-nowrap transition ${
                  active
                    ? "font-extrabold text-[var(--ax-text)]"
                    : "font-medium text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {mTab}
              </button>
            );
          })}
        </div>

        {/* Filter Chips + Quote Selector */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5 text-xs">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === "default" ? "price" : "default"))}
              className="p-1 text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
              aria-label="فرز"
            >
              <SlidersHorizontal size={14} />
            </button>
            <button
              type="button"
              onClick={() => setQuoteCur((c) => (c === "USDT" ? "FDUSD" : "USDT"))}
              className="font-bold text-[var(--ax-text)] flex items-center gap-1"
            >
              <span>{quoteCur}</span>
              <span>▾</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {FILTER_CHIPS.map((c) => {
              const active = chip === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChip(c)}
                  className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition ${
                    active
                      ? "bg-[var(--ax-s2)] text-[var(--ax-text)] font-bold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column Sort Headers */}
        <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-1 pt-1">
          <button
            type="button"
            onClick={() => setSortBy("change")}
            className="inline-flex items-center gap-1 hover:text-[var(--ax-text)]"
          >
            <span>التغيير خلال 24 ساعة</span>
            <ArrowUpDown size={11} />
          </button>

          <button
            type="button"
            onClick={() => setSortBy("price")}
            className="inline-flex items-center gap-1 hover:text-[var(--ax-text)]"
          >
            <span>آخر سعر</span>
            <ArrowUpDown size={11} />
          </button>

          <span className="inline-flex items-center gap-1">
            <span>الاسم / الحجم</span>
            <ArrowUpDown size={11} />
          </span>
        </div>

        {/* Pairs List matching reference screenshots */}
        <div className="divide-y divide-[var(--ax-border)]">
          {list.map((m, i) => {
            const chg = Number(m.price_change_percentage_24h || 0);
            const isUp = chg >= 0;
            const price = getMarketPrice(m);
            const sym = (m.symbol || "").toUpperCase();
            const levTag = i === 0 || sym === "BTC" || sym === "ADA" ? "10x" : "5x";

            return (
              <div
                key={m.id || sym || i}
                onClick={() => openPair(m)}
                data-testid={`market-row-${m.id}`}
                className="py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s2)]/60 rounded-lg px-1 transition"
              >
                {/* Left: Green/Red % Pill */}
                <span
                  className={`min-w-[74px] h-7 px-2.5 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                    isUp
                      ? "bg-[#0ECB81] text-[#FFFFFF]"
                      : "bg-[#F6465D] text-[#FFFFFF]"
                  }`}
                >
                  {isUp ? `+${chg.toFixed(2).replace(".", ",")}%` : `${chg.toFixed(2).replace(".", ",")}%`}
                </span>

                {/* Middle: Price & $ Price */}
                <div className="text-left mono">
                  <div className="font-bold text-sm text-[var(--ax-text)]">
                    {formatComma(price)}
                  </div>
                  <div className="text-[11px] text-[var(--ax-text3)]">
                    ${formatComma(price)}
                  </div>
                </div>

                {/* Right: 10x/5x tag + Pair + Volume/Name + Icon */}
                <div className="flex items-center gap-2.5 justify-end min-w-0">
                  <div className="text-right min-w-0">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono text-[var(--ax-text2)]">
                        {levTag}
                      </span>
                      <span className="font-heading font-extrabold text-sm text-[var(--ax-text)] truncate">
                        {quoteSuffix}/{sym}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 text-[11px] text-[var(--ax-text3)] mt-0.5">
                      <span className="truncate">{m.name}</span>
                      <span className="mono">{formatVol(m.total_volume)}</span>
                    </div>
                  </div>

                  {m.image ? (
                    <img
                      src={m.image}
                      alt={m.name}
                      className="w-8 h-8 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-xs font-bold mono shrink-0">
                      {sym.slice(0, 2)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!list.length && (
          <div className="text-center py-12 text-xs text-[var(--ax-text3)]">لا توجد نتائج</div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
