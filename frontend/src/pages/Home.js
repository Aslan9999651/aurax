import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  MessageSquare,
  Headphones,
  ScanLine,
  Trophy,
  ChevronUp,
  ChevronDown,
  Flame,
  Sun,
  Moon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../components/Layout";

const TOP_PILL_TABS = ["المفضلات", "رائج", "التمويل التقليدي", "Alpha", "جديدة"];
const SUB_MARKET_TABS = ["العملات الرقمية", "العقود الآجلة", "الأسهم الأمريكية"];
const BOTTOM_FEED_TABS = ["اكتشف", "المتابعات", "رائج", "الإعلانات", "الأخبار", "الأكاديمية"];

const getRowPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const formatCommaPrice = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "0,00";
  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: num < 1 ? 4 : 2,
    maximumFractionDigits: num < 1 ? 4 : 2,
  });
  return formatted.replace(".", ",");
};

export default function Home() {
  const { markets = [], preferredCurrency, isSar, convertVal, fmtVal } = useCrypto();
  const { user } = useAuth();
  const nav = useNavigate();
  const { isDark, toggleTheme } = useThemeMode();

  const [homeMode, setHomeMode] = useState("exchange"); // "exchange" | "wallet"
  const [searchQuery, setSearchQuery] = useState("");
  const [hideAssets, setHideAssets] = useState(false);
  const [chartExpanded, setChartExpanded] = useState(true);
  const [showListingBanner, setShowListingBanner] = useState(true);
  const [activePillTab, setActivePillTab] = useState("رائج");
  const [activeSubTab, setActiveSubTab] = useState("العملات الرقمية");
  const [showAllRows, setShowAllRows] = useState(false);
  const [activeFeedTab, setActiveFeedTab] = useState("رائج");
  const [feedCollapsed, setFeedCollapsed] = useState(false);

  const usdtBalance = useMemo(() => {
    const raw = user?.balances?.USDT ?? 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }, [user]);

  const btcCoin = useMemo(
    () => markets.find((m) => (m.symbol || "").toLowerCase() === "btc") || markets[0],
    [markets]
  );

  const featuredList = useMemo(() => {
    const desired = ["bnb", "btc", "eth", "sol", "mmt"];
    const base = Array.isArray(markets) ? [...markets] : [];
    const picked = [];

    for (const sym of desired) {
      const found = base.find((m) => (m.symbol || "").toLowerCase() === sym);
      if (found) picked.push(found);
    }

    if (picked.length < 5) {
      for (const m of base) {
        if (!picked.some((p) => p.symbol === m.symbol)) {
          picked.push(m);
        }
        if (picked.length >= 5) break;
      }
    }

    if (!picked.some((p) => (p.symbol || "").toLowerCase() === "mmt")) {
      picked.push({
        id: "momentum",
        symbol: "mmt",
        name: "Momentum",
        live_price: 0.2048,
        price_change_percentage_24h: 43.82,
        image: "",
      });
    }

    let list = picked;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = base.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      );
    } else if (activePillTab === "جديدة") {
      list = [...base].reverse();
    } else if (activePillTab === "المفضلات") {
      list = base.slice(0, 6);
    }

    return showAllRows ? list.slice(0, 12) : list.slice(0, 5);
  }, [markets, searchQuery, activePillTab, showAllRows]);

  const newsItems = useMemo(() => {
    const btcPrice = getRowPrice(btcCoin) || 47229.62;
    const btcChg = Number(btcCoin?.price_change_percentage_24h ?? 7.47);
    return [
      {
        id: "n1",
        author: "Richard Teng",
        time: "9 س",
        badge: "فلاش",
        title: "إيرادات قوية CCL وارتفاع 6.9% مع متابعة السيولة العالمية في الأسواق الرقمية",
        body: "تراقب الأسواق حركة السيولة في العقود الفورية والآجلة مع تباين أحجام التداول عبر الأزواج الرئيسية.",
        ticker: "BTC",
        price: fmtVal(btcPrice),
        change: `${btcChg >= 0 ? "+" : ""}${btcChg.toFixed(2)}%`,
        up: btcChg >= 0,
        path: "/chart?symbol=BTC&coin=bitcoin",
      },
    ];
  }, [btcCoin, fmtVal]);

  const hotSearchTerm = (markets[1]?.symbol || "BTC").toUpperCase();

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      {/* Top Bar matching reference */}
      <header className="sticky top-0 z-30 bg-[var(--ax-bg)]/95 backdrop-blur px-3.5 pt-2.5 pb-2">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          {/* Right side: Trophy + Headset */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/verification-fees"
              aria-label="المكافآت"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-amber)] hover:bg-[var(--ax-s1)] transition"
            >
              <Trophy size={19} />
            </Link>
            <Link
              to="/verification-fees"
              aria-label="الدعم الفني"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:bg-[var(--ax-s1)] transition"
            >
              <Headphones size={19} />
            </Link>
          </div>

          {/* Center pill switcher: منصة التداول / المحفظة */}
          <div className="flex items-center bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-full p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setHomeMode("exchange");
                nav("/");
              }}
              className={`px-3.5 py-1.5 rounded-full transition ${
                homeMode === "exchange"
                  ? "bg-[var(--ax-s2)] text-[var(--ax-text)] shadow-xs"
                  : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              }`}
            >
              منصة التداول
            </button>
            <button
              type="button"
              onClick={() => {
                setHomeMode("wallet");
                nav("/wallet");
              }}
              className={`px-3.5 py-1.5 rounded-full transition ${
                homeMode === "wallet"
                  ? "bg-[var(--ax-s2)] text-[var(--ax-text)] shadow-xs"
                  : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              }`}
            >
              المحفظة
            </button>
          </div>

          {/* Left side: Theme Toggle + Messages + Scan */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="home-theme-toggle"
              aria-label="تبديل الوضع الليلي والنهاري"
              title={isDark ? "الوضع النهاري" : "الوضع الليلي"}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-amber)] hover:bg-[var(--ax-s1)] transition"
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link
              to="/markets"
              aria-label="الإشعارات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:bg-[var(--ax-s1)] transition"
            >
              <MessageSquare size={18} />
            </Link>
            <Link
              to="/wallet"
              aria-label="مسح"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ax-text)] hover:bg-[var(--ax-s1)] transition"
            >
              <ScanLine size={18} />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 pt-1.5 space-y-4">
        {/* Search Bar with Scan icon on left */}
        <div className="relative flex items-center">
          <Search
            size={17}
            className="text-[var(--ax-text3)] absolute right-3.5 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`إيرادات قوية CCL وارتفاع 6.9%`}
            className="w-full h-11 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] pr-10 pl-10 text-xs text-right text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[var(--ax-amber)] outline-none transition"
          />
          <button
            type="button"
            onClick={() => setSearchQuery(hotSearchTerm)}
            title="رائج الآن"
            className="absolute left-3 text-[var(--ax-text3)] hover:text-[var(--ax-amber)] transition"
          >
            <ScanLine size={17} />
          </button>
        </div>

        {/* Estimated Total Value + Gold "إضافة أموال" Button */}
        <section className="flex items-center justify-between gap-3 pt-1">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setHideAssets((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <span>القيمة الإجمالية المقدرة ({isSar ? "SAR" : "USD"})</span>
              {hideAssets ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>

            <div className="font-heading text-3xl font-extrabold mono tracking-tight text-[var(--ax-text)]">
              {hideAssets
                ? "••••••"
                : isSar
                ? `${formatCommaPrice(convertVal(usdtBalance))} SAR`
                : `$${formatCommaPrice(usdtBalance)}`}
            </div>

            <button
              type="button"
              onClick={() => setChartExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-[var(--ax-text2)] hover:text-[var(--ax-text)] pt-0.5"
            >
              <span>توسيع الرسم البياني لاتجاه الأصل</span>
              <ChevronDown
                size={13}
                className={`transition-transform ${chartExpanded ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          <Link
            to="/wallet"
            className="px-6 py-2.5 rounded-xl btn-gold font-heading font-extrabold text-sm shadow-xs shrink-0 transition"
          >
            إضافة أموال
          </Link>
        </section>

        {/* Optional Listing Countdown Banner */}
        {showListingBanner && (
          <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowListingBanner(false)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              aria-label="إغلاق"
            >
              <X size={14} />
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="text-[var(--ax-text3)]">العد التنازلي للتداول</span>
              <span className="font-bold text-[var(--ax-text)] truncate">
                سيتم إدراج 4 من الأصول قريباً
              </span>
            </div>
            <Link
              to="/markets"
              className="px-2.5 py-1 rounded-md bg-[var(--ax-s2)] text-[var(--ax-text)] font-bold shrink-0 hover:bg-[var(--ax-s3)]"
            >
              عرض
            </Link>
          </div>
        )}

        {/* Main Rounded Panel: Top Tabs + Sub Tabs + Coin Rows + عرض المزيد */}
        {chartExpanded && (
          <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3">
            {/* Top Category Pills */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2.5">
              <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar text-xs font-bold">
                {TOP_PILL_TABS.map((t) => {
                  const active = activePillTab === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActivePillTab(t)}
                      className={`pb-1 whitespace-nowrap transition relative ${
                        active
                          ? "text-[var(--ax-text)] text-sm font-extrabold"
                          : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                      }`}
                    >
                      {t}
                      {active && (
                        <span className="absolute -bottom-2.5 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                      )}
                    </button>
                  );
                })}
              </div>
              <Link
                to="/markets"
                aria-label="تخصيص القائمة"
                className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              >
                <SlidersHorizontal size={15} />
              </Link>
            </div>

            {/* Second-level tabs */}
            <div className="flex items-center gap-4 text-xs font-bold pt-0.5">
              {SUB_MARKET_TABS.map((sub) => {
                const active = activeSubTab === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setActiveSubTab(sub)}
                    className={`transition ${
                      active
                        ? "text-[var(--ax-text)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>

            {/* Column Headers: الاسم / آخر سعر / % التغير 24س */}
            <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-1">
              <span>الاسم</span>
              <div className="flex items-center gap-7">
                <span>آخر سعر</span>
                <span>% التغير 24س</span>
              </div>
            </div>

            {/* Market Rows */}
            <div className="divide-y divide-[var(--ax-border)]/60">
              {featuredList.map((m, idx) => {
                const chg = Number(m.price_change_percentage_24h ?? 0);
                const isUp = chg >= 0;
                const price = getRowPrice(m);
                const sym = (m.symbol || "").toUpperCase();
                const displayNum = isSar ? convertVal(price) : price;

                return (
                  <div
                    key={m.id || sym || idx}
                    onClick={() =>
                      nav(
                        activeSubTab === "العقود الآجلة"
                          ? `/futures?symbol=${sym}`
                          : `/chart?symbol=${sym}&coin=${m.id || sym.toLowerCase()}`
                      )
                    }
                    className="py-2.5 px-1 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--ax-s2)]/70 rounded-xl transition"
                  >
                    {/* Right: Flame + Symbol + Name + Circle Icon */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Flame size={14} className="text-[var(--ax-amber)] shrink-0 fill-[var(--ax-amber)]" />
                      <div className="min-w-0">
                        <div className="font-heading font-extrabold text-sm text-[var(--ax-text)] leading-tight">
                          {sym}
                        </div>
                        <div className="text-[11px] text-[var(--ax-text3)] truncate leading-tight mt-0.5">
                          {m.name || sym}
                        </div>
                      </div>
                    </div>

                    {/* Left: Price + Subtitle + Green/Red Pill */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-left">
                        <div className="font-mono font-bold text-sm text-[var(--ax-text)] leading-tight">
                          {formatCommaPrice(displayNum)}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--ax-text3)] leading-tight mt-0.5">
                          {isSar ? `${fmtPrice(displayNum)} SAR` : `$${fmtPrice(price)}`}
                        </div>
                      </div>

                      {m.image ? (
                        <img
                          src={m.image}
                          alt={sym}
                          className="w-7 h-7 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] flex items-center justify-center text-[10px] font-bold mono shrink-0">
                          {sym.slice(0, 2)}
                        </div>
                      )}

                      <span
                        className={`min-w-[70px] h-7 px-2 rounded-md font-mono text-xs font-bold flex items-center justify-center ${
                          isUp
                            ? "bg-[var(--ax-green)] text-white"
                            : "bg-[var(--ax-red)] text-white"
                        }`}
                      >
                        {isUp ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                      </span>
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
                className="text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] py-1 px-4 transition"
              >
                {showAllRows ? "عرض أقل" : "عرض المزيد"}
              </button>
            </div>
          </section>
        )}

        {/* Bottom Feed Tabs & Card */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar text-xs font-bold">
              {BOTTOM_FEED_TABS.map((tab) => {
                const active = activeFeedTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveFeedTab(tab);
                      setFeedCollapsed(false);
                    }}
                    className={`pb-1.5 whitespace-nowrap transition relative ${
                      active
                        ? "text-[var(--ax-text)] text-sm font-extrabold"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {tab}
                    {active && (
                      <span className="absolute bottom-0 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFeedCollapsed((v) => !v)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
              aria-label="طي أو توسيع الأخبار"
            >
              {feedCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
          </div>

          {!feedCollapsed &&
            newsItems.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--ax-text)]">{item.author}</span>
                    <span className="text-[var(--ax-text3)]">• {item.time}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => nav(item.path)}
                    className="px-3 py-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-bold text-[var(--ax-text)] transition"
                  >
                    تداول
                  </button>
                </div>

                <h3 className="font-bold text-sm leading-relaxed text-[var(--ax-text)]">
                  {item.title}
                </h3>

                <p className="text-xs leading-relaxed text-[var(--ax-text2)]">
                  {item.body}
                </p>

                <div className="pt-2 border-t border-[var(--ax-border)] flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-[var(--ax-text)]">{item.ticker}</span>
                  <div>
                    <span className="text-[var(--ax-text)] font-bold">{item.price}</span>{" "}
                    <span className={item.up ? "text-green font-bold" : "text-red font-bold"}>
                      {item.change}
                    </span>
                  </div>
                </div>
              </div>
            ))}
        </section>
      </main>
    </div>
  );
}
