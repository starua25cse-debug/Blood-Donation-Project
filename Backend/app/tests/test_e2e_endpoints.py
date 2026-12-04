from datetime import timedelta
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.donor_database import DonorBase, get_donor_db
from app.core.receiver_database import ReceiverBase, get_receiver_db
from app.core.time_utils import dhaka_today
from app.main import app, limiter
from app.services import notification_service


def _make_memory_engine():
    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture()
def api_client(monkeypatch):
    main_eng = _make_memory_engine()
    donor_eng = _make_memory_engine()
    receiver_eng = _make_memory_engine()

    Base.metadata.create_all(bind=main_eng)
    DonorBase.metadata.create_all(bind=donor_eng)
    ReceiverBase.metadata.create_all(bind=receiver_eng)

    MainSession = sessionmaker(autocommit=False, autoflush=False, bind=main_eng)
    DonorSession = sessionmaker(autocommit=False, autoflush=False, bind=donor_eng)
    ReceiverSession = sessionmaker(autocommit=False, autoflush=False, bind=receiver_eng)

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
        yield client

    app.dependency_overrides.clear()
    limiter.enabled = True
    main_eng.dispose()
    donor_eng.dispose()
    receiver_eng.dispose()


def _register_and_login(
    client: TestClient, username: str, email: str, phone: str, blood_group: str
):
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "first_name": username.capitalize(),
            "last_name": "Test",
            "username": username,
            "email": email,
            "phone": phone,
            "password": "StrongPassword123",
            "blood_group": blood_group,
            "present_address": "Rupatoli, Barishal",
            "permanent_address": "Barishal",
        },
    )
    assert reg_res.status_code == 201, reg_res.text
    user_data = reg_res.json()

    login_res = client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPassword123"},
    )
    assert login_res.status_code == 200, login_res.text
    tokens = login_res.json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}
    return user_data, tokens, headers


def test_all_website_endpoints_end_to_end(api_client: TestClient):
    assert api_client.get("/").status_code == 200
    assert api_client.get("/health").json()["status"] == "healthy"

    admin_user, _, admin_headers = _register_and_login(
        api_client, "admin_user", "admin@site.com", "01700000001", "O+"
    )
    _, donor_tokens, donor_headers = _register_and_login(
        api_client, "donor_user", "donor@site.com", "01700000002", "O-"
    )
    _, _, receiver_headers = _register_and_login(
        api_client, "receiver_user", "receiver@site.com", "01700000003", "A+"
    )

    boot_res = api_client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    assert boot_res.status_code == 200
    assert (
        len(api_client.get("/api/v1/admin/admins", headers=admin_headers).json()) == 1
    )

    apply_res = api_client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Donor Test",
            "blood_group": "O-",
            "mobile_number": "01700000002",
            "nid_number": "1998123456789",
            "education_institution": "University of Barishal",
            "present_address": "Rupatoli, Barishal",
            "permanent_address": "Barishal",
        },
    )
    assert apply_res.status_code == 201
    app_id = apply_res.json()["id"]

    assert (
        api_client.get(
            "/api/v1/donors/my-application", headers=donor_headers
        ).status_code
        == 200
    )
    assert (
        len(
            api_client.get(
                "/api/v1/admin/donor-applications", headers=admin_headers
            ).json()
        )
        == 1
    )

    review_res = api_client.patch(
        f"/api/v1/admin/donor-applications/{app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "NID verified"},
    )
    assert review_res.status_code == 200

    assert api_client.get("/api/v1/donors/me", headers=donor_headers).status_code == 200
    assert (
        api_client.patch(
            "/api/v1/donors/me",
            headers=donor_headers,
            json={"weight_kg": 68.5},
        ).status_code
        == 200
    )

    emerg = api_client.get(
        "/api/v1/donors/emergency",
        headers=receiver_headers,
        params={
            "search": "Donor",
            "compatible_with": "A+",
            "only_eligible_now": True,
            "sort_by": "full_name",
            "sort_order": "asc",
            "limit": 10,
            "offset": 0,
        },
    ).json()
    assert emerg["total_count"] == 1
    assert emerg["count"] == 1

    needed_day = dhaka_today() + timedelta(days=2)
    req_res = api_client.post(
        "/api/v1/blood-requests/",
        headers=receiver_headers,
        json={
            "patient_name": "Karim Uddin",
            "patient_age": 40,
            "blood_group": "A+",
            "medical_condition": "surgery",
            "hospital_name": "SBMCH",
            "hospital_address": "Band Road, Barishal",
            "units_needed": 1,
            "needed_date": str(needed_day),
            "urgency": "critical",
            "contact_person": "Rafiq",
            "contact_phone": "01811111111",
        },
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    filtered_list = api_client.get(
        "/api/v1/blood-requests/",
        params={
            "search": "Karim",
            "date_from": str(dhaka_today()),
            "date_to": str(dhaka_today() + timedelta(days=5)),
            "sort_by": "patient_name",
            "sort_order": "asc",
            "limit": 10,
            "offset": 0,
        },
    ).json()
    assert len(filtered_list) == 1
    assert filtered_list[0]["id"] == req_id

    assert api_client.get(f"/api/v1/blood-requests/{req_id}").status_code == 200
    assert (
        api_client.patch(
            f"/api/v1/blood-requests/{req_id}",
            headers=receiver_headers,
            json={"notes": "Needed by morning"},
        ).status_code
        == 200
    )

    urgent = api_client.get(
        "/api/v1/donors/urgent-requests", headers=donor_headers
    ).json()
    assert urgent["count"] == 1
    notifs = api_client.get(
        "/api/v1/donors/notifications", headers=donor_headers
    ).json()
    assert len(notifs) == 1
    assert (
        api_client.patch(
            "/api/v1/donors/notifications/read-all", headers=donor_headers
        ).status_code
        == 200
    )

    rec_res = api_client.post(
        "/api/v1/donation-records/",
        headers=donor_headers,
        json={
            "request_id": req_id,
            "donation_date": str(dhaka_today()),
            "location": "SBMCH Blood Bank",
            "units_donated": 1,
        },
    )
    assert rec_res.status_code == 201
    rec_id = rec_res.json()["id"]

    assert (
        len(api_client.get("/api/v1/donation-records/me", headers=donor_headers).json())
        == 1
    )
    assert (
        api_client.get(
            "/api/v1/donation-records/next-eligible-date", headers=donor_headers
        ).status_code
        == 200
    )

    pledge_res = api_client.post(
        f"/api/v1/blood-requests/{req_id}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1, "message": "On my way"},
    )
    assert pledge_res.status_code == 201
    pledge_id = pledge_res.json()["id"]

    assert (
        len(
            api_client.get(
                f"/api/v1/blood-requests/{req_id}/pledges", headers=receiver_headers
            ).json()
        )
        == 1
    )
    assert (
        api_client.patch(
            f"/api/v1/blood-requests/pledges/{pledge_id}",
            headers=receiver_headers,
            json={"status": "completed"},
        ).status_code
        == 200
    )

    assert (
        api_client.patch(
            f"/api/v1/admin/donation-records/{rec_id}/verify", headers=admin_headers
        ).status_code
        == 200
    )
    stats = api_client.get(
        "/api/v1/admin/dashboard/stats", headers=admin_headers
    ).json()
    assert stats["blood_requests"]["fulfilled"] == 1

    extra_req = api_client.post(
        "/api/v1/blood-requests/",
        headers=receiver_headers,
        json={
            "patient_name": "Temp Patient",
            "patient_age": 30,
            "blood_group": "B+",
            "medical_condition": "other",
            "hospital_name": "City Clinic",
            "hospital_address": "Dhaka",
            "units_needed": 1,
            "needed_date": str(needed_day),
            "urgency": "normal",
            "contact_person": "Hasan",
            "contact_phone": "01911111111",
        },
    ).json()
    del_res = api_client.delete(
        f"/api/v1/blood-requests/{extra_req['id']}", headers=receiver_headers
    )
    assert del_res.status_code == 200
    assert (
        api_client.get(f"/api/v1/blood-requests/{extra_req['id']}").status_code == 404
    )

    assert (
        api_client.patch(
            "/api/v1/users/me",
            headers=receiver_headers,
            json={"first_name": "Updated"},
        ).status_code
        == 200
    )
    ref_res = api_client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": donor_tokens["refresh_token"]},
    )
    assert ref_res.status_code == 200
    new_headers = {"Authorization": f"Bearer {ref_res.json()['access_token']}"}

    assert (
        api_client.post("/api/v1/auth/logout", headers=new_headers).status_code == 200
    )
    assert api_client.get("/api/v1/auth/me", headers=new_headers).status_code == 401


def test_admin_dashboard_management_and_cleanup_e2e(api_client: TestClient):
    admin_user, _, admin_headers = _register_and_login(
        api_client, "super_admin", "super@site.com", "01710000001", "O+"
    )
    donor_user, _, donor_headers = _register_and_login(
        api_client, "pledge_donor", "pdonor@site.com", "01710000002", "O-"
    )
    receiver_user, _, receiver_headers = _register_and_login(
        api_client, "req_owner", "rowner@site.com", "01710000003", "B+"
    )

    boot = api_client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    assert boot.status_code == 200

    # 1. GET /admin/users with search & pagination
    users_res = api_client.get(
        "/api/v1/admin/users",
        headers=admin_headers,
        params={"search": "pledge_donor", "limit": 10, "offset": 0},
    )
    assert users_res.status_code == 200
    users_payload = users_res.json()
    assert users_payload["total"] == 1
    assert users_payload["items"][0]["id"] == donor_user["id"]

    # 2. Admin self-lockout protection (cannot deactivate or demote self)
    assert (
        api_client.patch(
            f"/api/v1/admin/users/{admin_user['id']}",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 400
    )
    assert (
        api_client.patch(
            f"/api/v1/admin/users/{admin_user['id']}",
            headers=admin_headers,
            json={"role": "user"},
        ).status_code
        == 400
    )

    # 3. Promote and demote another user
    promo_res = api_client.post(
        f"/api/v1/admin/promote/{receiver_user['id']}",
        headers=admin_headers,
    )
    assert promo_res.status_code == 200
    assert (
        len(api_client.get("/api/v1/admin/admins", headers=admin_headers).json()) == 2
    )

    demote_res = api_client.patch(
        f"/api/v1/admin/users/{receiver_user['id']}",
        headers=admin_headers,
        json={"role": "user"},
    )
    assert demote_res.status_code == 200
    assert demote_res.json()["role"] == "user"
    assert (
        len(api_client.get("/api/v1/admin/admins", headers=admin_headers).json()) == 1
    )

    # 4. Suspend and reactivate user
    suspend_res = api_client.patch(
        f"/api/v1/admin/users/{receiver_user['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert suspend_res.status_code == 200
    assert (
        api_client.get("/api/v1/auth/me", headers=receiver_headers).status_code == 401
    )

    reactivate_res = api_client.patch(
        f"/api/v1/admin/users/{receiver_user['id']}",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert reactivate_res.status_code == 200
    assert (
        api_client.get("/api/v1/auth/me", headers=receiver_headers).status_code == 200
    )

    # 5. Donor application rejection requires admin_note, then approval works
    app_res = api_client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Pledge Donor",
            "blood_group": "O-",
            "mobile_number": "01710000002",
            "nid_number": "1999123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
        },
    )
    assert app_res.status_code == 201
    app_id = app_res.json()["id"]

    bad_reject = api_client.patch(
        f"/api/v1/admin/donor-applications/{app_id}/review",
        headers=admin_headers,
        json={"decision": "rejected", "admin_note": "   "},
    )
    assert bad_reject.status_code == 422

    approve_res = api_client.patch(
        f"/api/v1/admin/donor-applications/{app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "Documents verified"},
    )
    assert approve_res.status_code == 200

    # 6. GET /admin/donors directory
    donors_dir = api_client.get("/api/v1/admin/donors", headers=admin_headers).json()
    assert donors_dir["total"] == 1
    assert donors_dir["items"][0]["user_id"] == donor_user["id"]

    # 7. Create blood request, pledge, log donation record, inspect admin endpoints
    needed_day = dhaka_today() + timedelta(days=3)
    req_res = api_client.post(
        "/api/v1/blood-requests/",
        headers=receiver_headers,
        json={
            "patient_name": "Salma Begum",
            "patient_age": 35,
            "blood_group": "B+",
            "medical_condition": "dengue",
            "hospital_name": "Barishal Sadar Hospital",
            "hospital_address": "Hospital Road, Barishal",
            "units_needed": 2,
            "needed_date": str(needed_day),
            "urgency": "urgent",
            "contact_person": "Kamal",
            "contact_phone": "01822222222",
        },
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    admin_reqs = api_client.get(
        "/api/v1/admin/blood-requests", headers=admin_headers
    ).json()
    assert admin_reqs["total"] == 1
    assert admin_reqs["items"][0]["id"] == req_id

    expire_res = api_client.post(
        "/api/v1/admin/maintenance/expire-requests", headers=admin_headers
    )
    assert expire_res.status_code == 200
    assert expire_res.json()["expired_count"] == 0

    rec_res = api_client.post(
        "/api/v1/donation-records/",
        headers=donor_headers,
        json={
            "request_id": req_id,
            "donation_date": str(dhaka_today()),
            "location": "Sadar Hospital",
            "units_donated": 1,
        },
    )
    assert rec_res.status_code == 201

    admin_recs = api_client.get(
        "/api/v1/admin/donation-records",
        headers=admin_headers,
        params={"verified": False},
    ).json()
    assert admin_recs["total"] == 1
    assert admin_recs["items"][0]["donor_username"] == "pledge_donor"

    pledge_res = api_client.post(
        f"/api/v1/blood-requests/{req_id}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1, "message": "Coming now"},
    )
    assert pledge_res.status_code == 201

    # 8. Permanent user deletion cleans up orphaned pledges in receiver_db
    del_user_res = api_client.delete(
        f"/api/v1/users/{donor_user['id']}", headers=admin_headers
    )
    assert del_user_res.status_code == 200

    pledges_after_delete = api_client.get(
        f"/api/v1/blood-requests/{req_id}/pledges", headers=receiver_headers
    ).json()
    assert len(pledges_after_delete) == 0

    # 9. Audit logs recorded all admin actions
    logs_res = api_client.get("/api/v1/admin/audit-logs", headers=admin_headers).json()
    assert logs_res["total"] >= 5
    actions = {item["action"] for item in logs_res["items"]}
    assert "USER_PROMOTED_TO_ADMIN" in actions
    assert "ADMIN_USER_UPDATED" in actions
    assert "USER_PERMANENTLY_DELETED" in actions
