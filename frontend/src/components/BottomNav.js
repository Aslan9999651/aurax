import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, LineChart, RefreshCw, FileText, Wallet } from "lucide-react";

export default function BottomNav() {
  const location = useLocation();
  const path = location.pathname;

  const isActive = (p) =>
    path === p
      ? "text-[var(--ax-text)] font-extrabold"
      : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]";

  const iconColor = (p) => (path === p ? "text-[#F0B90B]" : "text-[var(--ax-text3)]");

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--ax-nav-bg)] border-t border-[var(--ax-border)] px-2 py-2 flex justify-around items-center z-50 shadow-sm">
      <Link to="/" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/")}`}>
        <Home size={20} strokeWidth={path === "/" ? 2.4 : 1.8} className={`mb-0.5 ${iconColor("/")}`} />
        <span>الرئيسية</span>
      </Link>
      <Link to="/markets" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/markets")}`}>
        <LineChart size={20} strokeWidth={path === "/markets" ? 2.4 : 1.8} className={`mb-0.5 ${iconColor("/markets")}`} />
        <span>الأسواق</span>
      </Link>
      <Link to="/spot" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/spot")}`}>
        <RefreshCw size={20} strokeWidth={path === "/spot" ? 2.4 : 1.8} className={`mb-0.5 ${iconColor("/spot")}`} />
        <span>تداول</span>
      </Link>
      <Link to="/futures" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/futures")}`}>
        <FileText size={20} strokeWidth={path === "/futures" ? 2.4 : 1.8} className={`mb-0.5 ${iconColor("/futures")}`} />
        <span>العقود</span>
      </Link>
      <Link to="/wallet" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/wallet")}`}>
        <Wallet size={20} strokeWidth={path === "/wallet" ? 2.4 : 1.8} className={`mb-0.5 ${iconColor("/wallet")}`} />
        <span>الأصول</span>
      </Link>
    </div>
  );
}
