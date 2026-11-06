from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from zoneinfo import ZoneInfo
from io import BytesIO
import random

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.patient import Patient
from app.schemas.billing import InvoiceCreate, InvoiceOut, PaymentCreate, PaymentOut

router = APIRouter(prefix='/billing', tags=['billing'])

ACCOUNTS_ROLES = ('accounts', 'sys_admin', 'management')
TZ = ZoneInfo('Africa/Dar_es_Salaam')

def generate_invoice_number():
    return 'INV-' + datetime.utcnow().strftime('%Y%m') + '-' + str(random.randint(1000, 9999))

@router.post('/invoices', response_model=InvoiceOut)
def create_invoice(payload: InvoiceCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    items_data = [item.model_dump() for item in payload.items]
    subtotal = sum(item['amount'] for item in items_data)
    total = subtotal + payload.tax

    invoice = Invoice(
        patient_id=payload.patient_id,
        invoice_number=generate_invoice_number(),
        items=items_data,
        subtotal=subtotal,
        tax=payload.tax,
        total=total,
        status='sent',
        created_by=user['user_id'],
    )
    db.add(invoice)
    db.commit()
    db.refresh(invoice)

    event_bus.publish(
        event_type='invoice.created',
        resource_type='invoice',
        resource_id=str(invoice.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'invoice_number': invoice.invoice_number, 'total': float(invoice.total)},
    )

    return invoice

@router.get('/invoices', response_model=List[InvoiceOut])
def list_invoices(patient_id: Optional[str] = None, status: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    query = db.query(Invoice)
    if patient_id:
        query = query.filter(Invoice.patient_id == patient_id)
    if status:
        query = query.filter(Invoice.status == status)
    return query.order_by(Invoice.created_at.desc()).limit(100).all()

@router.get('/invoices/{invoice_id}', response_model=InvoiceOut)
def get_invoice(invoice_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail='Invoice not found')
    return invoice

def build_invoice_pdf(invoice, patient, payments):
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('TitleStyle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    subtitle_style = ParagraphStyle('SubtitleStyle', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))
    heading_style = ParagraphStyle('SectionHeading', parent=styles['Heading2'], fontSize=13, textColor=colors.HexColor('#1D4E89'), spaceBefore=16, spaceAfter=8)

    elements = []
    elements.append(Paragraph('Leo HIS &mdash; Invoice', title_style))
    elements.append(Paragraph('UST Medical Center &middot; ' + invoice.invoice_number, subtitle_style))
    elements.append(Paragraph('Issued: ' + invoice.created_at.strftime('%d %b %Y, %H:%M') + ' EAT', subtitle_style))
    elements.append(Spacer(1, 0.4*cm))

    patient_name = (patient.first_name + ' ' + patient.last_name) if patient else 'Unknown patient'
    elements.append(Paragraph('Billed to: ' + patient_name, subtitle_style))
    if patient and patient.insurance_provider:
        elements.append(Paragraph('Insurance: ' + patient.insurance_provider + (' (' + patient.policy_number + ')' if patient.policy_number else ''), subtitle_style))
    elements.append(Spacer(1, 0.6*cm))

    elements.append(Paragraph('Line Items', heading_style))
    item_rows = [['Description', 'Qty', 'Unit Price (TZS)', 'Amount (TZS)']]
    for item in invoice.items:
        item_rows.append([
            item['description'],
            str(item['quantity']),
            '{:,.0f}'.format(item['unit_price']),
            '{:,.0f}'.format(item['amount']),
        ])
    item_table = Table(item_rows, colWidths=[8*cm, 2*cm, 3.5*cm, 3.5*cm])
    item_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(item_table)
    elements.append(Spacer(1, 0.4*cm))

    total_paid = sum(float(p.amount) for p in payments if p.status == 'completed')
    balance = float(invoice.total) - total_paid

    summary_rows = [
        ['Subtotal', 'TZS {:,.0f}'.format(invoice.subtotal)],
        ['Tax', 'TZS {:,.0f}'.format(invoice.tax)],
        ['Total', 'TZS {:,.0f}'.format(invoice.total)],
        ['Amount Paid', 'TZS {:,.0f}'.format(total_paid)],
        ['Balance Due', 'TZS {:,.0f}'.format(balance)],
    ]
    summary_table = Table(summary_rows, colWidths=[13*cm, 4*cm])
    summary_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 2), (-1, 2), 'Helvetica-Bold'),
        ('FONTNAME', (0, 4), (-1, 4), 'Helvetica-Bold'),
        ('LINEABOVE', (0, 2), (-1, 2), 0.5, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(summary_table)

    if payments:
        elements.append(Spacer(1, 0.6*cm))
        elements.append(Paragraph('Payment History', heading_style))
        pay_rows = [['Date', 'Method', 'Reference', 'Amount (TZS)']]
        for p in payments:
            pay_rows.append([
                p.recorded_at.strftime('%d %b %Y'),
                p.method.title(),
                p.reference or '—',
                '{:,.0f}'.format(p.amount),
            ])
        pay_table = Table(pay_rows, colWidths=[4*cm, 4*cm, 5*cm, 4*cm])
        pay_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
            ('ALIGN', (3, 0), (3, -1), 'RIGHT'),
            ('TOPPADDING', (0, 0), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ]))
        elements.append(pay_table)

    elements.append(Spacer(1, 1*cm))
    elements.append(Paragraph('Thank you for choosing UST Medical Center. Generated by Leo HIS.', subtitle_style))

    doc.build(elements)
    buffer.seek(0)
    return buffer

@router.get('/invoices/{invoice_id}/pdf')
def download_invoice_pdf(invoice_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail='Invoice not found')
    patient = db.query(Patient).filter(Patient.id == invoice.patient_id).first()
    payments = db.query(Payment).filter(Payment.invoice_id == invoice_id).order_by(Payment.recorded_at).all()

    buffer = build_invoice_pdf(invoice, patient, payments)
    filename = invoice.invoice_number + '.pdf'
    return StreamingResponse(buffer, media_type='application/pdf', headers={'Content-Disposition': 'attachment; filename=' + filename})

@router.post('/payments', response_model=PaymentOut)
def record_payment(payload: PaymentCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    invoice = db.query(Invoice).filter(Invoice.id == payload.invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail='Invoice not found')
    if invoice.status == 'paid':
        raise HTTPException(status_code=400, detail='Invoice is already fully paid')

    payment = Payment(
        patient_id=payload.patient_id,
        invoice_id=payload.invoice_id,
        amount=payload.amount,
        method=payload.method,
        reference=payload.reference,
        status='completed',
        recorded_by=user['user_id'],
    )
    db.add(payment)

    existing_payments = db.query(Payment).filter(Payment.invoice_id == payload.invoice_id, Payment.status == 'completed').all()
    total_paid = sum(float(p.amount) for p in existing_payments) + payload.amount
    if total_paid >= float(invoice.total):
        invoice.status = 'paid'
    else:
        invoice.status = 'partially_paid'

    db.commit()
    db.refresh(payment)

    event_bus.publish(
        event_type='payment.recorded',
        resource_type='payment',
        resource_id=str(payment.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'amount': float(payment.amount), 'method': payment.method, 'invoice_id': str(payment.invoice_id)},
    )

    return payment

@router.get('/payments', response_model=List[PaymentOut])
def list_payments(patient_id: Optional[str] = None, invoice_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    query = db.query(Payment)
    if patient_id:
        query = query.filter(Payment.patient_id == patient_id)
    if invoice_id:
        query = query.filter(Payment.invoice_id == invoice_id)
    return query.order_by(Payment.recorded_at.desc()).limit(100).all()

@router.get('/payments/{payment_id}/receipt-pdf')
def download_receipt_pdf(payment_id: str, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    payment = db.query(Payment).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail='Payment not found')
    invoice = db.query(Invoice).filter(Invoice.id == payment.invoice_id).first()
    patient = db.query(Patient).filter(Patient.id == payment.patient_id).first()

    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('TitleStyle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    subtitle_style = ParagraphStyle('SubtitleStyle', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))

    elements = []
    elements.append(Paragraph('Leo HIS &mdash; Payment Receipt', title_style))
    elements.append(Paragraph('UST Medical Center', subtitle_style))
    elements.append(Spacer(1, 0.6*cm))

    patient_name = (patient.first_name + ' ' + patient.last_name) if patient else 'Unknown patient'
    rows = [
        ['Receipt for', patient_name],
        ['Invoice', invoice.invoice_number if invoice else 'N/A'],
        ['Amount paid', 'TZS {:,.0f}'.format(payment.amount)],
        ['Method', payment.method.title()],
        ['Reference', payment.reference or '—'],
        ['Date', payment.recorded_at.strftime('%d %b %Y, %H:%M') + ' EAT'],
    ]
    table = Table(rows, colWidths=[5*cm, 12*cm])
    table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(table)
    elements.append(Spacer(1, 1*cm))
    elements.append(Paragraph('Thank you for your payment. Generated by Leo HIS.', subtitle_style))

    doc.build(elements)
    buffer.seek(0)

    filename = 'receipt-' + str(payment.id)[:8] + '.pdf'
    return StreamingResponse(buffer, media_type='application/pdf', headers={'Content-Disposition': 'attachment; filename=' + filename})
