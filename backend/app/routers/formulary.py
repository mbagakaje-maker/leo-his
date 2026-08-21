from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List, Optional

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rbac import require_roles
from app.models.formulary_item import FormularyItem
from app.schemas.formulary import FormularyItemOut, FormularyItemCreate

router = APIRouter(prefix='/formulary', tags=['formulary'])

@router.get('/', response_model=List[FormularyItemOut])
def list_formulary(search: Optional[str] = None, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    query = db.query(FormularyItem)
    if search:
        query = query.filter(FormularyItem.name.ilike('%' + search + '%'))
    return query.order_by(FormularyItem.name).limit(20).all()

@router.post('/', response_model=FormularyItemOut)
def add_formulary_item(payload: FormularyItemCreate, db: Session = Depends(get_db), user: dict = Depends(require_roles('pharmacist', 'sys_admin'))):
    item = FormularyItem(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item

@router.post('/seed')
def seed_formulary(db: Session = Depends(get_db), user: dict = Depends(require_roles('sys_admin'))):
    existing = db.query(FormularyItem).count()
    if existing > 0:
        return {'status': 'already seeded', 'count': existing}

    seed_data = [
        {'name': 'Amoxicillin 500mg', 'generic_name': 'Amoxicillin', 'drug_class': 'Penicillin antibiotic', 'common_allergy_class': 'penicillin'},
        {'name': 'Paracetamol 500mg', 'generic_name': 'Acetaminophen', 'drug_class': 'Analgesic/Antipyretic', 'common_allergy_class': None},
        {'name': 'Ibuprofen 400mg', 'generic_name': 'Ibuprofen', 'drug_class': 'NSAID', 'common_allergy_class': 'nsaid'},
        {'name': 'Ciprofloxacin 500mg', 'generic_name': 'Ciprofloxacin', 'drug_class': 'Fluoroquinolone antibiotic', 'common_allergy_class': 'fluoroquinolone'},
        {'name': 'Metronidazole 400mg', 'generic_name': 'Metronidazole', 'drug_class': 'Antibiotic/Antiprotozoal', 'common_allergy_class': None},
        {'name': 'Diazepam 5mg', 'generic_name': 'Diazepam', 'drug_class': 'Benzodiazepine', 'common_allergy_class': None, 'is_controlled': 'yes'},
        {'name': 'Omeprazole 20mg', 'generic_name': 'Omeprazole', 'drug_class': 'Proton pump inhibitor', 'common_allergy_class': None},
        {'name': 'Salbutamol Inhaler', 'generic_name': 'Salbutamol', 'drug_class': 'Bronchodilator', 'common_allergy_class': None},
        {'name': 'Artemether/Lumefantrine', 'generic_name': 'Coartem', 'drug_class': 'Antimalarial', 'common_allergy_class': None},
        {'name': 'Chlorpheniramine 4mg', 'generic_name': 'Chlorpheniramine', 'drug_class': 'Antihistamine', 'common_allergy_class': None},
    ]
    for item_data in seed_data:
        db.add(FormularyItem(**item_data))
    db.commit()
    return {'status': 'seeded', 'count': len(seed_data)}
