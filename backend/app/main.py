from fastapi import FastAPI

app = FastAPI(title="Leo HIS API", version="0.1.0")

@app.get("/")
def read_root():
    return {"status": "ok", "message": "Leo HIS API is running"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}
