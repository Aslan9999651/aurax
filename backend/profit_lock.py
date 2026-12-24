from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

ALLOWED_PROFIT_LOCK_PCTS = (25.0, 50.0, 75.0, 100.0)


def normalize_side(side: Optional[str]) -> str:
    s = (side or "").strip().lower()
    if s in ("long", "buy"):
        return "long"
    if s in ("short", "sell"):
        return "short"
    return s


def normalize_margin_mode(mode: Optional[str]) -> str:
    m = (mode or "cross").strip().lower()
    if m in ("isolated", "iso", "معزول"):
        return "isolated"
    return "cross"


def calc_liq_price(entry: float, lev: int, side: str, margin_mode: str) -> float:
    lev = max(1, int(lev or 1))
    maint_factor = 0.90 if normalize_margin_mode(margin_mode) == "isolated" else 0.95
    if normalize_side(side) == "long":
        return round(max(0.0, entry * (1.0 - (maint_factor / lev))), 8)
    return round(entry * (1.0 + (maint_factor / lev)), 8)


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
) -> Dict[str, Any]:
    entry = float(pos.get("entry_price") or 0.0)
    current_qty = float(pos.get("amount") or 0.0)
    lev = max(1, int(pos.get("leverage") or 1))
    current_margin = float(pos.get("margin") or ((entry * current_qty) / lev) or 0.0)
    side = normalize_side(pos.get("side"))

    target_pct = max(1.0, min(100.0, float(close_pct or 100.0)))
    initial_qty = float(pos.get("initial_amount") or current_qty or 0.0)
    initial_margin = float(pos.get("initial_margin") or current_margin or 0.0)

    if basis == "initial" and initial_qty > 0 and reason != "liquidation":
        # Tier percentages are cumulative targets against the original position.
        # Example: 25%, then 50% closes another 25%, not another 50%.
        already_closed_qty = max(0.0, initial_qty - current_qty)
        target_closed_qty = initial_qty * (target_pct / 100.0)
        incremental_qty = max(0.0, target_closed_qty - already_closed_qty)
        closed_qty = round(min(current_qty, incremental_qty), 8)
        margin_fraction = (closed_qty / current_qty) if current_qty > 0 else 0.0
        closed_margin = round(current_margin * margin_fraction, 8)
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
            "returned": 0.0,
            "is_full_close": False,
        }

    remaining_qty = round(max(0.0, current_qty - closed_qty), 8)
    remaining_margin = round(max(0.0, current_margin - closed_margin), 8)

    raw_pnl = (
        (close_price - entry) * closed_qty
        if side == "long"
        else (entry - close_price) * closed_qty
    )
    settled_pnl = 0.0 if reason == "liquidation" else max(-closed_margin, raw_pnl)
    returned = 0.0 if reason == "liquidation" else round(max(0.0, closed_margin + settled_pnl), 8)
    final_pnl = -closed_margin if reason == "liquidation" else settled_pnl
    is_full_close = (
        reason == "liquidation"
        or remaining_qty <= 1e-8
        or (basis == "remaining" and target_pct >= 99.99)
    )

    return {
        "skipped": False,
        "closed_qty": closed_qty,
        "closed_margin": closed_margin,
        "remaining_qty": 0.0 if is_full_close else remaining_qty,
        "remaining_margin": 0.0 if is_full_close else remaining_margin,
        "effective_close_pct": 100.0 if is_full_close else effective_close_pct,
        "final_pnl": round(final_pnl, 8),
        "returned": returned,
        "is_full_close": is_full_close,
        "settled_at": datetime.now(timezone.utc).isoformat(),
    }
