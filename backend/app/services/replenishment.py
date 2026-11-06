from math import ceil, sqrt
from datetime import datetime, timedelta

from app.models.inventory_item import InventoryItem
from app.models.supply import (
    ItemPolicy, StockBatch, StockMovement, PurchaseOrder, Supplier, ProcurementRecommendation,
)
from app.services.stock import today_eat, stock_position, latest_cost_map, CONSUMPTION_REASONS

ENGINE_NAME = 'rule_based_v1'
Z_BY_VEN = {'V': 2.33, 'E': 1.65, 'N': 1.28}
DEFAULT_LEAD_TIME_DAYS = 7
REVIEW_DAYS = 14
HISTORY_DAYS = 90
IN_PIPELINE = ('approved', 'ordered', 'partially_received')


def daily_consumption(db, days):
    since = datetime.utcnow() - timedelta(days=days)
    rows = db.query(StockMovement.item_id, StockMovement.recorded_at, StockMovement.quantity).filter(
        StockMovement.type == 'OUT',
        StockMovement.reason.in_(CONSUMPTION_REASONS),
        StockMovement.recorded_at >= since,
    ).all()
    result = {}
    for item_id, ts, qty in rows:
        day = (ts + timedelta(hours=3)).date()
        bucket = result.setdefault(str(item_id), {})
        bucket[day] = bucket.get(day, 0) + int(qty or 0)
    return result


def supplier_lead_info(db):
    info = {}
    for s in db.query(Supplier).all():
        info[str(s.id)] = {'default': int(s.default_lead_time_days or DEFAULT_LEAD_TIME_DAYS), 'observed': None}
    done = db.query(PurchaseOrder).filter(
        PurchaseOrder.status == 'received',
        PurchaseOrder.ordered_at.isnot(None),
        PurchaseOrder.received_at.isnot(None),
    ).all()
    grouped = {}
    for po in done:
        days = (po.received_at - po.ordered_at).total_seconds() / 86400.0
        grouped.setdefault(str(po.supplier_id), []).append(days)
    for sid, values in grouped.items():
        if sid in info:
            info[sid]['observed'] = sum(values) / len(values)
    return info


def resolve_lead_time(policy, supplier_info):
    if policy is not None and policy.lead_time_days:
        return int(policy.lead_time_days), 'item policy'
    if policy is not None and policy.preferred_supplier_id:
        s = supplier_info.get(str(policy.preferred_supplier_id))
        if s:
            if s['observed'] is not None:
                return max(1, int(ceil(s['observed']))), 'observed supplier lead time'
            return s['default'], 'supplier default lead time'
    return DEFAULT_LEAD_TIME_DAYS, 'system default'


def on_order_map(db):
    result = {}
    for po in db.query(PurchaseOrder).filter(PurchaseOrder.status.in_(IN_PIPELINE)).all():
        for line in (po.items or []):
            outstanding = int(line.get('quantity_ordered', 0)) - int(line.get('quantity_received', 0))
            if outstanding > 0:
                key = str(line.get('item_id'))
                result[key] = result.get(key, 0) + outstanding
    return result


def consumption_stats(series, today):
    if not series or sum(series.values()) <= 0:
        return 0.0, 0.0, 0
    first_day = min(series.keys())
    effective = max(7, min(HISTORY_DAYS, (today - first_day).days + 1))
    start = today - timedelta(days=effective - 1)
    values = [series.get(start + timedelta(days=i), 0) for i in range(effective)]
    avg = sum(values) / effective
    variance = sum((v - avg) ** 2 for v in values) / effective
    return avg, sqrt(variance), effective


def expiry_at_risk(good_batches, avg_daily, today):
    dated = sorted([b for b in good_batches if b.expiry_date is not None], key=lambda b: b.expiry_date)
    at_risk = 0
    cumulative = 0
    for b in dated:
        days_left = (b.expiry_date - today).days
        remaining = int(b.quantity_remaining or 0)
        if avg_daily > 0:
            usable_before = max(0.0, avg_daily * days_left - cumulative)
            risk = max(0.0, remaining - usable_before)
        else:
            risk = float(remaining) if days_left <= 90 else 0.0
        at_risk += int(ceil(risk))
        cumulative += remaining
    return at_risk


def evaluate_item(item, policy, batches, series, supplier_info, on_order_qty, unit_cost, today):
    pos = stock_position(item, batches, today)
    usable = pos['usable']
    avg, std, effective_days = consumption_stats(series, today)
    ven = policy.ven_class if (policy is not None and policy.ven_class) else 'E'
    lead, lead_source = resolve_lead_time(policy, supplier_info)
    z = Z_BY_VEN.get(ven, 1.65)
    static_min = int(getattr(item, 'reorder_level', 0) or 0)
    has_history = avg > 0
    pack = int(policy.pack_size) if (policy is not None and policy.pack_size) else 1

    if policy is not None and policy.safety_stock is not None:
        safety = float(policy.safety_stock)
    else:
        safety = z * std * sqrt(lead)

    if has_history:
        rop = max(avg * lead + safety, float(static_min))
        order_up_to = avg * (lead + REVIEW_DAYS) + safety
        basis = 'consumption_history'
    else:
        rop = float(static_min)
        order_up_to = float(max(static_min * 2, static_min + 1))
        basis = 'reorder_level_fallback'

    if policy is not None and policy.max_level and float(policy.max_level) > rop:
        order_up_to = float(policy.max_level)
    order_up_to = max(order_up_to, rop + 1)

    at_risk = expiry_at_risk(pos['good_batches'], avg, today)
    position = max(0, usable - at_risk) + int(on_order_qty)
    cover_days = (usable / avg) if avg > 0 else None

    explanation = {
        'engine': ENGINE_NAME,
        'basis': basis,
        'method': 'Reorder point = average daily use x lead time + safety stock. Order-up-to level = average daily use x (lead time + review period) + safety stock, or the max level when one is set.',
        'inputs': {
            'ven_class': ven,
            'service_level_z': z,
            'avg_daily_use': round(avg, 2),
            'std_daily_use': round(std, 2),
            'history_days': effective_days,
            'lead_time_days': lead,
            'lead_time_source': lead_source,
            'safety_stock': round(safety, 1),
            'reorder_point': round(rop, 1),
            'order_up_to': round(order_up_to, 1),
            'on_hand': pos['on_hand'],
            'usable': usable,
            'expiry_risk_units': at_risk,
            'on_order': int(on_order_qty),
            'inventory_position': int(position),
            'cover_days': round(cover_days, 1) if cover_days is not None else None,
            'protected': bool(policy.is_protected) if policy is not None else False,
            'pack_size': pack,
        },
    }

    if not has_history and static_min <= 0:
        explanation['note'] = 'Not enough data: no consumption history and no reorder level set.'
        return {'recommendation': None, 'explanation': explanation}

    if position > rop:
        return {'recommendation': None, 'explanation': explanation}

    qty = int(ceil(order_up_to - position))
    if pack > 1:
        qty = int(ceil(qty / float(pack)) * pack)
    qty = max(qty, 1)

    if usable <= 0:
        urgency = 'critical'
    elif cover_days is not None and cover_days < lead:
        urgency = 'critical'
    elif ven == 'V':
        urgency = 'high'
    else:
        urgency = 'normal'

    reason = ('Inventory position ' + str(int(position)) + ' (usable ' + str(usable) + ', on order ' + str(int(on_order_qty))
              + ', expiry risk ' + str(at_risk) + ') is at or below the reorder point of ' + str(int(ceil(rop))) + '. ')
    if has_history:
        reason += ('Average use ' + str(round(avg, 1)) + ' per day over ' + str(effective_days) + ' days, lead time '
                   + str(lead) + ' days (' + lead_source + '), safety stock ' + str(int(ceil(safety))) + '. ')
    else:
        reason += 'No consumption history yet, so the reorder level is used. '
    reason += 'Order ' + str(qty) + ' to reach ' + str(int(ceil(order_up_to))) + '.'

    return {
        'recommendation': {'quantity': qty, 'urgency': urgency, 'reason': reason, 'unit_cost': unit_cost},
        'explanation': explanation,
    }


def generate_recommendations(db, user_id):
    today = today_eat()
    items = db.query(InventoryItem).all()
    policies = {str(p.item_id): p for p in db.query(ItemPolicy).all()}
    cost_map = latest_cost_map(db)
    batch_map = {}
    for b in db.query(StockBatch).filter(StockBatch.quantity_remaining > 0).all():
        batch_map.setdefault(str(b.item_id), []).append(b)
    daily = daily_consumption(db, HISTORY_DAYS)
    supplier_info = supplier_lead_info(db)
    ordered = on_order_map(db)

    held = {str(r.item_id) for r in db.query(ProcurementRecommendation).filter(ProcurementRecommendation.status == 'approved').all()}
    db.query(ProcurementRecommendation).filter(ProcurementRecommendation.status == 'pending').update(
        {'status': 'superseded'}, synchronize_session=False)

    generated = 0
    skipped_held = 0
    for item in items:
        key = str(item.id)
        if key in held:
            skipped_held += 1
            continue
        policy = policies.get(key)
        unit_cost = float(policy.unit_cost) if (policy is not None and policy.unit_cost is not None) else cost_map.get(key)
        result = evaluate_item(item, policy, batch_map.get(key, []), daily.get(key, {}), supplier_info,
                               ordered.get(key, 0), unit_cost, today)
        rec = result['recommendation']
        if rec is None:
            continue
        db.add(ProcurementRecommendation(
            item_id=item.id,
            item_name=item.item_name,
            engine=ENGINE_NAME,
            status='pending',
            urgency=rec['urgency'],
            recommended_qty=rec['quantity'],
            unit_cost=rec['unit_cost'],
            supplier_id=policy.preferred_supplier_id if policy is not None else None,
            reason=rec['reason'],
            explanation=result['explanation'],
            generated_by=user_id,
        ))
        generated += 1
    db.commit()
    return {'evaluated': len(items), 'generated': generated, 'skipped_awaiting_po': skipped_held, 'engine': ENGINE_NAME}
