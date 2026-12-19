import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, Wallet, ShieldCheck, LogOut, User, ChevronDown } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCrypto, fmtPrice } from "../context/CryptoContext";
import { toast } from "sonner";
import BottomNav from "./BottomNav";

const NAV = [
  { to: "/", label: "الرئيسية" },
  { to: "/markets", label: "الأسواق" },
  { to: "/spot", label: "التداول الفوري" },
  { to: "/futures", label: "العقود الآجلة" },
  { to: "/wallet", label: "الأصول" },
];

const getTickerPrice = (m) => {
  const candidates = [m?.live_price, m?.current_price, m?.price, m?.lastPrice];
  for (const v of candidates) {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

function Ticker() {
  const { markets = [], fmtVal } = useCrypto();
  const items = markets.slice(0, 18);
  const row = [...items, ...items];
  return (
    <div
      className="ticker-wrap overflow-hidden border-b border-[#2B3139] bg-[#181A20]"
      data-testid="price-ticker"
    >
      <div className="ticker-track py-2">
        {row.map((m, i) => {
          const chg = Number(m.price_change_percentage_24h || 0);
          const price = getTickerPrice(m);
          return (
            <span key={i} className="inline-flex items-center gap-2 px-5 text-xs sm:text-sm">
              <span className="font-heading font-semibold text-[#EAECEF]">
                {(m.symbol || "").toUpperCase()}
              </span>
              <span className="mono text-[#B7BDC6]">
                {typeof fmtVal === "function" ? fmtVal(price) : `$${fmtPrice(price)}`}
              </span>
              <span className={`mono text-xs font-semibold ${chg >= 0 ? "text-[#0ECB81]" : "text-[#F6465D]"}`}>
                {chg >= 0 ? "+" : ""}
                {chg.toFixed(2)}%
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const isHome = loc.pathname === "/";
  const canAccessAdmin = user?.role === "admin" || user?.role === "sub_admin";

  useEffect(() => {
    const baseUrl = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const wsUrl = baseUrl.replace(/^http/, "ws") + "/api/ws";
    let ws;
    let closed = false;
    let retry;
    const connect = () => {
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const d = JSON.parse(ev.data);
            if (d.type === "notification") {
              toast(d.message, {
                description: new Date().toLocaleTimeString("ar-EG"),
                className: "font-heading",
              });
            }
          } catch {
            /* ignore */
          }
        };
        ws.onclose = () => {
          if (!closed) retry = setTimeout(connect, 4000);
        };
        ws.onerror = () => {
          try {
            ws.close();
          } catch {
            /* noop */
          }
        };
      } catch {
        /* noop */
      }
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      try {
        ws && ws.close();
      } catch {
        /* noop */
      }
    };
  }, []);

  const isActive = (to) => (to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(to));

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E11] text-[#EAECEF] pb-16 md:pb-0">
      {!isHome && (
        <>
          <header className="sticky top-0 z-50 bg-[#0B0E11]/95 backdrop-blur border-b border-[#2B3139]">
            <div className="max-w-[1400px] mx-auto px-4 lg:px-6 flex items-center gap-6 h-16">
              <Link to="/" className="flex items-center gap-2" data-testid="logo-link">
                <div
                  className="w-8 h-8 rounded-md flex items-center justify-center font-heading font-black text-[#181A20] text-lg"
                  style={{ background: "linear-gradient(135deg,#F0B90B,#FCD535)" }}
                >
                  B
                </div>
                <span className="font-heading text-xl font-extrabold tracking-tight text-[#F0B90B]">
                  BINANCE<span className="text-[#EAECEF]">X</span>
                </span>
              </Link>

              <nav className="hidden lg:flex items-center gap-1">
                {NAV.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    data-testid={`nav-${n.to === "/" ? "home" : n.to.slice(1)}`}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive(n.to)
                        ? "text-[#F0B90B] bg-[#1E2329]"
                        : "text-[#B7BDC6] hover:text-[#F0B90B]"
                    }`}
                  >
                    {n.label}
                  </Link>
                ))}
                <Link
                  to="/verification-fees"
                  data-testid="nav-verification"
                  className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1 transition-colors ${
                    isActive("/verification-fees")
                      ? "text-[#F0B90B] bg-[#1E2329]"
                      : "text-[#F0B90B] hover:opacity-85"
                  }`}
                >
                  <ShieldCheck size={15} /> رسوم التحقق
                </Link>
              </nav>

              <div className="mr-auto flex items-center gap-2">
                {user ? (
                  <div className="relative">
                    <button
                      onClick={() => setMenu((v) => !v)}
                      data-testid="user-menu-btn"
                      className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#1E2329] hover:bg-[#2B3139] border border-[#2B3139] text-sm"
                    >
                      <User size={16} className="text-[#F0B90B]" />
                      <span className="hidden sm:inline max-w-[120px] truncate">{user.name || user.email}</span>
                      <ChevronDown size={14} className="text-[#848E9C]" />
                    </button>
                    {menu && (
                      <div
                        className="absolute left-0 mt-2 w-52 rounded-md p-1 z-50 bg-[#1E2329] border border-[#2B3139] shadow-xl"
                        onMouseLeave={() => setMenu(false)}
                      >
                        <Link
                          to="/wallet"
                          onClick={() => setMenu(false)}
                          className="flex items-center gap-2 px-3 py-2 rounded text-sm hover:bg-[#2B3139]"
                          data-testid="menu-wallet"
                        >
                          <Wallet size={15} className="text-[#F0B90B]" /> الأصول والمحفظة
                        </Link>
                        <Link
                          to="/verification-fees"
                          onClick={() => setMenu(false)}
                          className="flex items-center gap-2 px-3 py-2 rounded text-sm text-[#F0B90B] hover:bg-[#2B3139]"
                        >
                          <ShieldCheck size={15} /> رسوم التحقق
                        </Link>
                        {canAccessAdmin && (
                          <Link
                            to="/admin"
                            onClick={() => setMenu(false)}
                            className="flex items-center gap-2 px-3 py-2 rounded text-sm text-[#F0B90B] hover:bg-[#2B3139]"
                            data-testid="menu-admin"
                          >
                            <ShieldCheck size={15} /> لوحة الآدمن
                          </Link>
                        )}
                        <button
                          onClick={() => {
                            setMenu(false);
                            logout();
                            nav("/");
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded text-sm text-[#F6465D] hover:bg-[#2B3139]"
                          data-testid="logout-btn"
                        >
                          <LogOut size={15} /> تسجيل الخروج
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <Link
                      to="/login"
                      data-testid="login-nav-btn"
                      className="px-4 py-2 rounded-md text-sm font-medium text-[#EAECEF] hover:text-[#F0B90B]"
                    >
                      تسجيل الدخول
                    </Link>
                    <Link
                      to="/register"
                      data-testid="register-nav-btn"
                      className="px-4 py-2 rounded-md text-sm font-bold bg-[#F0B90B] hover:bg-[#FCD535] text-[#181A20]"
                    >
                      إنشاء حساب
                    </Link>
                  </>
                )}
                <button
                  className="lg:hidden p-2 text-[#B7BDC6] hover:text-white"
                  onClick={() => setOpen((v) => !v)}
                  data-testid="mobile-menu-btn"
                >
                  {open ? <X size={20} /> : <Menu size={20} />}
                </button>
              </div>
            </div>

            {open && (
              <div className="lg:hidden border-t border-[#2B3139] bg-[#181A20] px-4 py-2">
                {[...NAV, { to: "/verification-fees", label: "رسوم التحقق" }].map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    onClick={() => setOpen(false)}
                    className="block px-3 py-2.5 rounded-md text-sm text-[#B7BDC6] hover:bg-[#1E2329] hover:text-[#F0B90B]"
                  >
                    {n.label}
                  </Link>
                ))}
                {canAccessAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setOpen(false)}
                    className="block px-3 py-2.5 rounded-md text-sm text-[#F0B90B] hover:bg-[#1E2329]"
                  >
                    لوحة الآدمن
                  </Link>
                )}
              </div>
            )}
          </header>

          <Ticker />
        </>
      )}

      <main className="flex-1">{children}</main>

      {!isHome && (
        <footer className="border-t border-[#2B3139] bg-[#181A20] mt-10">
          <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-sm">
            <div>
              <div className="font-heading text-lg font-extrabold mb-2 text-[#F0B90B]">
                BINANCE<span className="text-[#EAECEF]">X</span>
              </div>
              <p className="text-[#848E9C] leading-relaxed">
                منصة تداول العملات الرقمية الأسرع. تداول فوري وعقود آجلة بأمان تام.
              </p>
            </div>
            <div>
              <div className="font-semibold mb-3 text-[#EAECEF]">المنتجات</div>
              <ul className="space-y-2 text-[#B7BDC6]">
                <li>
                  <Link to="/spot" className="hover:text-[#F0B90B]">التداول الفوري</Link>
                </li>
                <li>
                  <Link to="/futures" className="hover:text-[#F0B90B]">العقود الآجلة</Link>
                </li>
                <li>
                  <Link to="/markets" className="hover:text-[#F0B90B]">الأسواق</Link>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-semibold mb-3 text-[#EAECEF]">الحساب</div>
              <ul className="space-y-2 text-[#B7BDC6]">
                <li>
                  <Link to="/wallet" className="hover:text-[#F0B90B]">الأصول</Link>
                </li>
                <li>
                  <Link to="/verification-fees" className="hover:text-[#F0B90B]">رسوم التحقق</Link>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-semibold mb-3 text-[#EAECEF]">الدعم</div>
              <p className="text-[#848E9C]">© 2026 BinanceX. جميع الحقوق محفوظة.</p>
            </div>
          </div>
        </footer>
      )}

      <BottomNav />
    </div>
  );
}
