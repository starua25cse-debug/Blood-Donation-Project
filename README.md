# Blood Donation & Emergency Assistance Platform
A full-stack web application connecting voluntary blood donors with patients and hospitals in real time. Built with **FastAPI**, **React**, **TypeScript**, and a **multi-database SQLite architecture**, featuring automated 90-day donation cooldown enforcement, blood group compatibility matching, role-based access control, and PII protection.

---

## ✨ Key Features

### 🔍 Emergency Donor Discovery & Blood Compatibility
- **Public & Authenticated Donor Directory:** Search verified donors by blood group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`), city/location, and immediate availability.
- **Smart Blood Compatibility Matching:** Automatically filters compatible donors for urgent blood requests based on standard ABO/Rh transfusion rules.
- **Automated 90-Day Cooldown Engine:** Tracks `last_donation_date` (calibrated to `Asia/Dhaka` time) and automatically enforces a 90-day medical recovery window before a donor becomes eligible again.

### 🏥 Blood Requests & Pledge Workflow
- **Urgency-Prioritized Requests:** Patients and requesters can create `normal`, `urgent`, or `critical` blood requests with hospital details, required units, and needed dates.
- **Donor Pledge & Fulfillment Lifecycle:** Eligible verified donors can pledge units to open requests; once fulfilled, donation records and donor statistics update automatically without double-counting.
- **Privacy & PII Redaction:** Unauthenticated visitors can browse public blood requests safely while sensitive contact details (`contact_phone`, `ward_or_cabin`, `permanent_address`) remain masked until login.

### 🛡️ Security & Authentication
- **JWT Access & Refresh Token Rotation:** Short-lived access tokens paired with revocable refresh tokens backed by a database token blacklist (`revoked_tokens`).
- **Session Invalidation & Rate Limiting:** Password resets invalidate active sessions, HTML inputs are sanitized against injection, and endpoints are protected with `SlowAPI` rate limiting.
- **Strict Input Validation:** Client-side and Pydantic v2 schema validation with whitespace trimming, timezone-aware date checks, and clean error reporting.

### 🛠️ Admin Governance & Audit Logging
- **Admin Control Panel:** Dedicated dashboard for reviewing and verifying donor applications, managing user roles/status, verifying self-logged donation records, and moderating requests.
- **Immutable Audit Trail:** Records administrative actions (`bootstrap`, role promotions, user updates, verification decisions) for accountability.
- **Email Notifications:** Configurable SMTP alerts for password resets, donor application reviews, pledge updates, and urgent matching requests.

---

## 🏗️ Tech Stack & Architecture

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.12+, FastAPI, SQLAlchemy, Pydantic v2, Alembic, SlowAPI, Passlib (bcrypt), PyJWT |
| **Databases** | Multi-DB SQLite setup with WAL tuning (`blood_donation.db`, `donors.db`, `receivers.db`) |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, TanStack React Query, React Hook Form, Zod, Axios |
| **Testing** | Pytest (API & End-to-End integration tests), TypeScript compiler (`tsc -b`) |

---

## 📂 Project Structure

```text
Blood-Donation-Project/
├── Backend/
│   ├── alembic/                # Database migration environment & versions
│   ├── app/
│   │   ├── api/v1/             # REST endpoints (auth, users, donors, blood_requests, donation_records, admin)
│   │   ├── core/               # Config settings, JWT security, multi-DB engines, SQLite tuning, Dhaka time utils
│   │   ├── models/             # SQLAlchemy ORM models across main, donor, and receiver databases
│   │   ├── schemas/            # Pydantic request/response validation schemas
│   │   ├── services/           # Business logic, cross-DB synchronization, compatibility & SMTP services
│   │   ├── tests/              # Automated unit and E2E API test suites
│   │   └── main.py             # FastAPI application entrypoint & lifespan hooks
│   ├── .env.example            # Environment variable template
│   └── requirements.txt        # Python dependencies
├── Frontend/
│   ├── src/
│   │   ├── api/                # Axios client with automatic token refresh & error parsing
│   │   ├── components/         # Reusable UI primitives, modals, route guards, compatibility checker
│   │   ├── context/            # Authentication state provider
│   │   ├── pages/              # Public, Auth, User Dashboard, and Admin pages
│   │   ├── types/              # TypeScript interfaces aligned with backend schemas
│   │   └── utils/              # Timezone-safe date helpers & blood compatibility logic
│   └── package.json            # Frontend dependencies & scripts
└── .gitignore