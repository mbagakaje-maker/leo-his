from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from io import BytesIO

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from app.core.database import get_db
from app.core.rbac import require_roles
from app.models.system_user import SystemUser
from app.models.audit_log import AuditLog

router = APIRouter(prefix='/reports', tags=['reports'])

TZ = ZoneInfo('Africa/Dar_es_Salaam')

PERIOD_LABELS = {
    'daily': 'Daily',
    'weekly': 'Weekly',
    'monthly': 'Monthly',
    'yearly': 'Annual',
}

def period_bounds(period: str):
    now = datetime.now(TZ)
    if period == 'daily':
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == 'weekly':
        start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == 'monthly':
        start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    return start, now

def make_bar_chart(data: dict, title: str) -> BytesIO:
    fig, ax = plt.subplots(figsize=(5, 2.8))
    if data:
        ax.bar(list(data.keys()), list(data.values()), color='#1D4E89')
    ax.set_title(title, fontsize=10)
    ax.tick_params(axis='x', labelrotation=30, labelsize=8)
    ax.tick_params(axis='y', labelsize=8)
    fig.tight_layout()
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf

def make_pie_chart(active: int, disabled: int) -> BytesIO:
    fig, ax = plt.subplots(figsize=(3.2, 3.2))
    values = [active, disabled] if (active + disabled) > 0 else [1, 0]
    colors_list = ['#059669', '#DC2626']
    ax.pie(values, labels=['Active', 'Disabled'], colors=colors_list, autopct='%1.0f%%',
           textprops={'fontsize': 8}, wedgeprops={'width': 0.4})
    ax.set_title('Account Status', fontsize=10)
    fig.tight_layout()
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf

@router.get('/it')
def generate_it_report(period: str = 'daily', db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    start, end = period_bounds(period)

    users = db.query(SystemUser).all()
    logs = db.query(AuditLog).filter(AuditLog.created_at >= start.replace(tzinfo=None)).order_by(AuditLog.created_at.desc()).all()

    active_count = sum(1 for u in users if u.is_active)
    disabled_count = len(users) - active_count

    role_counts = {}
    for u in users:
        label = u.role.replace('_', ' ').title()
        role_counts[label] = role_counts.get(label, 0) + 1

    action_counts = {}
    for log in logs:
        action_counts[log.action] = action_counts.get(log.action, 0) + 1

    security_events = [l for l in logs if l.action in ('user.created', 'user.activated', 'user.deactivated')]

    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('TitleStyle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    subtitle_style = ParagraphStyle('SubtitleStyle', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))
    heading_style = ParagraphStyle('SectionHeading', parent=styles['Heading2'], fontSize=13, textColor=colors.HexColor('#1D4E89'), spaceBefore=16, spaceAfter=8)

    elements = []
    elements.append(Paragraph('Leo HIS &mdash; IT Security &amp; Activity Report', title_style))
    elements.append(Paragraph(
        PERIOD_LABELS.get(period, 'Daily') + ' report &middot; UST Medical Center &middot; Generated ' +
        datetime.now(TZ).strftime('%d %b %Y, %H:%M') + ' EAT', subtitle_style))
    elements.append(Paragraph(
        'Period covered: ' + start.strftime('%d %b %Y %H:%M') + ' to ' + end.strftime('%d %b %Y %H:%M') + ' EAT',
        subtitle_style))
    elements.append(Spacer(1, 0.6*cm))

    elements.append(Paragraph('Summary', heading_style))
    summary_data = [
        ['Metric', 'Value'],
        ['Total staff accounts', str(len(users))],
        ['Active accounts', str(active_count)],
        ['Disabled accounts', str(disabled_count)],
        ['System events in period', str(len(logs))],
        ['Account security events in period', str(len(security_events))],
    ]
    summary_table = Table(summary_data, colWidths=[9*cm, 5*cm])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.HexColor('#0F172A')),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(summary_table)
    elements.append(Spacer(1, 0.6*cm))

    elements.append(Paragraph('Staff by Role', heading_style))
    role_chart = make_bar_chart(role_counts, 'Accounts per role')
    elements.append(Image(role_chart, width=13*cm, height=7*cm))
    elements.append(Spacer(1, 0.4*cm))

    elements.append(Paragraph('Account Status', heading_style))
    pie_chart = make_pie_chart(active_count, disabled_count)
    elements.append(Image(pie_chart, width=8*cm, height=8*cm))
    elements.append(Spacer(1, 0.4*cm))

    elements.append(Paragraph('System Activity by Action Type', heading_style))
    action_chart = make_bar_chart(action_counts, 'Events by action type')
    elements.append(Image(action_chart, width=13*cm, height=7*cm))
    elements.append(Spacer(1, 0.4*cm))

    elements.append(Paragraph('Account Security Events (Created, Activated, Deactivated)', heading_style))
    if security_events:
        event_rows = [['Time (EAT)', 'Action', 'Detail']]
        for log in security_events[:30]:
            ts = log.created_at.strftime('%d %b %H:%M')
            detail = str(log.details.get('email', '')) if log.details else ''
            event_rows.append([ts, log.action, detail])
        event_table = Table(event_rows, colWidths=[3.5*cm, 4.5*cm, 6*cm])
        event_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0, 0), (-1, -1), 4),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ]))
        elements.append(event_table)
    else:
        elements.append(Paragraph('No account security events occurred in this period.', styles['Normal']))

    elements.append(Spacer(1, 1*cm))
    elements.append(Paragraph(
        'This report supports periodic access review practices consistent with healthcare IT security '
        'governance (e.g. HIPAA Security Rule &sect;164.312(b) audit control review). Generated automatically by Leo HIS.',
        subtitle_style))

    doc.build(elements)
    buffer.seek(0)

    filename = 'leo-it-report-' + period + '-' + datetime.now(TZ).strftime('%Y%m%d') + '.pdf'
    return StreamingResponse(
        buffer,
        media_type='application/pdf',
        headers={'Content-Disposition': 'attachment; filename=' + filename},
    )
