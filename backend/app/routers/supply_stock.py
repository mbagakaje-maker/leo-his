from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from datetime import datetime, timedelta

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.inventory_item import InventoryItem
from app.models.supply import Supplier, ItemPolicy, StockBatch, StockMovement, StockRequisition, PurchaseOrder
from app.schemas.supply import (
    SupplierCreate, SupplierUpdate, SupplierOut, ItemPolicyIn, AdjustRequest, WriteOffRequest,
    BatchOut, MovementOut, RequisitionCreate, RequisitionOut, IssueRequest, ReasonRequest,
)
from app.services.stock import (
    STORE_STAFF, SUPPLY_VIEW, REQUESTERS, REQ_VIEW_ALL, InsufficientStock, emit,
    today_eat, build_items_view, build_movement, consume_fefo, close_stockouts, open_stockout_if_needed,
    log_unmet_demand, reconcile_item, next_number, policy_dict,
)

router = APIRouter(prefix='/supply', tags=['supply-chain'])


def get_item_or_404(db, item_id):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail='Inventory item not found')
    return item


# ---------- Suppliers ----------

@router.get('/suppliers', response_model=List[SupplierOut])
def list_suppliers(include_inactive: bool = False, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(Supplier)
    if not include_inactive:
        query = query.filter(Supplier.status == 'active')
    return query.order_by(Supplier.name).all()


@router.post('/suppliers', response_model=SupplierOut)
def create_supplier(payload: SupplierCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('supplychain', 'management'))):
    name = payload.name.strip()
    if db.query(Supplier).filter(func.lower(Supplier.name) == name.lower()).first():
        raise HTTPException(status_code=400, detail='A supplier with this name already exists')
    data = payload.model_dump()
    data['name'] = name
    supplier = Supplier(**data, status='active')
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    emit('supplier.created', 'supplier', supplier.id, user, {'name': supplier.name})
    return supplier


@router.patch('/suppliers/{supplier_id}', response_model=SupplierOut)
def update_supplier(supplier_id: str, payload: SupplierUpdate, db: Session = Depends(get_db), user: dict = Depends(require_roles('supplychain', 'management'))):
    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail='Supplier not found')
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(supplier, key, value)
    db.commit()
    db.refresh(supplier)
    emit('supplier.updated', 'supplier', supplier.id, user, {'name': supplier.name, 'status': supplier.status})
    return supplier


@router.get('/suppliers/performance')
def supplier_performance(db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    suppliers = db.query(Supplier).order_by(Supplier.name).all()
    orders = db.query(PurchaseOrder).filter(PurchaseOrder.status.in_(['ordered', 'partially_received', 'received'])).all()
    rows = []
    for s in suppliers:
        mine = [p for p in orders if str(p.supplier_id) == str(s.id)]
        ordered_units = 0
        received_units = 0
        for p in mine:
            for line in (p.items or []):
                ordered_units += int(line.get('quantity_ordered', 0))
                received_units += int(line.get('quantity_received', 0))
        completed = [p for p in mine if p.status == 'received' and p.received_at and p.ordered_at]
        lead_days = [(p.received_at - p.ordered_at).total_seconds() / 86400.0 for p in completed]
        dated = [p for p in completed if p.expected_delivery_date]
        on_time = [p for p in dated if (p.received_at + timedelta(hours=3)).date() <= p.expected_delivery_date]
        rows.append({
            'id': str(s.id),
            'name': s.name,
            'contact_person': s.contact_person,
            'phone': s.phone,
            'email': s.email,
            'payment_terms': s.payment_terms,
            'default_lead_time_days': s.default_lead_time_days,
            'status': s.status,
            'orders': len(mine),
            'completed_orders': len(completed),
            'fill_rate_pct': round(received_units / ordered_units * 100, 1) if ordered_units else None,
            'on_time_pct': round(len(on_time) / len(dated) * 100, 1) if dated else None,
            'avg_lead_time_days': round(sum(lead_days) / len(lead_days), 1) if lead_days else None,
        })
    return rows


# ---------- Items, policy, adjustments ----------

@router.get('/items')
def list_items(db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    return build_items_view(db)


@router.put('/items/{item_id}/policy')
def update_policy(item_id: str, payload: ItemPolicyIn, db: Session = Depends(get_db), user: dict = Depends(require_roles(*STORE_STAFF))):
    item = get_item_or_404(db, item_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get('preferred_supplier_id'):
        if not db.query(Supplier).filter(Supplier.id == data['preferred_supplier_id']).first():
            raise HTTPException(status_code=400, detail='Preferred supplier not found')
    policy = db.query(ItemPolicy).filter(ItemPolicy.item_id == item.id).first()
    if policy is None:
        policy = ItemPolicy(item_id=item.id, ven_class='E', is_protected=False, pack_size=1)
        db.add(policy)
    for key, value in data.items():
        setattr(policy, key, value)
    policy.updated_by = user['user_id']
    policy.updated_at = datetime.utcnow()
    db.commit()
    emit('item.policy_updated', 'item_policy', item.id, user, {'item': item.item_name, 'changes': list(data.keys())})
    return policy_dict(policy)


@router.post('/items/{item_id}/adjust')
def adjust_stock(item_id: str, payload: AdjustRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*STORE_STAFF))):
    item = get_item_or_404(db, item_id)
    on_hand = int(item.quantity or 0)
    delta = payload.counted_quantity - on_hand
    if delta == 0:
        raise HTTPException(status_code=400, detail='Counted quantity matches the system quantity. No adjustment needed.')
    if delta < 0:
        consume_fefo(db, item, -delta, 'adjustment_loss', user['user_id'], department='Store', purpose=payload.reason,
                     reference_type='stock_count', include_expired=True)
    else:
        item.quantity = on_hand + delta
        db.add(build_movement(item, 'IN', delta, 'adjustment_gain', item.quantity, user['user_id'], department='Store',
                              purpose=payload.reason, reference_type='stock_count'))
        close_stockouts(db, item)
    db.commit()
    variance_pct = round(abs(delta) / on_hand * 100, 1) if on_hand else 100.0
    emit('stock.adjusted', 'inventory_item', item.id, user, {
        'item': item.item_name, 'previous': on_hand, 'counted': payload.counted_quantity,
        'delta': delta, 'variance_pct': variance_pct, 'reason': payload.reason,
    })
    return {'item_id': str(item.id), 'previous_quantity': on_hand, 'new_quantity': int(item.quantity or 0), 'delta': delta, 'variance_pct': variance_pct}


# ---------- Batches and ledger ----------

@router.get('/batches', response_model=List[BatchOut])
def list_batches(item_id: Optional[str] = None, status: Optional[str] = None, include_empty: bool = False,
                 db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(StockBatch)
    if item_id:
        query = query.filter(StockBatch.item_id == item_id)
    if status:
        query = query.filter(StockBatch.status == status)
    if not include_empty:
        query = query.filter(StockBatch.quantity_remaining > 0)
    return query.order_by(StockBatch.expiry_date.asc(), StockBatch.received_at.asc()).limit(500).all()


@router.post('/batches/{batch_id}/write-off')
def write_off_batch(batch_id: str, payload: WriteOffRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*STORE_STAFF))):
    batch = db.query(StockBatch).filter(StockBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail='Batch not found')
    remaining = int(batch.quantity_remaining or 0)
    if remaining <= 0:
        raise HTTPException(status_code=400, detail='This batch has no stock left')
    qty = payload.quantity or remaining
    if qty > remaining:
        raise HTTPException(status_code=400, detail='Write-off quantity exceeds the batch remaining quantity (' + str(remaining) + ')')
    item = get_item_or_404(db, batch.item_id)
    batch.quantity_remaining = remaining - qty
    if batch.quantity_remaining == 0:
        batch.status = 'depleted'
    item.quantity = max(0, int(item.quantity or 0) - qty)
    db.add(build_movement(item, 'OUT', qty, payload.reason, item.quantity, user['user_id'], batch=batch, department='Store',
                          purpose='Batch ' + batch.batch_number + ' written off', reference_type='write_off'))
    open_stockout_if_needed(db, item)
    db.commit()
    emit('stock.written_off', 'stock_batch', batch.id, user, {'item': item.item_name, 'batch': batch.batch_number, 'quantity': qty, 'reason': payload.reason})
    return {'batch_id': str(batch.id), 'written_off': qty, 'remaining': int(batch.quantity_remaining)}


@router.post('/ledger/reconcile')
def reconcile_ledger(db: Session = Depends(get_db), user: dict = Depends(require_roles(*STORE_STAFF))):
    created = 0
    units = 0
    for item in db.query(InventoryItem).all():
        batch = reconcile_item(db, item, user['user_id'])
        if batch is not None:
            created += 1
            units += int(batch.quantity_received)
    db.commit()
    emit('ledger.reconciled', 'stock_ledger', 'ledger', user, {'batches_created': created, 'units': units})
    return {'batches_created': created, 'units': units}


@router.get('/movements', response_model=List[MovementOut])
def list_movements(item_id: Optional[str] = None, type: Optional[str] = None, reason: Optional[str] = None, limit: int = 200,
                   db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(StockMovement)
    if item_id:
        query = query.filter(StockMovement.item_id == item_id)
    if type:
        query = query.filter(StockMovement.type == type)
    if reason:
        query = query.filter(StockMovement.reason == reason)
    return query.order_by(StockMovement.recorded_at.desc()).limit(max(1, min(limit, 1000))).all()


# ---------- Department requisitions ----------

@router.post('/requisitions', response_model=RequisitionOut)
def create_requisition(payload: RequisitionCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*REQUESTERS))):
    if not payload.lines:
        raise HTTPException(status_code=400, detail='Add at least one item')
    seen = set()
    lines = []
    for ln in payload.lines:
        key = str(ln.item_id)
        if key in seen:
            raise HTTPException(status_code=400, detail='Each item can appear only once')
        seen.add(key)
        item = get_item_or_404(db, ln.item_id)
        lines.append({'item_id': key, 'item_name': item.item_name, 'unit': getattr(item, 'unit', None),
                      'quantity_requested': int(ln.quantity), 'quantity_issued': 0})
    req = StockRequisition(
        req_number=next_number(db, StockRequisition.req_number, 'REQ'),
        department=payload.department.strip(),
        requested_by=user['user_id'],
        requested_by_role=user['role'],
        items=lines,
        status='pending',
        notes=payload.notes,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    emit('requisition.created', 'stock_requisition', req.id, user, {'req_number': req.req_number, 'department': req.department, 'lines': len(lines)})
    return req


@router.get('/requisitions', response_model=List[RequisitionOut])
def list_requisitions(status: Optional[str] = None, db: Session = Depends(get_db),
                      user: dict = Depends(require_roles(*REQUESTERS, 'management', 'sys_admin'))):
    query = db.query(StockRequisition)
    if user['role'] not in REQ_VIEW_ALL:
        query = query.filter(StockRequisition.requested_by == user['user_id'])
    if status:
        query = query.filter(StockRequisition.status == status)
    return query.order_by(StockRequisition.created_at.desc()).limit(200).all()


@router.patch('/requisitions/{req_id}/issue', response_model=RequisitionOut)
def issue_requisition(req_id: str, payload: IssueRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles('supplychain'))):
    req = db.query(StockRequisition).filter(StockRequisition.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Requisition not found')
    if req.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending requisitions can be issued')

    issue_map = {str(l.item_id): int(l.quantity_issued) for l in payload.lines}
    new_items = []
    total_issued = 0
    for line in req.items:
        line = dict(line)
        requested = int(line['quantity_requested'])
        qty = issue_map.get(line['item_id'], requested)
        if qty > requested:
            raise HTTPException(status_code=400, detail=line['item_name'] + ': cannot issue more than requested (' + str(requested) + ')')
        if qty > 0:
            item = get_item_or_404(db, line['item_id'])
            try:
                consume_fefo(db, item, qty, 'issue', user['user_id'], department=req.department, requestor=req.requested_by_role,
                             purpose='Requisition ' + req.req_number, reference_type='requisition', reference_id=req.id)
            except InsufficientStock as exc:
                db.rollback()
                item = get_item_or_404(db, line['item_id'])
                log_unmet_demand(db, item, qty)
                db.commit()
                raise HTTPException(status_code=400, detail=line['item_name'] + ': ' + str(exc))
        line['quantity_issued'] = qty
        total_issued += qty
        new_items.append(line)

    if total_issued == 0:
        raise HTTPException(status_code=400, detail='Nothing to issue. Enter at least one quantity or reject the requisition.')

    req.items = new_items
    req.status = 'issued'
    req.issued_by = user['user_id']
    req.issued_at = datetime.utcnow()
    db.commit()
    db.refresh(req)
    emit('requisition.issued', 'stock_requisition', req.id, user, {'req_number': req.req_number, 'units': total_issued})
    return req


@router.patch('/requisitions/{req_id}/reject', response_model=RequisitionOut)
def reject_requisition(req_id: str, payload: ReasonRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles('supplychain'))):
    req = db.query(StockRequisition).filter(StockRequisition.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Requisition not found')
    if req.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending requisitions can be rejected')
    req.status = 'rejected'
    req.rejection_reason = payload.reason
    db.commit()
    db.refresh(req)
    emit('requisition.rejected', 'stock_requisition', req.id, user, {'req_number': req.req_number, 'reason': payload.reason})
    return req


@router.patch('/requisitions/{req_id}/cancel', response_model=RequisitionOut)
def cancel_requisition(req_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*REQUESTERS))):
    req = db.query(StockRequisition).filter(StockRequisition.id == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail='Requisition not found')
    if req.status != 'pending':
        raise HTTPException(status_code=400, detail='Only pending requisitions can be cancelled')
    if str(req.requested_by) != str(user['user_id']) and user['role'] != 'supplychain':
        raise HTTPException(status_code=403, detail='Only the requester can cancel this requisition')
    req.status = 'cancelled'
    db.commit()
    db.refresh(req)
    emit('requisition.cancelled', 'stock_requisition', req.id, user, {'req_number': req.req_number})
    return req
