from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_roles
from app.core.events import event_bus
from app.models.insurance_claim import InsuranceClaim
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.schemas.claims import InsuranceClaimCreate, ClaimResolution, InsuranceClaimOut

router = APIRouter(prefix='/claims', tags=['claims'])

ACCOUNTS_ROLES = ('accounts', 'sys_admin', 'management')
ALLOWED_TRANSITIONS = {
    'submitted': ('approved', 'rejected'),
    'approved': ('paid',),
}

@router.post('/', response_model=InsuranceClaimOut)
def submit_claim(payload: InsuranceClaimCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    claim = InsuranceClaim(**payload.model_dump(), submitted_by=user['user_id'], status='submitted')
    db.add(claim)
    db.commit()
    db.refresh(claim)

    event_bus.publish(
        event_type='claim.submitted',
        resource_type='insurance_claim',
        resource_id=str(claim.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'insurer': claim.insurer, 'amount': float(claim.amount)},
    )

    return claim

@router.get('/', response_model=List[InsuranceClaimOut])
def list_claims(status: Optional[str] = None, patient_id: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    query = db.query(InsuranceClaim)
    if status:
        query = query.filter(InsuranceClaim.status == status)
    if patient_id:
        query = query.filter(InsuranceClaim.patient_id == patient_id)
    return query.order_by(InsuranceClaim.submitted_at.desc()).limit(100).all()

@router.patch('/{claim_id}/resolve', response_model=InsuranceClaimOut)
def resolve_claim(claim_id: str, payload: ClaimResolution, db: Session = Depends(get_db), user: dict = Depends(require_roles(*ACCOUNTS_ROLES))):
    claim = db.query(InsuranceClaim).filter(InsuranceClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail='Claim not found')

    allowed = ALLOWED_TRANSITIONS.get(claim.status, ())
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail='A ' + claim.status + ' claim cannot be moved to ' + payload.status)

    if payload.status == 'rejected' and not (payload.rejection_reason and payload.rejection_reason.strip()):
        raise HTTPException(status_code=400, detail='A rejection reason is required')

    claim.status = payload.status
    claim.rejection_reason = payload.rejection_reason if payload.status == 'rejected' else claim.rejection_reason
    claim.resolved_at = datetime.utcnow()
    claim.resolved_by = user['user_id']

    if payload.status == 'paid' and claim.invoice_id:
        invoice = db.query(Invoice).filter(Invoice.id == claim.invoice_id).first()
        if invoice:
            payment = Payment(
                patient_id=claim.patient_id,
                invoice_id=claim.invoice_id,
                amount=claim.amount,
                method='insurance',
                reference='Claim ' + str(claim.id)[:8],
                status='completed',
                recorded_by=user['user_id'],
            )
            db.add(payment)
            existing = db.query(Payment).filter(Payment.invoice_id == claim.invoice_id, Payment.status == 'completed').all()
            total_paid = sum(float(p.amount) for p in existing) + float(claim.amount)
            invoice.status = 'paid' if total_paid >= float(invoice.total) else 'partially_paid'

    db.commit()
    db.refresh(claim)

    event_bus.publish(
        event_type='claim.' + payload.status,
        resource_type='insurance_claim',
        resource_id=str(claim.id),
        actor_id=user['user_id'],
        actor_role=user['role'],
        payload={'insurer': claim.insurer, 'amount': float(claim.amount), 'status': claim.status},
    )

    return claim
