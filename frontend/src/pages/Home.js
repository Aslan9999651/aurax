import React, { useMemo, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  ScanLine,
  MessageSquare,
  Headphones,
  Trophy,
  ChevronUp,
  ChevronDown,
  X,
  Flame,
  Sun,
  Moon,
  SlidersHorizontal,
} from "lucide-react";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { applyAppTheme, getSavedAppTheme } from "../App";
import BottomNav from "../components/BottomNav";

const TOP_TABS = ["منصة التداول", "المحفظة"];
const MAIN_CATS = ["المفضلات", "رائج", "التمويل التقليدي", "Alpha", "جديدة"];
const SUB_CATS = ["العملات الرقمية", "العقود الآجلة", "الأسهم الأمريكية"];
const DISCOVERY_TABS = ["اكتشف", "المتابعات", "رائج", "الإعلانات", "الأخبار", "الأكاديمية"];

const getRowPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const formatCommaPrice = (num) => {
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

export default function Home() {
  const { markets = [], preferredCurrency, isSar, fmtVal } = useCrypto();
  const { user } = useAuth();
  const nav = useNavigate();

  const [themeMode, setThemeMode] = useState(() => getSavedAppTheme());
  const [topTab, setTopTab] = useState("منصة التداول");
  const [searchQuery, setSearchQuery] = useState("");
  const [hideAssets, setHideAssets] = useState(false);
  const [expandAssetChart, setExpandAssetChart] = useState(false);
  const [showCountdownBanner, setShowCountdownBanner] = useState(true);
  const [activeMainCat, setActiveMainCat] = useState("رائج");
  const [activeSubCat, setActiveSubCat] = useState("العملات الرقمية");
  const [showAllRows, setShowAllRows] = useState(false);
  const [activeDiscovery, setActiveDiscovery] = useState("رائج");

  useEffect(() => {
    applyAppTheme(themeMode);
  }, [themeMode]);

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const totalPortfolioVal = useMemo(() => {
    const raw = user?.balances?.USDT ?? 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }, [user]);

  const priorityOrder = ["bnb", "btc", "eth", "sol", "mmt", "xrp", "doge", "ada"];

  const filteredRows = useMemo(() => {
    let list = Array.isArray(markets) ? [...markets] : [];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      );
    } else if (activeMainCat === "رائج") {
      list.sort((a, b) => {
        const ia = priorityOrder.indexOf((a.symbol || "").toLowerCase());
        const ib = priorityOrder.indexOf((b.symbol || "").toLowerCase());
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return Number(b.market_cap || 0) - Number(a.market_cap || 0);
      });
    } else if (activeMainCat === "جديدة") {
      list = [...list].reverse();
    } else if (activeMainCat === "المفضلات") {
      list = list.slice(0, 8);
    }

    return showAllRows ? list.slice(0, 12) : list.slice(0, 5);
  }, [markets, searchQuery, activeMainCat, showAllRows]);

  const handleRowClick = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (activeSubCat === "العقود الآجلة") {
      nav(`/futures?symbol=${sym}`);
    } else {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    }
  };

  const displayTotalLabel = isSar
    ? `${formatCommaPrice(totalPortfolioVal * 3.75)} SAR`
    : `$${formatCommaPrice(totalPortfolioVal)}`;

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      {/* Top Bar matching reference screenshots */}
      <header className="sticky top-0 z-30 bg-[var(--ax-s1)]/95 backdrop-blur border-b border-[var(--ax-border)] px-3.5 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/markets"
              aria-label="الإشعارات"
              className="text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
            >
              <MessageSquare size={20} strokeWidth={1.8} />
            </Link>
            <Link
              to="/verification-fees"
              aria-label="الرسائل"
              className="text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
            >
              <span className="w-5 h-5 rounded-full border border-current inline-flex items-center justify-center text-[10px] font-extrabold">
                A
              </span>
            </Link>
          </div>

          {/* Center pill switcher: منصة التداول | المحفظة */}
          <div className="flex items-center bg-[var(--ax-s2)] rounded-full p-0.5 border border-[var(--ax-border)]">
            {TOP_TABS.map((t) => {
              const active = topTab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTopTab(t);
                    if (t === "المحفظة") nav("/wallet");
                  }}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold transition ${
                    active
                      ? "bg-[var(--ax-s1)] text-[var(--ax-text)] shadow-2xs"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="theme-toggle-btn"
              aria-label="تبديل الوضع الليلي والنهاري"
              title={themeMode === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
              className="w-7 h-7 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] hover:bg-[var(--ax-s3)] transition"
            >
              {themeMode === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <Link
              to="/verification-fees"
              aria-label="الدعم"
              className="text-[var(--ax-text)] hover:text-[var(--ax-amber)] transition"
            >
              <Headphones size={20} strokeWidth={1.8} />
            </Link>
            <button
              type="button"
              onClick={() => nav(user ? "/wallet" : "/login")}
              aria-label="الحساب"
              className="w-7 h-7 rounded-full bg-gradient-to-br from-[#F0B90B] to-[#C98A00] flex items-center justify-center text-[#1E2329] shadow-2xs"
            >
              <Trophy size={14} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 pt-3 space-y-3.5">
        {/* Search Bar: BTC رائج الآن */}
        <div className="relative flex items-center">
          <Search
            size={17}
            className="text-[var(--ax-text3)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="BTC رائج الآن"
            data-testid="home-search-input"
            className="w-full h-10 rounded-xl bg-[var(--ax-s2)] border border-[var(--ax-border)] pr-10 pl-10 text-xs font-medium text-right text-[var(--ax-text)] placeholder-[var(--ax-text2)] focus:border-[#F0B90B] outline-none transition"
          />
          <Flame
            size={15}
            className="text-[#F0B90B] absolute right-24 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <button
            type="button"
            onClick={() => nav("/markets")}
            aria-label="مسح"
            className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] absolute left-3.5 top-1/2 -translate-y-1/2"
          >
            <ScanLine size={17} />
          </button>
        </div>

        {/* Estimated Total Value + Yellow Action Button (إضافة أموال) */}
        <section className="pt-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setHideAssets((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ax-text2)]"
            >
              <span>القيمة الإجمالية المقدّرة ({isSar ? "SAR" : "USD"})</span>
              {hideAssets ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="font-heading text-3xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
              {hideAssets ? "••••••" : displayTotalLabel}
            </div>

            <Link
              to="/wallet"
              data-testid="home-add-funds-btn"
              className="px-5 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#F8C92A] text-[#1E2329] font-extrabold text-xs shadow-2xs transition"
            >
              إضافة أموال
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setExpandAssetChart((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
          >
            <span>توسيع الرسم البياني لاتجاه الأصل</span>
            {expandAssetChart ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          {expandAssetChart && (
            <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3 text-xs flex items-center justify-between">
              <span className="text-[var(--ax-text2)]">الرصيد المتاح للتداول ({preferredCurrency})</span>
              <span className="font-mono font-bold">{fmtVal(totalPortfolioVal)}</span>
            </div>
          )}
        </section>

        {/* Trading Countdown Card */}
        {showCountdownBanner && (
          <section className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowCountdownBanner(false)}
                aria-label="إغلاق"
                className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
              >
                <X size={15} />
              </button>
              <Link
                to="/markets"
                className="px-3 py-1 rounded-md bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] text-xs font-bold shrink-0"
              >
                عرض
              </Link>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="text-right min-w-0">
                <div className="text-[11px] text-[var(--ax-text3)]">العد التنازلي للتداول</div>
                <div className="text-xs font-extrabold text-[var(--ax-text)] truncate">
                  سيتم إدراج 4 من الأصول قريبًا
                </div>
              </div>
              <div className="flex items-center -space-x-1.5 shrink-0">
                <span className="w-5 h-5 rounded-full bg-[#1E2329] text-[#F0B90B] text-[9px] font-extrabold flex items-center justify-center ring-2 ring-[var(--ax-s1)]">
                  AX
                </span>
                <span className="w-5 h-5 rounded-full bg-[#0ECB81] text-[#05120C] text-[9px] font-extrabold flex items-center justify-center ring-2 ring-[var(--ax-s1)]">
                  +4
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Main Market Card Container */}
        <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3">
          {/* Primary Category Tabs: المفضلات | رائج | التمويل التقليدي | Alpha | جديدة */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2">
            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar text-sm">
              {MAIN_CATS.map((cat) => {
                const active = activeMainCat === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveMainCat(cat)}
                    className={`relative pb-1 whitespace-nowrap transition ${
                      active
                        ? "font-extrabold text-[var(--ax-text)]"
                        : "font-medium text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {cat}
                    {active && (
                      <span className="absolute -bottom-2 right-1/2 translate-x-1/2 w-4 h-[3px] rounded-full bg-[#F0B90B]" />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => nav("/markets")}
              className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              aria-label="تصفية"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>

          {/* Secondary Category Tabs: العملات الرقمية | العقود الآجلة | الأسهم الأمريكية */}
          <div className="flex items-center gap-4 text-xs">
            {SUB_CATS.map((sub) => {
              const active = activeSubCat === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setActiveSubCat(sub)}
                  className={`transition whitespace-nowrap ${
                    active
                      ? "font-bold text-[var(--ax-text)]"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {sub}
                </button>
              );
            })}
          </div>

          {/* Table Column Headers matching screenshot */}
          <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] pt-1 px-0.5">
            <span>% التغير 24س</span>
            <div className="flex items-center gap-10">
              <span>آخر سعر</span>
              <span>الاسم</span>
            </div>
          </div>

          {/* Coin Rows */}
          <div className="divide-y divide-[var(--ax-border)]">
            {filteredRows.map((m, idx) => {
              const chg = Number(m.price_change_percentage_24h || 0);
              const isUp = chg >= 0;
              const price = getRowPrice(m);
              const sym = (m.symbol || "").toUpperCase();
              const isHot = idx < 3;

              return (
                <div
                  key={m.id || sym || idx}
                  onClick={() => handleRowClick(m)}
                  data-testid={`home-row-${sym}`}
                  className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--ax-s2)]/70 rounded-lg px-1 transition"
                >
                  {/* Left: % Change Badge */}
                  <span
                    className={`min-w-[74px] h-7 px-2.5 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      isUp
                        ? "bg-[#0ECB81] text-[#FFFFFF]"
                        : "bg-[#F6465D] text-[#FFFFFF]"
                    }`}
                  >
                    {isUp ? `+${chg.toFixed(2).replace(".", ",")}%` : `${chg.toFixed(2).replace(".", ",")}%`}
                  </span>

                  {/* Middle: Last Price + USD sub-price */}
                  <div className="text-left mono">
                    <div className="font-bold text-sm text-[var(--ax-text)]">
                      {formatCommaPrice(price)}
                    </div>
                    <div className="text-[11px] text-[var(--ax-text3)]">
                      ${formatCommaPrice(price)}
                    </div>
                  </div>

                  {/* Right: Icon + Symbol + Flame + Full Name */}
                  <div className="flex items-center gap-2.5 justify-end min-w-0">
                    <div className="text-right min-w-0">
                      <div className="flex items-center justify-end gap-1">
                        {isHot && <Flame size={13} className="text-[#F0B90B] shrink-0" />}
                        <span className="font-heading font-extrabold text-sm text-[var(--ax-text)] truncate">
                          {sym}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ax-text3)] truncate">
                        {m.name}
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

          {/* عرض المزيد */}
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllRows((prev) => !prev)}
              className="px-5 py-1.5 text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] transition"
            >
              {showAllRows ? "عرض أقل" : "عرض المزيد"}
            </button>
          </div>
        </section>

        {/* Bottom Discovery Bar matching screenshot */}
        <section className="pt-1">
          <div className="flex items-center justify-between gap-2 text-xs font-bold overflow-x-auto no-scrollbar pb-1">
            {DISCOVERY_TABS.map((tab) => {
              const active = activeDiscovery === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveDiscovery(tab)}
                  className={`whitespace-nowrap transition ${
                    active
                      ? "text-[var(--ax-text)] font-extrabold"
                      : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => nav("/markets")}
              aria-label="المزيد"
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
            >
              <ChevronUp size={15} />
            </button>
          </div>
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
