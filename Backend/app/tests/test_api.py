from datetime import date, timedelta
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.main import app
from app.models.admin_record import AdminRecord
from app.models.donation_record import DonationRecord
from app.models.donor_profile import DonorApplication, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest, ReceiverProfile
from app.models.user import User
from app.schemas.blood_request import BloodRequestCreate
from app.schemas.donation_record import DonationRecordCreate
from app.schemas.donor import DonorApplicationCreate, DonorApplicationReview
from app.schemas.user import UserProfileUpdate, UserRegister
from app.services.admin_service import AdminService
from app.services.auth_service import AuthService
from app.services.blood_compatibility import BloodCompatibilityService
from app.services.blood_request_service import BloodRequestService
from app.services.donation_record_service import DonationRecordService
from app.services.donor_service import DonorService
from app.services.user_service import UserService

client = TestClient(app)


@pytest.fixture()
def test_db():
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}
    )
    for model in (
        User,
        AdminRecord,
        DonorProfile,
        DonorApplication,
        ReceiverProfile,
        ReceiverBloodRequest,
        DonationRecord,
    ):
        model.__table__.metadata.create_all(bind=engine)

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        engine.dispose()


def _create_sample_user(
    db,
    username="alice",
    email="alice@example.com",
    phone="01711111111",
    blood_group="O+",
):
    payload = UserRegister(
        first_name="Alice",
        last_name="Rahman",
        username=username,
        email=email,
        phone=phone,
        password="StrongPassword123",
        blood_group=blood_group,
        present_address="Dhanmondi, Dhaka",
        permanent_address="Barishal",
    )
    return AuthService.register(db, payload)


def test_root_and_health():
    res_root = client.get("/")
    assert res_root.status_code == 200
    assert res_root.json()["status"] == "ok"

    res_health = client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "healthy"


def test_blood_compatibility_service():
    compatible = BloodCompatibilityService.get_compatible_donor_groups("AB+")
    assert "O-" in compatible
    assert "AB+" in compatible


def test_username_rejects_email_format():
    with pytest.raises(ValidationError):
        UserRegister(
            first_name="Fake",
            last_name="User",
            username="victim@example.com",
            email="attacker@example.com",
            phone="01799999999",
            password="StrongPassword123",
            blood_group="O+",
            present_address="Dhaka",
            permanent_address="Dhaka",
        )


def test_password_hashing_and_jwt_types():
    raw = "MySecretPass@2026"
    hashed = hash_password(raw)
    assert hashed != raw
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPass", hashed) is False

    access = create_access_token({"sub": "1"})
    refresh = create_refresh_token({"sub": "1"})

    access_payload = decode_token(access, expected_type="access")
    assert access_payload is not None
    assert access_payload["sub"] == "1"
    assert "jti" in access_payload

    assert decode_token(refresh, expected_type="access") is None
    assert decode_token(refresh, expected_type="refresh") is not None


def test_register_login_null_safety_and_duplicate_profile_update(test_db):
    user1 = _create_sample_user(
        test_db, username="donor1", email="d1@test.com", phone="01700000001"
    )
    _create_sample_user(
        test_db, username="donor2", email="d2@test.com", phone="01700000002"
    )

    tokens = AuthService.login(test_db, "donor1", "StrongPassword123")
    assert "access_token" in tokens
    assert "refresh_token" in tokens

    # Sending explicit None for non-nullable fields should not crash with 500
    updated = UserService.update_user_profile(
        test_db,
        user1,
        UserProfileUpdate(first_name=None, is_available=None),
    )
    assert updated.first_name == "Alice"

    with pytest.raises(HTTPException) as exc:
        UserService.update_user_profile(
            test_db,
            user1,
            UserProfileUpdate(username="donor2"),
        )
    assert exc.value.status_code == 400


def test_donor_application_approval_and_verification_sync(test_db):
    admin = _create_sample_user(
        test_db, username="admin1", email="admin@test.com", phone="01700000010"
    )
    AdminService.promote_user_to_admin(test_db, test_db, admin.id, admin)

    applicant = _create_sample_user(
        test_db, username="karim", email="karim@test.com", phone="01700000011"
    )
    app_obj = DonorService.submit_application(
        test_db,
        applicant,
        DonorApplicationCreate(
            full_name="Karim Ahmed",
            blood_group="O+",
            mobile_number="01700000011",
            nid_number="1995123456789",
            education_institution="University of Barishal",
            present_address="Rupatoli, Barishal",
            permanent_address="Barishal",
        ),
    )
    assert app_obj.status == "pending"

    DonorService.review_application(
        test_db,
        app_obj.id,
        admin,
        DonorApplicationReview(decision="approved", admin_note="Verified NID"),
        db=test_db,
    )
    test_db.refresh(applicant)
    assert applicant.is_verified is True

    # Verified donors cannot change blood group directly
    with pytest.raises(HTTPException) as exc:
        UserService.update_user_profile(
            test_db,
            applicant,
            UserProfileUpdate(blood_group="O-"),
            donor_db=test_db,
        )
    assert exc.value.status_code == 400

    profile = DonorService.get_verified_donor_profile(test_db, applicant.id)
    assert profile is not None
    assert profile.is_verified is True


def test_blood_request_listing_and_admin_verified_cooldown(test_db):
    requester = _create_sample_user(
        test_db,
        username="req1",
        email="req@test.com",
        phone="01700000020",
        blood_group="A+",
    )
    donor = _create_sample_user(
        test_db,
        username="don_a",
        email="dona@test.com",
        phone="01700000021",
        blood_group="O-",
    )
    donor.is_verified = True
    test_db.add(donor)
    test_db.commit()
    test_db.add(
        DonorProfile(
            user_id=donor.id,
            full_name="Alice Rahman",
            username=donor.username,
            blood_group="O-",
            is_verified=True,
            is_available=True,
        )
    )
    test_db.commit()

    req = BloodRequestService.create_request(
        test_db,
        requester,
        BloodRequestCreate(
            patient_name="Rahim Uddin",
            patient_age=45,
            blood_group="A+",
            medical_condition="surgery",
            hospital_name="Sher-e-Bangla Medical College Hospital",
            hospital_address="Band Road, Barishal",
            units_needed=2,
            needed_date=date.today() + timedelta(days=1),
            urgency="urgent",
            contact_person="Sajib",
            contact_phone="01811111111",
        ),
    )

    open_list = BloodRequestService.list_requests(test_db, status_filter="open")
    assert len(open_list) == 1
    assert open_list[0].id == req.id

    record = DonationRecordService.create_record(
        test_db,
        donor,
        DonationRecordCreate(
            request_id=req.id,
            donation_date=date.today(),
            location="SBMCH Blood Bank",
            units_donated=1,
        ),
        donor_db=test_db,
        receiver_db=test_db,
    )
    # Cooldown applies only after admin verification
    AdminService.verify_donation_record(test_db, record.id, donor_db=test_db)
    test_db.refresh(donor)

    info = DonationRecordService.get_next_donation_info(donor.last_donation_date)
    assert info["can_donate_now"] is False
    assert info["days_remaining"] == 90
