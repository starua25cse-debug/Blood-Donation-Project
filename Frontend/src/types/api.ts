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

export const BLOOD_GROUPS: BloodGroup[] = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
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
  contact_phone: string;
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
  contact_phone: string;
  present_address: string;
  permanent_address: string | null;
  notes: string | null;
  status: RequestStatus;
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
  status: string;
  admin_note: string | null;
  reviewed_by_admin_id: number | null;
  created_at: string;
  reviewed_at: string | null;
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
}
