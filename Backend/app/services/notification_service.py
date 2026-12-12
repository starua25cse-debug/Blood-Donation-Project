import html
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List, Optional

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.donor_database import DonorSessionLocal
from app.core.receiver_database import ReceiverSessionLocal
from app.models.donor_profile import DonorNotification, DonorProfile
from app.models.receiver_profile import ReceiverBloodRequest
from app.models.user import User
from app.services.blood_compatibility import BloodCompatibilityService
from app.services.donation_record_service import DonationRecordService

logger = logging.getLogger(__name__)


class NotificationService:
    @staticmethod
    def build_plain_message(req: ReceiverBloodRequest) -> str:
        ward_line = f"Ward / Cabin: {req.ward_or_cabin}\n" if req.ward_or_cabin else ""
        details_line = (
            f"Condition Details: {req.condition_details}\n"
            if req.condition_details
            else ""
        )
        return (
            f"URGENT BLOOD DONATION ALERT [{req.urgency.upper()}]\n"
            f"--------------------------------------------------\n"
            f"Blood Group Needed : {req.blood_group}\n"
            f"Units Needed       : {req.units_needed}\n"
            f"Needed Date        : {req.needed_date}\n"
            f"Patient Name       : {req.patient_name}\n"
            f"Patient Age        : {req.patient_age}\n"
            f"Medical Condition  : {req.medical_condition}\n"
            f"{details_line}"
            f"Hospital           : {req.hospital_name}\n"
            f"Hospital Address   : {req.hospital_address}\n"
            f"{ward_line}"
            f"Contact Person     : {req.contact_person}\n"
            f"Contact Phone      : {req.contact_phone}\n"
            f"--------------------------------------------------\n"
            f"Please respond promptly if you are available to donate."
        )

    @staticmethod
    def build_html_email(
        req: ReceiverBloodRequest, donor_name: Optional[str] = None
    ) -> str:
        greeting_name = html.escape(donor_name or "Donor")
        patient_name = html.escape(req.patient_name)
        blood_group = html.escape(req.blood_group)
        urgency = html.escape(req.urgency.upper())
        condition = html.escape(req.medical_condition)
        hospital_name = html.escape(req.hospital_name)
        hospital_address = html.escape(req.hospital_address)
        contact_person = html.escape(req.contact_person)
        contact_phone = html.escape(req.contact_phone)
        safe_tel = "".join(ch for ch in req.contact_phone if ch.isdigit() or ch == "+")
        needed_date = html.escape(str(req.needed_date))

        ward_row = (
            f"<tr><td style='padding:6px 0;color:#64748b;'>Ward / Cabin:</td>"
            f"<td style='padding:6px 0;font-weight:600;color:#0f172a;'>{html.escape(req.ward_or_cabin)}</td></tr>"
            if req.ward_or_cabin
            else ""
        )
        details_row = (
            f"<tr><td style='padding:6px 0;color:#64748b;'>Details:</td>"
            f"<td style='padding:6px 0;color:#0f172a;'>{html.escape(req.condition_details)}</td></tr>"
            if req.condition_details
            else ""
        )

        badge_bg = "#dc2626" if req.urgency.lower() == "critical" else "#d97706"

        return f"""\
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#991b1b;color:#ffffff;padding:20px 24px;">
      <span style="display:inline-block;background:{badge_bg};color:#ffffff;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;letter-spacing:0.5px;">
        {urgency}
      </span>
      <h2 style="margin:10px 0 4px;font-size:20px;font-weight:700;">
        Urgent {blood_group} Blood Needed
      </h2>
      <p style="margin:0;font-size:13px;color:#fecaca;">
        A patient needs {req.units_needed} unit(s) of {blood_group} blood by {needed_date}.
      </p>
    </div>

    <div style="padding:24px;">
      <p style="margin:0 0 16px;font-size:15px;">
        Hello <strong>{greeting_name}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        Your verified donor profile matches an active blood request. If you are eligible and available, please reach out to the hospital contact below as soon as possible.
      </p>

      <table style="width:100%;border-collapse:collapse;font-size:14px;background:#f8fafc;border-radius:8px;padding:12px;">
        <tr>
          <td style="padding:6px 12px;color:#64748b;width:40%;">Blood Group</td>
          <td style="padding:6px 12px;font-weight:700;color:#b91c1c;">{blood_group} ({req.units_needed} unit(s))</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Patient</td>
          <td style="padding:6px 12px;font-weight:600;color:#0f172a;">{patient_name} (Age: {req.patient_age})</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Medical Condition</td>
          <td style="padding:6px 12px;font-weight:600;color:#0f172a;">{condition}</td>
        </tr>
        {details_row}
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Hospital</td>
          <td style="padding:6px 12px;font-weight:600;color:#0f172a;">{hospital_name}</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Hospital Address</td>
          <td style="padding:6px 12px;color:#0f172a;">{hospital_address}</td>
        </tr>
        {ward_row}
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Needed Date</td>
          <td style="padding:6px 12px;font-weight:600;color:#0f172a;">{needed_date}</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Contact Person</td>
          <td style="padding:6px 12px;font-weight:600;color:#0f172a;">{contact_person}</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;color:#64748b;">Contact Phone</td>
          <td style="padding:6px 12px;font-weight:700;color:#0f172a;">
            <a href="tel:{safe_tel}" style="color:#b91c1c;text-decoration:none;">{contact_phone}</a>
          </td>
        </tr>
      </table>

      <p style="margin:20px 0 0;font-size:12px;color:#64748b;line-height:1.5;">
        You are receiving this alert because you are a verified, available donor on the Blood Donation platform. You can also view this alert inside your Donor Notifications inbox.
      </p>
    </div>
  </div>
</body>
</html>
"""

    @staticmethod
    def send_email(
        to_email: str, subject: str, plain_body: str, html_body: str
    ) -> bool:
        try:
            if not settings.SMTP_HOST or not settings.SMTP_FROM_EMAIL:
                logger.info("SMTP not configured; skipped email to %s", to_email)
                return False

            msg = MIMEMultipart("alternative")
            msg["From"] = settings.SMTP_FROM_EMAIL
            msg["To"] = to_email
            msg["Subject"] = subject.replace("\r", " ").replace("\n", " ").strip()
            msg.attach(MIMEText(plain_body, "plain", "utf-8"))
            msg.attach(MIMEText(html_body, "html", "utf-8"))

            with smtplib.SMTP(
                settings.SMTP_HOST, settings.SMTP_PORT, timeout=10
            ) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls()
                if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return True
        except Exception as exc:  # noqa BLE001
            logger.warning("Failed to send email to %s: %s", to_email, exc)
            return False

    @staticmethod
    def notify_matching_donors_for_request(request_id: int) -> None:
        req_snapshot: dict | None = None
        email_targets: list[dict] = []

        receiver_db = ReceiverSessionLocal()
        donor_db = DonorSessionLocal()
        main_db = SessionLocal()
        try:
            req: Optional[ReceiverBloodRequest] = (
                receiver_db.query(ReceiverBloodRequest)
                .filter(ReceiverBloodRequest.id == request_id)
                .first()
            )
            if not req or req.status != "open":
                return

            compatible_donor_groups = (
                BloodCompatibilityService.get_compatible_donor_groups(req.blood_group)
            )
            query = donor_db.query(DonorProfile).filter(
                DonorProfile.is_verified.is_(True),
                DonorProfile.is_available.is_(True),
                DonorProfile.user_id != req.requester_id,
            )
            if compatible_donor_groups:
                query = query.filter(
                    DonorProfile.blood_group.in_(compatible_donor_groups)
                )

            candidate_donors: List[DonorProfile] = query.all()
            donors = [
                d
                for d in candidate_donors
                if DonationRecordService.get_next_donation_info(d.last_donation_date)[
                    "can_donate_now"
                ]
            ]
            if not donors:
                return

            user_ids = [d.user_id for d in donors]
            active_users = (
                main_db.query(User)
                .filter(User.id.in_(user_ids), User.is_active.is_(True))
                .all()
            )
            email_by_active_user_id = {u.id: u.email for u in active_users}

            plain_message = NotificationService.build_plain_message(req)
            title = (
                f"[{req.urgency.upper()}] {req.blood_group} blood needed at "
                f"{req.hospital_name}"
            )
            safe_hospital = (
                req.hospital_name.replace("\r", " ").replace("\n", " ").strip()
            )
            subject = f"Urgent {req.blood_group} Blood Needed — {safe_hospital}"

            req_snapshot = {
                "id": req.id,
                "blood_group": req.blood_group,
                "urgency": req.urgency,
                "patient_name": req.patient_name,
                "patient_age": req.patient_age,
                "medical_condition": req.medical_condition,
                "hospital_name": req.hospital_name,
                "hospital_address": req.hospital_address,
                "ward_or_cabin": req.ward_or_cabin,
                "units_needed": req.units_needed,
                "needed_date": req.needed_date,
                "contact_person": req.contact_person,
                "contact_phone": req.contact_phone,
                "title": title,
                "plain_message": plain_message,
                "subject": subject,
            }

            for donor in donors:
                if donor.user_id not in email_by_active_user_id:
                    continue
                user_email = email_by_active_user_id.get(donor.user_id)
                html_body = (
                    NotificationService.build_html_email(
                        req, donor_name=donor.full_name
                    )
                    if user_email
                    else ""
                )
                email_targets.append(
                    {
                        "donor_profile_id": donor.id,
                        "user_id": donor.user_id,
                        "email": user_email,
                        "html_body": html_body,
                    }
                )
        finally:
            receiver_db.close()
            donor_db.close()
            main_db.close()

        if not req_snapshot or not email_targets:
            return

        # Perform blocking SMTP calls outside any open DB session/transaction
        for target in email_targets:
            email_ok = False
            if target["email"]:
                email_ok = NotificationService.send_email(
                    to_email=target["email"],
                    subject=req_snapshot["subject"],
                    plain_body=req_snapshot["plain_message"],
                    html_body=target["html_body"],
                )
            target["email_sent"] = email_ok

        write_donor_db = DonorSessionLocal()
        try:
            for target in email_targets:
                notif = DonorNotification(
                    donor_profile_id=target["donor_profile_id"],
                    user_id=target["user_id"],
                    blood_request_id=req_snapshot["id"],
                    title=req_snapshot["title"],
                    blood_group=req_snapshot["blood_group"],
                    urgency=req_snapshot["urgency"],
                    patient_name=req_snapshot["patient_name"],
                    patient_age=req_snapshot["patient_age"],
                    medical_condition=req_snapshot["medical_condition"],
                    hospital_name=req_snapshot["hospital_name"],
                    hospital_address=req_snapshot["hospital_address"],
                    ward_or_cabin=req_snapshot["ward_or_cabin"],
                    units_needed=req_snapshot["units_needed"],
                    needed_date=req_snapshot["needed_date"],
                    contact_person=req_snapshot["contact_person"],
                    contact_phone=req_snapshot["contact_phone"],
                    message=req_snapshot["plain_message"],
                    email_sent=target["email_sent"],
                    is_read=False,
                )
                write_donor_db.add(notif)
            write_donor_db.commit()
        except Exception:
            write_donor_db.rollback()
            logger.exception(
                "Failed to persist donor notifications for request_id=%s", request_id
            )
        finally:
            write_donor_db.close()
