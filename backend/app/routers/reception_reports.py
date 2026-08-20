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
from app.models.patient import Patient
from app.models.appointment import Appointment

router = APIRouter(prefix='/reports', tags=['reports'])

TZ = ZoneInfo('Africa/Dar_es_Salaam')

PERIOD_LABELS = {'daily': 'Daily', 'weekly': 'Weekly', 'monthly': 'Monthly', 'yearly': 'Annual'}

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

def make_pie_chart(data: dict, title: str, color_map: dict) -> BytesIO:
    fig, ax = plt.subplots(figsize=(3.4, 3.4))
    if data:
        labels = list(data.keys())
        values = list(data.values())
        chart_colors = [color_map.get(l, '#94A3B8') for l in labels]
        ax.pie(values, labels=labels, colors=chart_colors, autopct='%1.0f%%',
               textprops={'fontsize': 8}, wedgeprops={'width': 0.4})
    ax.set_title(title, fontsize=10)
    fig.tight_layout()
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf

def make_line_chart(data: dict, title: str) -> BytesIO:
    fig, ax = plt.subplots(figsize=(11, 2.8))
    if data:
        ax.plot(list(data.keys()), list(data.values()), color='#1D4E89', marker='o', markersize=3)
        ax.fill_between(list(data.keys()), list(data.values()), color='#1D4E89', alpha=0.15)
    ax.set_title(title, fontsize=10)
    ax.tick_params(axis='x', labelrotation=30, labelsize=8)
    ax.tick_params(axis='y', labelsize=8)
    fig.tight_layout()
    buf = BytesIO()
    fig.savefig(buf, format='png', dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf

STATUS_COLORS = {'scheduled': '#D97706', 'checked-in': '#059669', 'completed': '#1D4E89', 'cancelled': '#DC2626', 'no-show': '#94A3B8'}

@router.get('/reception')
def generate_reception_report(period: str = 'daily', db: Session = Depends(get_db), user: dict = Depends(require_roles('reception', 'management', 'sys_admin'))):
    start, end = period_bounds(period)
    start_naive = start.replace(tzinfo=None)

    all_patients = db.query(Patient).all()
    new_patients = [p for p in all_patients if p.created_at >= start_naive]

    all_appointments = db.query(Appointment).filter(Appointment.created_at >= start_naive).all()

    status_counts = {}
    for a in all_appointments:
        status_counts[a.status] = status_counts.get(a.status, 0) + 1

    dept_counts = {}
    for a in all_appointments:
        dept_counts[a.department] = dept_counts.get(a.department, 0) + 1

    reg_trend = {}
    for p in new_patients:
        key = p.created_at.strftime('%d %b')
        reg_trend[key] = reg_trend.get(key, 0) + 1

    total_appts = len(all_appointments)
    no_shows = status_counts.get('no-show', 0)
    cancelled = status_counts.get('cancelled', 0)
    checked_in = status_counts.get('checked-in', 0) + status_counts.get('completed', 0)
    no_show_rate = round((no_shows / total_appts) * 100, 1) if total_appts else 0
    busiest_dept = max(dept_counts, key=dept_counts.get) if dept_counts else 'N/A'

    insights = []
    if total_appts == 0:
        insights.append('No appointments were booked in this period.')
    else:
        insights.append(f'{total_appts} appointment(s) were booked, with {checked_in} patient(s) successfully checked in.')
        if no_show_rate > 15:
            insights.append(f'No-show rate is {no_show_rate}%, which is elevated and may warrant reminder calls or SMS confirmation before appointments.')
        elif no_shows > 0:
            insights.append(f'No-show rate is {no_show_rate}%, within a normal range.')
        else:
            insights.append('No missed appointments (no-shows) were recorded in this period.')
        if cancelled > 0:
            insights.append(f'{cancelled} appointment(s) were cancelled by the patient or reception.')
        if busiest_dept != 'N/A':
            insights.append(f'{busiest_dept} was the busiest department by appointment volume ({dept_counts[busiest_dept]} appointment(s)).')

    if len(new_patients) == 0:
        insights.append('No new patients were registered in this period.')
    else:
        insights.append(f'{len(new_patients)} new patient(s) were registered in this period.')

    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm, leftMargin=2*cm, rightMargin=2*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('TitleStyle', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#0F172A'))
    subtitle_style = ParagraphStyle('SubtitleStyle', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#64748B'))
    heading_style = ParagraphStyle('SectionHeading', parent=styles['Heading2'], fontSize=13, textColor=colors.HexColor('#1D4E89'), spaceBefore=16, spaceAfter=8)
    insight_style = ParagraphStyle('InsightStyle', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor('#0F172A'), spaceAfter=6, leftIndent=10, bulletIndent=0)

    elements = []
    elements.append(Paragraph('Leo HIS &mdash; Reception Report', title_style))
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
        ['Total appointments booked', str(total_appts)],
        ['Patients checked in', str(checked_in)],
        ['No-shows', str(no_shows) + ' (' + str(no_show_rate) + '%)'],
        ['Cancellations', str(cancelled)],
        ['New patient registrations', str(len(new_patients))],
        ['Total patients on record', str(len(all_patients))],
    ]
    summary_table = Table(summary_data, colWidths=[9*cm, 5*cm])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F1F5F9')),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(summary_table)
    elements.append(Spacer(1, 0.6*cm))

    elements.append(Paragraph('Insights &amp; Interpretation', heading_style))
    for point in insights:
        elements.append(Paragraph('&bull; ' + point, insight_style))
    elements.append(Spacer(1, 0.4*cm))

    if status_counts:
        elements.append(Paragraph('Appointment Status Breakdown', heading_style))
        pie = make_pie_chart(status_counts, 'Appointments by status', STATUS_COLORS)
        elements.append(Image(pie, width=8*cm, height=8*cm))
        elements.append(Spacer(1, 0.4*cm))

    if dept_counts:
        elements.append(Paragraph('Appointments by Department', heading_style))
        bar = make_bar_chart(dept_counts, 'Volume by department')
        elements.append(Image(bar, width=13*cm, height=7*cm))
        elements.append(Spacer(1, 0.4*cm))

    if reg_trend:
        elements.append(Paragraph('New Patient Registration Trend', heading_style))
        line = make_line_chart(reg_trend, 'Registrations over the period')
        elements.append(Image(line, width=17*cm, height=6*cm))

    elements.append(Spacer(1, 1*cm))
    elements.append(Paragraph(
        'This report summarizes reception activity for operational review, consistent with standard '
        'outpatient administration practices. Generated automatically by Leo HIS.', subtitle_style))

    doc.build(elements)
    buffer.seek(0)

    filename = 'leo-reception-report-' + period + '-' + datetime.now(TZ).strftime('%Y%m%d') + '.pdf'
    return StreamingResponse(buffer, media_type='application/pdf', headers={'Content-Disposition': 'attachment; filename=' + filename})
