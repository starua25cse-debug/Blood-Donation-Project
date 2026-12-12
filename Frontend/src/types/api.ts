export type BloodGroup =
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "AB+"
  | "AB-"
  | "O+"
  | "O-";
export type RoleType = "user" | "admin";
export type RequestStatus = "open" | "fulfilled" | "cancelled" | "expired";
export type MedicalCondition =
  | "surgery"
  | "accident"
  | "dengue"
  | "pregnancy_delivery"
  | "thalassemia_cancer"
  | "dialysis"
  | "other";
export type UrgencyLevel = "critical" | "urgent" | "normal";
export type PledgeStatus = "pledged" | "completed" | "cancelled";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export const BLOOD_GROUPS: BloodGroup[] = [
  "O-",
  "O+",
  "A-",
  "A+",
  "B-",
  "B+",
  "AB-",
  "AB+",
];

export const MEDICAL_CONDITIONS: { value: MedicalCondition; label: string }[] =
  [
    { value: "surgery", label: "Surgery / Operation" },
    { value: "accident", label: "Accident / Trauma" },
    { value: "dengue", label: "Dengue" },
    { value: "pregnancy_delivery", label: "Pregnancy / Delivery" },
    { value: "thalassemia_cancer", label: "Thalassemia / Cancer" },
    { value: "dialysis", label: "Dialysis" },
    { value: "other", label: "Other" },
  ];

export const COMPATIBLE_DONORS_FOR_RECEIVER: Record<BloodGroup, BloodGroup[]> =
  {
    "O-": ["O-"],
    "O+": ["O-", "O+"],
    "A-": ["O-", "A-"],
    "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"],
    "B+": ["O-", "O+", "B-", "B+"],
    "AB-": ["O-", "A-", "B-", "AB-"],
    "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  };

export interface LoginRequest {
  username: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface UserRegister {
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  blood_group: BloodGroup;
  present_address: string;
  permanent_address: string;
}

export interface UserProfileUpdate {
  first_name?: string;
  last_name?: string;
  username?: string;
  phone?: string;
  blood_group?: BloodGroup;
  present_address?: string;
  permanent_address?: string;
  is_available?: boolean;
}

export interface UserResponse {
  id: number;
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  phone: string;
  role: RoleType;
  blood_group: BloodGroup;
  present_address: string;
  permanent_address: string;
  is_available: boolean;
  is_active: boolean;
  is_verified: boolean;
  last_donation_date: string | null;
  next_eligible_date: string | null;
  can_donate_now: boolean;
  days_remaining: number;
  created_at: string;
}

export interface BloodRequestCreate {
  patient_name: string;
  patient_age: number;
  blood_group: BloodGroup;
  medical_condition: MedicalCondition;
  condition_details?: string | null;
  hospital_name: string;
  hospital_address: string;
  ward_or_cabin?: string | null;
  units_needed: number;
  needed_date: string;
  urgency: UrgencyLevel;
  contact_person: string;
  contact_phone: string | null;
  present_address?: string | null;
  permanent_address?: string | null;
  notes?: string | null;
}

export interface BloodRequestUpdate extends Partial<BloodRequestCreate> {
  status?: RequestStatus;
}

export interface BloodRequestResponse {
  id: number;
  requester_id: number;
  patient_name: string;
  patient_age: number;
  blood_group: BloodGroup;
  medical_condition: MedicalCondition;
  condition_details: string | null;
  units_needed: number;
  urgency: UrgencyLevel;
  needed_date: string;
  hospital_name: string;
  hospital_address: string;
  ward_or_cabin: string | null;
  contact_person: string;
  contact_phone: string | null;
  present_address: string;
  permanent_address: string | null;
  notes: string | null;
  status: RequestStatus;
  created_at: string;
}

export interface BloodRequestPledgeCreate {
  units_pledged: number;
  message?: string | null;
}

export interface BloodRequestPledgeStatusUpdate {
  status: "completed" | "cancelled";
}

export interface BloodRequestPledgeResponse {
  id: number;
  request_id: number;
  donor_user_id: number;
  donor_name: string;
  donor_phone: string;
  donor_blood_group: BloodGroup;
  units_pledged: number;
  message: string | null;
  status: PledgeStatus;
  created_at: string;
}

export interface DonationRecordCreate {
  request_id?: number | null;
  donation_date: string;
  location: string;
  units_donated: number;
  notes?: string | null;
}

export interface DonationRecordResponse {
  id: number;
  donor_id: number;
  request_id: number | null;
  donation_date: string;
  location: string;
  units_donated: number;
  notes: string | null;
  verified_by_admin: boolean;
  created_at: string;
}

export interface NextDonationInfo {
  last_donation_date: string | null;
  next_eligible_date: string;
  can_donate_now: boolean;
  days_remaining: number;
}

export interface DonorApplicationCreate {
  full_name: string;
  blood_group: BloodGroup;
  mobile_number: string;
  phone_number?: string | null;
  nid_number: string;
  education_institution: string;
  date_of_birth?: string | null;
  weight_kg?: number | null;
  medical_notes?: string | null;
  present_address: string;
  permanent_address: string;
  last_donation_date?: string | null;
}

export interface DonorApplicationResponse {
  id: number;
  user_id: number;
  username: string;
  full_name: string;
  blood_group: BloodGroup;
  mobile_number: string;
  phone_number: string | null;
  nid_number: string;
  education_institution: string;
  present_address: string;
  permanent_address: string;
  date_of_birth: string | null;
  weight_kg: number | null;
  medical_notes: string | null;
  last_donation_date: string | null;
  status: ApplicationStatus | string;
  admin_note: string | null;
  reviewed_by_admin_id: number | null;
  created_at: string;
  reviewed_at: string | null;
  email?: string | null;
}

export interface EmergencyDonorItem {
  donor_id: number;
  user_id: number;
  full_name: string;
  blood_group: BloodGroup;
  mobile_number: string | null;
  phone_number: string | null;
  primary_contact: string | null;
  tel_link: string | null;
  present_address: string | null;
  education_institution: string | null;
  is_available: boolean;
  is_verified: boolean;
  can_donate_now: boolean;
  days_remaining: number;
  next_eligible_date: string | null;
  last_donation_date: string | null;
}

export interface EmergencyDonorListResponse {
  filter_blood_group: string | null;
  compatible_with_group: string | null;
  area: string | null;
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  donors: EmergencyDonorItem[];
}

export interface DonorNotificationResponse {
  id: number;
  donor_profile_id: number;
  user_id: number;
  blood_request_id: number;
  title: string;
  blood_group: string;
  urgency: UrgencyLevel | string;
  patient_name: string;
  patient_age: number;
  medical_condition: string;
  hospital_name: string;
  hospital_address: string;
  ward_or_cabin: string | null;
  units_needed: number;
  needed_date: string;
  contact_person: string;
  contact_phone: string | null;
  message: string;
  email_sent: boolean;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface AdminRecordResponse {
  id: number;
  user_id: number;
  username: string;
  email: string;
  promoted_by_admin_id: number | null;
  created_at: string;
}

export interface PromoteUserResponse {
  message: string;
  user_id: number;
  username: string;
  role: string;
  admin_record: AdminRecordResponse;
}

export interface AdminDashboardStats {
  users: {
    total: number;
    active: number;
    verified: number;
    admins: number;
  };
  donors: {
    total_verified: number;
    available: number;
    eligible_now: number;
    pending_applications: number;
    by_blood_group: Record<string, number>;
  };
  blood_requests: {
    open: number;
    critical_open: number;
    fulfilled: number;
  };
  donations: {
    total_records: number;
    verified_records: number;
    total_units_donated: number;
  };
}

export interface AdminUserItem {
  id: number;
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  phone: string;
  role: RoleType;
  blood_group: BloodGroup;
  present_address: string;
  permanent_address: string;
  is_available: boolean;
  is_active: boolean;
  is_verified: boolean;
  last_donation_date: string | null;
  next_eligible_date: string | null;
  can_donate_now: boolean;
  days_remaining: number;
  created_at: string;
}

export interface AdminUserListResponse {
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  users: AdminUserItem[];
}

export interface AdminUserDetailResponse {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: RoleType | string;
  blood_group: BloodGroup;
  is_verified: boolean;
  is_active: boolean;
  is_available: boolean;
  present_address: string;
  permanent_address: string;
  created_at: string;
  updated_at: string;
  has_donor_profile: boolean;
  donor_profile_id: number | null;
  mobile_number: string | null;
  education_institution: string | null;
  nid_masked: string | null;
  nid_number: string | null;
  date_of_birth: string | null;
  weight_kg: number | null;
  medical_notes: string | null;
  donor_present_address: string | null;
  donor_permanent_address: string | null;
  last_donation_date: string | null;
  next_eligible_date: string | null;
  can_donate_now: boolean;
  days_remaining: number;
  total_donations: number;
  blood_requests_count: number;
  latest_application_status: string | null;
}

export interface EmailChangeRequestResponse {
  message: string;
  pending_email: string;
  expires_in_minutes: number;
  dev_otp?: string | null;
}

export interface UserAdminUpdate {
  role?: RoleType;
  is_active?: boolean;
  is_verified?: boolean;
  is_available?: boolean;
}

export interface AdminDonationRecordItem {
  id: number;
  donor_id: number;
  donor_name?: string;
  donor_username?: string;
  donor_blood_group?: BloodGroup;
  request_id: number | null;
  donation_date: string;
  location: string;
  units_donated: number;
  notes: string | null;
  verified_by_admin: boolean;
  created_at: string;
}

export interface AdminDonationRecordListResponse {
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  records: AdminDonationRecordItem[];
}

export interface AdminDonorProfileItem {
  id?: number;
  donor_id: number;
  user_id: number;
  full_name: string;
  username: string;
  blood_group: BloodGroup;
  mobile_number: string | null;
  phone_number: string | null;
  nid_number?: string | null;
  education_institution: string | null;
  date_of_birth?: string | null;
  present_address: string | null;
  permanent_address: string | null;
  weight_kg: number | null;
  medical_notes?: string | null;
  is_available: boolean;
  is_verified: boolean;
  can_donate_now: boolean;
  days_remaining: number;
  last_donation_date: string | null;
  next_eligible_date: string | null;
  total_donations?: number;
  updated_at?: string;
  created_at?: string;
}

export interface AdminDonorListResponse {
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  donors: AdminDonorProfileItem[];
}

export interface AdminBloodRequestListResponse {
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  requests: BloodRequestResponse[];
}

export interface CleanupExpiredResponse {
  message: string;
  expired_count: number;
}

export interface AuditLogResponse {
  id: number;
  actor_user_id: number | null;
  actor_role?: string | null;
  actor_username?: string | null;
  action: string;
  target_type: string;
  target_id: string | number | null;
  details: string | null;
  ip_address?: string | null;
  created_at: string;
}

export interface AuditLogListResponse {
  total_count: number;
  count: number;
  limit: number;
  offset: number;
  logs: AuditLogResponse[];
}
