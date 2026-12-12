import { apiClient } from "./client";
import type {
  AdminBloodRequestListResponse,
  AdminDashboardStats,
  AdminDonationRecordItem,
  AdminDonationRecordListResponse,
  AdminDonorListResponse,
  AdminDonorProfileItem,
  AdminRecordResponse,
  AdminUserDetailResponse,
  AdminUserItem,
  AdminUserListResponse,
  AuditLogListResponse,
  AuditLogResponse,
  BloodRequestResponse,
  BloodRequestUpdate,
  CleanupExpiredResponse,
  DonorApplicationResponse,
  UserAdminUpdate,
} from "../types/api";

export interface AdminUsersQuery {
  search?: string;
  role?: string;
  is_active?: boolean;
  is_verified?: boolean;
  limit?: number;
  offset?: number;
}

export interface AdminBloodRequestsQuery {
  search?: string;
  status_filter?: string;
  blood_group?: string;
  urgency?: string;
  limit?: number;
  offset?: number;
}

export interface AdminDonorsQuery {
  search?: string;
  blood_group?: string;
  is_available?: boolean;
  only_available?: boolean;
  only_eligible_now?: boolean;
  limit?: number;
  offset?: number;
}

export interface AdminAuditLogsQuery {
  search?: string;
  action?: string;
  target_type?: string;
  limit?: number;
  offset?: number;
}

type BackendPaginated<T> = {
  total?: number;
  total_count?: number;
  count?: number;
  limit?: number;
  offset?: number;
  items?: T[];
};

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats> {
  const { data } = await apiClient.get<AdminDashboardStats>(
    "/admin/dashboard/stats",
  );
  return data;
}

export async function fetchAdminUsers(
  params: AdminUsersQuery,
): Promise<AdminUserListResponse> {
  const query: Record<string, string | number | boolean> = {
    limit: params.limit ?? 15,
    offset: params.offset ?? 0,
  };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.role && params.role !== "ALL") query.role = params.role;
  if (typeof params.is_active === "boolean") query.is_active = params.is_active;
  if (typeof params.is_verified === "boolean") {
    query.is_verified = params.is_verified;
  }

  const { data } = await apiClient.get<
    (AdminUserListResponse & BackendPaginated<AdminUserItem>) | AdminUserItem[]
  >("/admin/users", { params: query });

  if (Array.isArray(data)) {
    return {
      total_count: data.length,
      count: data.length,
      limit: Number(query.limit),
      offset: Number(query.offset),
      users: data,
    };
  }

  const items = data.items ?? data.users ?? [];
  const total = data.total ?? data.total_count ?? items.length;
  return {
    total_count: total,
    count: items.length,
    limit: data.limit ?? Number(query.limit),
    offset: data.offset ?? Number(query.offset),
    users: items,
  };
}

export async function updateAdminUser(
  userId: number,
  payload: UserAdminUpdate,
): Promise<AdminUserItem> {
  const { data } = await apiClient.patch<AdminUserItem>(
    `/admin/users/${userId}`,
    payload,
  );
  return data;
}

export async function fetchAdminUserDetails(
  userId: number,
): Promise<AdminUserDetailResponse> {
  const { data } = await apiClient.get<AdminUserDetailResponse>(
    `/admin/users/${userId}/details`,
  );
  return data;
}

export async function promoteUserToAdmin(userId: number) {
  const { data } = await apiClient.post(`/admin/promote/${userId}`);
  return data;
}

export async function deleteAdminUser(userId: number): Promise<void> {
  await apiClient.delete(`/users/${userId}`);
}

export async function fetchAdminList(): Promise<AdminRecordResponse[]> {
  const { data } = await apiClient.get<AdminRecordResponse[]>("/admin/admins");
  return data;
}

export async function fetchPendingDonationRecords(): Promise<
  AdminDonationRecordItem[]
> {
  const { data } = await apiClient.get<
    | (AdminDonationRecordListResponse &
        BackendPaginated<AdminDonationRecordItem>)
    | AdminDonationRecordItem[]
  >("/admin/donation-records", {
    params: { verified: false, limit: 50, offset: 0 },
  });

  const list = Array.isArray(data) ? data : (data.items ?? data.records ?? []);
  return list.filter((rec) => !rec.verified_by_admin);
}

export async function verifyDonationRecord(recordId: number): Promise<void> {
  await apiClient.patch(`/admin/donation-records/${recordId}/verify`);
}

export async function fetchDonorApplications(
  statusFilter?: string,
): Promise<DonorApplicationResponse[]> {
  const params: Record<string, string> = {};
  if (statusFilter && statusFilter !== "ALL") {
    params.status_filter = statusFilter;
  }
  const { data } = await apiClient.get<DonorApplicationResponse[]>(
    "/admin/donor-applications",
    { params },
  );
  return data;
}

export async function reviewDonorApplication(
  applicationId: number,
  payload: { decision: "approved" | "rejected"; admin_note: string | null },
): Promise<DonorApplicationResponse> {
  const { data } = await apiClient.patch<DonorApplicationResponse>(
    `/admin/donor-applications/${applicationId}/review`,
    payload,
  );
  return data;
}

export async function fetchAdminBloodRequests(
  params: AdminBloodRequestsQuery,
): Promise<AdminBloodRequestListResponse> {
  const query: Record<string, string | number> = {
    limit: params.limit ?? 12,
    offset: params.offset ?? 0,
  };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.status_filter && params.status_filter !== "ALL") {
    query.status_filter = params.status_filter;
  }
  if (params.blood_group && params.blood_group !== "ALL") {
    query.blood_group = params.blood_group;
  }
  if (params.urgency && params.urgency !== "ALL") {
    query.urgency = params.urgency;
  }

  const { data } = await apiClient.get<
    | (AdminBloodRequestListResponse & BackendPaginated<BloodRequestResponse>)
    | BloodRequestResponse[]
  >("/admin/blood-requests", { params: query });

  if (Array.isArray(data)) {
    return {
      total_count: data.length,
      count: data.length,
      limit: Number(query.limit),
      offset: Number(query.offset),
      requests: data,
    };
  }

  const items = data.items ?? data.requests ?? [];
  const total = data.total ?? data.total_count ?? items.length;
  return {
    total_count: total,
    count: items.length,
    limit: data.limit ?? Number(query.limit),
    offset: data.offset ?? Number(query.offset),
    requests: items,
  };
}

export async function cleanupExpiredBloodRequests(): Promise<CleanupExpiredResponse> {
  const { data } = await apiClient.post<CleanupExpiredResponse>(
    "/admin/maintenance/expire-requests",
  );
  return data;
}

export async function updateAdminBloodRequest(
  id: number,
  payload: BloodRequestUpdate,
): Promise<BloodRequestResponse> {
  const { data } = await apiClient.patch<BloodRequestResponse>(
    `/blood-requests/${id}`,
    payload,
  );
  return data;
}

export async function deleteAdminBloodRequest(id: number): Promise<void> {
  await apiClient.delete(`/blood-requests/${id}`);
}

export async function fetchAdminDonors(
  params: AdminDonorsQuery,
): Promise<AdminDonorListResponse> {
  const query: Record<string, string | number | boolean> = {
    limit: params.limit ?? 15,
    offset: params.offset ?? 0,
  };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.blood_group && params.blood_group !== "ALL") {
    query.blood_group = params.blood_group;
  }
  if (params.is_available || params.only_available) {
    query.is_available = true;
  }
  if (params.only_eligible_now) query.only_eligible_now = true;

  const { data } = await apiClient.get<
    | (AdminDonorListResponse &
        BackendPaginated<AdminDonorProfileItem & { id?: number }>)
    | Array<AdminDonorProfileItem & { id?: number }>
  >("/admin/donors", { params: query });

  const normalizeDonor = (
    d: AdminDonorProfileItem & { id?: number },
  ): AdminDonorProfileItem => ({
    ...d,
    donor_id: d.donor_id ?? d.id ?? 0,
  });

  if (Array.isArray(data)) {
    const normalized = data.map(normalizeDonor);
    return {
      total_count: normalized.length,
      count: normalized.length,
      limit: Number(query.limit),
      offset: Number(query.offset),
      donors: normalized,
    };
  }

  const rawItems = data.items ?? data.donors ?? [];
  const normalized = rawItems.map(normalizeDonor);
  const total = data.total ?? data.total_count ?? normalized.length;
  return {
    total_count: total,
    count: normalized.length,
    limit: data.limit ?? Number(query.limit),
    offset: data.offset ?? Number(query.offset),
    donors: normalized,
  };
}

export async function fetchAdminAuditLogs(
  params: AdminAuditLogsQuery,
): Promise<AuditLogListResponse> {
  const query: Record<string, string | number> = {
    limit: params.limit ?? 20,
    offset: params.offset ?? 0,
  };
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.action && params.action !== "ALL") query.action = params.action;
  if (params.target_type && params.target_type !== "ALL") {
    query.target_type = params.target_type;
  }

  const { data } = await apiClient.get<
    | (AuditLogListResponse & BackendPaginated<AuditLogResponse>)
    | AuditLogResponse[]
  >("/admin/audit-logs", { params: query });

  if (Array.isArray(data)) {
    return {
      total_count: data.length,
      count: data.length,
      limit: Number(query.limit),
      offset: Number(query.offset),
      logs: data,
    };
  }

  const items = data.items ?? data.logs ?? [];
  const total = data.total ?? data.total_count ?? items.length;
  return {
    total_count: total,
    count: items.length,
    limit: data.limit ?? Number(query.limit),
    offset: data.offset ?? Number(query.offset),
    logs: items,
  };
}
