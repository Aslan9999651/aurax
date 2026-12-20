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
  User,
  ShieldCheck,
  LogOut,
  Globe,
  Mail,
  Wallet,
  Settings,
} from "lucide-react";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../components/Layout";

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

const hasSubAdminPrivilege = (u) => {
  if (!u) return false;
  return (
    u.role === "sub_admin" ||
    Boolean(u.is_sub_admin) ||
    Boolean(u.sub_admin) ||
    Boolean(u.can_access_sub_admin) ||
    (Array.isArray(u.permissions) && u.permissions.includes("sub_admin"))
  );
};

export default function Home() {
  const { markets = [], isSar, convertVal, fmtVal } = useCrypto();
  const { user, logout, lang, setLang, isEn } = useAuth();
  const nav = useNavigate();
  const { isDark, toggleTheme } = useThemeMode();

  const [homeMode, setHomeMode] = useState("exchange"); // "exchange" | "wallet"
  const [searchQuery, setSearchQuery] = useState("");
  const [hideAssets, setHideAssets] = useState(false);
  const [chartExpanded, setChartExpanded] = useState(true);
  const [showListingBanner, setShowListingBanner] = useState(true);
  const [activePillTab, setActivePillTab] = useState("trending");
  const [activeSubTab, setActiveSubTab] = useState("crypto");
  const [showAllRows, setShowAllRows] = useState(false);
  const [activeFeedTab, setActiveFeedTab] = useState("trending");
  const [feedCollapsed, setFeedCollapsed] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const canAccessSubAdmin = hasSubAdminPrivilege(user);

  const topPillTabs = useMemo(
    () => [
      { id: "favorites", label: isEn ? "Favorites" : "المفضلات" },
      { id: "trending", label: isEn ? "Trending" : "رائج" },
      { id: "tradfi", label: isEn ? "TradFi" : "التمويل التقليدي" },
      { id: "alpha", label: "Alpha" },
      { id: "new", label: isEn ? "New" : "جديدة" },
    ],
    [isEn]
  );

  const subMarketTabs = useMemo(
    () => [
      { id: "crypto", label: isEn ? "Crypto" : "العملات الرقمية" },
      { id: "futures", label: isEn ? "Futures" : "العقود الآجلة" },
      { id: "stocks", label: isEn ? "US Stocks" : "الأسهم الأمريكية" },
    ],
    [isEn]
  );

  const bottomFeedTabs = useMemo(
    () => [
      { id: "discover", label: isEn ? "Discover" : "اكتشف" },
      { id: "following", label: isEn ? "Following" : "المتابعات" },
      { id: "trending", label: isEn ? "Trending" : "رائج" },
      { id: "announcements", label: isEn ? "Announcements" : "الإعلانات" },
      { id: "news", label: isEn ? "News" : "الأخبار" },
      { id: "academy", label: isEn ? "Academy" : "الأكاديمية" },
    ],
    [isEn]
  );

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
    } else if (activePillTab === "new") {
      list = [...base].reverse();
    } else if (activePillTab === "favorites") {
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
        time: isEn ? "9h" : "9 س",
        title: isEn
          ? "Strong CCL revenue and +6.9% surge as global digital market liquidity stays in focus"
          : "إيرادات قوية CCL وارتفاع 6.9% مع متابعة السيولة العالمية في الأسواق الرقمية",
        body: isEn
          ? "Markets are closely tracking liquidity across spot and futures with shifting trading volumes across major pairs."
          : "تراقب الأسواق حركة السيولة في العقود الفورية والآجلة مع تباين أحجام التداول عبر الأزواج الرئيسية.",
        ticker: "BTC",
        price: fmtVal(btcPrice),
        change: `${btcChg >= 0 ? "+" : ""}${btcChg.toFixed(2)}%`,
        up: btcChg >= 0,
        path: "/chart?symbol=BTC&coin=bitcoin",
      },
    ];
  }, [btcCoin, fmtVal, isEn]);

  const hotSearchTerm = (markets[1]?.symbol || "BTC").toUpperCase();

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24"
    >
      {/* Top Bar in Home only: Account Icon + Mode Switch + Theme Toggle */}
      <header className="sticky top-0 z-30 bg-[var(--ax-bg)]/95 backdrop-blur px-3.5 pt-2.5 pb-2">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              data-testid="home-account-btn"
              aria-label={isEn ? "Account Details" : "تفاصيل الحساب"}
              className="w-9 h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] hover:bg-[var(--ax-s2)] transition"
            >
              <User size={18} />
            </button>
          </div>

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
              {isEn ? "Exchange" : "منصة التداول"}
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
              {isEn ? "Wallet" : "المحفظة"}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              data-testid="home-theme-toggle"
              aria-label={isEn ? "Toggle Dark/Light Mode" : "تبديل الوضع الليلي والنهاري"}
              title={isDark ? (isEn ? "Light Mode" : "الوضع النهاري") : isEn ? "Dark Mode" : "الوضع الليلي"}
              className="w-9 h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-amber)] hover:bg-[var(--ax-s2)] transition"
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 pt-1.5 space-y-4">
        {/* Search Bar */}
        <div className="relative flex items-center">
          <Search
            size={17}
            className={`text-[var(--ax-text3)] absolute ${isEn ? "left-3.5" : "right-3.5"} pointer-events-none`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isEn ? "Strong CCL revenue and +6.9% surge" : "إيرادات قوية CCL وارتفاع 6.9%"}
            className={`w-full h-11 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] ${
              isEn ? "pl-10 pr-10 text-left" : "pr-10 pl-10 text-right"
            } text-xs text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[var(--ax-amber)] outline-none transition`}
          />
          <button
            type="button"
            onClick={() => setSearchQuery(hotSearchTerm)}
            title={isEn ? "Trending" : "رائج الآن"}
            className={`absolute ${isEn ? "right-3" : "left-3"} text-[var(--ax-text3)] hover:text-[var(--ax-amber)] transition`}
          >
            <ScanLine size={17} />
          </button>
        </div>

        {/* Estimated Total Value + Gold Add Funds Button */}
        <section className="flex items-center justify-between gap-3 pt-1">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setHideAssets((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
            >
              <span>
                {isEn
                  ? `Estimated Total Value (${isSar ? "SAR" : "USD"})`
                  : `القيمة الإجمالية المقدرة (${isSar ? "SAR" : "USD"})`}
              </span>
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
              <span>{isEn ? "Expand asset trend chart" : "توسيع الرسم البياني لاتجاه الأصل"}</span>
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
            {isEn ? "Add Funds" : "إضافة أموال"}
          </Link>
        </section>

        {/* Optional Listing Countdown Banner */}
        {showListingBanner && (
          <div className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowListingBanner(false)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)]"
              aria-label={isEn ? "Close" : "إغلاق"}
            >
              <X size={14} />
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="text-[var(--ax-text3)]">
                {isEn ? "Trading Countdown" : "العد التنازلي للتداول"}
              </span>
              <span className="font-bold text-[var(--ax-text)] truncate">
                {isEn ? "4 assets listing soon" : "سيتم إدراج 4 من الأصول قريباً"}
              </span>
            </div>
            <Link
              to="/markets"
              className="px-2.5 py-1 rounded-md bg-[var(--ax-s2)] text-[var(--ax-text)] font-bold shrink-0 hover:bg-[var(--ax-s3)]"
            >
              {isEn ? "View" : "عرض"}
            </Link>
          </div>
        )}

        {/* Main Rounded Panel */}
        {chartExpanded && (
          <section className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--ax-border)] pb-2.5">
              <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar text-xs font-bold">
                {topPillTabs.map((t) => {
                  const active = activePillTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActivePillTab(t.id)}
                      className={`pb-1 whitespace-nowrap transition relative ${
                        active
                          ? "text-[var(--ax-text)] text-sm font-extrabold"
                          : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                      }`}
                    >
                      {t.label}
                      {active && (
                        <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                      )}
                    </button>
                  );
                })}
              </div>
              <Link
                to="/markets"
                aria-label={isEn ? "Customize list" : "تخصيص القائمة"}
                className="text-[var(--ax-text2)] hover:text-[var(--ax-text)] shrink-0"
              >
                <SlidersHorizontal size={15} />
              </Link>
            </div>

            <div className="flex items-center gap-4 text-xs font-bold pt-0.5">
              {subMarketTabs.map((sub) => {
                const active = activeSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveSubTab(sub.id)}
                    className={`transition ${
                      active
                        ? "text-[var(--ax-text)]"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)] px-1">
              <span>{isEn ? "Name" : "الاسم"}</span>
              <div className="flex items-center gap-7">
                <span>{isEn ? "Last Price" : "آخر سعر"}</span>
                <span>{isEn ? "24h Change %" : "% التغير 24س"}</span>
              </div>
            </div>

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
                        activeSubTab === "futures"
                          ? `/futures?symbol=${sym}`
                          : `/chart?symbol=${sym}&coin=${m.id || sym.toLowerCase()}`
                      )
                    }
                    className="py-2.5 px-1 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--ax-s2)]/70 rounded-xl transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Flame size={14} className="text-[var(--ax-amber)] shrink-0 fill-[var(--ax-amber)]" />
                      <div className="min-w-0">
                        <div className="font-heading font-extrabold text-sm text-[var(--ax-text)] leading-tight mono">
                          {sym}
                        </div>
                        <div className="text-[11px] text-[var(--ax-text3)] truncate leading-tight mt-0.5 font-nova">
                          {m.name || sym}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className={isEn ? "text-right" : "text-left"}>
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

            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="text-xs font-bold text-[var(--ax-text2)] hover:text-[var(--ax-text)] py-1 px-4 transition"
              >
                {showAllRows
                  ? isEn
                    ? "Show Less"
                    : "عرض أقل"
                  : isEn
                  ? "Show More"
                  : "عرض المزيد"}
              </button>
            </div>
          </section>
        )}

        {/* Bottom Feed Tabs & Card */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar text-xs font-bold">
              {bottomFeedTabs.map((tab) => {
                const active = activeFeedTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFeedTab(tab.id);
                      setFeedCollapsed(false);
                    }}
                    className={`pb-1.5 whitespace-nowrap transition relative ${
                      active
                        ? "text-[var(--ax-text)] text-sm font-extrabold"
                        : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-amber)]" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFeedCollapsed((v) => !v)}
              className="text-[var(--ax-text3)] hover:text-[var(--ax-text)] shrink-0"
              aria-label={isEn ? "Toggle Feed" : "طي أو توسيع الأخبار"}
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
                    <span className="font-bold text-[var(--ax-text)] font-nova">{item.author}</span>
                    <span className="text-[var(--ax-text3)] mono">• {item.time}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => nav(item.path)}
                    className="px-3 py-1 rounded-full bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-xs font-bold text-[var(--ax-text)] transition"
                  >
                    {isEn ? "Trade" : "تداول"}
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

      {/* Account Details & Settings Modal */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setAccountModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--ax-border)] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[var(--ax-amber)]/15 border border-[var(--ax-amber)]/40 flex items-center justify-center text-[var(--ax-amber)]">
                  <User size={20} />
                </div>
                <div>
                  <div className="font-heading font-extrabold text-sm text-[var(--ax-text)]">
                    {user ? user.name || (isEn ? "Account" : "حساب المستخدم") : isEn ? "Guest" : "زائر"}
                  </div>
                  <div className="text-xs text-[var(--ax-text3)] font-mono flex items-center gap-1 mt-0.5">
                    <Mail size={12} />
                    <span>{user?.email || (isEn ? "Not signed in" : "غير مسجل الدخول")}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[var(--ax-s2)] flex items-center justify-center text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                aria-label={isEn ? "Close" : "إغلاق"}
              >
                <X size={16} />
              </button>
            </div>

            {/* Settings: Language switcher (Arabic / English) */}
            <div className="rounded-xl bg-[var(--ax-s2)]/70 border border-[var(--ax-border)] p-3 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ax-text)]">
                <Settings size={15} className="text-[var(--ax-amber)]" />
                <span>{isEn ? "Settings & Language" : "الإعدادات وتبديل اللغة"}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--ax-text2)] flex items-center gap-1.5">
                  <Globe size={14} />
                  {isEn ? "Language" : "اللغة"}
                </span>

                <div className="flex items-center bg-[var(--ax-s1)] border border-[var(--ax-border)] rounded-lg p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setLang("ar")}
                    className={`px-3 py-1 rounded-md transition ${
                      lang === "ar"
                        ? "bg-[var(--ax-amber)] text-[#1E2329]"
                        : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                    }`}
                  >
                    العربية
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang("en")}
                    className={`px-3 py-1 rounded-md transition font-nova ${
                      lang === "en"
                        ? "bg-[var(--ax-amber)] text-[#1E2329]"
                        : "text-[var(--ax-text2)] hover:text-[var(--ax-text)]"
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>
            </div>

            {/* Top bar items moved into account panel */}
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <Link
                to="/wallet"
                onClick={() => setAccountModalOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] transition"
              >
                <Wallet size={15} className="text-[var(--ax-amber)]" />
                <span>{isEn ? "Assets & Wallet" : "الأصول والمحفظة"}</span>
              </Link>
              <Link
                to="/verification-fees"
                onClick={() => setAccountModalOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] transition"
              >
                <Trophy size={15} className="text-[var(--ax-amber)]" />
                <span>{isEn ? "Rewards & Fees" : "المكافآت والرسوم"}</span>
              </Link>
              <Link
                to="/markets"
                onClick={() => setAccountModalOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] transition"
              >
                <MessageSquare size={15} className="text-[var(--ax-text2)]" />
                <span>{isEn ? "Notifications" : "الرسائل والإشعارات"}</span>
              </Link>
              <Link
                to="/verification-fees"
                onClick={() => setAccountModalOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--ax-s2)] hover:bg-[var(--ax-s3)] text-[var(--ax-text)] transition"
              >
                <Headphones size={15} className="text-[var(--ax-text2)]" />
                <span>{isEn ? "Support" : "الدعم الفني"}</span>
              </Link>
            </div>

            {/* Sub-Admin Panel button: ONLY visible when sub-admin privilege is enabled */}
            {user && canAccessSubAdmin && (
              <Link
                to="/admin"
                onClick={() => setAccountModalOpen(false)}
                data-testid="account-subadmin-btn"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ax-amber)]/15 border border-[var(--ax-amber)]/40 text-[var(--ax-amber)] font-bold text-xs hover:bg-[var(--ax-amber)]/25 transition"
              >
                <ShieldCheck size={16} />
                <span>{isEn ? "Admin Panel" : "لوحة الأدمن"}</span>
              </Link>
            )}

            {/* Auth / Logout action */}
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  setAccountModalOpen(false);
                  await logout();
                  nav("/");
                }}
                data-testid="account-logout-btn"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ax-red)]/15 border border-[var(--ax-red)]/35 text-red font-bold text-xs hover:bg-[var(--ax-red)]/25 transition"
              >
                <LogOut size={16} />
                <span>{isEn ? "Log Out" : "تسجيل الخروج"}</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setAccountModalOpen(false)}
                  className="py-2.5 rounded-xl bg-[var(--ax-s2)] text-center text-xs font-bold text-[var(--ax-text)]"
                >
                  {isEn ? "Sign In" : "تسجيل الدخول"}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setAccountModalOpen(false)}
                  className="py-2.5 rounded-xl btn-gold text-center text-xs font-extrabold"
                >
                  {isEn ? "Sign Up" : "إنشاء حساب"}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
