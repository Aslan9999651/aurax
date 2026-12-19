import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ScanLine, SlidersHorizontal } from "lucide-react";
import { useCrypto, fmtNum } from "../context/CryptoContext";

const TOP_PILL_TABS = ["المفضلات", "العملات الرقمية", "التمويل التقليدي", "Alpha", "توقع"];
const SUB_MARKET_TABS = ["التداول الفوري", "USDⓢ-M", "COIN-M", "الخيارات"];
const FILTER_CHIPS = ["الكل", "bStocks", "tCommodities", "Solana", "WA", "Layer 1", "Meme", "DeFi"];
const CATS = {
  "Layer 1": ["bitcoin", "ethereum", "solana", "cardano", "avalanche-2", "near", "aptos", "tron", "polkadot"],
  Meme: ["dogecoin", "shiba-inu", "pepe"],
  DeFi: ["uniswap", "chainlink", "aave"],
  Solana: ["solana"],
};

const getMarketPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const formatCommaNum = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "0";
  return num
    .toLocaleString("en-US", {
      minimumFractionDigits: num < 1 ? 4 : num < 10 ? 3 : 2,
      maximumFractionDigits: num < 1 ? 4 : num < 10 ? 3 : 2,
    })
    .replace(".", ",");
};

export default function Markets() {
  const { markets = [], preferredCurrency, isSar, convertVal, fmtVal } = useCrypto();
  const [q, setQ] = useState("");
  const [topTab, setTopTab] = useState("العملات الرقمية");
  const [subTab, setSubTab] = useState("التداول الفوري");
  const [chip, setChip] = useState("الكل");
  const [quoteFilter, setQuoteFilter] = useState("USDT");
  const nav = useNavigate();

  const list = useMemo(() => {
    let items = Array.isArray(markets) ? [...markets] : [];
    if (quoteFilter === "USDT") {
      items = items.filter((m) => (m.symbol || "").toLowerCase() !== "usdt");
    }
    if (CATS[chip]) {
      items = items.filter((m) => CATS[chip].includes((m.id || "").toLowerCase()));
    }
    if (topTab === "المفضلات") {
      items = items.slice(0, 10);
    }
    if (q.trim()) {
      const term = q.trim().toLowerCase();
      items = items.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(term) ||
          (m.name || "").toLowerCase().includes(term)
      );
    }
    return items;
  }, [markets, chip, q, quoteFilter, topTab]);

  const openChart = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (subTab === "USDⓢ-M" || subTab === "COIN-M") {
      nav(`/futures?symbol=${sym}`);
    } else {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    }
  };

  const quoteCode = isSar ? "SAR" : quoteFilter;

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      <div className="max-w-[1200px] mx-auto px-3.5 pt-3 space-y-3">
        {/* Top Search + Scan Bar */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 relative">
            <Search
              size={16}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--ax-text3)] pointer-events-none"
            />
            <input
              data-testid="markets-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث عن العملات والاتجاهات"
              className="w-full h-10 bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-xl pr-10 pl-9 text-xs text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[var(--ax-amber)] outline-none"
            />
            <ScanLine
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ax-text3)] pointer-events-none"
            />
          </div>
          <span className="text-[11px] px-2.5 py-1.5 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] mono text-[var(--ax-amber)] font-bold shrink-0">
            {preferredCurrency}
          </span>
        </div>

        {/* Main Market Tabs */}
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-[var(--ax-border)] pb-2 text-xs font-bold">
          {TOP_PILL_TABS.map((t) => {
            const active = topTab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTopTab(t)}
                data-testid={`market-tab-${t}`}
                className={`pb-1 whitespace-nowrap transition relative ${
                  active
                    ? "text-[var(--ax-text)] text-sm font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {t}
                {active && (
                  <span className="absolute -bottom-2 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Sub-mode Row: التداول الفوري | USDⓢ-M | COIN-M | الخيارات */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-xs font-bold py-0.5">
          <div className="flex items-center gap-4 whitespace-nowrap">
            {SUB_MARKET_TABS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSubTab(s)}
                className={`transition ${
                  subTab === s
                    ? "text-[var(--ax-text)] font-extrabold"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Filter Chips Row matching reference */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar text-xs py-1">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <button
              type="button"
              onClick={() => setQuoteFilter((prev) => (prev === "USDT" ? "ALL" : "USDT"))}
              className="inline-flex items-center gap-1 font-bold text-[var(--ax-text)] bg-[var(--ax-s1)] border border-[var(--ax-border)] px-2.5 py-1 rounded-lg"
            >
              <SlidersHorizontal size={12} />
              <span className="mono">{quoteCode} ▾</span>
            </button>

            {FILTER_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChip(c)}
                className={`px-2 py-1 rounded-lg font-bold transition ${
                  chip === c
                    ? "bg-[var(--ax-s2)] text-[var(--ax-text)]"
                    : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Column Sort Headers matching reference */}
        <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-2 pt-1 border-b border-[var(--ax-border)] pb-2">
          <span>الاسم ↕ / الحجم</span>
          <div className="flex items-center gap-6">
            <span>آخر سعر ↕</span>
            <span>التغير خلال 24 ساعة ↕</span>
          </div>
        </div>

        {/* Markets Rows matching screenshot layout */}
        <div className="divide-y divide-[var(--ax-border)]/70">
          {list.map((m, i) => {
            const chg = Number(m.price_change_percentage_24h || 0);
            const isUp = chg >= 0;
            const price = getMarketPrice(m);
            const sym = (m.symbol || "").toUpperCase();
            const displayPrice = isSar ? convertVal(price) : price;
            const levTag = i % 5 === 0 ? "10x" : "5x";

            return (
              <div
                key={m.id || sym || i}
                onClick={() => openChart(m)}
                className="py-3 px-2 flex items-center justify-between gap-2.5 hover:bg-[var(--ax-s1)] transition-colors cursor-pointer rounded-xl"
                data-testid={`market-row-${m.id}`}
              >
                {/* Right: Icon + Pair + Name & Volume */}
                <div className="flex items-center gap-2.5 min-w-0">
                  {m.image ? (
                    <img
                      src={m.image}
                      alt={sym}
                      className="w-8 h-8 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[10px] font-bold mono shrink-0">
                      {sym.slice(0, 2)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-[var(--ax-s2)] text-[10px] font-bold mono text-[var(--ax-text2)]">
                        {levTag}
                      </span>
                      <span className="font-heading font-extrabold text-sm text-[var(--ax-text)] mono truncate">
                        {quoteCode} / {sym}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)] flex items-center gap-1.5 mt-0.5 truncate">
                      <span className="mono">{fmtNum(m.total_volume)}</span>
                      <span>|</span>
                      <span className="truncate">{m.name}</span>
                    </div>
                  </div>
                </div>

                {/* Left: Last Price + Sub-price + Green/Red Percentage Pill */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-left">
                    <div className="font-mono font-extrabold text-sm text-[var(--ax-text)]">
                      {formatCommaNum(displayPrice)}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ax-text3)]">
                      {isSar ? `${fmtVal(price)}` : `$${fmtNum(price)}`}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      nav(`/spot?coin=${m.id}&symbol=${sym}`);
                    }}
                    data-testid={`trade-btn-${m.id}`}
                    className={`min-w-[72px] h-7 px-2 rounded-md font-mono text-xs font-extrabold flex items-center justify-center transition ${
                      isUp
                        ? "bg-[var(--ax-green)] text-white"
                        : "bg-[var(--ax-red)] text-white"
                    }`}
                  >
                    {isUp ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {!list.length && (
          <div className="text-center py-12 text-[var(--ax-text3)]">لا توجد نتائج</div>
        )}
      </div>
    </div>
  );
}
