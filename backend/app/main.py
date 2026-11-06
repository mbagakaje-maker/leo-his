from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from sqlalchemy import text
from app.core.database import engine
from app.core.events import event_bus
from app.core.audit import log_event_to_audit
from app.routers import (
    auth, test_rbac, patients, appointments, users, audit, reports, encounters, observations, orders,
    reception_reports, inventory, medications, formulary, labs, inpatient, radiology, billing, claims,
    expenses, finance_reports, supply_stock, supply_orders, supply_insights, hr_staff, hr_leave, hr_attendance,
)

app = FastAPI(title="Leo HIS API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

event_bus.subscribe("*", log_event_to_audit)

app.include_router(auth.router)
app.include_router(test_rbac.router)
app.include_router(patients.router)
app.include_router(appointments.router)
app.include_router(users.router)
app.include_router(audit.router)
app.include_router(reports.router)
app.include_router(encounters.router)
app.include_router(observations.router)
app.include_router(orders.router)
app.include_router(reception_reports.router)
app.include_router(inventory.router)
app.include_router(medications.router)
app.include_router(formulary.router)
app.include_router(labs.router)
app.include_router(inpatient.router)
app.include_router(radiology.router)
app.include_router(billing.router)
app.include_router(claims.router)
app.include_router(expenses.router)
app.include_router(finance_reports.router)
app.include_router(supply_stock.router)
app.include_router(supply_orders.router)
app.include_router(supply_insights.router)
app.include_router(hr_staff.router)
app.include_router(hr_leave.router)
app.include_router(hr_attendance.router)

@app.get("/")
def read_root():
    return {"status": "ok", "message": "Leo HIS API is running"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}

@app.get("/health/db")
def db_health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception as e:
        return {"status": "unhealthy", "database": "disconnected", "error": str(e)}
