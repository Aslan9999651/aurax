from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

ALLOWED_PROFIT_LOCK_PCTS = (25.0, 50.0, 75.0, 100.0)


def normalize_side(side: Optional[str]) -> str:
    s = (side or "").strip().lower()
    if s in ("long", "buy", "طويل", "شراء"):
        return "long"
    if s in ("short", "sell", "قصير", "بيع"):
        return "short"
    return s or "long"


def normalize_margin_mode(mode: Optional[str]) -> str:
    m = (mode or "cross").strip().lower()
    if m in ("isolated", "iso", "معزول"):
        return "isolated"
    return "cross"


def get_mmr_for_leverage(lev: int) -> float:
    """Realistic tiered maintenance margin rate strictly below 1 / lev."""
    lev = max(1, int(lev or 1))
    if lev >= 150:
        return 0.0020  # 0.20% (initial margin at 200x = 0.50%, leaving 0.30% buffer)
    if lev >= 100:
        return 0.0030  # 0.30%
    if lev >= 50:
        return 0.0040  # 0.40%
    return 0.0050      # 0.50%


def calc_unrealized_pnl(entry: float, mark: float, qty: float, side: str) -> float:
    e = float(entry or 0.0)
    m = float(mark or 0.0)
    q = float(qty or 0.0)
    if e <= 0 or m <= 0 or q <= 0:
        return 0.0
    if normalize_side(side) == "long":
        return (m - e) * q
    return (e - m) * q


def calc_liq_price(
    entry: float,
    lev: int,
    side: str,
    margin_mode: str,
    margin: Optional[float] = None,
    qty: Optional[float] = None,
    cross_available_wallet: float = 0.0,
    other_cross_margin: float = 0.0,
    other_cross_upnl: float = 0.0,
    other_cross_maint: float = 0.0,
) -> float:
    """
    Accurate liquidation price for both Isolated and Cross margin modes.
    - Isolated: liq depends solely on this position's own margin and mmr.
    - Cross: liq shares the futures wallet free balance + all cross positions' margins/uPNL.
      Returns 0.0 for long positions fully covered by cross wallet equity (matching MEXC).
    """
    e = float(entry or 0.0)
    if e <= 0:
        return 0.0
    l_val = max(1, int(lev or 1))
    s = normalize_side(side)
    mode = normalize_margin_mode(margin_mode)
    mmr = get_mmr_for_leverage(l_val)

    q = float(qty) if (qty is not None and float(qty) > 0) else 1.0
    m = float(margin) if (margin is not None and float(margin) > 0) else (e * q) / l_val

    if mode == "isolated":
        collateral = m
    else:
        collateral = (
            max(0.0, float(cross_available_wallet or 0.0))
            + m
            + max(0.0, float(other_cross_margin or 0.0))
            + float(other_cross_upnl or 0.0)
            - max(0.0, float(other_cross_maint or 0.0))
        )

    if s == "long":
        denom = q * (1.0 - mmr)
        if denom <= 0:
            return 0.0
        raw = (e * q - collateral) / denom
        return round(max(0.0, raw), 8)
    else:
        denom = q * (1.0 + mmr)
        if denom <= 0:
            return 0.0
        raw = (e * q + collateral) / denom
        return round(max(0.0, raw), 8)


def compute_cross_pool_metrics(
    positions: List[Dict[str, Any]],
    wallet_free_by_quote: Dict[str, float],
    mark_price_map: Dict[str, float],
    sar_rate: float = 3.75,
) -> Dict[str, Dict[str, Any]]:
    """
    Computes live unrealized PNL, dynamic Cross/Isolated liq_price, and margin_ratio
    for every open position in one consistent pass.
    """
    def _quote_of(p: Dict[str, Any]) -> str:
        pair_str = str(p.get("pair") or "BTC/USDT")
        return pair_str.split("/")[1].upper() if "/" in pair_str else "USDT"

    def _base_of(p: Dict[str, Any]) -> str:
        raw = p.get("symbol") or str(p.get("pair") or "BTC/USDT").split("/")[0]
        return str(raw).strip().upper()

    def _mark_for(p: Dict[str, Any]) -> float:
        base = _base_of(p)
        quote = _quote_of(p)
        usd = float(mark_price_map.get(base) or 0.0)
        if usd > 0:
            return round(usd * sar_rate, 6) if quote == "SAR" else usd
        return float(p.get("entry_price") or 0.0)

    # First pass: group Cross positions by quote currency
    cross_groups: Dict[str, List[Tuple[Dict[str, Any], float, float, float, float]]] = {}
    for p in positions:
        mode = normalize_margin_mode(p.get("margin_mode"))
        if mode != "cross":
            continue
        q_cur = _quote_of(p)
        entry = float(p.get("entry_price") or 0.0)
        qty = float(p.get("amount") or 0.0)
        lev = max(1, int(p.get("leverage") or 1))
        margin = float(p.get("margin") or ((entry * qty) / lev) or 0.0)
        mark = _mark_for(p)
        upnl = calc_unrealized_pnl(entry, mark, qty, p.get("side"))
        mmr = get_mmr_for_leverage(lev)
        maint = mark * qty * mmr
        cross_groups.setdefault(q_cur, []).append((p, margin, upnl, maint, mark))

    results: Dict[str, Dict[str, Any]] = {}
    for p in positions:
        pid = str(p.get("id") or "")
        q_cur = _quote_of(p)
        mode = normalize_margin_mode(p.get("margin_mode"))
        side = normalize_side(p.get("side"))
        entry = float(p.get("entry_price") or 0.0)
        qty = float(p.get("amount") or 0.0)
        lev = max(1, int(p.get("leverage") or 1))
        margin = float(p.get("margin") or ((entry * qty) / lev) or 0.0)
        mark = _mark_for(p)
        upnl = calc_unrealized_pnl(entry, mark, qty, side)
        mmr = get_mmr_for_leverage(lev)
        maint = mark * qty * mmr

        if mode == "isolated":
            liq = calc_liq_price(entry, lev, side, "isolated", margin=margin, qty=qty)
            equity = margin + upnl
            margin_ratio = (maint / equity * 100.0) if equity > 1e-9 else 100.0
            eff_pnl = max(-margin, upnl)
            roe_pct = (eff_pnl / margin * 100.0) if margin > 0 else 0.0
            results[pid] = {
                "mark_price": round(mark, 8),
                "liq_price": liq,
                "unrealized_pnl": round(eff_pnl, 8),
                "unrealized_pnl_pct": round(roe_pct, 2),
                "margin_ratio": round(min(100.0, max(0.01, margin_ratio)), 2),
                "maintenance_margin": round(maint, 8),
                "margin_mode": "isolated",
            }
        else:
            free_w = max(0.0, float(wallet_free_by_quote.get(q_cur, 0.0) or 0.0))
            grp = cross_groups.get(q_cur, [])
            total_margin = sum(x[1] for x in grp)
            total_upnl = sum(x[2] for x in grp)
            total_maint = sum(x[3] for x in grp)

            other_margin = max(0.0, total_margin - margin)
            other_upnl = total_upnl - upnl
            other_maint = max(0.0, total_maint - maint)

            liq = calc_liq_price(
                entry,
                lev,
                side,
                "cross",
                margin=margin,
                qty=qty,
                cross_available_wallet=free_w,
                other_cross_margin=other_margin,
                other_cross_upnl=other_upnl,
                other_cross_maint=other_maint,
            )
            cross_equity = free_w + total_margin + total_upnl
            margin_ratio = (total_maint / cross_equity * 100.0) if cross_equity > 1e-9 else 100.0
            roe_pct = (upnl / margin * 100.0) if margin > 0 else 0.0
            results[pid] = {
                "mark_price": round(mark, 8),
                "liq_price": liq,
                "unrealized_pnl": round(upnl, 8),
                "unrealized_pnl_pct": round(roe_pct, 2),
                "margin_ratio": round(min(100.0, max(0.01, margin_ratio)), 2),
                "maintenance_margin": round(maint, 8),
                "margin_mode": "cross",
                "cross_equity": round(cross_equity, 8),
            }

    return results


def normalize_tp_targets(
    raw_targets: Optional[List[Dict[str, Any]]],
    entry_price: float,
    side: str,
    steps_pct: Optional[List[float]] = None,
    step_gap_pct: float = 2.0,
) -> List[Dict[str, Any]]:
    norm_side = normalize_side(side)
    gap = max(0.2, float(step_gap_pct or 2.0)) / 100.0
    entry = max(0.00000001, float(entry_price or 0.0))

    if raw_targets:
        cleaned: List[Dict[str, Any]] = []
        seen_pcts = set()
        for idx, item in enumerate(raw_targets):
            if not isinstance(item, dict):
                continue
            pct = float(item.get("pct") or 0.0)
            if pct not in ALLOWED_PROFIT_LOCK_PCTS or pct in seen_pcts:
                continue
            seen_pcts.add(pct)
            price = float(item.get("price") or 0.0)
            if price <= 0:
                mult = (
                    1.0 + (gap * (idx + 1))
                    if norm_side == "long"
                    else max(0.0001, 1.0 - (gap * (idx + 1)))
                )
                price = round(entry * mult, 8)
            cleaned.append(
                {
                    "pct": pct,
                    "price": round(price, 8),
                    "triggered": bool(item.get("triggered", False)),
                    "triggered_at": item.get("triggered_at"),
                }
            )
        cleaned.sort(key=lambda x: x["pct"])
        return cleaned

    chosen_steps = steps_pct or list(ALLOWED_PROFIT_LOCK_PCTS)
    valid_steps = sorted({float(p) for p in chosen_steps if float(p) in ALLOWED_PROFIT_LOCK_PCTS})
    targets: List[Dict[str, Any]] = []
    for i, pct in enumerate(valid_steps):
        mult = (
            1.0 + (gap * (i + 1))
            if norm_side == "long"
            else max(0.0001, 1.0 - (gap * (i + 1)))
        )
        targets.append(
            {
                "pct": pct,
                "price": round(entry * mult, 8),
                "triggered": False,
                "triggered_at": None,
            }
        )
    return targets


def is_target_triggered(target_price: float, market_price: float, side: str) -> bool:
    if target_price <= 0 or market_price <= 0:
        return False
    if normalize_side(side) == "long":
        return market_price >= target_price
    return market_price <= target_price


def compute_close_settlement(
    pos: Dict[str, Any],
    close_price: float,
    close_pct: float = 100.0,
    reason: str = "manual_close",
    basis: str = "remaining",
    cross_available_wallet: float = 0.0,
) -> Dict[str, Any]:
    """
    Accurate Cross & Isolated close settlement:
    - Isolated loss is capped strictly at closed_margin (never touches wallet_free).
    - Cross loss can draw overflow from cross_available_wallet (wallet_free).
    """
    entry = float(pos.get("entry_price") or 0.0)
    current_qty = float(pos.get("amount") or 0.0)
    lev = max(1, int(pos.get("leverage") or 1))
    current_margin = float(pos.get("margin") or ((entry * current_qty) / lev) or 0.0)
    side = normalize_side(pos.get("side"))
    mode = normalize_margin_mode(pos.get("margin_mode"))

    target_pct = max(1.0, min(100.0, float(close_pct or 100.0)))
    initial_qty = float(pos.get("initial_amount") or current_qty or 0.0)
    initial_margin = float(pos.get("initial_margin") or current_margin or 0.0)

    if basis == "initial" and initial_qty > 0 and reason != "liquidation":
        desired_qty = initial_qty * (target_pct / 100.0)
        closed_qty = round(min(current_qty, desired_qty), 8)
        closed_margin = round(min(current_margin, initial_margin * (target_pct / 100.0)), 8)
        effective_close_pct = round(min(100.0, (closed_qty / initial_qty) * 100.0), 2)
    else:
        fraction = target_pct / 100.0
        closed_qty = round(current_qty * fraction, 8)
        closed_margin = round(current_margin * fraction, 8)
        effective_close_pct = round(target_pct, 2)

    if closed_qty <= 1e-8 and reason != "liquidation":
        return {
            "skipped": True,
            "closed_qty": 0.0,
            "closed_margin": 0.0,
            "remaining_qty": current_qty,
            "remaining_margin": current_margin,
            "effective_close_pct": 0.0,
            "final_pnl": 0.0,
            "pnl_pct": 0.0,
            "returned": 0.0,
            "cross_overflow_loss": 0.0,
            "is_full_close": False,
        }

    remaining_qty = round(max(0.0, current_qty - closed_qty), 8)
    remaining_margin = round(max(0.0, current_margin - closed_margin), 8)

    raw_pnl = calc_unrealized_pnl(entry, close_price, closed_qty, side)

    cross_overflow_loss = 0.0
    if reason == "liquidation":
        if mode == "isolated":
            final_pnl = -closed_margin
            returned = 0.0
        else:
            # In Cross liquidation, loss can exceed closed_margin into shared futures wallet
            max_possible_loss = closed_margin + max(0.0, float(cross_available_wallet or 0.0))
            actual_loss = min(max_possible_loss, max(closed_margin, abs(raw_pnl) if raw_pnl < 0 else closed_margin))
            final_pnl = -actual_loss
            cross_overflow_loss = round(max(0.0, actual_loss - closed_margin), 8)
            returned = 0.0
    else:
        if mode == "isolated":
            settled_pnl = max(-closed_margin, raw_pnl)
            returned = round(max(0.0, closed_margin + settled_pnl), 8)
            final_pnl = settled_pnl
        else:
            max_loss = closed_margin + max(0.0, float(cross_available_wallet or 0.0))
            settled_pnl = max(-max_loss, raw_pnl)
            final_pnl = settled_pnl
            if settled_pnl >= 0:
                returned = round(closed_margin + settled_pnl, 8)
            elif abs(settled_pnl) <= closed_margin:
                returned = round(max(0.0, closed_margin + settled_pnl), 8)
            else:
                # Overflow beyond closed_margin is drawn from available futures wallet
                cross_overflow_loss = round(abs(settled_pnl) - closed_margin, 8)
                returned = 0.0

    is_full_close = (
        reason == "liquidation"
        or remaining_qty <= 1e-8
        or (basis == "remaining" and target_pct >= 99.99)
    )
    pnl_pct = (final_pnl / closed_margin * 100.0) if closed_margin > 0 else 0.0

    return {
        "skipped": False,
        "closed_qty": closed_qty,
        "closed_margin": closed_margin,
        "remaining_qty": 0.0 if is_full_close else remaining_qty,
        "remaining_margin": 0.0 if is_full_close else remaining_margin,
        "effective_close_pct": 100.0 if is_full_close else effective_close_pct,
        "final_pnl": round(final_pnl, 8),
        "pnl_pct": round(pnl_pct, 2),
        "returned": returned,
        "cross_overflow_loss": cross_overflow_loss,
        "is_full_close": is_full_close,
        "settled_at": datetime.now(timezone.utc).isoformat(),
    }
