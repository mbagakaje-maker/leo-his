from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func

from app.core.events import event_bus
from app.models.inventory_item import InventoryItem
from app.models.supply import StockBatch, StockMovement, StockoutEvent, ItemPolicy

TZ = ZoneInfo('Africa/Dar_es_Salaam')

STORE_STAFF = ('supplychain', 'pharmacist')
SUPPLY_OPS = ('supplychain',)
SUPPLY_VIEW = ('supplychain', 'pharmacist', 'management', 'sys_admin', 'accounts')
PO_APPROVERS = ('management', 'sys_admin')
PO_CANCELLERS = ('supplychain', 'management', 'sys_admin')
REC_REVIEWERS = ('pharmacist', 'management', 'sys_admin')
REQUESTERS = ('doctor', 'clinical_officer', 'nurse', 'pharmacist', 'labtech', 'radiologist', 'physiotherapist', 'supplychain')
REQ_VIEW_ALL = ('supplychain', 'pharmacist', 'management', 'sys_admin')

CONSUMPTION_REASONS = ('dispensed', 'issue')
NEAR_EXPIRY_DAYS = 90


class InsufficientStock(Exception):
    pass


def emit(event_type, resource_type, resource_id, user, payload):
    event_bus.publish(
        event_type=event_type,
        resource_type=resource_type,
        resource_id=str(resource_id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload=payload,
    )


def today_eat():
    return datetime.now(TZ).date()


def as_date(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def next_number(db, column, prefix):
    stamp = prefix + '-' + datetime.now(TZ).strftime('%Y%m') + '-'
    last = db.query(column).filter(column.like(stamp + '%')).order_by(column.desc()).first()
    sequence = 1
    if last and last[0]:
        try:
            sequence = int(str(last[0]).split('-')[-1]) + 1
        except ValueError:
            sequence = 1
    return stamp + str(sequence).zfill(4)


def load_batches(db, item_id):
    return db.query(StockBatch).filter(StockBatch.item_id == item_id, StockBatch.quantity_remaining > 0).all()


def latest_cost_map(db):
    result = {}
    rows = db.query(StockBatch).filter(StockBatch.unit_cost.isnot(None)).order_by(StockBatch.received_at.asc()).all()
    for b in rows:
        result[str(b.item_id)] = float(b.unit_cost)
    return result


def stock_position(item, batches, today=None):
    today = today or today_eat()
    on_hand = int(item.quantity or 0)
    batch_total = sum(int(b.quantity_remaining or 0) for b in batches)
    unbatched = max(0, on_hand - batch_total)
    legacy_expiry = as_date(getattr(item, 'expiry_date', None))
    unbatched_good = unbatched if (legacy_expiry is None or legacy_expiry >= today) else 0
    good = [b for b in batches if b.status == 'active' and (b.expiry_date is None or b.expiry_date >= today)]
    good_total = sum(int(b.quantity_remaining or 0) for b in good)
    return {
        'on_hand': on_hand,
        'batches': batches,
        'good_batches': good,
        'unbatched': unbatched,
        'unbatched_good': unbatched_good,
        'usable': min(on_hand, good_total + unbatched_good),
    }


def build_movement(item, mtype, qty, reason, balance_after, user_id, batch=None, department=None,
                   requestor=None, purpose=None, reference_type=None, reference_id=None, unit_cost=None):
    return StockMovement(
        item_id=item.id,
        batch_id=batch.id if batch is not None else None,
        type=mtype,
        quantity=qty,
        reason=reason,
        department=department,
        requestor=requestor,
        purpose=purpose,
        reference_type=reference_type,
        reference_id=reference_id,
        unit_cost=unit_cost if unit_cost is not None else (batch.unit_cost if batch is not None else None),
        balance_after=balance_after,
        recorded_by=user_id,
    )


def open_stockout_if_needed(db, item, source='zero_balance'):
    if int(item.quantity or 0) > 0:
        return
    existing = db.query(StockoutEvent).filter(StockoutEvent.item_id == item.id, StockoutEvent.ended_at.is_(None)).first()
    if existing is None:
        db.add(StockoutEvent(item_id=item.id, item_name=item.item_name, source=source))


def log_unmet_demand(db, item, qty):
    event = db.query(StockoutEvent).filter(StockoutEvent.item_id == item.id, StockoutEvent.ended_at.is_(None)).first()
    if event is None:
        event = StockoutEvent(item_id=item.id, item_name=item.item_name, source='failed_dispense', unmet_demand=0)
        db.add(event)
    event.unmet_demand = int(event.unmet_demand or 0) + int(qty)


def close_stockouts(db, item):
    if int(item.quantity or 0) <= 0:
        return
    for event in db.query(StockoutEvent).filter(StockoutEvent.item_id == item.id, StockoutEvent.ended_at.is_(None)).all():
        event.ended_at = datetime.utcnow()


def consume_fefo(db, item, qty, reason, user_id, department=None, requestor=None, purpose=None,
                 reference_type=None, reference_id=None, include_expired=False):
    qty = int(qty)
    if qty <= 0:
        raise ValueError('Quantity must be positive')

    pos = stock_position(item, load_batches(db, item.id))
    on_hand = pos['on_hand']
    available = on_hand if include_expired else pos['usable']
    if qty > available:
        message = 'Insufficient usable stock: only ' + str(available) + ' available, ' + str(qty) + ' requested.'
        if not include_expired and on_hand > available:
            message += ' ' + str(on_hand - available) + ' units on hand are expired or quarantined.'
        raise InsufficientStock(message)

    candidates = pos['batches'] if include_expired else pos['good_batches']
    candidates = sorted(candidates, key=lambda b: (b.expiry_date is None, b.expiry_date or date.max, b.received_at or datetime.min))

    need = qty
    running = on_hand
    for batch in candidates:
        if need <= 0:
            break
        take = min(int(batch.quantity_remaining), need)
        batch.quantity_remaining = int(batch.quantity_remaining) - take
        if batch.quantity_remaining == 0:
            batch.status = 'depleted'
        running -= take
        need -= take
        db.add(build_movement(item, 'OUT', take, reason, running, user_id, batch=batch, department=department,
                              requestor=requestor, purpose=purpose, reference_type=reference_type, reference_id=reference_id))

    if need > 0:
        running -= need
        db.add(build_movement(item, 'OUT', need, reason, running, user_id, department=department,
                              requestor=requestor, purpose=purpose, reference_type=reference_type, reference_id=reference_id))

    item.quantity = running
    open_stockout_if_needed(db, item)


def receive_stock(db, item, qty, batch_number, expiry_date, unit_cost, supplier_id, grn_id, user_id):
    batch = StockBatch(
        item_id=item.id,
        batch_number=batch_number,
        expiry_date=expiry_date,
        quantity_received=qty,
        quantity_remaining=qty,
        unit_cost=unit_cost,
        supplier_id=supplier_id,
        grn_id=grn_id,
        status='active',
        received_at=datetime.utcnow(),
    )
    db.add(batch)
    db.flush()
    item.quantity = int(item.quantity or 0) + int(qty)
    db.add(build_movement(item, 'IN', qty, 'receipt', item.quantity, user_id, batch=batch, department='Store',
                          reference_type='goods_receipt', reference_id=grn_id, unit_cost=unit_cost))
    close_stockouts(db, item)
    return batch


def reconcile_item(db, item, user_id):
    pos = stock_position(item, load_batches(db, item.id))
    if pos['unbatched'] <= 0:
        return None
    batch = StockBatch(
        item_id=item.id,
        batch_number='OPENING-' + today_eat().strftime('%Y%m%d'),
        expiry_date=as_date(getattr(item, 'expiry_date', None)),
        quantity_received=pos['unbatched'],
        quantity_remaining=pos['unbatched'],
        status='active',
        received_at=datetime.utcnow(),
    )
    db.add(batch)
    db.flush()
    db.add(build_movement(item, 'IN', pos['unbatched'], 'opening_balance', int(item.quantity or 0), user_id,
                          batch=batch, department='Store', purpose='Opening balance reconciliation', reference_type='reconciliation'))
    return batch


def policy_dict(p):
    if p is None:
        return None
    return {
        'ven_class': p.ven_class,
        'abc_class': p.abc_class,
        'is_protected': bool(p.is_protected),
        'lead_time_days': p.lead_time_days,
        'safety_stock': float(p.safety_stock) if p.safety_stock is not None else None,
        'max_level': p.max_level,
        'pack_size': p.pack_size,
        'unit_cost': float(p.unit_cost) if p.unit_cost is not None else None,
        'preferred_supplier_id': str(p.preferred_supplier_id) if p.preferred_supplier_id else None,
        'storage_condition': p.storage_condition,
    }


def build_items_view(db):
    today = today_eat()
    items = db.query(InventoryItem).order_by(InventoryItem.item_name).all()
    policies = {str(p.item_id): p for p in db.query(ItemPolicy).all()}
    cost_map = latest_cost_map(db)

    batch_map = {}
    for b in db.query(StockBatch).filter(StockBatch.quantity_remaining > 0).all():
        batch_map.setdefault(str(b.item_id), []).append(b)

    since = datetime.utcnow() - timedelta(days=30)
    usage = {}
    rows = db.query(StockMovement.item_id, func.sum(StockMovement.quantity)).filter(
        StockMovement.type == 'OUT',
        StockMovement.reason.in_(CONSUMPTION_REASONS),
        StockMovement.recorded_at >= since,
    ).group_by(StockMovement.item_id).all()
    for item_id, qty in rows:
        usage[str(item_id)] = float(qty or 0)

    result = []
    for item in items:
        key = str(item.id)
        policy = policies.get(key)
        batches = batch_map.get(key, [])
        pos = stock_position(item, batches, today)
        legacy_expiry = as_date(getattr(item, 'expiry_date', None))

        expired_qty = sum(int(b.quantity_remaining) for b in batches if b.expiry_date is not None and b.expiry_date < today)
        expired_qty += pos['unbatched'] - pos['unbatched_good']
        near_qty = sum(int(b.quantity_remaining) for b in batches
                       if b.expiry_date is not None and today <= b.expiry_date <= today + timedelta(days=NEAR_EXPIRY_DAYS))
        expiries = [b.expiry_date for b in pos['good_batches'] if b.expiry_date is not None]
        next_expiry = min(expiries) if expiries else (legacy_expiry if pos['unbatched_good'] > 0 else None)

        unit_cost = float(policy.unit_cost) if policy is not None and policy.unit_cost is not None else cost_map.get(key)
        avg_daily = usage.get(key, 0.0) / 30.0
        reorder_level = int(getattr(item, 'reorder_level', 0) or 0)
        if pos['usable'] <= 0:
            status = 'out_of_stock'
        elif pos['usable'] <= reorder_level:
            status = 'low'
        else:
            status = 'ok'

        result.append({
            'id': key,
            'item_name': item.item_name,
            'category': getattr(item, 'category', None),
            'unit': getattr(item, 'unit', None),
            'on_hand': pos['on_hand'],
            'usable': pos['usable'],
            'expired_qty': int(expired_qty),
            'near_expiry_qty': int(near_qty),
            'unbatched': pos['unbatched'],
            'next_expiry': next_expiry.isoformat() if next_expiry else None,
            'reorder_level': reorder_level,
            'status': status,
            'avg_daily_30d': round(avg_daily, 2),
            'cover_days': round(pos['usable'] / avg_daily, 1) if avg_daily > 0 else None,
            'unit_cost': unit_cost,
            'stock_value': round(pos['on_hand'] * unit_cost, 2) if unit_cost is not None else 0,
            'policy': policy_dict(policy),
        })
    return result
