from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.expense import Expense
from app.schemas.expense import ExpenseCreate, ExpenseOut

router = APIRouter(prefix='/expenses', tags=['expenses'])

WRITE_ROLES = ('accounts', 'sys_admin')
VIEW_ROLES = ('accounts', 'sys_admin', 'management')
TZ = ZoneInfo('Africa/Dar_es_Salaam')

CATEGORIES = [
    'Medical Supplies',
    'Pharmaceuticals',
    'Utilities',
    'Salaries & Wages',
    'Maintenance',
    'Equipment',
    'Rent',
    'Transport',
    'Administrative',
    'Other',
]

@router.get('/categories', response_model=List[str])
def list_categories(user: dict = Depends(require_roles(*VIEW_ROLES))):
    return CATEGORIES

@router.post('/', response_model=ExpenseOut)
def record_expense(payload: ExpenseCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*WRITE_ROLES))):
    if payload.category not in CATEGORIES:
        raise HTTPException(status_code=400, detail='Unknown expense category')
    if not payload.description.strip():
        raise HTTPException(status_code=400, detail='Description is required')
    if payload.expense_date > datetime.now(TZ).date():
        raise HTTPException(status_code=400, detail='Expense date cannot be in the future')

    expense = Expense(
        category=payload.category,
        description=payload.description.strip(),
        amount=payload.amount,
        vendor=payload.vendor.strip() if payload.vendor else None,
        expense_date=payload.expense_date,
        recorded_by=user['user_id'],
    )
    db.add(expense)
    db.commit()
    db.refresh(expense)

    event_bus.publish(
        event_type='expense.recorded',
        resource_type='expense',
        resource_id=str(expense.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'category': expense.category, 'amount': float(expense.amount), 'vendor': expense.vendor},
    )

    return expense

@router.get('/', response_model=List[ExpenseOut])
def list_expenses(category: Optional[str] = None, date_from: Optional[date] = None, date_to: Optional[date] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*VIEW_ROLES))):
    query = db.query(Expense)
    if category:
        query = query.filter(Expense.category == category)
    if date_from:
        query = query.filter(Expense.expense_date >= date_from)
    if date_to:
        query = query.filter(Expense.expense_date <= date_to)
    return query.order_by(Expense.expense_date.desc(), Expense.recorded_at.desc()).limit(200).all()
