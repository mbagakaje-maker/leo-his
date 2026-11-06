from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from io import BytesIO
from xml.sax.saxutils import escape

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.expense import Expense
from app.models.insurance_claim import InsuranceClaim

router = APIRouter(prefix='/reports', tags=['finance-reports'])

FINANCE_ROLES = ('accounts', 'sys_admin', 'management')
TZ = ZoneInfo('Africa/Dar_es_Salaam')

def money(value):
    return 'TZS {:,.0f}'.format(value)

def period_bounds(period):
    now_local = datetime.now(TZ)
    today = now_local.date()
    if period == 'daily':
        start_date = today
        label = 'Daily Report - ' + today.strftime('%d %b %Y')
    elif period == 'weekly':
        start_date = today - timedelta(days=6)
        label = 'Weekly Report - ' + start_date.strftime('%d %b') + ' to ' + today.strftime('%d %b %Y')
    elif period == 'monthly':
        start_date = today.replace(day=1)
        label = 'Monthly Report - ' + today.strftime('%B %Y')
    elif period == 'annual':
        start_date = today.replace(month=1, day=1)
        label = 'Annual Report - ' + today.strftime('%Y')
    else:
        raise HTTPException(status_code=400, detail='Period must be daily, weekly, monthly or annual')

    start_local = datetime.combine(start_date, time.min, tzinfo=TZ)
    start_utc = start_local.astimezone(timezone.utc).replace(tzinfo=None)
    end_utc = now_local.astimezone(timezone.utc).replace(tzinfo=None)
    return start_date, today, start_utc, end_utc, label

def compute_summary(db, period):
    start_date, end_date, start_utc, end_utc, label = period_bounds(period)

    paid_rows = db.query(Payment.invoice_id, func.sum(Payment.amount)).filter(Payment.status == 'completed').group_by(Payment.invoice_id).all()
    paid_by_invoice = {str(r[0]): float(r[1] or 0) for r in paid_rows}

    all_invoices = db.query(Invoice.id, Invoice.total).all()
    outstanding_total = sum(max(0.0, float(t or 0) - paid_by_invoice.get(str(i), 0.0)) for i, t in all_invoices)

    invoices = db.query(Invoice).filter(Invoice.created_at >= start_utc, Invoice.created_at <= end_utc).all()
    billed = sum(float(i.total or 0) for i in invoices)
    billed_paid_to_date = sum(min(float(i.total or 0), paid_by_invoice.get(str(i.id), 0.0)) for i in invoices)

    payments = db.query(Payment).filter(Payment.status == 'completed', Payment.recorded_at >= start_utc, Payment.recorded_at <= end_utc).all()
    collected = sum(float(p.amount or 0) for p in payments)
    method_totals = {}
    for p in payments:
        method_totals[p.method] = method_totals.get(p.method, 0.0) + float(p.amount or 0)
    by_method = sorted([{'method': k, 'amount': round(v, 2)} for k, v in method_totals.items()], key=lambda r: r['amount'], reverse=True)

    dept_totals = {}
    for inv in invoices:
        total = float(inv.total or 0)
        ratio = 0.0
        if total > 0:
            ratio = min(1.0, paid_by_invoice.get(str(inv.id), 0.0) / total)
        for item in (inv.items or []):
            name = item.get('department') or 'Unassigned'
            amount = float(item.get('amount') or 0)
            row = dept_totals.setdefault(name, {'department': name, 'billed': 0.0, 'collected': 0.0})
            row['billed'] += amount
            row['collected'] += amount * ratio
    by_department = sorted(
        [{'department': r['department'], 'billed': round(r['billed'], 2), 'collected': round(r['collected'], 2)} for r in dept_totals.values()],
        key=lambda r: r['billed'], reverse=True,
    )
    billed_items_total = sum(r['billed'] for r in by_department)

    expenses = db.query(Expense).filter(Expense.expense_date >= start_date, Expense.expense_date <= end_date).all()
    expenses_total = sum(float(e.amount or 0) for e in expenses)
    cat_totals = {}
    for e in expenses:
        cat_totals[e.category] = cat_totals.get(e.category, 0.0) + float(e.amount or 0)
    expenses_by_category = sorted([{'category': k, 'amount': round(v, 2)} for k, v in cat_totals.items()], key=lambda r: r['amount'], reverse=True)

    claims = db.query(InsuranceClaim).filter(InsuranceClaim.submitted_at >= start_utc, InsuranceClaim.submitted_at <= end_utc).all()
    claim_stats = {s: {'count': 0, 'amount': 0.0} for s in ('submitted', 'approved', 'paid', 'rejected')}
    for c in claims:
        if c.status in claim_stats:
            claim_stats[c.status]['count'] += 1
            claim_stats[c.status]['amount'] += float(c.amount or 0)
    for s in claim_stats:
        claim_stats[s]['amount'] = round(claim_stats[s]['amount'], 2)
    pending_claims = float(db.query(func.coalesce(func.sum(InsuranceClaim.amount), 0)).filter(InsuranceClaim.status.in_(['submitted', 'approved'])).scalar() or 0)

    net = collected - expenses_total
    invoiced_collected_pct = (billed_paid_to_date / billed * 100) if billed > 0 else 0.0

    insights = []
    if billed == 0 and collected == 0 and expenses_total == 0:
        insights.append('No financial activity was recorded in this period.')
    else:
        if billed > 0:
            if invoiced_collected_pct < 60:
                insights.append('Only {:.0f}% of the amount invoiced in this period has been collected so far. Follow up on unpaid invoices.'.format(invoiced_collected_pct))
            else:
                insights.append('{:.0f}% of the amount invoiced in this period has been collected so far.'.format(invoiced_collected_pct))
        if expenses_total > collected:
            insights.append('Expenses ({}) exceeded collections ({}) by {}.'.format(money(expenses_total), money(collected), money(expenses_total - collected)))
        if expenses_by_category and expenses_total > 0:
            top = expenses_by_category[0]
            insights.append('Largest expense category: {} at {} ({:.0f}% of expenses).'.format(top['category'], money(top['amount']), top['amount'] / expenses_total * 100))
        known = [r for r in by_department if r['department'] != 'Unassigned']
        if known:
            insights.append('Top revenue department: {} with {} billed (before tax).'.format(known[0]['department'], money(known[0]['billed'])))
        unassigned = next((r for r in by_department if r['department'] == 'Unassigned'), None)
        if unassigned and billed_items_total > 0 and unassigned['billed'] / billed_items_total >= 0.10:
            insights.append('{:.0f}% of billed revenue has no department. Assign a department on every invoice line for accurate reporting.'.format(unassigned['billed'] / billed_items_total * 100))
        resolved = claim_stats['approved']['count'] + claim_stats['paid']['count'] + claim_stats['rejected']['count']
        if resolved > 0:
            rejection_rate = claim_stats['rejected']['count'] / resolved * 100
            if rejection_rate >= 20:
                insights.append('{:.0f}% of resolved insurance claims in this period were rejected. Review claim documentation with the insurer.'.format(rejection_rate))
        if pending_claims > 0:
            insights.append('{} in insurance claims is still awaiting insurer payment.'.format(money(pending_claims)))

    return {
        'period': period,
        'label': label,
        'start_date': start_date.isoformat(),
        'end_date': end_date.isoformat(),
        'billed': round(billed, 2),
        'collected': round(collected, 2),
        'expenses': round(expenses_total, 2),
        'expense_count': len(expenses),
        'net': round(net, 2),
        'outstanding_total': round(outstanding_total, 2),
        'invoiced_collected_pct': round(invoiced_collected_pct, 1),
        'pending_claims': round(pending_claims, 2),
        'by_method': by_method,
        'by_department': by_department,
        'expenses_by_category': expenses_by_category,
        'claims': claim_stats,
        'insights': insights,
    }

def fig_to_buffer(fig):
    fig.tight_layout()
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf

def style_axes(ax):
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.tick_params(labelsize=8)

def chart_cashflow(collected, expenses, net):
    fig, ax = plt.subplots(figsize=(8, 3.2))
    labels = ['Collected', 'Expenses', 'Net cash position']
    values = [collected, expenses, net]
    bar_colors = ['#059669', '#D97706', '#1D4E89' if net >= 0 else '#DC2626']
    ax.bar(labels, values, color=bar_colors)
    ax.yaxis.set_major_formatter(FuncFormatter(lambda x, p: '{:,.0f}'.format(x)))
    ax.set_ylabel('TZS', fontsize=8)
    ax.set_title('Cash flow for the period', fontsize=10)
    style_axes(ax)
    return fig_to_buffer(fig)

def chart_departments(rows):
    fig, ax = plt.subplots(figsize=(8, 3.2))
    names = [r['department'] for r in rows]
    positions = list(range(len(names)))
    ax.bar([p - 0.19 for p in positions], [r['billed'] for r in rows], width=0.38, color='#1D4E89', label='Billed')
    ax.bar([p + 0.19 for p in positions], [r['collected'] for r in rows], width=0.38, color='#059669', label='Collected to date')
    ax.set_xticks(positions)
    ax.set_xticklabels(names)
    ax.yaxis.set_major_formatter(FuncFormatter(lambda x, p: '{:,.0f}'.format(x)))
    ax.set_title('Revenue by department (before tax)', fontsize=10)
    ax.legend(fontsize=8, frameon=False)
    style_axes(ax)
    return fig_to_buffer(fig)

def chart_expenses(rows):
    fig, ax = plt.subplots(figsize=(8, 3.2))
    names = [r['category'] for r in rows][::-1]
    values = [r['amount'] for r in rows][::-1]
    ax.barh(names, values, color='#D97706')
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x, p: '{:,.0f}'.format(x)))
    ax.set_title('Expenses by category', fontsize=10)
    style_axes(ax)
    return fig_to_buffer(fig)

def styled_table(data, widths, right_cols=()):
    table = Table(data, colWidths=widths)
    commands = [
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
    ]
    for col in right_cols:
        commands.append(('ALIGN', (col, 0), (col, -1), 'RIGHT'))
    table.setStyle(TableStyle(commands))
    return table

def build_pdf(summary):
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('FinTitle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    sub_style = ParagraphStyle('FinSub', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))
    heading_style = ParagraphStyle('FinHeading', parent=styles['Heading2'], fontSize=13, textColor=colors.HexColor('#1D4E89'), spaceBefore=14, spaceAfter=8)
    body_style = ParagraphStyle('FinBody', parent=styles['Normal'], fontSize=10, leading=14)

    now_local = datetime.now(TZ)
    elements = []
    elements.append(Paragraph('Leo HIS - Financial Report', title_style))
    elements.append(Paragraph('UST Medical Center - ' + escape(summary['label']), sub_style))
    elements.append(Paragraph('Generated ' + now_local.strftime('%d %b %Y, %H:%M') + ' EAT', sub_style))
    elements.append(Spacer(1, 0.4*cm))

    elements.append(Paragraph('Key Figures', heading_style))
    kpi_one = styled_table(
        [['Billed', 'Collected', 'Expenses', 'Net cash position'],
         [money(summary['billed']), money(summary['collected']), money(summary['expenses']), money(summary['net'])]],
        [4.25*cm] * 4,
    )
    kpi_one.setStyle(TableStyle([('FONTNAME', (0, 1), (-1, 1), 'Helvetica-Bold'), ('FONTSIZE', (0, 1), (-1, 1), 11)]))
    elements.append(kpi_one)
    elements.append(Spacer(1, 0.2*cm))
    kpi_two = styled_table(
        [['Outstanding (all time)', 'Invoiced amount collected', 'Claims awaiting payment', 'Expense entries'],
         [money(summary['outstanding_total']), '{:.0f}%'.format(summary['invoiced_collected_pct']), money(summary['pending_claims']), str(summary['expense_count'])]],
        [4.25*cm] * 4,
    )
    kpi_two.setStyle(TableStyle([('FONTNAME', (0, 1), (-1, 1), 'Helvetica-Bold'), ('FONTSIZE', (0, 1), (-1, 1), 11)]))
    elements.append(kpi_two)

    elements.append(Paragraph('Insights', heading_style))
    for text in summary['insights']:
        elements.append(Paragraph('- ' + escape(text), body_style))

    elements.append(Paragraph('Cash Flow', heading_style))
    elements.append(Image(chart_cashflow(summary['collected'], summary['expenses'], summary['net']), width=16*cm, height=6.4*cm))

    elements.append(Paragraph('Revenue by Department', heading_style))
    if summary['by_department']:
        elements.append(Image(chart_departments(summary['by_department']), width=16*cm, height=6.4*cm))
        rows = [['Department', 'Billed (TZS)', 'Collected to date (TZS)']]
        for r in summary['by_department']:
            rows.append([r['department'], '{:,.0f}'.format(r['billed']), '{:,.0f}'.format(r['collected'])])
        elements.append(Spacer(1, 0.2*cm))
        elements.append(styled_table(rows, [7*cm, 5*cm, 5*cm], right_cols=(1, 2)))
    else:
        elements.append(Paragraph('No invoices were issued in this period.', body_style))

    elements.append(Paragraph('Collections by Payment Method', heading_style))
    if summary['by_method']:
        rows = [['Method', 'Amount (TZS)']]
        for r in summary['by_method']:
            rows.append([r['method'].title(), '{:,.0f}'.format(r['amount'])])
        elements.append(styled_table(rows, [9*cm, 8*cm], right_cols=(1,)))
    else:
        elements.append(Paragraph('No payments were recorded in this period.', body_style))

    elements.append(Paragraph('Expenses by Category', heading_style))
    if summary['expenses_by_category']:
        elements.append(Image(chart_expenses(summary['expenses_by_category']), width=16*cm, height=6.4*cm))
        rows = [['Category', 'Amount (TZS)']]
        for r in summary['expenses_by_category']:
            rows.append([r['category'], '{:,.0f}'.format(r['amount'])])
        elements.append(Spacer(1, 0.2*cm))
        elements.append(styled_table(rows, [9*cm, 8*cm], right_cols=(1,)))
    else:
        elements.append(Paragraph('No expenses were recorded in this period.', body_style))

    elements.append(Paragraph('Insurance Claims Submitted in Period', heading_style))
    rows = [['Status', 'Claims', 'Amount (TZS)']]
    for status in ('submitted', 'approved', 'paid', 'rejected'):
        rows.append([status.title(), str(summary['claims'][status]['count']), '{:,.0f}'.format(summary['claims'][status]['amount'])])
    elements.append(styled_table(rows, [7*cm, 4*cm, 6*cm], right_cols=(1, 2)))

    elements.append(Spacer(1, 0.8*cm))
    elements.append(Paragraph('Figures are on a cash basis. Net cash position is collections minus recorded expenses and is not an accounting profit. Department revenue excludes tax. Generated by Leo HIS.', sub_style))

    doc.build(elements)
    buffer.seek(0)
    return buffer

@router.get('/finance/summary')
def finance_summary(period: str = 'monthly', db: Session = Depends(get_db), user: dict = Depends(require_roles(*FINANCE_ROLES))):
    return compute_summary(db, period)

@router.get('/finance')
def finance_report_pdf(period: str = 'monthly', db: Session = Depends(get_db), user: dict = Depends(require_roles(*FINANCE_ROLES))):
    summary = compute_summary(db, period)
    buffer = build_pdf(summary)
    filename = 'leo-finance-report-' + period + '.pdf'
    return StreamingResponse(buffer, media_type='application/pdf', headers={'Content-Disposition': 'attachment; filename=' + filename})
