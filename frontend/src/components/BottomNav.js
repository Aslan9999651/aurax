import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, BarChart2, RefreshCw, FileText, Wallet } from "lucide-react";

export default function BottomNav() {
  const location = useLocation();
  const path = location.pathname;

  const isActive = (p) =>
    path === p ? "text-[var(--ax-text)] font-bold" : "text-[var(--ax-text3)] hover:text-[var(--ax-text)]";

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--ax-bg)]/98 backdrop-blur border-t border-[var(--ax-border)] px-2 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] flex justify-around items-center z-40">
      <Link to="/" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/")}`}>
        <div className="w-6 h-6 flex items-center justify-center mb-0.5">
          {path === "/" ? (
            <span className="w-4 h-4 rotate-45 bg-[var(--ax-amber)] rounded-[3px] inline-block" />
          ) : (
            <Home size={19} />
          )}
        </div>
        <span>الرئيسية</span>
      </Link>
      <Link to="/markets" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/markets")}`}>
        <BarChart2 size={20} className="mb-0.5" />
        <span>الأسواق</span>
      </Link>
      <Link to="/spot" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/spot")}`}>
        <RefreshCw size={20} className="mb-0.5" />
        <span>تداول</span>
      </Link>
      <Link to="/futures" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/futures")}`}>
        <FileText size={20} className="mb-0.5" />
        <span>العقود</span>
      </Link>
      <Link to="/wallet" className={`flex flex-col items-center text-[11px] transition-colors ${isActive("/wallet")}`}>
        <Wallet size={20} className="mb-0.5" />
        <span>الأصول</span>
      </Link>
    </div>
  );
}
