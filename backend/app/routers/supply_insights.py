import csv
from io import StringIO

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from datetime import datetime, timedelta

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.inventory_item import InventoryItem
from app.models.supply import (
    Supplier, ItemPolicy, StockBatch, PurchaseOrder, StockRequisition, StockoutEvent,
    ProcurementRecommendation, ItemSubstitute,
)
from app.schemas.supply import RecommendationOut, ReviewRequest, CreatePosRequest, SubstituteIn, StockoutOut
from app.services.stock import (
    SUPPLY_OPS, SUPPLY_VIEW, STORE_STAFF, REC_REVIEWERS, emit, today_eat, build_items_view, latest_cost_map, next_number,
)
from app.services.replenishment import generate_recommendations, daily_consumption, consumption_stats

router = APIRouter(prefix='/supply', tags=['supply-insights'])


@router.get('/analytics/dashboard')
def dashboard(db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    today = today_eat()
    items = build_items_view(db)

    ve_items = [i for i in items if ((i['policy'] or {}).get('ven_class') or 'E') in ('V', 'E')]
    ve_out = [i for i in ve_items if i['status'] == 'out_of_stock']

    buckets = {'Expired': 0, '0-30 days': 0, '31-60 days': 0, '61-90 days': 0}
    expired_batches = 0
    near_batches = 0
    batches = db.query(StockBatch).filter(StockBatch.quantity_remaining > 0, StockBatch.expiry_date.isnot(None)).all()
    for b in batches:
        days = (b.expiry_date - today).days
        qty = int(b.quantity_remaining or 0)
        if days < 0:
            buckets['Expired'] += qty
            expired_batches += 1
        elif days <= 30:
            buckets['0-30 days'] += qty
            near_batches += 1
        elif days <= 60:
            buckets['31-60 days'] += qty
            near_batches += 1
        elif days <= 90:
            buckets['61-90 days'] += qty
            near_batches += 1

    po_counts = {}
    for status, count in db.query(PurchaseOrder.status, func.count(PurchaseOrder.id)).group_by(PurchaseOrder.status).all():
        po_counts[status] = int(count)
    open_pos = sum(po_counts.get(s, 0) for s in ('pending', 'approved', 'ordered', 'partially_received'))
    pending_recs = db.query(ProcurementRecommendation).filter(ProcurementRecommendation.status == 'pending').count()
    pending_reqs = db.query(StockRequisition).filter(StockRequisition.status == 'pending').count()
    open_stockouts = db.query(StockoutEvent).filter(StockoutEvent.ended_at.is_(None)).count()
    stockouts_30d = db.query(StockoutEvent).filter(StockoutEvent.started_at >= datetime.utcnow() - timedelta(days=30)).count()
    unreconciled = len([i for i in items if i['unbatched'] > 0])

    alerts = []
    for i in ve_out[:8]:
        alerts.append({'level': 'critical', 'message': i['item_name'] + ' is out of stock.'})
    if buckets['Expired'] > 0:
        alerts.append({'level': 'critical', 'message': str(buckets['Expired']) + ' expired units in ' + str(expired_batches) + ' batch(es) are blocked from dispensing. Write them off.'})
    low = [i for i in items if i['status'] == 'low']
    if low:
        alerts.append({'level': 'warning', 'message': str(len(low)) + ' item(s) are at or below their reorder level.'})
    if near_batches:
        alerts.append({'level': 'warning', 'message': str(near_batches) + ' batch(es) expire within 90 days.'})
    if po_counts.get('pending', 0):
        alerts.append({'level': 'info', 'message': str(po_counts['pending']) + ' purchase order(s) are waiting for approval.'})
    if pending_recs:
        alerts.append({'level': 'info', 'message': str(pending_recs) + ' replenishment recommendation(s) are waiting for review.'})
    if unreconciled:
        alerts.append({'level': 'info', 'message': str(unreconciled) + ' item(s) have stock that is not yet in a batch. Use Reconcile ledger on the Stock tab.'})

    return {
        'tracked_items': len(items),
        'stock_value': round(sum(i['stock_value'] for i in items), 2),
        'out_of_stock': len([i for i in items if i['status'] == 'out_of_stock']),
        'low_stock': len(low),
        'stockout_rate_pct': round(len(ve_out) / len(ve_items) * 100, 1) if ve_items else 0.0,
        'open_stockouts': open_stockouts,
        'stockouts_30d': stockouts_30d,
        'expired_units': buckets['Expired'],
        'near_expiry_batches': near_batches,
        'open_purchase_orders': open_pos,
        'pending_approval': po_counts.get('pending', 0),
        'pending_recommendations': pending_recs,
        'pending_requisitions': pending_reqs,
        'unreconciled_items': unreconciled,
        'expiry_buckets': [{'bucket': k, 'units': v} for k, v in buckets.items()],
        'alerts': alerts,
    }


@router.get('/analytics/consumption')
def item_consumption(item_id: str, days: int = 90, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    days = max(7, min(days, 365))
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail='Inventory item not found')
    today = today_eat()
    daily = daily_consumption(db, days).get(str(item.id), {})
    series = []
    for i in range(days):
        d = today - timedelta(days=days - 1 - i)
        series.append({'date': d.isoformat(), 'quantity': daily.get(d, 0)})
    avg, std, effective = consumption_stats(daily, today)
    return {'item_id': str(item.id), 'item_name': item.item_name, 'days': days, 'avg_daily': round(avg, 2),
            'std_daily': round(std, 2), 'history_days': effective, 'series': series}


@router.get('/analytics/dataset.csv')
def consumption_dataset(days: int = 365, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    days = max(7, min(days, 730))
    names = {str(i.id): (i.item_name, getattr(i, 'category', None)) for i in db.query(InventoryItem).all()}
    daily = daily_consumption(db, days)
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow(['item_id', 'item_name', 'category', 'date', 'quantity_consumed'])
    for item_id, series in daily.items():
        name, category = names.get(item_id, ('', ''))
        for day in sorted(series.keys()):
            writer.writerow([item_id, name, category or '', day.isoformat(), series[day]])
    return StreamingResponse(iter([buf.getvalue()]), media_type='text/csv',
                             headers={'Content-Disposition': 'attachment; filename=leo-consumption-dataset.csv'})


@router.post('/analytics/classify')
def classify_abc(db: Session = Depends(get_db), user: dict = Depends(require_roles(*STORE_STAFF))):
    items = db.query(InventoryItem).all()
    policies = {str(p.item_id): p for p in db.query(ItemPolicy).all()}
    cost_map = latest_cost_map(db)
    daily = daily_consumption(db, 365)

    rows = []
    for item in items:
        key = str(item.id)
        policy = policies.get(key)
        cost = float(policy.unit_cost) if (policy is not None and policy.unit_cost is not None) else cost_map.get(key, 0.0)
        units = sum(daily.get(key, {}).values())
        rows.append((item, units * cost))
    rows.sort(key=lambda r: r[1], reverse=True)
    total = sum(r[1] for r in rows)

    counts = {'A': 0, 'B': 0, 'C': 0}
    cumulative = 0.0
    for item, value in rows:
        cumulative += value
        if total <= 0 or value <= 0:
            klass = 'C'
        elif (cumulative - value) / total < 0.80:
            klass = 'A'
        elif (cumulative - value) / total < 0.95:
            klass = 'B'
        else:
            klass = 'C'
        counts[klass] += 1
        policy = policies.get(str(item.id))
        if policy is None:
            policy = ItemPolicy(item_id=item.id, ven_class='E', is_protected=False, pack_size=1)
            db.add(policy)
            policies[str(item.id)] = policy
        policy.abc_class = klass
    db.commit()
    emit('analytics.abc_classified', 'item_policy', 'abc', user, counts)
    return {'classified': len(rows), 'counts': counts, 'note': 'No consumption value yet. All items are class C.' if total <= 0 else None}


# ---------- Recommendations (rule-based engine now, AI engine in Week 15) ----------

@router.post('/recommendations/generate')
def generate(db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    result = generate_recommendations(db, user['user_id'])
    emit('recommendations.generated', 'procurement_recommendation', 'batch', user, result)
    return result


@router.get('/recommendations', response_model=List[RecommendationOut])
def list_recommendations(status: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(ProcurementRecommendation)
    if status:
        query = query.filter(ProcurementRecommendation.status == status)
    return query.order_by(ProcurementRecommendation.created_at.desc()).limit(300).all()


@router.patch('/recommendations/{rec_id}/review', response_model=RecommendationOut)
def review_recommendation(rec_id: str, payload: ReviewRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*REC_REVIEWERS))):
    rec = db.query(ProcurementRecommendation).filter(ProcurementRecommendation.id == rec_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail='Recommendation not found')
    if rec.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending recommendations can be reviewed')
    if payload.decision == 'rejected' and not (payload.note and payload.note.strip()):
        raise HTTPException(status_code=400, detail='A reason is required to reject a recommendation')
    rec.status = payload.decision
    rec.reviewed_by = user['user_id']
    rec.reviewed_at = datetime.utcnow()
    rec.review_note = payload.note
    db.commit()
    db.refresh(rec)
    emit('recommendation.' + payload.decision, 'procurement_recommendation', rec.id, user,
         {'item': rec.item_name, 'quantity': rec.recommended_qty, 'engine': rec.engine, 'note': payload.note})
    return rec


@router.post('/recommendations/create-pos')
def create_pos_from_recommendations(payload: CreatePosRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    query = db.query(ProcurementRecommendation).filter(ProcurementRecommendation.status == 'approved')
    if payload.recommendation_ids:
        query = query.filter(ProcurementRecommendation.id.in_(payload.recommendation_ids))
    recs = query.all()
    if not recs:
        raise HTTPException(status_code=400, detail='There are no approved recommendations to convert')

    groups = {}
    skipped = []
    for r in recs:
        if r.supplier_id is None:
            skipped.append({'item_name': r.item_name, 'reason': 'No preferred supplier is set in the item policy'})
            continue
        groups.setdefault(str(r.supplier_id), []).append(r)

    today = today_eat()
    created = []
    for supplier_id, group in groups.items():
        supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
        if supplier is None or supplier.status != 'active':
            for r in group:
                skipped.append({'item_name': r.item_name, 'reason': 'The preferred supplier is inactive'})
            continue
        lines = []
        total = 0.0
        for r in group:
            item = db.query(InventoryItem).filter(InventoryItem.id == r.item_id).first()
            cost = float(r.unit_cost or 0)
            line_total = round(cost * int(r.recommended_qty), 2)
            total += line_total
            lines.append({
                'item_id': str(r.item_id), 'item_name': r.item_name, 'unit': getattr(item, 'unit', None) if item else None,
                'quantity_ordered': int(r.recommended_qty), 'quantity_received': 0, 'unit_cost': cost, 'line_total': line_total,
            })
        po = PurchaseOrder(
            po_number=next_number(db, PurchaseOrder.po_number, 'PO'),
            supplier_id=supplier.id,
            order_date=today,
            expected_delivery_date=today + timedelta(days=int(supplier.default_lead_time_days or 7)),
            items=lines,
            total=round(total, 2),
            status='draft',
            source='recommendation',
            notes='Bundled from approved replenishment recommendations (' + str(len(group)) + ' item(s))',
            created_by=user['user_id'],
        )
        db.add(po)
        db.flush()
        for r in group:
            r.status = 'converted'
            r.po_id = po.id
        created.append({'po_number': po.po_number, 'supplier': supplier.name, 'items': len(group), 'total': round(total, 2)})
    db.commit()
    emit('recommendations.converted', 'purchase_order', 'batch', user, {'purchase_orders': len(created), 'skipped': len(skipped)})
    return {'created': created, 'skipped': skipped}


# ---------- Stock-outs and substitutes ----------

@router.get('/stockouts', response_model=List[StockoutOut])
def list_stockouts(open_only: bool = False, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(StockoutEvent)
    if open_only:
        query = query.filter(StockoutEvent.ended_at.is_(None))
    return query.order_by(StockoutEvent.started_at.desc()).limit(200).all()


@router.get('/items/{item_id}/substitutes')
def list_substitutes(item_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    names = {str(i.id): i.item_name for i in db.query(InventoryItem).all()}
    rows = db.query(ItemSubstitute).filter(ItemSubstitute.item_id == item_id).all()
    return [{'id': str(r.id), 'substitute_item_id': str(r.substitute_item_id), 'substitute_name': names.get(str(r.substitute_item_id)),
             'clinical_note': r.clinical_note, 'status': r.status} for r in rows]


@router.post('/items/{item_id}/substitutes')
def add_substitute(item_id: str, payload: SubstituteIn, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist'))):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    sub = db.query(InventoryItem).filter(InventoryItem.id == payload.substitute_item_id).first()
    if not item or not sub:
        raise HTTPException(status_code=404, detail='Inventory item not found')
    if str(item.id) == str(sub.id):
        raise HTTPException(status_code=400, detail='An item cannot be its own substitute')
    row = ItemSubstitute(item_id=item.id, substitute_item_id=sub.id, clinical_note=payload.clinical_note, status='approved', added_by=user['user_id'])
    db.add(row)
    db.commit()
    emit('substitute.approved', 'item_substitute', row.id, user, {'item': item.item_name, 'substitute': sub.item_name})
    return {'id': str(row.id), 'item': item.item_name, 'substitute': sub.item_name}
