from fastapi import FastAPI
from app.api.routes.health import router

app = FastAPI(title="ASPRAS Intelligence", version="0.1.0")
app.include_router(router)
