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

const NEWS_ITEMS = [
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
    title: "بيتكوين يرتفع 0.79% مع وصول احتمالات رفع الفائدة من الاحتياطي الفيدرالي إلى ...",
    body: "تراقب الأسواق حركة السيولة في العقود الفورية والآجلة مع تباين أحجام التداول عبر الأزواج الرئيسية.",
    ticker: "BTC",
    price: fmtPrice(67250),
    change: "+1.85%",
    up: true,
    path: "/chart?symbol=BTC&coin=bitcoin",
  },
];

export default function Home() {
  const { markets = [] } = useCrypto();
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

  const miniCards = useMemo(() => {
    const bySym = (sym) => markets.find((m) => (m.symbol || "").toLowerCase() === sym.toLowerCase());
    const btc = bySym("btc") || markets[0];
    const sol = bySym("sol") || markets[1];
    const eth = bySym("eth") || markets[2];
    const bnb = bySym("bnb") || markets[3];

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
        chg: -0.14,
        spark: [102, 101.8, 102.1, 101.5, 101.7, 101.3],
        to: "/futures",
      },
      {
        title: "الأسهم",
        sym: eth ? `${eth.symbol.toUpperCase()}` : "NVDA",
        chg: Number(eth?.price_change_percentage_24h ?? 0.7),
        spark: eth?.sparkline_in_7d?.price,
        to: "/futures",
      },
      {
        title: "الأسهم",
        sym: bnb ? `${bnb.symbol.toUpperCase()}` : "SKHYNIX",
        chg: Number(bnb?.price_change_percentage_24h ?? 1.0),
        spark: bnb?.sparkline_in_7d?.price,
        to: "/futures",
      },
    ];
  }, [markets]);

  const filteredRows = useMemo(() => {
    let list = [...markets];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (m) =>
          (m.symbol || "").toLowerCase().includes(q) ||
          (m.name || "").toLowerCase().includes(q)
      );
    }

    if (activeCat === "الرابحون") {
      list.sort((a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0));
    } else if (activeCat === "الخاسرون") {
      list.sort((a, b) => (a.price_change_percentage_24h || 0) - (b.price_change_percentage_24h || 0));
    } else if (activeCat === "جديد") {
      list = [...list].reverse();
    }

    return showAllRows ? list.slice(0, 12) : list.slice(0, 6);
  }, [markets, searchQuery, activeCat, showAllRows]);

  const topSearchHint = markets[4]?.symbol?.toUpperCase() || "RIVER";

  const handleRowClick = (m) => {
    const sym = (m.symbol || "").toUpperCase();
    if (activeMode === "العقود الآجلة") {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    } else if (activeMode === "العقود الفورية") {
      nav(`/spot?coin=${m.id}`);
    } else {
      nav(`/chart?symbol=${sym}&coin=${m.id}`);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07080A] text-[#F4F6F8] pb-28">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#07080A]/95 backdrop-blur border-b border-[#161920] px-3 py-2.5">
        <div className="max-w-3xl mx-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => nav(user ? "/wallet" : "/login")}
            aria-label="الحساب"
            className="w-8 h-8 rounded-full bg-[#12151C] border border-[#1E232E] flex items-center justify-center text-[#E5E7EB] shrink-0"
          >
            <User size={16} />
          </button>

          <Link
            to="/wallet"
            aria-label="المحفظة"
            className="w-8 h-8 rounded-full bg-[#12151C] border border-[#1E232E] flex items-center justify-center text-[#E5E7EB] shrink-0"
          >
            <Briefcase size={15} />
          </Link>

          <div className="flex-1 relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={topSearchHint}
              className="w-full h-9 rounded-full bg-[#12151C] border border-[#1E232E] pr-9 pl-4 text-xs text-right text-white placeholder-[#9CA3AF] focus:border-[#00E5FF] outline-none"
            />
            <Search
              size={14}
              className="w-3.5 h-3.5 text-[#9CA3AF] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>

          <Link
            to="/verification-fees"
            aria-label="الدعم"
            className="w-8 h-8 rounded-full bg-[#12151C] border border-[#1E232E] flex items-center justify-center text-[#E5E7EB] shrink-0"
          >
            <Headphones size={15} />
          </Link>

          <Link
            to="/markets"
            aria-label="الإشعارات"
            className="w-8 h-8 rounded-full bg-[#12151C] border border-[#1E232E] flex items-center justify-center text-[#E5E7EB] shrink-0"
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
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D1D5DB]"
            >
              <span>إجمالي الأصول</span>
              <ChevronDown size={14} className={hideAssets ? "-rotate-90 transition-transform" : "transition-transform"} />
            </button>
            <span className="text-xs font-mono text-[#9CA3AF]">
              {hideAssets ? "•••••• USDT" : `${usdtBalance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/wallet"
              className="h-11 rounded-full bg-[#F8FAFC] text-[#07080A] font-bold text-sm flex items-center justify-center hover:opacity-95 transition"
            >
              إيداع
            </Link>
            <Link
              to="/futures"
              className="h-11 rounded-full bg-[#181B22] border border-[#242934] text-[#F4F6F8] font-bold text-sm flex items-center justify-center hover:bg-[#1E222B] transition"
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
                <div className="relative w-12 h-12 rounded-2xl bg-[#11141B] border border-[#1C202B] flex items-center justify-center text-[#E5E7EB] group-hover:border-[#00E5FF]/60 transition">
                  <IconComp size={20} />
                  {item.badge && (
                    <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#1D6BFF] text-white leading-none">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#D1D5DB] text-center leading-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </section>

        <div className="flex justify-center gap-1.5">
          <span className="w-3.5 h-1 rounded-full bg-[#E5E7EB]" />
          <span className="w-1.5 h-1 rounded-full bg-[#374151]" />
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
                className="rounded-xl bg-[#10131A] border border-[#1A1F2A] px-3.5 py-3 text-right hover:border-[#2A3242] transition flex flex-col justify-between gap-2"
              >
                <div className="text-[11px] text-[#9CA3AF]">{card.title}</div>
                <div className="flex items-center justify-between gap-2">
                  <MiniSpark values={card.spark} positive={isUp} />
                  <div className="text-left">
                    <div
                      className={`text-xs font-mono font-semibold ${
                        isUp ? "text-[#00C076]" : "text-[#FF3B5C]"
                      }`}
                    >
                      {isUp ? `+${card.chg.toFixed(2)}%` : `${card.chg.toFixed(2)}%`}
                    </div>
                    <div className="text-[11px] font-bold text-[#F4F6F8]">{card.sym}</div>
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
            className="rounded-xl bg-[#10131A] border border-[#1A1F2A] px-3.5 py-3 flex items-center justify-between text-xs font-bold text-[#E5E7EB]"
          >
            <ChevronLeft size={15} className="text-[#9CA3AF]" />
            <span>الإدراجات الجديدة</span>
          </Link>
          <Link
            to="/futures"
            className="rounded-xl bg-[#10131A] border border-[#1A1F2A] px-3.5 py-3 flex items-center justify-between text-xs font-bold text-[#E5E7EB]"
          >
            <ChevronLeft size={15} className="text-[#9CA3AF]" />
            <span>صفر رسوم</span>
          </Link>
        </section>

        {/* Category Tabs */}
        <section className="space-y-3">
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[#151922] text-sm">
            {MARKET_CATS.map((cat) => {
              const active = activeCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  className={`pb-2 whitespace-nowrap font-bold transition relative ${
                    active ? "text-[#FFFFFF]" : "text-[#6B7280] hover:text-[#D1D5DB]"
                  }`}
                >
                  {cat}
                  {active && (
                    <span className="absolute bottom-0 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[#FFFFFF]" />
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
                    activeMode === mode ? "text-[#F4F6F8]" : "text-[#6B7280] hover:text-[#9CA3AF]"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-6 text-[#6B7280]">
              <span>آخر سعر</span>
              <span>تغيير</span>
            </div>
          </div>

          {/* Market Pairs List */}
          <div className="divide-y divide-[#12161F]">
            {filteredRows.map((m) => {
              const chg = Number(m.price_change_percentage_24h || 0);
              const isUp = chg >= 0;
              const lastPrice = m.live_price ?? m.current_price ?? 0;

              return (
                <div
                  key={m.id}
                  onClick={() => handleRowClick(m)}
                  className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#10131A] px-2 rounded-lg transition"
                >
                  {/* Pair Info */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={m.image}
                      alt={m.name}
                      className="w-7 h-7 rounded-full object-cover bg-[#181C26] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-[#F4F6F8] truncate">
                          {(m.symbol || "").toUpperCase()}USDT
                        </span>
                        {m.market_cap_rank <= 5 && (
                          <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-[#9CA3AF]">دائم</span>
                        <span className="px-1.5 py-0.2 rounded bg-[#181C26] text-[10px] text-[#9CA3AF] font-mono">
                          200x
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Price & Change */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-left">
                      <div className="font-mono font-bold text-sm text-[#F4F6F8]">
                        {fmtPrice(lastPrice)}
                      </div>
                      <div className="font-mono text-[11px] text-[#6B7280]">
                        ${fmtPrice(lastPrice * 0.999)}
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
              className="px-6 py-2 rounded-lg bg-[#12151D] border border-[#1E2430] text-xs font-bold text-[#E5E7EB] hover:bg-[#181C26] transition"
            >
              {showAllRows ? "عرض أقل" : "عرض المزيد"}
            </button>
          </div>

          <Link
            to="/markets"
            className="w-full h-11 rounded-xl bg-[#10131A] border border-[#1A1F2A] text-xs font-bold text-[#E5E7EB] flex items-center justify-center gap-2 hover:border-[#2A3242] transition"
          >
            <Plus size={15} />
            <span>إضافة أداة</span>
          </Link>
        </section>

        {/* News / Feed Tabs */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-4 overflow-x-auto pb-1 border-b border-[#151922] text-xs font-bold">
            {FEED_TABS.map((tab) => {
              const active = activeFeedTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFeedTab(tab)}
                  className={`pb-2 whitespace-nowrap flex items-center gap-1 transition relative ${
                    active ? "text-[#FFFFFF]" : "text-[#6B7280] hover:text-[#D1D5DB]"
                  }`}
                >
                  <span>{tab}</span>
                  {tab === "ميدان" && (
                    <span className="px-1 py-0.5 rounded bg-[#2563EB] text-[9px] text-white leading-none">
                      NEW
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 right-1/2 translate-x-1/2 w-5 h-0.5 rounded-full bg-[#FFFFFF]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {NEWS_ITEMS.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[#10131A] border border-[#1A1F2A] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                  <span className="inline-flex items-center gap-1 text-[#FBBF24] font-bold">
                    <Zap size={12} /> {item.tag}
                  </span>
                  <span>{item.time}</span>
                </div>

                <h3 className="font-bold text-sm leading-relaxed text-[#F4F6F8]">
                  {item.title}
                </h3>

                <p className="text-xs leading-relaxed text-[#9CA3AF] line-clamp-2">
                  {item.body}
                </p>

                <div className="pt-2 border-t border-[#181C26] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => nav(item.path)}
                    className="px-4 py-1.5 rounded-full bg-[#F8FAFC] text-[#07080A] text-xs font-bold hover:opacity-95 transition"
                  >
                    تداول
                  </button>

                  <div className="flex items-center gap-2 text-xs font-mono">
                    <div className="text-left">
                      <div className="font-bold text-[#F4F6F8]">{item.ticker}</div>
                      <div className="text-[11px]">
                        <span className="text-[#F4F6F8]">{item.price}</span>{" "}
                        <span className={item.up ? "text-[#00C076]" : "text-[#FF3B5C]"}>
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

      {/* Bottom Ticker Strip */}
      <div className="fixed bottom-14 inset-x-0 z-20 bg-[#12151D]/95 backdrop-blur border-t border-[#1E2430] px-3 py-2">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2 text-xs">
          <p className="truncate text-[#E5E7EB]">
            انخفض سهم MU في تداولات ما قبل السوق بنسبة 7.72% بسبب المخاوف المتعلقة ...
          </p>
          <span className="px-1.5 py-0.5 rounded bg-[#1E2430] text-[10px] font-mono text-[#9CA3AF] shrink-0">
            ∞
          </span>
        </div>
      </div>

      {/* Fixed Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#07080A]/98 backdrop-blur border-t border-[#161920] px-2 py-1.5">
        <div className="max-w-3xl mx-auto grid grid-cols-5 text-center text-[11px]">
          <Link to="/" className="py-1 flex flex-col items-center gap-0.5 text-[#FFFFFF] font-bold">
            <span className="text-sm leading-none">▲</span>
            <span>الرئيسية</span>
          </Link>
          <Link to="/markets" className="py-1 flex flex-col items-center gap-0.5 text-[#6B7280] hover:text-[#D1D5DB]">
            <span className="text-sm leading-none">📈</span>
            <span>الأسواق</span>
          </Link>
          <Link to="/spot" className="py-1 flex flex-col items-center gap-0.5 text-[#6B7280] hover:text-[#D1D5DB]">
            <span className="text-sm leading-none">⇅</span>
            <span>تداول</span>
          </Link>
          <Link to="/futures" className="py-1 flex flex-col items-center gap-0.5 text-[#6B7280] hover:text-[#D1D5DB]">
            <span className="text-sm leading-none">📄</span>
            <span>العقود الآجلة</span>
          </Link>
          <Link to="/wallet" className="py-1 flex flex-col items-center gap-0.5 text-[#6B7280] hover:text-[#D1D5DB]">
            <span className="text-sm leading-none">👛</span>
            <span>المحفظة</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
