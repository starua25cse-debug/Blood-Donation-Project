# LifeDrop — Blood Donation & Emergency Assistance Platform

A full-stack web application connecting voluntary blood donors with patients and hospitals in real time. Built with **FastAPI**, **React**, **TypeScript**, and a **multi-database architecture** (PostgreSQL/Neon in production, SQLite with WAL tuning for local development), featuring automated 90-day donation cooldown enforcement, ABO/Rh blood compatibility matching, role-based access control, in-app & SMTP notifications, and PII protection.

---

## ✨ Key Features

### 🛡️ Security, Authentication & Email Verification
- **Account Signup & Login:** User registration (`POST /api/v1/auth/register`) and OAuth2 password login (`POST /api/v1/auth/login`) with Pydantic v2 validation.
- **JWT Access & Refresh Token Rotation:** Short-lived access tokens paired with rotating refresh tokens (`POST /api/v1/auth/refresh`) backed by a database token blacklist (`revoked_tokens`) and `token_version` checks on logout (`POST /api/v1/auth/logout`).
- **Password Reset via Email Token:** `POST /api/v1/auth/forgot-password` issues a 30-minute reset token via background SMTP email (`POST /api/v1/auth/reset-password` invalidates prior sessions).
- **2-Step OTP-Verified Email Update:** `POST /api/v1/users/me/email-change/request` verifies the user's current password and emails a 6-digit OTP (HMAC-SHA256 hashed, 10-minute TTL, max 5 attempts); `POST /api/v1/users/me/email-change/confirm` updates the account email, increments `token_version`, and writes an audit log entry.

### 🔍 Emergency Donor Directory & Blood Compatibility
- **Verified Emergency Donor Directory:** Authenticated search and filtering (`GET /api/v1/donors/emergency`) by blood group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`), compatible patient blood group (`compatible_with`), area/institution, immediate eligibility (`only_eligible_now`), and sort order.
- **ABO/Rh Blood Compatibility Matching:** Matches compatible donors to patients using standard ABO/Rh transfusion rules and surfaces compatible open requests for verified donors (`GET /api/v1/donors/urgent-requests`), paired with an interactive frontend compatibility checker.
- **Automated 90-Day Cooldown Engine:** Calibrated to `Asia/Dhaka` time (`dhaka_today`), computing `next_eligible_date`, `can_donate_now`, and `days_remaining` from `last_donation_date` across user, donor, and donation record workflows.

### 🏥 Blood Requests & Pledge Lifecycle
- **Urgency-Prioritized Requests:** Create, filter, sort, and manage `normal`, `urgent`, and `critical` blood requests (`/api/v1/blood-requests`) with hospital details, required units, and needed dates.
- **Donor Pledge & Fulfillment Workflow:** Verified donors can pledge units to open requests (`POST /api/v1/blood-requests/{request_id}/pledge`), list pledges, and update pledge statuses (`PATCH /api/v1/blood-requests/pledges/{pledge_id}`) with cooldown/duplicate safeguards and cross-database sync.
- **Unauthenticated PII Masking:** Public browsing of blood requests redacts `contact_phone`, `ward_or_cabin`, and `permanent_address` (`null`) until the visitor signs in.

### 🔔 In-App Notifications & Background Email Alerts
- **In-App Notification Center:** Donor notification endpoints (`GET /api/v1/donors/notifications`, `/unread-count`, `PATCH /api/v1/donors/notifications/read-all`, `PATCH /api/v1/donors/notifications/{id}/read`) power an unread-count badge (`X-Unread-Count`), admin application decision notes, and mark-as-read controls.
- **Non-Blocking SMTP Alerts:** FastAPI `BackgroundTasks` dispatches email notifications for password resets, email-change OTPs, donor application approvals/rejections, new matching blood requests, and incoming donor pledges.

### 🛠️ Admin Control Panel & Audit Logging
- **Admin Governance:** Role-guarded `/admin` routes for reviewing donor applications (`PATCH /api/v1/admin/donor-applications/{id}/review`), inspecting cross-database user profiles (`GET /api/v1/admin/users/{id}/details`), updating roles/active/verification states (`PATCH /api/v1/admin/users/{id}`), promoting admins, verifying self-logged donation records (`PATCH /api/v1/admin/donation-records/{id}/verify`), and expiring past-due blood requests (`POST /api/v1/admin/maintenance/expire-requests`).
- **First-Admin Bootstrap & Audit Trail:** Initial admin creation via `X-Bootstrap-Secret` (`POST /api/v1/admin/bootstrap/{user_id}`) and immutable administrative audit logging (`GET /api/v1/admin/audit-logs`).

---

## 🏗️ Tech Stack & Deployment Architecture

| Layer | Technologies & Hosting |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, TanStack React Query, React Hook Form, Zod, Axios — deployed on **Vercel** |
| **Backend** | Python 3.12+, FastAPI, SQLAlchemy, Pydantic v2, Alembic, SlowAPI, Passlib (bcrypt), PyJWT — deployed on **Render** |
| **Databases** | Multi-database **PostgreSQL (Neon)** in production; **SQLite with WAL tuning** (`blood_donation.db`, `donors.db`, `receivers.db`) for local development |
| **Testing & Checks** | Pytest (`Backend/tests`), TypeScript compiler (`tsc -b`), Vite production build (`npm --prefix Frontend run build`) |

---

## 🧭 Frontend Routes

- **Public:** `/`, `/about`, `/requests`, `/donors`
- **Guest-Only Auth:** `/login`, `/signup`, `/forgot-password`
- **Protected User Dashboard (`/dashboard`):** `/dashboard`, `/dashboard/donor-apply`, `/dashboard/donations`, `/dashboard/profile`
- **Protected Admin Panel (`/admin`):** `/admin`, `/admin/applications`, `/admin/users`, `/admin/donors`, `/admin/audit-logs`

---

## 📂 Project Structure

```text
Blood-Donation-Project/
├── Backend/
│   ├── alembic/                # Database migration environment & versions
│   ├── app/
│   │   ├── api/v1/             # REST routers & dependencies (auth, users, donors, blood_requests, donation_records, admin, deps)
│   │   ├── core/               # Config settings, JWT security, multi-DB engines, SQLite tuning, Dhaka time utils
│   │   ├── models/             # SQLAlchemy ORM models across main, donor, and receiver databases
│   │   ├── schemas/            # Pydantic request/response validation schemas
│   │   ├── services/           # Business logic, cross-DB synchronization, compatibility & SMTP services
│   │   └── main.py             # FastAPI application entrypoint & lifespan hooks
│   ├── tests/                  # Automated unit and end-to-end API test suites
│   ├── .env.example            # Environment variable template
│   └── requirements.txt        # Python dependencies
├── Frontend/
│   ├── src/
│   │   ├── api/                # Axios client with automatic token refresh & error parsing
│   │   ├── components/         # Reusable UI primitives, layouts, drawers, route guards, compatibility checker
│   │   ├── context/            # Authentication state provider
│   │   ├── pages/              # Public, Auth, User Dashboard, and Admin pages
│   │   ├── types/              # TypeScript interfaces aligned with backend schemas
│   │   └── utils/              # Timezone-safe date helpers & blood compatibility logic
│   └── package.json            # Frontend dependencies & scripts
└── .gitignore
```

---

## 🚀 Local Setup

### 1. Backend Setup (FastAPI)

From the repository root:

```bash
cd Backend
python -m venv .venv
```

Activate the virtual environment:
- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies and configure environment variables:

```bash
pip install -r requirements.txt
cp .env.example .env
```

> On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Edit `Backend/.env` and set strong secrets (for example, `python -c "import secrets; print(secrets.token_urlsafe(48))"`):
- `ENVIRONMENT=development`
- `SECRET_KEY` — random secret used to sign JWTs and hash OTPs
- `ADMIN_BOOTSTRAP_SECRET` — secret header value (`X-Bootstrap-Secret`) for bootstrapping the initial admin
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_TLS`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` — optional SMTP credentials for outgoing emails

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload
```

### 2. Frontend Setup (React + Vite)

In a separate terminal from the repository root:

```bash
cd Frontend
npm install
npm run dev
```

---

## 🧪 Running Tests & Build Verification

From the repository root:

```bash
# Backend API & unit test suite (with Backend virtualenv activated)
pytest Backend/tests

# Frontend TypeScript & Vite production build check
npm --prefix Frontend run build
```
