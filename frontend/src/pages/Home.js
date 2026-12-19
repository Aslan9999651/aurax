import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  MessageSquare,
  Headphones,
  Briefcase,
  User,
  ChevronDown,
  ChevronLeft,
  Plus,
  Zap,
  Gift,
  Percent,
  Award,
  Users,
  Ticket,
  Package,
  Crown,
} from "lucide-react";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { useAuth } from "../context/AuthContext";

function MiniSpark({ values = [], positive = true }) {
  const pts = values.length >= 2 ? values.slice(-18) : [10, 11, 10.6, 11.4, 11.1, 11.9];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * 74;
      const y = 26 - ((v - min) / span) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width="76" height="30" viewBox="0 0 76 30" className="shrink-0">
      <polyline
        fill="none"
        stroke={positive ? "#00C076" : "#FF3B5C"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

const QUICK_SHORTCUTS = [
  { label: "USDT 13%APR", icon: Percent, badge: null, to: "/wallet" },
  { label: "تقاسم $5M", icon: Gift, badge: null, to: "/markets" },
  { label: "رسوم", icon: Zap, badge: "0", to: "/verification-fees" },
  { label: "مكافآت التداول", icon: Award, badge: "$10K", to: "/futures" },
  { label: "P2P", icon: Users, badge: null, to: "/wallet" },
  { label: "مكافآتي", icon: Ticket, badge: null, to: "/wallet" },
  { label: "M-Day", icon: Package, badge: "1", to: "/spot" },
  { label: "VVIP", icon: Crown, badge: null, to: "/verification-fees" },
];

const MARKET_CATS = ["جديد", "الخاسرون", "الرابحون", "مميز", "Pre-IPO", "TradFi"];
const TRADE_MODES = ["CFD", "العقود الآجلة", "العقود الفورية"];
const FEED_TABS = ["الإعلانات", "الأحداث", "الاختيارات الذكية", "ميدان", "أخبار"];

const getRowPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice, m?.last_price];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

export default function Home() {
  const { markets = [], preferredCurrency, isSar, fmtVal } = useCrypto();
  const { user } = useAuth();
  const nav = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [hideAssets, setHideAssets] = useState(false);
  const [activeCat, setActiveCat] = useState("مميز");
  const [activeMode, setActiveMode] = useState("العقود الآجلة");
  const [showAllRows, setShowAllRows] = useState(false);
  const [activeFeedTab, setActiveFeedTab] = useState("أخبار");

  const usdtBalance = useMemo(() => {
    const raw = user?.balances?.USDT ?? 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }, [user]);

  const btcCoin = useMemo(
    () => markets.find((m) => (m.symbol || "").toLowerCase() === "btc") || markets[0],
    [markets]
  );

  const miniCards = useMemo(() => {
    const bySym = (sym) => markets.find((m) => (m.symbol || "").toLowerCase() === sym.toLowerCase());
    const btc = bySym("btc") || markets[0];
    const eth = bySym("eth") || markets[1];
    const bnb = bySym("bnb") || markets[2];

    return [
      {
        title: "الكريبتو",
        sym: btc ? `${btc.symbol.toUpperCase()}` : "BTC",
        chg: Number(btc?.price_change_percentage_24h ?? 2.3),
        spark: btc?.sparkline_in_7d?.price,
        to: btc ? `/chart?symbol=${btc.symbol.toUpperCase()}&coin=${btc.id}` : "/chart?symbol=BTC&coin=bitcoin",
      },
      {
        title: "المعادن",
        sym: "GOLD(XAU)",
        chg: Number(
          btc?.price_change_percentage_24h
            ? -(Math.abs(Number(btc.price_change_percentage_24h)) * 0.08).toFixed(2)
            : -0.14
        ),
        spark: btc?.sparkline_in_7d?.price ? [...btc.sparkline_in_7d.price].reverse() : [102, 101.8, 102.1, 101.5, 101.7, 101.3],
        to: "/futures",
      },
      {
        title: "الأسهم",
        sym: eth ? `${eth.symbol.toUpperCase()}` : "ETH",
        chg: Number(eth?.price_change_percentage_24h ?? 2.4),
        spark: eth?.sparkline_in_7d?.price,
        to: "/futures",
      },
      {
        title: "الأسهم",
        sym: bnb ? `${bnb.symbol.toUpperCase()}` : "BNB",
        chg: Number(bnb?.price_change_percentage_24h ?? -0.75),
        spark: bnb?.sparkline_in_7d?.price,
        to: "/futures",
      },
    ];
  }, [markets]);

  const newsItems = useMemo(() => {
    const btcPrice = getRowPrice(btcCoin) || 67250;
    const btcChg = Number(btcCoin?.price_change_percentage_24h ?? 1.85);
    return [
      {
        id: "n1",
        tag: "فلاش",
        time: "منذ 53 د",
        title: "ترتفع أسهم IBM بدعم الأمن السيبراني؛ وRBC ترفع الهدف من $270 إلى $300.",
        body: "الإشارة ليست مجرد تثبيت للتصنيف: أصبح التعرض للأمن السيبراني أوضح في أطروحة IBM الاستثمارية، ويعيد الهدف الأعلى التدقيق في التقييم.",
        ticker: "IBM",
        price: "285.04",
        change: "+2.60%",
        up: true,
        path: "/chart?symbol=BTC&coin=bitcoin",
      },
      {
        id: "n2",
        tag: "فلاش",
        time: "منذ 24 د",
        title: `بيتكوين يتحرك ${btcChg >= 0 ? "+" : ""}${btcChg.toFixed(2)}% مع متابعة السيولة العالمية في العقود الآجلة`,
        body: "تراقب الأسواق حركة السيولة في العقود الفورية والآجلة مع تباين أحجام التداول عبر الأزواج الرئيسية.",
        ticker: "BTC",
        price: fmtVal(btcPrice),
        change: `${btcChg >= 0 ? "+" : ""}${btcChg.toFixed(2)}%`,
        up: btcChg >= 0,
        path: "/chart?symbol=BTC&coin=bitcoin",
      },
    ];
  }, [btcCoin, fmtVal]);

  const filteredRows = useMemo(() => {
    let list = Array.isArray(markets) ? [...markets] : [];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      );
    }

    if (activeCat === "الرابحون") {
      const gainers = list.filter((m) => Number(m.price_change_percentage_24h || 0) > 0);
      list = (gainers.length ? gainers : list).sort(
        (a, b) => Number(b.price_change_percentage_24h || 0) - Number(a.price_change_percentage_24h || 0)
      );
    } else if (activeCat === "الخاسرون") {
      const losers = list.filter((m) => Number(m.price_change_percentage_24h || 0) < 0);
      list = (losers.length ? losers : list).sort(
        (a, b) => Number(a.price_change_percentage_24h || 0) - Number(b.price_change_percentage_24h || 0)
      );
    } else if (activeCat === "جديد") {
      list = list.reverse();
    }

    return showAllRows ? list.slice(0, 12) : list.slice(0, 6);
  }, [markets, searchQuery, activeCat, showAllRows]);

  const topSearchHint = markets[4]?.symbol?.toUpperCase() || "RIVER";
  const quoteSuffix = isSar ? "SAR" : "USDT";

  const handleRowClick = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (activeMode === "العقود الفورية") {
      nav(`/spot?coin=${m.id}`);
    } else {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--ax-bg)] text-[var(--ax-text)] pb-24">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[var(--ax-bg)]/95 backdrop-blur border-b border-[var(--ax-border)] px-3 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => nav(user ? "/wallet" : "/login")}
            aria-label="الحساب"
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] shrink-0"
          >
            <User size={16} />
          </button>

          <Link
            to="/wallet"
            aria-label="المحفظة"
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] shrink-0"
          >
            <Briefcase size={15} />
          </Link>

          <div className="flex-1 relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={topSearchHint}
              className="w-full h-9 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] pr-9 pl-4 text-xs text-right text-[var(--ax-text)] placeholder-[var(--ax-text3)] focus:border-[var(--ax-cyan)] outline-none"
            />
            <Search
              size={14}
              className="w-3.5 h-3.5 text-[var(--ax-text3)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>

          <Link
            to="/verification-fees"
            aria-label="الدعم"
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] shrink-0"
          >
            <Headphones size={15} />
          </Link>

          <Link
            to="/markets"
            aria-label="الإشعارات"
            className="w-8 h-8 rounded-full bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] shrink-0"
          >
            <MessageSquare size={15} />
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 pt-4 space-y-5">
        {/* Assets Summary & Actions */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setHideAssets((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ax-text2)]"
            >
              <span>إجمالي الأصول</span>
              <ChevronDown size={14} className={hideAssets ? "-rotate-90 transition-transform" : "transition-transform"} />
            </button>
            <span className="text-xs font-mono text-[var(--ax-text2)]">
              {hideAssets ? `•••••• ${preferredCurrency}` : fmtVal(usdtBalance)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/wallet"
              className="h-11 rounded-full btn-cyan font-bold text-sm flex items-center justify-center hover:opacity-95 transition"
            >
              إيداع
            </Link>
            <Link
              to="/futures"
              className="h-11 rounded-full bg-[var(--ax-s2)] border border-[var(--ax-border)] text-[var(--ax-text)] font-bold text-sm flex items-center justify-center hover:bg-[var(--ax-s3)] transition"
            >
              تداول
            </Link>
          </div>
        </section>

        {/* Quick Shortcuts Grid */}
        <section className="grid grid-cols-4 gap-y-4 gap-x-2 pt-1">
          {QUICK_SHORTCUTS.map((item) => {
            const IconComp = item.icon;
            return (
              <Link
                key={item.label}
                to={item.to}
                className="flex flex-col items-center gap-1.5 group"
              >
                <div className="relative w-12 h-12 rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] flex items-center justify-center text-[var(--ax-text)] group-hover:border-[var(--ax-cyan)] transition">
                  <IconComp size={20} />
                  {item.badge && (
                    <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--ax-cyan)] text-[#041016] leading-none">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--ax-text2)] text-center leading-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </section>

        <div className="flex justify-center gap-1.5">
          <span className="w-3.5 h-1 rounded-full bg-[var(--ax-text)]" />
          <span className="w-1.5 h-1 rounded-full bg-[var(--ax-s3)]" />
        </div>

        {/* 2x2 Mini Market Cards */}
        <section className="grid grid-cols-2 gap-2.5">
          {miniCards.map((card, idx) => {
            const isUp = card.chg >= 0;
            return (
              <button
                key={`${card.sym}-${idx}`}
                type="button"
                onClick={() => nav(card.to)}
                className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-3 text-right hover:border-[var(--ax-cyan)]/60 transition flex flex-col justify-between gap-2"
              >
                <div className="text-[11px] text-[var(--ax-text3)]">{card.title}</div>
                <div className="flex items-center justify-between gap-2">
                  <MiniSpark values={card.spark} positive={isUp} />
                  <div className="text-left">
                    <div
                      className={`text-xs font-mono font-semibold ${
                        isUp ? "text-green" : "text-red"
                      }`}
                    >
                      {isUp ? `+${card.chg.toFixed(2)}%` : `${card.chg.toFixed(2)}%`}
                    </div>
                    <div className="text-[11px] font-bold text-[var(--ax-text)]">{card.sym}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Promo Banner Strip */}
        <section className="grid grid-cols-2 gap-2.5">
          <Link
            to="/markets"
            className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-3 flex items-center justify-between text-xs font-bold text-[var(--ax-text)]"
          >
            <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
            <span>الإدراجات الجديدة</span>
          </Link>
          <Link
            to="/futures"
            className="rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] px-3.5 py-3 flex items-center justify-between text-xs font-bold text-[var(--ax-text)]"
          >
            <ChevronLeft size={15} className="text-[var(--ax-text3)]" />
            <span>صفر رسوم</span>
          </Link>
        </section>

        {/* Category Tabs */}
        <section className="space-y-3">
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[var(--ax-border)] text-sm">
            {MARKET_CATS.map((cat) => {
              const active = activeCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  className={`pb-2 whitespace-nowrap font-bold transition relative ${
                    active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {cat}
                  {active && (
                    <span className="absolute bottom-0 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-cyan)]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Sub-mode Tabs */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              {TRADE_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setActiveMode(mode)}
                  className={`font-semibold transition ${
                    activeMode === mode ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-6 text-[var(--ax-text3)]">
              <span>آخر سعر</span>
              <span>تغيير</span>
            </div>
          </div>

          {/* Market Pairs List */}
          <div className="panel divide-y divide-[var(--ax-border)] overflow-hidden">
            {filteredRows.map((m, idx) => {
              const chg = Number(m.price_change_percentage_24h || 0);
              const isUp = chg >= 0;
              const lastPrice = getRowPrice(m);

              return (
                <div
                  key={m.id || m.symbol || idx}
                  onClick={() => handleRowClick(m)}
                  className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--ax-s2)] px-3 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={m.image}
                      alt={m.name}
                      className="w-7 h-7 rounded-full object-cover bg-[var(--ax-s2)] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-[var(--ax-text)] truncate">
                          {(m.symbol || "").toUpperCase()}{quoteSuffix}
                        </span>
                        {m.market_cap_rank <= 5 && (
                          <span className="w-2 h-2 rounded-full bg-[var(--ax-cyan)] shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-[var(--ax-text3)]">دائم</span>
                        <span className="px-1.5 py-0.2 rounded bg-[var(--ax-s2)] text-[10px] text-[var(--ax-text2)] font-mono">
                          200x
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-left">
                      <div className="font-mono font-bold text-sm text-[var(--ax-text)]">
                        {fmtVal(lastPrice)}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--ax-text3)]">
                        {isSar ? `$${fmtPrice(lastPrice * 0.999)} USDT` : `$${fmtPrice(lastPrice * 0.999)}`}
                      </div>
                    </div>

                    <span
                      className={`min-w-[68px] h-7 px-2 rounded-md font-mono text-xs font-bold flex items-center justify-center ${
                        isUp
                          ? "bg-[#00C076] text-[#05150E]"
                          : "bg-[#FF3B5C] text-[#FFFFFF]"
                      }`}
                    >
                      {isUp ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllRows((prev) => !prev)}
              className="px-6 py-2 rounded-lg bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] hover:bg-[var(--ax-s2)] transition"
            >
              {showAllRows ? "عرض أقل" : "عرض المزيد"}
            </button>
          </div>

          <Link
            to="/markets"
            className="w-full h-11 rounded-xl bg-[var(--ax-s1)] border border-[var(--ax-border)] text-xs font-bold text-[var(--ax-text)] flex items-center justify-center gap-2 hover:bg-[var(--ax-s2)] transition"
          >
            <Plus size={15} />
            <span>إضافة أداة</span>
          </Link>
        </section>

        {/* News / Feed Tabs */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[var(--ax-border)] text-xs font-bold">
            {FEED_TABS.map((tab) => {
              const active = activeFeedTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFeedTab(tab)}
                  className={`pb-2 whitespace-nowrap flex items-center gap-1 transition relative ${
                    active ? "text-[var(--ax-text)]" : "text-[var(--ax-text3)] hover:text-[var(--ax-text2)]"
                  }`}
                >
                  <span>{tab}</span>
                  {tab === "ميدان" && (
                    <span className="px-1 py-0.5 rounded bg-[var(--ax-cyan)] text-[9px] text-[#041016] leading-none">
                      NEW
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[var(--ax-cyan)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {newsItems.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[var(--ax-s1)] border border-[var(--ax-border)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--ax-text3)]">
                  <span className="inline-flex items-center gap-1 text-[var(--ax-amber)] font-bold">
                    <Zap size={12} /> {item.tag}
                  </span>
                  <span>{item.time}</span>
                </div>

                <h3 className="font-bold text-sm leading-relaxed text-[var(--ax-text)]">
                  {item.title}
                </h3>

                <p className="text-xs leading-relaxed text-[var(--ax-text2)] line-clamp-2">
                  {item.body}
                </p>

                <div className="pt-2 border-t border-[var(--ax-border)] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => nav(item.path)}
                    className="px-4 py-1.5 rounded-full btn-cyan text-xs font-bold hover:opacity-95 transition"
                  >
                    تداول
                  </button>

                  <div className="flex items-center gap-2 text-xs font-mono">
                    <div className="text-left">
                      <div className="font-bold text-[var(--ax-text)]">{item.ticker}</div>
                      <div className="text-[11px]">
                        <span className="text-[var(--ax-text)]">{item.price}</span>{" "}
                        <span className={item.up ? "text-green" : "text-red"}>
                          {item.change}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
