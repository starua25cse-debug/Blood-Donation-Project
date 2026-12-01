from fastapi import APIRouter
from app.api.v1 import admin, auth, blood_requests, donation_records, donors, users

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(donors.router)
api_router.include_router(blood_requests.router)
api_router.include_router(donation_records.router)
api_router.include_router(users.router)
api_router.include_router(admin.router)
