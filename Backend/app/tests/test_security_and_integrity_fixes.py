from datetime import timedelta
from pathlib import Path
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, settings
from app.core.database import Base, get_db
from app.core.donor_database import DonorBase, get_donor_db
from app.core.receiver_database import ReceiverBase, get_receiver_db
from app.core.security import create_refresh_token
from app.core.time_utils import dhaka_today
from app.main import app, limiter
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorProfile
from app.models.user import User
from app.services import notification_service


def _make_memory_engine():
    return create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture()
def isolated_client(monkeypatch):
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
        yield client, MainSession, DonorSession, ReceiverSession

    app.dependency_overrides.clear()
    limiter.enabled = True
    main_eng.dispose()
    donor_eng.dispose()
    receiver_eng.dispose()


def _register_and_login(
    client: TestClient,
    username: str,
    email: str,
    phone: str,
    blood_group: str = "O-",
    first_name: str = "Test",
):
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
    return reg.json(), tokens, {"Authorization": f"Bearer {tokens['access_token']}"}


def test_secret_key_rejects_placeholders_and_env_example_smtp_aligned():
    with pytest.raises(ValidationError):
        Settings(
            ENVIRONMENT="production",
            SECRET_KEY="replace-with-a-random-32-character-secret-key",
        )

    valid = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="a9f3c7e1b5d20486f9a1c3e5d7b90246",
    )
    assert valid.ENVIRONMENT == "production"

    env_example = (Path(__file__).resolve().parents[2] / ".env.example").read_text(
        encoding="utf-8"
    )
    assert "SMTP_USERNAME=" in env_example
    assert "SMTP_FROM_EMAIL=" in env_example
    assert "\nSMTP_USER=" not in env_example


def test_alembic_upgrade_creates_all_main_tables(tmp_path):
    db_file = tmp_path / "alembic_test.db"
    backend_dir = Path(__file__).resolve().parents[2]
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    old_url = settings.DATABASE_URL
    settings.DATABASE_URL = f"sqlite:///{db_file}"
    try:
        command.upgrade(cfg, "head")
    finally:
        settings.DATABASE_URL = old_url

    eng = create_engine(f"sqlite:///{db_file}")
    try:
        insp = inspect(eng)
        tables = set(insp.get_table_names())
        assert {
            "users",
            "blood_requests",
            "donation_records",
            "admin_records",
            "audit_logs",
            "revoked_tokens",
        }.issubset(tables)
        user_cols = {c["name"] for c in insp.get_columns("users")}
        assert "token_version" in user_cols
    finally:
        eng.dispose()


def test_emergency_donors_does_not_reactivate_opted_out_or_inactive(isolated_client):
    client, MainSession, DonorSession, _ = isolated_client
    admin_user, _, admin_headers = _register_and_login(
        client, "adm1", "adm1@test.com", "01700000101"
    )
    client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    donor_user, _, donor_headers = _register_and_login(
        client, "don1", "don1@test.com", "01700000102"
    )
    _, _, viewer_headers = _register_and_login(
        client, "view1", "view1@test.com", "01700000103", "A+"
    )

    old_donation = dhaka_today() - timedelta(days=120)
    app_res = client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Donor One",
            "blood_group": "O-",
            "mobile_number": "01700000102",
            "nid_number": "1990123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
            "last_donation_date": str(old_donation),
        },
    )
    assert app_res.status_code == 201
    app_id = app_res.json()["id"]
    assert (
        client.patch(
            f"/api/v1/admin/donor-applications/{app_id}/review",
            headers=admin_headers,
            json={"decision": "approved", "admin_note": "OK"},
        ).status_code
        == 200
    )

    # Opt out via /users/me; sync_user_profile must propagate is_available=False
    assert (
        client.patch(
            "/api/v1/users/me",
            headers=donor_headers,
            json={"is_available": False, "present_address": "Dhaka"},
        ).status_code
        == 200
    )

    with DonorSession() as ddb:
        prof = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor_user["id"])
            .first()
        )
        assert prof.is_available is False
        assert prof.present_address == "Dhaka"

    # Calling GET /donors/emergency must NOT flip opted-out donor back to available
    emerg = client.get("/api/v1/donors/emergency", headers=viewer_headers).json()
    assert emerg["total_count"] == 0

    # Even if DonorProfile.is_available were True, deactivated User must not be exposed
    with DonorSession() as ddb:
        prof = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor_user["id"])
            .first()
        )
        prof.is_available = True
        ddb.commit()
    with MainSession() as mdb:
        u = mdb.query(User).filter(User.id == donor_user["id"]).first()
        u.is_active = False
        mdb.commit()

    emerg_after_suspend = client.get(
        "/api/v1/donors/emergency", headers=viewer_headers
    ).json()
    assert emerg_after_suspend["total_count"] == 0


def test_review_application_cooldown_sync_and_prevent_cooldown_override(
    isolated_client,
):
    client, _, _, _ = isolated_client
    admin_user, _, admin_headers = _register_and_login(
        client, "adm2", "adm2@test.com", "01700000201"
    )
    client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    _, _, donor_headers = _register_and_login(
        client, "don2", "don2@test.com", "01700000202"
    )

    recent_donation = dhaka_today() - timedelta(days=10)
    app_res = client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Donor Two",
            "blood_group": "O-",
            "mobile_number": "01700000202",
            "nid_number": "1991123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
            "last_donation_date": str(recent_donation),
        },
    )
    app_id = app_res.json()["id"]
    assert (
        client.patch(
            f"/api/v1/admin/donor-applications/{app_id}/review",
            headers=admin_headers,
            json={"decision": "approved", "admin_note": "OK"},
        ).status_code
        == 200
    )

    me = client.get("/api/v1/auth/me", headers=donor_headers).json()
    assert me["last_donation_date"] == str(recent_donation)
    assert me["can_donate_now"] is False
    assert me["is_available"] is False

    # Cannot submit a new donation record while in cooldown
    rec_res = client.post(
        "/api/v1/donation-records/",
        headers=donor_headers,
        json={
            "donation_date": str(dhaka_today()),
            "location": "Clinic",
            "units_donated": 1,
        },
    )
    assert rec_res.status_code == 400

    # Cannot override availability to True while in cooldown
    assert (
        client.patch(
            "/api/v1/donors/me",
            headers=donor_headers,
            json={"is_available": True},
        ).status_code
        == 400
    )
    assert (
        client.patch(
            "/api/v1/users/me",
            headers=donor_headers,
            json={"is_available": True},
        ).status_code
        == 400
    )


def test_no_duplicate_donation_record_or_double_count_on_verify_then_complete(
    isolated_client,
):
    client, MainSession, DonorSession, _ = isolated_client
    admin_user, _, admin_headers = _register_and_login(
        client, "adm3", "adm3@test.com", "01700000301"
    )
    client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    donor_user, _, donor_headers = _register_and_login(
        client, "don3", "don3@test.com", "01700000302"
    )
    _, _, req_headers = _register_and_login(
        client, "req3", "req3@test.com", "01700000303", "A+"
    )

    app_id = client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Donor Three",
            "blood_group": "O-",
            "mobile_number": "01700000302",
            "nid_number": "1992123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
        },
    ).json()["id"]
    client.patch(
        f"/api/v1/admin/donor-applications/{app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "OK"},
    )

    req_id = client.post(
        "/api/v1/blood-requests/",
        headers=req_headers,
        json={
            "patient_name": "Patient Three",
            "patient_age": 30,
            "blood_group": "A+",
            "medical_condition": "surgery",
            "hospital_name": "SBMCH",
            "hospital_address": "Barishal",
            "ward_or_cabin": "Ward 4",
            "units_needed": 1,
            "needed_date": str(dhaka_today() + timedelta(days=2)),
            "urgency": "urgent",
            "contact_person": "Contact Three",
            "contact_phone": "01800000303",
        },
    ).json()["id"]

    # Check PII redaction when unauthenticated vs authenticated (#8)
    anon_list = client.get("/api/v1/blood-requests/").json()
    assert anon_list[0]["contact_phone"] is None
    assert anon_list[0]["ward_or_cabin"] is None
    assert anon_list[0]["permanent_address"] is None
    anon_detail = client.get(f"/api/v1/blood-requests/{req_id}").json()
    assert anon_detail["contact_phone"] is None
    assert anon_detail["ward_or_cabin"] is None
    assert anon_detail["permanent_address"] is None

    auth_detail = client.get(
        f"/api/v1/blood-requests/{req_id}", headers=donor_headers
    ).json()
    assert auth_detail["contact_phone"] == "01800000303"
    assert auth_detail["ward_or_cabin"] == "Ward 4"

    # Pledge first, log record, admin verifies record, THEN requester completes pledge
    pledge_id = client.post(
        f"/api/v1/blood-requests/{req_id}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1},
    ).json()["id"]
    rec_id = client.post(
        "/api/v1/donation-records/",
        headers=donor_headers,
        json={
            "request_id": req_id,
            "donation_date": str(dhaka_today()),
            "location": "SBMCH",
            "units_donated": 1,
        },
    ).json()["id"]

    assert (
        client.patch(
            f"/api/v1/admin/donation-records/{rec_id}/verify",
            headers=admin_headers,
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/blood-requests/pledges/{pledge_id}",
            headers=req_headers,
            json={"status": "completed"},
        ).status_code
        == 200
    )

    with MainSession() as mdb:
        records = (
            mdb.query(DonationRecord)
            .filter(
                DonationRecord.donor_id == donor_user["id"],
                DonationRecord.request_id == req_id,
            )
            .all()
        )
        assert len(records) == 1
    with DonorSession() as ddb:
        prof = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor_user["id"])
            .first()
        )
        assert prof.total_donations == 1


def test_unicode_digit_search_and_auth_hardening(isolated_client, monkeypatch):
    client, _, _, _ = isolated_client
    admin_user, _, admin_headers = _register_and_login(
        client, "adm4", "adm4@test.com", "01700000401"
    )
    client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    _, victim_tokens, victim_headers = _register_and_login(
        client,
        "vic4",
        "vic4@test.com",
        "01700000402",
        first_name="<script>alert(1)</script>",
    )
    _, _, attacker_headers = _register_and_login(
        client, "att4", "att4@test.com", "01700000403"
    )

    # Unicode digit search must not raise 500 (#5)
    for path in (
        "/api/v1/blood-requests/",
        "/api/v1/donors/emergency",
        "/api/v1/admin/users",
        "/api/v1/admin/donors",
        "/api/v1/admin/blood-requests",
        "/api/v1/admin/donation-records",
    ):
        res = client.get(path, headers=admin_headers, params={"search": "²"})
        assert res.status_code == 200, (path, res.text)

    # Malformed sub in refresh token must return 401, not 500 (#9)
    bad_refresh = create_refresh_token({"sub": "²"})
    assert (
        client.post(
            "/api/v1/auth/refresh", json={"refresh_token": bad_refresh}
        ).status_code
        == 401
    )

    # Logout must reject revoking another user's refresh token (#9)
    cross_logout = client.post(
        "/api/v1/auth/logout",
        headers=attacker_headers,
        json={"refresh_token": victim_tokens["refresh_token"]},
    )
    assert cross_logout.status_code == 403

    # Victim's refresh token must still work
    captured = {}

    def fake_send_email(to_email, subject, plain_body, html_body):
        captured["html_body"] = html_body
        captured["plain_body"] = plain_body
        return True

    monkeypatch.setattr(
        notification_service.NotificationService, "send_email", fake_send_email
    )
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "EXPOSE_DEV_TOKENS", True)

    forgot = client.post(
        "/api/v1/auth/forgot-password", json={"email": "vic4@test.com"}
    )
    assert forgot.status_code == 200
    reset_token = forgot.json()["dev_reset_token"]
    assert "<script>" not in captured["html_body"]
    assert "&lt;script&gt;" in captured["html_body"]

    # Password reset must invalidate old access and refresh tokens (#10)
    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewStrongPassword123"},
    )
    assert reset.status_code == 200

    assert client.get("/api/v1/auth/me", headers=victim_headers).status_code == 401
    assert (
        client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": victim_tokens["refresh_token"]},
        ).status_code
        == 401
    )


def test_medium_fixes_validation_pledges_donations_notifications_and_audit(
    isolated_client, monkeypatch
):
    client, MainSession, DonorSession, ReceiverSession = isolated_client
    admin_user, _, admin_headers = _register_and_login(
        client, "adm5", "adm5@test.com", "01700000501"
    )
    assert (
        client.post(
            f"/api/v1/admin/bootstrap/{admin_user['id']}",
            headers={"X-Bootstrap-Secret": "test-secret-123"},
        ).status_code
        == 200
    )

    # (#20) bootstrap_first_admin writes ADMIN_BOOTSTRAPPED audit log
    logs = client.get("/api/v1/admin/audit-logs", headers=admin_headers).json()
    assert any(item["action"] == "ADMIN_BOOTSTRAPPED" for item in logs["items"])

    # (#18) Dead donation history verify endpoint removed
    assert (
        client.patch(
            "/api/v1/donation-records/history/1/verify", headers=admin_headers
        ).status_code
        == 404
    )

    # (#15) Whitespace-only strings fail min_length validation
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "first_name": "   ",
                "last_name": "User",
                "username": "wsuser",
                "email": "ws@test.com",
                "phone": "01700000599",
                "password": "StrongPassword123",
                "blood_group": "O+",
                "present_address": "Dhaka",
                "permanent_address": "Dhaka",
            },
        ).status_code
        == 422
    )

    donor_user, _, donor_headers = _register_and_login(
        client, "don5", "don5@test.com", "01700000502", blood_group="O+"
    )
    _, _, inactive_donor_headers = _register_and_login(
        client, "don5_off", "don5off@test.com", "01700000503", blood_group="O-"
    )
    _, _, req_headers = _register_and_login(
        client, "req5", "req5@test.com", "01700000504", blood_group="O-"
    )

    # (#15) Whitespace-only DonorApplicationCreate fails 422
    assert (
        client.post(
            "/api/v1/donors/apply",
            headers=donor_headers,
            json={
                "full_name": "   ",
                "blood_group": "O+",
                "mobile_number": "01700000502",
                "nid_number": "1993123456789",
                "education_institution": "BU",
                "present_address": "Barishal",
                "permanent_address": "Barishal",
            },
        ).status_code
        == 422
    )

    # (#16) Username updated before approval uses live User.username on DonorProfile
    app_id = client.post(
        "/api/v1/donors/apply",
        headers=donor_headers,
        json={
            "full_name": "Donor Five",
            "blood_group": "O+",
            "mobile_number": "01700000502",
            "nid_number": "1993123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
        },
    ).json()["id"]
    assert (
        client.patch(
            "/api/v1/users/me",
            headers=donor_headers,
            json={"username": "don5_renamed"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/admin/donor-applications/{app_id}/review",
            headers=admin_headers,
            json={"decision": "approved", "admin_note": "OK"},
        ).status_code
        == 200
    )
    with DonorSession() as ddb:
        prof = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor_user["id"])
            .first()
        )
        assert prof.username == "don5_renamed"

    # Approve and then deactivate second donor; (#17) must not receive notifications
    off_app_id = client.post(
        "/api/v1/donors/apply",
        headers=inactive_donor_headers,
        json={
            "full_name": "Inactive Donor",
            "blood_group": "O-",
            "mobile_number": "01700000503",
            "nid_number": "1994123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
        },
    ).json()["id"]
    client.patch(
        f"/api/v1/admin/donor-applications/{off_app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "OK"},
    )
    with MainSession() as mdb:
        inactive_u = mdb.query(User).filter(User.username == "don5_off").first()
        inactive_u.is_active = False
        inactive_id = inactive_u.id
        mdb.commit()

    # (#15) Whitespace-only BloodRequestCreate fails 422
    assert (
        client.post(
            "/api/v1/blood-requests/",
            headers=req_headers,
            json={
                "patient_name": "   ",
                "patient_age": 30,
                "blood_group": "O-",
                "medical_condition": "surgery",
                "hospital_name": "SBMCH",
                "hospital_address": "Barishal",
                "units_needed": 1,
                "needed_date": str(dhaka_today() + timedelta(days=2)),
                "urgency": "urgent",
                "contact_person": "Contact",
                "contact_phone": "01800000504",
            },
        ).status_code
        == 422
    )

    # Create an O- request; (#17) deactivated donor receives no notification
    o_neg_req_id = client.post(
        "/api/v1/blood-requests/",
        headers=req_headers,
        json={
            "patient_name": "Patient Five",
            "patient_age": 30,
            "blood_group": "O-",
            "medical_condition": "surgery",
            "hospital_name": "SBMCH",
            "hospital_address": "Barishal",
            "units_needed": 1,
            "needed_date": str(dhaka_today() + timedelta(days=2)),
            "urgency": "urgent",
            "contact_person": "Contact",
            "contact_phone": "01800000504",
        },
    ).json()["id"]

    with DonorSession() as ddb:
        from app.models.donor_profile import DonorNotification

        notifs_for_inactive = (
            ddb.query(DonorNotification)
            .filter(
                DonorNotification.user_id == inactive_id,
                DonorNotification.blood_request_id == o_neg_req_id,
            )
            .all()
        )
        assert len(notifs_for_inactive) == 0

    # (#14) O+ donor cannot log donation record for O- request (incompatible)
    assert (
        client.post(
            "/api/v1/donation-records/",
            headers=donor_headers,
            json={
                "request_id": o_neg_req_id,
                "donation_date": str(dhaka_today()),
                "location": "SBMCH",
                "units_donated": 1,
            },
        ).status_code
        == 400
    )

    # (#13) DonationRecordCreate uses dhaka_today()
    import app.schemas.donation_record as dr_schema

    monkeypatch.setattr(dr_schema, "dhaka_today", lambda: dhaka_today() + timedelta(days=1))
    future_dhaka = dhaka_today() + timedelta(days=1)
    from app.schemas.donation_record import DonationRecordCreate

    rec_schema = DonationRecordCreate(
        donation_date=future_dhaka,
        location="SBMCH",
        units_donated=1,
    )
    assert rec_schema.donation_date == future_dhaka

    # Create A+ request (compatible with O+ donor)
    a_pos_req_id = client.post(
        "/api/v1/blood-requests/",
        headers=req_headers,
        json={
            "patient_name": "Patient A+",
            "patient_age": 28,
            "blood_group": "A+",
            "medical_condition": "dengue",
            "hospital_name": "SBMCH",
            "hospital_address": "Barishal",
            "units_needed": 2,
            "needed_date": str(dhaka_today() + timedelta(days=2)),
            "urgency": "urgent",
            "contact_person": "Contact",
            "contact_phone": "01800000504",
        },
    ).json()["id"]

    # (#19) Cannot update open request to past needed_date
    assert (
        client.patch(
            f"/api/v1/blood-requests/{a_pos_req_id}",
            headers=req_headers,
            json={"needed_date": str(dhaka_today() - timedelta(days=1))},
        ).status_code
        == 400
    )

    # Pledge 2 units and complete pledge, then verify units_needed cannot be lowered below 2 (#19)
    pledge_id = client.post(
        f"/api/v1/blood-requests/{a_pos_req_id}/pledge",
        headers=donor_headers,
        json={"units_pledged": 2},
    ).json()["id"]
    assert (
        client.patch(
            f"/api/v1/blood-requests/pledges/{pledge_id}",
            headers=req_headers,
            json={"status": "completed"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/blood-requests/{a_pos_req_id}",
            headers=req_headers,
            json={"units_needed": 1},
        ).status_code
        == 400
    )

    # (#12) Cannot complete pledge on a cancelled request
    cancel_req_id = client.post(
        "/api/v1/blood-requests/",
        headers=req_headers,
        json={
            "patient_name": "Cancelled Patient",
            "patient_age": 35,
            "blood_group": "A+",
            "medical_condition": "other",
            "hospital_name": "SBMCH",
            "hospital_address": "Barishal",
            "units_needed": 1,
            "needed_date": str(dhaka_today() + timedelta(days=2)),
            "urgency": "normal",
            "contact_person": "Contact",
            "contact_phone": "01800000504",
        },
    ).json()["id"]

    # Second verified donor pledges to cancel_req_id, then request is cancelled
    _, _, d2_headers = _register_and_login(
        client, "don5b", "don5b@test.com", "01700000505", blood_group="O-"
    )
    d2_app = client.post(
        "/api/v1/donors/apply",
        headers=d2_headers,
        json={
            "full_name": "Donor Five B",
            "blood_group": "O-",
            "mobile_number": "01700000505",
            "nid_number": "1995123456789",
            "education_institution": "BU",
            "present_address": "Barishal",
            "permanent_address": "Barishal",
        },
    ).json()["id"]
    client.patch(
        f"/api/v1/admin/donor-applications/{d2_app}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "OK"},
    )
    p2_id = client.post(
        f"/api/v1/blood-requests/{cancel_req_id}/pledge",
        headers=d2_headers,
        json={"units_pledged": 1},
    ).json()["id"]

    assert (
        client.patch(
            f"/api/v1/blood-requests/{cancel_req_id}",
            headers=req_headers,
            json={"status": "cancelled"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/blood-requests/pledges/{p2_id}",
            headers=req_headers,
            json={"status": "completed"},
        ).status_code
        == 400
    )
    # (#14) Cannot log donation record for a cancelled request
    assert (
        client.post(
            "/api/v1/donation-records/",
            headers=d2_headers,
            json={
                "request_id": cancel_req_id,
                "donation_date": str(dhaka_today()),
                "location": "SBMCH",
                "units_donated": 1,
            },
        ).status_code
        == 400
    )


def test_low_fixes_sorting_normalization_bounds_pruning_and_utc(isolated_client):
    from datetime import datetime, timezone
    from app.core.sqlite_tuning import configure_sqlite_pragmas
    from app.models.audit_log import RevokedToken

    client, MainSession, _, _ = isolated_client

    # (#21) Non-SQLite DBAPI connection is ignored cleanly without calling cursor/PRAGMA
    class DummyConn:
        def cursor(self):
            raise AssertionError("PRAGMA cursor should not run on non-SQLite connections")

    configure_sqlite_pragmas(DummyConn(), None)

    admin_user, _, admin_headers = _register_and_login(
        client, "adm6", "adm6@test.com", "01700000601", blood_group="O+"
    )
    client.post(
        f"/api/v1/admin/bootstrap/{admin_user['id']}",
        headers={"X-Bootstrap-Secret": "test-secret-123"},
    )
    _, _, donor1_headers = _register_and_login(
        client, "don6a", "don6a@test.com", "01700000602", blood_group="O+"
    )
    _, donor2_tokens, donor2_headers = _register_and_login(
        client, "don6b", "don6b@test.com", "01700000603", blood_group="O+"
    )

    for idx, hdrs in enumerate((donor1_headers, donor2_headers), start=1):
        app_id = client.post(
            "/api/v1/donors/apply",
            headers=hdrs,
            json={
                "full_name": f"Donor Six {idx}",
                "blood_group": "O+",
                "mobile_number": f"0170000060{idx + 1}",
                "nid_number": f"199612345678{idx}",
                "education_institution": "BU",
                "present_address": "Rupatoli, Barishal",
                "permanent_address": "Barishal",
            },
        ).json()["id"]
        client.patch(
            f"/api/v1/admin/donor-applications/{app_id}/review",
            headers=admin_headers,
            json={"decision": "approved", "admin_note": "OK"},
        )

    # (#22) Emergency donors sort_by=newest respects sort_order asc vs desc
    asc_donors = client.get(
        "/api/v1/donors/emergency",
        headers=admin_headers,
        params={"sort_by": "newest", "sort_order": "asc"},
    ).json()["donors"]
    desc_donors = client.get(
        "/api/v1/donors/emergency",
        headers=admin_headers,
        params={"sort_by": "newest", "sort_order": "desc"},
    ).json()["donors"]
    assert asc_donors[0]["donor_id"] < asc_donors[1]["donor_id"]
    assert desc_donors[0]["donor_id"] > desc_donors[1]["donor_id"]

    # (#22) Admin blood_group query normalization handles unencoded '+' -> trailing space
    assert (
        client.get(
            "/api/v1/admin/donors",
            headers=admin_headers,
            params={"blood_group": "O "},
        ).json()["total"]
        == 2
    )

    # Create requests with normal, critical, urgent urgencies (donor1 creates an A+ request)
    for urg in ("normal", "critical", "urgent"):
        client.post(
            "/api/v1/blood-requests/",
            headers=donor1_headers,
            json={
                "patient_name": f"Patient {urg}",
                "patient_age": 30,
                "blood_group": "A+",
                "medical_condition": "surgery",
                "hospital_name": "SBMCH",
                "hospital_address": "Rupatoli, Barishal",
                "units_needed": 1,
                "needed_date": str(dhaka_today() + timedelta(days=2)),
                "urgency": urg,
                "contact_person": "Contact",
                "contact_phone": "01800000602",
            },
        )

    # (#22) Semantic urgency sort: desc -> critical, urgent, normal
    urg_desc = client.get(
        "/api/v1/blood-requests/",
        params={"sort_by": "urgency", "sort_order": "desc"},
    ).json()
    assert [r["urgency"] for r in urg_desc] == ["critical", "urgent", "normal"]

    # (#22) Admin blood-requests blood_group normalization
    assert (
        client.get(
            "/api/v1/admin/blood-requests",
            headers=admin_headers,
            params={"blood_group": "A "},
        ).json()["total"]
        == 3
    )

    # (#23) Donor's own requests are excluded from GET /donors/urgent-requests
    own_urgent = client.get(
        "/api/v1/donors/urgent-requests", headers=donor1_headers
    ).json()
    assert own_urgent["count"] == 0
    other_urgent = client.get(
        "/api/v1/donors/urgent-requests", headers=donor2_headers
    ).json()
    assert other_urgent["count"] == 3

    # (#24) Path bounds reject invalid IDs with 422
    assert (
        client.patch(
            "/api/v1/admin/users/0",
            headers=admin_headers,
            json={"is_verified": True},
        ).status_code
        == 422
    )
    assert client.delete("/api/v1/users/0", headers=admin_headers).status_code == 422

    # (#25) Response datetimes include UTC timezone offset
    assert urg_desc[0]["created_at"].endswith(("Z", "+00:00"))

    # (#25) Expired RevokedToken rows are pruned on logout
    with MainSession() as mdb:
        mdb.add(
            RevokedToken(
                jti="expired-test-jti",
                expires_at=datetime.now(timezone.utc) - timedelta(days=1),
            )
        )
        mdb.commit()

    assert (
        client.post(
            "/api/v1/auth/logout",
            headers=donor2_headers,
            json={"refresh_token": donor2_tokens["refresh_token"]},
        ).status_code
        == 200
    )
    with MainSession() as mdb:
        assert (
            mdb.query(RevokedToken)
            .filter(RevokedToken.jti == "expired-test-jti")
            .first()
            is None
        )

