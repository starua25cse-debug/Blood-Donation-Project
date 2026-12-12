from datetime import timedelta

from app.core.time_utils import dhaka_today
from app.models.donor_profile import DonorNotification, DonorProfile
from app.models.receiver_profile import BloodRequestPledge

from conftest import bootstrap_admin, register_and_login, submit_and_approve_donor


def _create_blood_request(
    client,
    headers: dict[str, str],
    *,
    patient_name: str = "Patient One",
    blood_group: str = "A+",
    units_needed: int = 2,
    phone: str = "01811000001",
) -> dict:
    res = client.post(
        "/api/v1/blood-requests/",
        headers=headers,
        json={
            "patient_name": patient_name,
            "patient_age": 38,
            "blood_group": blood_group,
            "medical_condition": "surgery",
            "hospital_name": "SBMCH",
            "hospital_address": "Band Road, Barishal",
            "units_needed": units_needed,
            "needed_date": str(dhaka_today() + timedelta(days=2)),
            "urgency": "urgent",
            "contact_person": "Attendant",
            "contact_phone": phone,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_duplicate_donor_application_blocking_and_review_notifications(
    isolated_client,
):
    client, _, DonorSession, _ = isolated_client
    _, admin_headers = bootstrap_admin(client)
    applicant, _, applicant_headers = register_and_login(
        client,
        username="applicant1",
        email="applicant1@test.com",
        phone="01711000101",
        blood_group="O-",
    )

    app_payload = {
        "full_name": "Applicant One",
        "blood_group": "O-",
        "mobile_number": "01711000101",
        "nid_number": "1999111111111",
        "education_institution": "University of Dhaka",
        "present_address": "Dhanmondi, Dhaka",
        "permanent_address": "Dhaka",
    }

    first_apply = client.post(
        "/api/v1/donors/apply", headers=applicant_headers, json=app_payload
    )
    assert first_apply.status_code == 201, first_apply.text
    first_app_id = first_apply.json()["id"]

    # Duplicate submission while pending must return 400
    dup_pending = client.post(
        "/api/v1/donors/apply", headers=applicant_headers, json=app_payload
    )
    assert dup_pending.status_code == 400

    # Admin rejects application -> DonorNotification created for applicant
    reject_res = client.patch(
        f"/api/v1/admin/donor-applications/{first_app_id}/review",
        headers=admin_headers,
        json={"decision": "rejected", "admin_note": "NID photo unreadable"},
    )
    assert reject_res.status_code == 200, reject_res.text

    with DonorSession() as ddb:
        notifs = (
            ddb.query(DonorNotification)
            .filter(DonorNotification.user_id == applicant["id"])
            .order_by(DonorNotification.id.asc())
            .all()
        )
        assert len(notifs) == 1
        assert notifs[0].medical_condition == "application_rejected"
        assert "NID photo unreadable" in notifs[0].ward_or_cabin

    # Re-apply after rejection is allowed
    reapply = client.post(
        "/api/v1/donors/apply",
        headers=applicant_headers,
        json={**app_payload, "nid_number": "1999222222222"},
    )
    assert reapply.status_code == 201, reapply.text
    second_app_id = reapply.json()["id"]

    # Admin approves re-application -> DonorNotification created
    approve_res = client.patch(
        f"/api/v1/admin/donor-applications/{second_app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "Verified on retry"},
    )
    assert approve_res.status_code == 200, approve_res.text

    with DonorSession() as ddb:
        notifs = (
            ddb.query(DonorNotification)
            .filter(DonorNotification.user_id == applicant["id"])
            .order_by(DonorNotification.id.asc())
            .all()
        )
        assert len(notifs) == 2
        assert notifs[1].medical_condition == "application_approved"

    # Duplicate submission after approval must return 400
    dup_approved = client.post(
        "/api/v1/donors/apply", headers=applicant_headers, json=app_payload
    )
    assert dup_approved.status_code == 400


def test_90_day_cooldown_cancels_other_pledges_and_blocks_second_donation(
    isolated_client,
):
    client, _, DonorSession, ReceiverSession = isolated_client
    _, admin_headers = bootstrap_admin(client)
    donor_user, _, donor_headers = register_and_login(
        client,
        username="cooldown_donor",
        email="cdonor@test.com",
        phone="01711000201",
        blood_group="O-",
    )
    submit_and_approve_donor(
        client,
        donor_headers,
        admin_headers,
        full_name="Cooldown Donor",
        blood_group="O-",
        mobile_number="01711000201",
        nid_number="1995000000201",
    )

    _, _, req1_headers = register_and_login(
        client,
        username="req_owner_1",
        email="req1@test.com",
        phone="01711000202",
        blood_group="A+",
    )
    _, _, req2_headers = register_and_login(
        client,
        username="req_owner_2",
        email="req2@test.com",
        phone="01711000203",
        blood_group="B+",
    )

    req1 = _create_blood_request(
        client, req1_headers, patient_name="Patient Alpha", blood_group="A+"
    )
    req2 = _create_blood_request(
        client, req2_headers, patient_name="Patient Beta", blood_group="B+"
    )

    pledge1_res = client.post(
        f"/api/v1/blood-requests/{req1['id']}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1, "message": "Heading to ward 1"},
    )
    assert pledge1_res.status_code == 201, pledge1_res.text
    pledge1_id = pledge1_res.json()["id"]

    pledge2_res = client.post(
        f"/api/v1/blood-requests/{req2['id']}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1, "message": "Backup availability"},
    )
    assert pledge2_res.status_code == 201, pledge2_res.text
    pledge2_id = pledge2_res.json()["id"]

    # Completing pledge 1 starts 90-day cooldown and auto-cancels pledge 2
    complete_res = client.patch(
        f"/api/v1/blood-requests/pledges/{pledge1_id}",
        headers=req1_headers,
        json={"status": "completed"},
    )
    assert complete_res.status_code == 200, complete_res.text

    with ReceiverSession() as rdb:
        other_pledge = (
            rdb.query(BloodRequestPledge)
            .filter(BloodRequestPledge.id == pledge2_id)
            .first()
        )
        assert other_pledge is not None
        assert other_pledge.status == "cancelled"

    # Donor cannot pledge again or self-log a donation while in 90-day cooldown
    second_pledge = client.post(
        f"/api/v1/blood-requests/{req2['id']}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1},
    )
    assert second_pledge.status_code == 400

    second_log = client.post(
        "/api/v1/donation-records/",
        headers=donor_headers,
        json={
            "donation_date": str(dhaka_today()),
            "location": "Dhaka Medical",
            "units_donated": 1,
        },
    )
    assert second_log.status_code == 400

    # Admin verification of two pending self-logged records inside 90 days must also block the second
    donor2_user, _, donor2_headers = register_and_login(
        client,
        username="record_donor",
        email="rdonor@test.com",
        phone="01711000204",
        blood_group="O+",
    )
    submit_and_approve_donor(
        client,
        donor2_headers,
        admin_headers,
        full_name="Record Donor",
        blood_group="O+",
        mobile_number="01711000204",
        nid_number="1995000000204",
    )
    rec_a = client.post(
        "/api/v1/donation-records/",
        headers=donor2_headers,
        json={
            "donation_date": str(dhaka_today()),
            "location": "Center A",
            "units_donated": 1,
        },
    )
    rec_b = client.post(
        "/api/v1/donation-records/",
        headers=donor2_headers,
        json={
            "donation_date": str(dhaka_today() - timedelta(days=5)),
            "location": "Center B",
            "units_donated": 1,
        },
    )
    assert rec_a.status_code == 201 and rec_b.status_code == 201

    assert (
        client.patch(
            f"/api/v1/admin/donation-records/{rec_a.json()['id']}/verify",
            headers=admin_headers,
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/admin/donation-records/{rec_b.json()['id']}/verify",
            headers=admin_headers,
        ).status_code
        == 400
    )

    with DonorSession() as ddb:
        prof1 = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor_user["id"])
            .first()
        )
        prof2 = (
            ddb.query(DonorProfile)
            .filter(DonorProfile.user_id == donor2_user["id"])
            .first()
        )
        assert prof1.total_donations == 1
        assert prof2.total_donations == 1


def test_dual_db_suspension_consistency_and_application_approval_guard(
    isolated_client,
):
    client, _, _, _ = isolated_client
    _, admin_headers = bootstrap_admin(client)
    verified_user, _, verified_headers = register_and_login(
        client,
        username="susp_donor",
        email="susp_donor@test.com",
        phone="01711000301",
        blood_group="O-",
    )
    submit_and_approve_donor(
        client,
        verified_headers,
        admin_headers,
        full_name="Suspended Donor",
        blood_group="O-",
        mobile_number="01711000301",
        nid_number="1994000000301",
    )

    _, _, viewer_headers = register_and_login(
        client,
        username="viewer_user",
        email="viewer@test.com",
        phone="01711000302",
        blood_group="A+",
    )

    # Initially visible in both public emergency donors and admin donors
    assert (
        client.get(
            "/api/v1/donors/emergency", headers=viewer_headers
        ).json()["total_count"]
        == 1
    )
    assert (
        client.get("/api/v1/admin/donors", headers=admin_headers).json()["total"]
        == 1
    )

    # Suspending user revokes token and excludes them from both donor directories & stats
    suspend_res = client.patch(
        f"/api/v1/admin/users/{verified_user['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert suspend_res.status_code == 200, suspend_res.text
    assert client.get("/api/v1/auth/me", headers=verified_headers).status_code == 401

    assert (
        client.get(
            "/api/v1/donors/emergency", headers=viewer_headers
        ).json()["total_count"]
        == 0
    )
    assert (
        client.get("/api/v1/admin/donors", headers=admin_headers).json()["total"]
        == 0
    )
    stats = client.get(
        "/api/v1/admin/dashboard/stats", headers=admin_headers
    ).json()
    assert stats["donors"]["total_verified"] == 0

    # Pending application for a suspended user cannot be approved
    pending_user, _, pending_headers = register_and_login(
        client,
        username="susp_applicant",
        email="susp_app@test.com",
        phone="01711000303",
        blood_group="B+",
    )
    pending_app = client.post(
        "/api/v1/donors/apply",
        headers=pending_headers,
        json={
            "full_name": "Suspended Applicant",
            "blood_group": "B+",
            "mobile_number": "01711000303",
            "nid_number": "1994000000303",
            "education_institution": "BUET",
            "present_address": "Dhaka",
            "permanent_address": "Dhaka",
        },
    )
    assert pending_app.status_code == 201, pending_app.text
    pending_app_id = pending_app.json()["id"]

    assert (
        client.patch(
            f"/api/v1/admin/users/{pending_user['id']}",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 200
    )

    approve_suspended = client.patch(
        f"/api/v1/admin/donor-applications/{pending_app_id}/review",
        headers=admin_headers,
        json={"decision": "approved", "admin_note": "Attempted approval"},
    )
    assert approve_suspended.status_code == 400


def test_self_pledge_idor_and_active_pledge_request_guards(isolated_client):
    client, _, _, _ = isolated_client
    _, admin_headers = bootstrap_admin(client)
    _, _, donor_headers = register_and_login(
        client,
        username="owner_donor",
        email="owner@test.com",
        phone="01711000401",
        blood_group="O-",
    )
    submit_and_approve_donor(
        client,
        donor_headers,
        admin_headers,
        full_name="Owner Donor",
        blood_group="O-",
        mobile_number="01711000401",
        nid_number="1993000000401",
    )

    _, _, attacker_headers = register_and_login(
        client,
        username="attacker_user",
        email="attacker@test.com",
        phone="01711000402",
        blood_group="O-",
    )
    submit_and_approve_donor(
        client,
        attacker_headers,
        admin_headers,
        full_name="Second Donor",
        blood_group="O-",
        mobile_number="01711000402",
        nid_number="1993000000402",
    )

    own_req = _create_blood_request(
        client,
        donor_headers,
        patient_name="Self Patient",
        blood_group="A+",
        units_needed=2,
    )
    req_id = own_req["id"]

    # Self-pledge rejected
    self_pledge = client.post(
        f"/api/v1/blood-requests/{req_id}/pledge",
        headers=donor_headers,
        json={"units_pledged": 1},
    )
    assert self_pledge.status_code == 400

    # IDOR update, delete, and pledge-listing rejected for non-owner
    assert (
        client.patch(
            f"/api/v1/blood-requests/{req_id}",
            headers=attacker_headers,
            json={"notes": "IDOR edit"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/blood-requests/{req_id}",
            headers=attacker_headers,
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/blood-requests/{req_id}/pledges",
            headers=attacker_headers,
        ).status_code
        == 403
    )

    # Once an active pledge of 2 units exists, owner cannot lower units_needed or change blood_group
    pledge_res = client.post(
        f"/api/v1/blood-requests/{req_id}/pledge",
        headers=attacker_headers,
        json={"units_pledged": 2},
    )
    assert pledge_res.status_code == 201, pledge_res.text

    assert (
        client.patch(
            f"/api/v1/blood-requests/{req_id}",
            headers=donor_headers,
            json={"units_needed": 1},
        ).status_code
        == 400
    )
    assert (
        client.patch(
            f"/api/v1/blood-requests/{req_id}",
            headers=donor_headers,
            json={"blood_group": "B+"},
        ).status_code
        == 400
    )
