from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timedelta
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.inventory_item import InventoryItem
from app.models.supply import Supplier, ItemPolicy, PurchaseOrder, GoodsReceipt
from app.schemas.supply import POCreate, POOut, ReceiveRequest, GoodsReceiptOut, ReasonRequest
from app.services.stock import (
    SUPPLY_OPS, SUPPLY_VIEW, PO_APPROVERS, PO_CANCELLERS, emit, today_eat, next_number, receive_stock,
)

router = APIRouter(prefix='/supply', tags=['supply-chain'])


def get_po_or_404(db, po_id):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail='Purchase order not found')
    return po


@router.post('/purchase-orders', response_model=POOut)
def create_purchase_order(payload: POCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    supplier = db.query(Supplier).filter(Supplier.id == payload.supplier_id).first()
    if not supplier or supplier.status != 'active':
        raise HTTPException(status_code=400, detail='Select an active supplier')
    if not payload.lines:
        raise HTTPException(status_code=400, detail='Add at least one item')

    today = today_eat()
    expected = payload.expected_delivery_date or (today + timedelta(days=int(supplier.default_lead_time_days or 7)))
    if expected < today:
        raise HTTPException(status_code=400, detail='Expected delivery date cannot be in the past')

    seen = set()
    lines = []
    total = 0.0
    for ln in payload.lines:
        key = str(ln.item_id)
        if key in seen:
            raise HTTPException(status_code=400, detail='Each item can appear only once on a purchase order')
        seen.add(key)
        item = db.query(InventoryItem).filter(InventoryItem.id == ln.item_id).first()
        if not item:
            raise HTTPException(status_code=404, detail='Inventory item not found')
        line_total = round(float(ln.unit_cost) * int(ln.quantity), 2)
        total += line_total
        lines.append({
            'item_id': key, 'item_name': item.item_name, 'unit': getattr(item, 'unit', None),
            'quantity_ordered': int(ln.quantity), 'quantity_received': 0,
            'unit_cost': float(ln.unit_cost), 'line_total': line_total,
        })

    po = PurchaseOrder(
        po_number=next_number(db, PurchaseOrder.po_number, 'PO'),
        supplier_id=supplier.id,
        order_date=today,
        expected_delivery_date=expected,
        items=lines,
        total=round(total, 2),
        status='draft',
        source='manual',
        notes=payload.notes,
        created_by=user['user_id'],
    )
    db.add(po)
    db.commit()
    db.refresh(po)
    emit('po.created', 'purchase_order', po.id, user, {'po_number': po.po_number, 'total': float(po.total)})
    return po


@router.get('/purchase-orders', response_model=List[POOut])
def list_purchase_orders(status: Optional[str] = None, supplier_id: Optional[str] = None, db: Session = Depends(get_db),
                         user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(PurchaseOrder)
    if status:
        query = query.filter(PurchaseOrder.status == status)
    if supplier_id:
        query = query.filter(PurchaseOrder.supplier_id == supplier_id)
    return query.order_by(PurchaseOrder.created_at.desc()).limit(200).all()


@router.get('/purchase-orders/{po_id}', response_model=POOut)
def get_purchase_order(po_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    return get_po_or_404(db, po_id)


@router.patch('/purchase-orders/{po_id}/submit', response_model=POOut)
def submit_purchase_order(po_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    po = get_po_or_404(db, po_id)
    if po.status != 'draft':
        raise HTTPException(status_code=400, detail='Only draft purchase orders can be submitted')
    if not po.items:
        raise HTTPException(status_code=400, detail='The purchase order has no items')
    po.status = 'pending'
    po.submitted_at = datetime.utcnow()
    db.commit()
    db.refresh(po)
    emit('po.submitted', 'purchase_order', po.id, user, {'po_number': po.po_number})
    return po


@router.patch('/purchase-orders/{po_id}/approve', response_model=POOut)
def approve_purchase_order(po_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*PO_APPROVERS))):
    po = get_po_or_404(db, po_id)
    if po.status != 'pending':
        raise HTTPException(status_code=400, detail='Only purchase orders awaiting approval can be approved')
    if str(po.created_by) == str(user['user_id']):
        raise HTTPException(status_code=403, detail='The person who created a purchase order cannot approve it')
    po.status = 'approved'
    po.approved_by = user['user_id']
    po.approved_at = datetime.utcnow()
    db.commit()
    db.refresh(po)
    emit('po.approved', 'purchase_order', po.id, user, {'po_number': po.po_number, 'total': float(po.total or 0)})
    return po


@router.patch('/purchase-orders/{po_id}/order', response_model=POOut)
def mark_ordered(po_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    po = get_po_or_404(db, po_id)
    if po.status != 'approved':
        raise HTTPException(status_code=400, detail='Only approved purchase orders can be sent to the supplier')
    po.status = 'ordered'
    po.ordered_at = datetime.utcnow()
    db.commit()
    db.refresh(po)
    emit('po.ordered', 'purchase_order', po.id, user, {'po_number': po.po_number})
    return po


@router.patch('/purchase-orders/{po_id}/cancel', response_model=POOut)
def cancel_purchase_order(po_id: str, payload: ReasonRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*PO_CANCELLERS))):
    po = get_po_or_404(db, po_id)
    if po.status not in ('draft', 'pending', 'approved', 'ordered'):
        raise HTTPException(status_code=400, detail='This purchase order can no longer be cancelled')
    if any(int(l.get('quantity_received', 0)) > 0 for l in (po.items or [])):
        raise HTTPException(status_code=400, detail='Goods have already been received. Use close short instead.')
    po.status = 'cancelled'
    po.status_note = payload.reason
    db.commit()
    db.refresh(po)
    emit('po.cancelled', 'purchase_order', po.id, user, {'po_number': po.po_number, 'reason': payload.reason})
    return po


@router.patch('/purchase-orders/{po_id}/close-short', response_model=POOut)
def close_short(po_id: str, payload: ReasonRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    po = get_po_or_404(db, po_id)
    if po.status != 'partially_received':
        raise HTTPException(status_code=400, detail='Only partially received purchase orders can be closed short')
    po.status = 'received'
    po.received_at = datetime.utcnow()
    po.status_note = 'Closed short: ' + payload.reason
    db.commit()
    db.refresh(po)
    emit('po.closed_short', 'purchase_order', po.id, user, {'po_number': po.po_number, 'reason': payload.reason})
    return po


@router.post('/purchase-orders/{po_id}/receive', response_model=GoodsReceiptOut)
def receive_goods(po_id: str, payload: ReceiveRequest, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_OPS))):
    po = get_po_or_404(db, po_id)
    if po.status not in ('ordered', 'partially_received'):
        raise HTTPException(status_code=400, detail='Only purchase orders that have been ordered can be received')
    if not payload.lines:
        raise HTTPException(status_code=400, detail='Enter the received quantities')

    today = today_eat()
    lines = [dict(l) for l in (po.items or [])]
    by_item = {l['item_id']: l for l in lines}
    warnings = []
    grn_lines = []

    grn = GoodsReceipt(
        grn_number=next_number(db, GoodsReceipt.grn_number, 'GRN'),
        po_id=po.id,
        supplier_id=po.supplier_id,
        delivery_note_number=payload.delivery_note_number,
        notes=payload.notes,
        received_by=user['user_id'],
        items=[],
    )
    db.add(grn)
    db.flush()

    for rl in payload.lines:
        accepted = int(rl.quantity_accepted)
        rejected = int(rl.quantity_rejected)
        if accepted == 0 and rejected == 0:
            continue
        pl = by_item.get(str(rl.item_id))
        if pl is None:
            raise HTTPException(status_code=400, detail='An item in the delivery is not on this purchase order')
        outstanding = int(pl['quantity_ordered']) - int(pl['quantity_received'])
        if accepted > outstanding:
            raise HTTPException(status_code=400, detail=pl['item_name'] + ': received more than ordered (outstanding ' + str(outstanding) + ')')
        if rejected > 0 and not (rl.rejection_reason and rl.rejection_reason.strip()):
            raise HTTPException(status_code=400, detail=pl['item_name'] + ': give a reason for the rejected units')
        item = db.query(InventoryItem).filter(InventoryItem.id == rl.item_id).first()
        if not item:
            raise HTTPException(status_code=404, detail='Inventory item not found')

        cost = rl.unit_cost if rl.unit_cost is not None else pl['unit_cost']
        batch_number = (rl.batch_number or '').strip()
        if accepted > 0:
            if not batch_number:
                raise HTTPException(status_code=400, detail=pl['item_name'] + ': batch number is required')
            needs_expiry = str(getattr(item, 'category', '') or '').lower().startswith('medic')
            if needs_expiry and rl.expiry_date is None:
                raise HTTPException(status_code=400, detail=pl['item_name'] + ': expiry date is required for medication')
            if rl.expiry_date is not None:
                if rl.expiry_date <= today:
                    raise HTTPException(status_code=400, detail=pl['item_name'] + ': expiry date has passed. Reject these units instead.')
                if (rl.expiry_date - today).days < 180:
                    warnings.append(pl['item_name'] + ': short shelf life (expires in ' + str((rl.expiry_date - today).days) + ' days).')
            receive_stock(db, item, accepted, batch_number, rl.expiry_date, cost, po.supplier_id, grn.id, user['user_id'])
            pl['quantity_received'] = int(pl['quantity_received']) + accepted
            policy = db.query(ItemPolicy).filter(ItemPolicy.item_id == item.id).first()
            if policy is not None and cost:
                policy.unit_cost = cost

        grn_lines.append({
            'item_id': str(rl.item_id), 'item_name': pl['item_name'], 'batch_number': batch_number or None,
            'expiry_date': rl.expiry_date.isoformat() if rl.expiry_date else None,
            'quantity_accepted': accepted, 'quantity_rejected': rejected,
            'rejection_reason': rl.rejection_reason, 'unit_cost': float(cost or 0),
        })

    if not grn_lines:
        raise HTTPException(status_code=400, detail='No quantities were entered')

    grn.items = grn_lines
    po.items = lines
    all_done = all(int(l['quantity_received']) >= int(l['quantity_ordered']) for l in lines)
    if po.delivery_date is None:
        po.delivery_date = today
    if all_done:
        po.status = 'received'
        po.received_at = datetime.utcnow()
    else:
        po.status = 'partially_received'
    db.commit()
    db.refresh(grn)

    emit('goods.received', 'goods_receipt', grn.id, user, {
        'grn_number': grn.grn_number, 'po_number': po.po_number,
        'units_accepted': sum(l['quantity_accepted'] for l in grn_lines),
        'units_rejected': sum(l['quantity_rejected'] for l in grn_lines),
    })
    out = GoodsReceiptOut.model_validate(grn)
    out.warnings = warnings
    return out


@router.get('/goods-receipts', response_model=List[GoodsReceiptOut])
def list_goods_receipts(po_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    query = db.query(GoodsReceipt)
    if po_id:
        query = query.filter(GoodsReceipt.po_id == po_id)
    return query.order_by(GoodsReceipt.received_at.desc()).limit(200).all()


@router.get('/purchase-orders/{po_id}/pdf')
def purchase_order_pdf(po_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*SUPPLY_VIEW))):
    po = get_po_or_404(db, po_id)
    supplier = db.query(Supplier).filter(Supplier.id == po.supplier_id).first()

    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('PoTitle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    sub_style = ParagraphStyle('PoSub', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))
    head_style = ParagraphStyle('PoHead', parent=styles['Heading2'], fontSize=13, textColor=colors.HexColor('#1D4E89'), spaceBefore=14, spaceAfter=8)

    elements = []
    elements.append(Paragraph('Leo HIS - Purchase Order', title_style))
    elements.append(Paragraph('UST Medical Center - ' + escape(po.po_number), sub_style))
    elements.append(Paragraph('Status: ' + escape(po.status.replace('_', ' ')) + ' - Order date: ' + (po.order_date.strftime('%d %b %Y') if po.order_date else '-'), sub_style))
    if po.expected_delivery_date:
        elements.append(Paragraph('Expected delivery: ' + po.expected_delivery_date.strftime('%d %b %Y'), sub_style))
    elements.append(Spacer(1, 0.4*cm))

    elements.append(Paragraph('Supplier', head_style))
    if supplier:
        elements.append(Paragraph(escape(supplier.name), styles['Normal']))
        for value in (supplier.contact_person, supplier.phone, supplier.email, supplier.address, supplier.payment_terms):
            if value:
                elements.append(Paragraph(escape(value), sub_style))

    elements.append(Paragraph('Items', head_style))
    rows = [['Item', 'Unit', 'Qty', 'Unit cost (TZS)', 'Line total (TZS)']]
    for l in (po.items or []):
        rows.append([l['item_name'], l.get('unit') or '-', str(l['quantity_ordered']),
                     '{:,.0f}'.format(l['unit_cost']), '{:,.0f}'.format(l['line_total'])])
    rows.append(['', '', '', 'Total', '{:,.0f}'.format(float(po.total or 0))])
    table = Table(rows, colWidths=[6.5*cm, 2*cm, 2*cm, 3.2*cm, 3.3*cm])
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTNAME', (3, -1), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(table)

    if po.approved_at:
        elements.append(Spacer(1, 0.6*cm))
        elements.append(Paragraph('Approved on ' + (po.approved_at + timedelta(hours=3)).strftime('%d %b %Y, %H:%M') + ' EAT', sub_style))
    if po.notes:
        elements.append(Paragraph('Notes: ' + escape(po.notes), sub_style))
    elements.append(Spacer(1, 0.8*cm))
    elements.append(Paragraph('Generated by Leo HIS.', sub_style))

    doc.build(elements)
    buffer.seek(0)
    return StreamingResponse(buffer, media_type='application/pdf', headers={'Content-Disposition': 'attachment; filename=' + po.po_number + '.pdf'})
