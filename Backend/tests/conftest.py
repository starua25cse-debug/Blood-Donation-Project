import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault(
    "SECRET_KEY", "test-ci-secret-key-32-chars-minimum-0123456789"
)

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.donor_database import DonorBase, get_donor_db
from app.core.receiver_database import ReceiverBase, get_receiver_db
from app.main import app, limiter
from app.services import notification_service


def _make_memory_engine():
    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture()
def isolated_client(monkeypatch):
    """Provide an isolated FastAPI TestClient backed by fresh in-memory main, donor, and receiver SQLite DBs."""
    main_eng = _make_memory_engine()
    donor_eng = _make_memory_engine()
    receiver_eng = _make_memory_engine()

    Base.metadata.create_all(bind=main_eng)
    DonorBase.metadata.create_all(bind=donor_eng)
    ReceiverBase.metadata.create_all(bind=receiver_eng)

    MainSession = sessionmaker(autocommit=False, autoflush=False, bind=main_eng)
    DonorSession = sessionmaker(autocommit=False, autoflush=False, bind=donor_eng)
    ReceiverSession = sessionmaker(
        autocommit=False, autoflush=False, bind=receiver_eng
    )

    def override_get_db():
        db = MainSession()
        try:
            yield db
        finally:
            db.close()

    def override_get_donor_db():
        db = DonorSession()
        try:
            yield db
        finally:
            db.close()

    def override_get_receiver_db():
        db = ReceiverSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_donor_db] = override_get_donor_db
    app.dependency_overrides[get_receiver_db] = override_get_receiver_db

    monkeypatch.setattr(notification_service, "SessionLocal", MainSession)
    monkeypatch.setattr(notification_service, "DonorSessionLocal", DonorSession)
    monkeypatch.setattr(notification_service, "ReceiverSessionLocal", ReceiverSession)
    monkeypatch.setattr(settings, "ADMIN_BOOTSTRAP_SECRET", "test-secret-123")
    limiter.enabled = False

    with TestClient(app) as client:
        yield client, MainSession, DonorSession, ReceiverSession

    app.dependency_overrides.clear()
    limiter.enabled = True
    main_eng.dispose()
    donor_eng.dispose()
    receiver_eng.dispose()


def register_and_login(
    client: TestClient,
    username: str,
    email: str,
    phone: str,
    blood_group: str = "O-",
    first_name: str = "Test",
) -> tuple[dict, dict, dict[str, str]]:
    """Register a user and return (user_json, tokens_json, auth_headers)."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "first_name": first_name,
            "last_name": "User",
            "username": username,
            "email": email,
            "phone": phone,
            "password": "StrongPassword123",
            "blood_group": blood_group,
            "present_address": "Rupatoli, Barishal",
            "permanent_address": "Barishal",
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPassword123"},
    )
    assert login.status_code == 200, login.text
    tokens = login.json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    return reg.json(), tokens, headers


def bootstrap_admin(
    client: TestClient,
    username: str = "admin_guard",
    email: str = "admin_guard@test.com",
    phone: str = "01799000001",
) -> tuple[dict, dict[str, str]]:
    """Register, login, and bootstrap an admin user."""
    admin_user, _, admin_headers = register_and_login(
        client, username=username, email=email, phone=phone, blood_group="O+"
    )
    res = client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    assert res.status_code == 200, res.text
    return admin_user, admin_headers


def submit_and_approve_donor(
    client: TestClient,
    donor_headers: dict[str, str],
    admin_headers: dict[str, str],
    *,
    full_name: str,
    blood_group: str,
    mobile_number: str,
    nid_number: str,
) -> int:
    """Submit a donor application and approve it as admin; returns application ID."""
    apply_res = client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": full_name,
            "blood_group": blood_group,
            "mobile_number": mobile_number,
            "nid_number": nid_number,
            "education_institution": "University of Barishal",
            "present_address": "Rupatoli, Barishal",
            "permanent_address": "Barishal",
        },
    )
    assert apply_res.status_code == 201, apply_res.text
    app_id = apply_res.json()["id"]
    review_res = client.patch(
        f"/api/v1/admin/donor-applications/{app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "NID verified"},
    )
    assert review_res.status_code == 200, review_res.text
    return app_id
