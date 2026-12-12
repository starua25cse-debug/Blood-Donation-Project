import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserRound,
  UserX,
  Users,
  X,
} from "lucide-react";
import {
  deleteAdminUser,
  fetchAdminList,
  fetchAdminUserDetails,
  fetchAdminUsers,
  fetchPendingDonationRecords,
  updateAdminUser,
  verifyDonationRecord,
} from "../../api/admin";
import { getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";
import type {
  AdminDonationRecordItem,
  AdminRecordResponse,
  AdminUserDetailResponse,
  AdminUserItem,
  AdminUserListResponse,
  UserAdminUpdate,
} from "../../types/api";
import { ConfirmModal } from "../../components/common/ConfirmModal";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";
import { BloodGroupBadge } from "../../components/common/BloodPrimitives";

const PAGE_SIZE = 12;

const ROLE_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All roles" },
  { value: "user", label: "Members" },
  { value: "admin", label: "Admins" },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All accounts" },
  { value: "active", label: "Active only" },
  { value: "suspended", label: "Suspended only" },
];

export const AdminUsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);
  const [roleConfirmTarget, setRoleConfirmTarget] = useState<{
    target: AdminUserItem;
    nextRole: "admin" | "user";
  } | null>(null);
  const [inspectedUser, setInspectedUser] = useState<AdminUserItem | null>(
    null,
  );
  const [drawerNidRevealed, setDrawerNidRevealed] = useState(false);

  const {
    data: adminRecords = [],
    isLoading: loadingAdmins,
    isError: errorAdmins,
    refetch: refetchAdmins,
  } = useQuery<AdminRecordResponse[]>({
    queryKey: ["admin-list"],
    queryFn: fetchAdminList,
  });

  const {
    data: userPage,
    isLoading: loadingUsers,
    isError: errorUsers,
    refetch: refetchUsers,
  } = useQuery<AdminUserListResponse>({
    queryKey: ["admin-users", search, roleFilter, statusFilter, page],
    queryFn: () =>
      fetchAdminUsers({
        search,
        role: roleFilter,
        is_active:
          statusFilter === "active"
            ? true
            : statusFilter === "suspended"
              ? false
              : undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
  });

  const {
    data: pendingRecords = [],
    isLoading: loadingRecords,
    isError: errorRecords,
    refetch: refetchRecords,
  } = useQuery<AdminDonationRecordItem[]>({
    queryKey: ["admin-pending-donations"],
    queryFn: fetchPendingDonationRecords,
  });

  const {
    data: inspectedDetails,
    isLoading: loadingDetails,
    isError: errorDetails,
    refetch: refetchDetails,
  } = useQuery<AdminUserDetailResponse>({
    queryKey: ["admin-user-details", inspectedUser?.id],
    enabled: Boolean(inspectedUser?.id),
    queryFn: () => fetchAdminUserDetails(inspectedUser!.id),
  });

  const openInspector = (userItem: AdminUserItem) => {
    setInspectedUser(userItem);
    setDrawerNidRevealed(false);
  };

  const closeInspector = () => {
    setInspectedUser(null);
    setDrawerNidRevealed(false);
  };

  useEffect(() => {
    if (!inspectedUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeInspector();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspectedUser]);

  const users = userPage?.users ?? [];
  const totalUsers = userPage?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));

  useEffect(() => {
    if (!loadingUsers && page > totalPages) {
      setPage(totalPages);
    }
  }, [loadingUsers, page, totalPages]);

  const updateUserMutation = useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: number;
      payload: UserAdminUpdate;
    }) => updateAdminUser(userId, payload),
    onSuccess: (_, vars) => {
      if (vars.payload.role) {
        toast.success(
          vars.payload.role === "admin"
            ? "User promoted to Administrator"
            : "Administrator demoted to Member",
        );
      } else if (typeof vars.payload.is_active === "boolean") {
        toast.success(
          vars.payload.is_active
            ? "User account activated"
            : "User account suspended",
        );
      }
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-user-details"] });
      queryClient.invalidateQueries({ queryKey: ["admin-list"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setInspectedUser((prev) =>
        prev && prev.id === vars.userId ? { ...prev, ...vars.payload } : prev,
      );
      setRoleConfirmTarget(null);
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Could not update user account")),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: number) => deleteAdminUser(userId),
    onSuccess: () => {
      toast.success("User account permanently deleted");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-list"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-donations"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donor-applications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Failed to delete user")),
  });

  const verifyRecordMutation = useMutation({
    mutationFn: (recordId: number) => verifyDonationRecord(recordId),
    onSuccess: (_, recordId) => {
      toast.success(`Donation record #${recordId} verified`);
      queryClient.invalidateQueries({ queryKey: ["admin-pending-donations"] });
      queryClient.invalidateQueries({ queryKey: ["my-donations"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Failed to verify donation record")),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Users & Record Controls
        </h1>
        <p className="text-sm text-zinc-600 mt-0.5">
          Manage administrators, user account access, and verify pending blood
          donation records
        </p>
      </div>

      {/* Dedicated Administrators List (admins table) */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-red-600" strokeWidth={1.75} />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Active Administrators
              </h2>
              <p className="text-xs text-zinc-500">
                Dedicated list of privileged accounts synced from the admins
                table
              </p>
            </div>
          </div>
          <span className="font-mono-num text-xs font-medium px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200/80">
            {adminRecords.length} admin(s)
          </span>
        </div>

        {loadingAdmins ? (
          <div className="p-5 space-y-2 animate-pulse">
            <div className="h-11 rounded-xl bg-zinc-100" />
            <div className="h-11 rounded-xl bg-zinc-100" />
          </div>
        ) : errorAdmins ? (
          <div className="p-6 flex items-center justify-between gap-3 text-sm text-red-700 bg-red-50/40">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Unable to load administrators list.
            </span>
            <button
              type="button"
              onClick={() => refetchAdmins()}
              className="btn btn-xs h-8 px-3 rounded-lg bg-white border border-red-200 text-red-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : adminRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No administrator records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table w-full">
              <thead className="bg-stone-50 text-zinc-600 text-xs">
                <tr>
                  <th>Admin ID</th>
                  <th>User ID</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Promoted By</th>
                  <th>Added On</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-zinc-100">
                {adminRecords.map((admin) => {
                  const isSelf = currentUser?.id === admin.user_id;
                  return (
                    <tr key={admin.id} className="hover:bg-stone-50/70">
                      <td className="font-mono-num text-xs text-zinc-500">
                        #{admin.id}
                      </td>
                      <td className="font-mono-num text-xs text-zinc-700">
                        #{admin.user_id}
                      </td>
                      <td className="font-medium text-zinc-900">
                        <div className="inline-flex items-center gap-1.5">
                          <span>@{admin.username}</span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[11px] font-medium">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-xs text-zinc-600">{admin.email}</td>
                      <td className="font-mono-num text-xs text-zinc-500">
                        {admin.promoted_by_admin_id
                          ? `Admin #${admin.promoted_by_admin_id}`
                          : "System / Bootstrap"}
                      </td>
                      <td className="font-mono-num text-xs text-zinc-500">
                        {admin.created_at
                          ? new Date(admin.created_at).toLocaleDateString(
                              undefined,
                              { timeZone: "Asia/Dhaka" },
                            )
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending Donation Records Verification Queue */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600"
              strokeWidth={1.75}
            />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Pending Donation Records
              </h2>
              <p className="text-xs text-zinc-500">
                Verifying a donation starts the donor's 90-day medical recovery
                window
              </p>
            </div>
          </div>
          <span className="font-mono-num text-xs font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80">
            {pendingRecords.length} pending
          </span>
        </div>

        {loadingRecords ? (
          <div className="p-5 space-y-2 animate-pulse">
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
          </div>
        ) : errorRecords ? (
          <div className="p-6 flex items-center justify-between gap-3 text-sm text-red-700 bg-red-50/40">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Unable to load pending donation records.
            </span>
            <button
              type="button"
              onClick={() => refetchRecords()}
              className="btn btn-xs h-8 px-3 rounded-lg bg-white border border-red-200 text-red-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : pendingRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            All logged donation records have been verified.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {pendingRecords.map((rec) => (
              <div
                key={rec.id}
                className="px-5 py-3.5 bg-white hover:bg-stone-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs text-zinc-400">
                      #{rec.id}
                    </span>
                    {rec.donor_blood_group && (
                      <BloodGroupBadge
                        group={rec.donor_blood_group}
                        size="sm"
                      />
                    )}
                    <span className="font-medium text-sm text-zinc-900">
                      {rec.donor_name || `Donor #${rec.donor_id}`}
                    </span>
                    {rec.donor_username && (
                      <span className="text-xs text-zinc-500">
                        (@{rec.donor_username})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-600">
                    <span className="font-mono-num font-medium text-zinc-800">
                      {rec.donation_date}
                    </span>{" "}
                    · {rec.location} ·{" "}
                    <span className="font-mono-num">
                      {rec.units_donated} bag(s)
                    </span>
                    {rec.notes ? ` — "${rec.notes}"` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={verifyRecordMutation.isPending}
                  onClick={() => verifyRecordMutation.mutate(rec.id)}
                  className="btn btn-sm h-8 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-0 gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verify record
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Searchable & Paginated Users Management Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-zinc-700" strokeWidth={1.75} />
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Registered Users ({totalUsers})
              </h2>
              <p className="text-xs text-zinc-500">
                Promote/demote roles, suspend accounts, or remove invalid users
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center gap-2 h-10 px-3 rounded-xl border border-zinc-200/90 bg-white w-full sm:w-60 transition-all focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                placeholder="Search name, username, email..."
                className="w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 outline-none"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <SelectDropdown
              ariaLabel="Filter by role"
              className="w-36"
              value={roleFilter}
              options={ROLE_OPTIONS}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
            />

            <SelectDropdown
              ariaLabel="Filter by account status"
              className="w-40"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            />
          </div>
        </div>

        {loadingUsers ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-14 rounded-xl bg-zinc-100" />
            <div className="h-14 rounded-xl bg-zinc-100" />
            <div className="h-14 rounded-xl bg-zinc-100" />
          </div>
        ) : errorUsers ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-red-700">
              Unable to load users list.
            </p>
            <button
              type="button"
              onClick={() => refetchUsers()}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No user accounts match your current search or filter.
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>User</th>
                    <th>Group</th>
                    <th>Contact</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th className="text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isSelected = inspectedUser?.id === u.id;
                    return (
                      <tr
                        key={u.id}
                        tabIndex={0}
                        onClick={() => openInspector(u)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openInspector(u);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus:outline-none focus-visible:bg-red-50/40 ${
                          isSelected ? "bg-red-50/45" : "hover:bg-stone-50/80"
                        }`}
                      >
                        <td>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-900">
                              {u.first_name} {u.last_name}
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[11px] font-medium">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500">
                            @{u.username} · {u.email}
                          </div>
                        </td>
                        <td>
                          <BloodGroupBadge group={u.blood_group} size="sm" />
                        </td>
                        <td className="font-mono-num text-xs text-zinc-700">
                          {u.phone}
                        </td>
                        <td>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${
                              u.role === "admin"
                                ? "bg-red-50 text-red-700 border-red-200/80"
                                : "bg-zinc-100 text-zinc-700 border-zinc-200/80"
                            }`}
                          >
                            {u.role === "admin" && (
                              <ShieldCheck className="w-3 h-3" />
                            )}
                            {u.role}
                          </span>
                        </td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                                u.is_active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                                  : "bg-red-50 text-red-700 border-red-200/80"
                              }`}
                            >
                              {u.is_active ? "Active" : "Suspended"}
                            </span>
                            {u.is_verified && (
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200/80">
                                Verified Donor
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openInspector(u);
                              }}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-600 hover:text-white hover:border-red-600 text-red-700 text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              Inspect
                            </button>

                            {isSelf ? (
                              <span className="inline-flex items-center gap-1 text-xs text-zinc-400 pl-1">
                                <Lock className="w-3.5 h-3.5" />
                                Protected
                              </span>
                            ) : (
                              <>
                                {u.role === "user" ? (
                                  <button
                                    type="button"
                                    disabled={updateUserMutation.isPending}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRoleConfirmTarget({
                                        target: u,
                                        nextRole: "admin",
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-zinc-700 cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    Promote
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={updateUserMutation.isPending}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRoleConfirmTarget({
                                        target: u,
                                        nextRole: "user",
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 text-xs font-medium text-zinc-700 cursor-pointer"
                                  >
                                    <ShieldOff className="w-3 h-3" />
                                    Demote
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={updateUserMutation.isPending}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateUserMutation.mutate({
                                      userId: u.id,
                                      payload: { is_active: !u.is_active },
                                    });
                                  }}
                                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                                    u.is_active
                                      ? "border-amber-200 bg-white text-amber-800 hover:bg-amber-50"
                                      : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                                  }`}
                                >
                                  {u.is_active ? (
                                    <>
                                      <UserX className="w-3 h-3" />
                                      Suspend
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3 h-3" />
                                      Activate
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={
                                    deleteUserMutation.isPending ||
                                    updateUserMutation.isPending
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget(u);
                                  }}
                                  className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                  title="Delete user"
                                  aria-label="Delete user"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-zinc-200">
              {users.map((u) => {
                const isSelf = currentUser?.id === u.id;
                return (
                  <div
                    key={u.id}
                    onClick={() => openInspector(u)}
                    className="p-4 space-y-3 cursor-pointer hover:bg-stone-50/70 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-zinc-900">
                          {u.first_name} {u.last_name}{" "}
                          {isSelf && (
                            <span className="text-xs font-normal text-zinc-500">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-500">
                          @{u.username} · {u.email}
                        </p>
                      </div>
                      <BloodGroupBadge group={u.blood_group} size="sm" />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 capitalize font-medium">
                        {u.role}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Suspended"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openInspector(u);
                        }}
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-red-200 bg-red-50/70 text-xs font-medium text-red-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            disabled={updateUserMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              setRoleConfirmTarget({
                                target: u,
                                nextRole: u.role === "user" ? "admin" : "user",
                              });
                            }}
                            className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {u.role === "user" ? "Promote to Admin" : "Demote"}
                          </button>
                          <button
                            type="button"
                            disabled={updateUserMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateUserMutation.mutate({
                                userId: u.id,
                                payload: { is_active: !u.is_active },
                              });
                            }}
                            className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {u.is_active ? "Suspend" : "Activate"}
                          </button>
                          <button
                            type="button"
                            disabled={
                              deleteUserMutation.isPending ||
                              updateUserMutation.isPending
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(u);
                            }}
                            className="h-8 px-3 rounded-lg border border-red-200 text-xs font-medium text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-zinc-100 flex items-center justify-between gap-2">
                <span className="font-mono-num text-xs text-zinc-500">
                  Page {page} of {totalPages}
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Role Change Confirmation Modal */}
      <ConfirmModal
        isOpen={!!roleConfirmTarget}
        title={
          roleConfirmTarget?.nextRole === "admin"
            ? "Promote user to Administrator"
            : "Demote Administrator to Member"
        }
        message={
          roleConfirmTarget?.nextRole === "admin"
            ? `Grant full administrative access to @${roleConfirmTarget?.target.username}?`
            : `Revoke administrative privileges from @${roleConfirmTarget?.target.username}?`
        }
        confirmLabel={
          roleConfirmTarget?.nextRole === "admin"
            ? "Confirm promotion"
            : "Confirm demotion"
        }
        variant={roleConfirmTarget?.nextRole === "admin" ? "primary" : "error"}
        isLoading={updateUserMutation.isPending}
        onConfirm={() => {
          if (roleConfirmTarget) {
            updateUserMutation.mutate({
              userId: roleConfirmTarget.target.id,
              payload: { role: roleConfirmTarget.nextRole },
            });
          }
        }}
        onCancel={() => setRoleConfirmTarget(null)}
      />

      {/* Delete User Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete user account"
        message={`Permanently delete @${deleteTarget?.username} (${deleteTarget?.email})? This removes all associated records and cannot be undone.`}
        confirmLabel="Delete user"
        isLoading={deleteUserMutation.isPending}
        onConfirm={() =>
          deleteTarget && deleteUserMutation.mutate(deleteTarget.id)
        }
        onCancel={() => setDeleteTarget(null)}
      />

      {/* User Detail Inspector Drawer */}
      {inspectedUser &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-inspector-title"
          >
            <div
              className="fixed inset-0 bg-zinc-950/35 backdrop-blur-[1px] animate-backdrop-enter"
              onClick={closeInspector}
            />

            <aside className="relative z-10 w-full max-w-2xl h-dvh bg-white border-l border-zinc-200 shadow-2xl flex flex-col animate-drawer-enter">
              <header className="shrink-0 px-6 py-4 border-b border-zinc-200 bg-white flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200/70 text-[11px] font-semibold tracking-wide uppercase">
                      User #{inspectedUser.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize border ${
                        inspectedUser.role === "admin"
                          ? "bg-red-50 text-red-700 border-red-200/80"
                          : "bg-zinc-100 text-zinc-700 border-zinc-200/80"
                      }`}
                    >
                      {inspectedUser.role}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        inspectedUser.is_active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                          : "bg-red-50 text-red-700 border-red-200/80"
                      }`}
                    >
                      {inspectedUser.is_active ? "Active" : "Suspended"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <h2
                      id="user-inspector-title"
                      className="text-lg font-semibold text-zinc-900 truncate"
                    >
                      {inspectedDetails?.full_name ||
                        `${inspectedUser.first_name} ${inspectedUser.last_name}`}
                    </h2>
                    <BloodGroupBadge
                      group={
                        inspectedDetails?.blood_group ||
                        inspectedUser.blood_group
                      }
                      size="sm"
                    />
                  </div>
                  <p className="text-xs text-zinc-500">
                    @{inspectedUser.username} ·{" "}
                    {inspectedDetails?.email || inspectedUser.email}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeInspector}
                  aria-label="Close user detail drawer"
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-stone-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-stone-50/40">
                {loadingDetails ? (
                  <div className="space-y-4 animate-pulse">
                    <div className="h-36 rounded-2xl bg-white border border-zinc-200/80" />
                    <div className="h-44 rounded-2xl bg-white border border-zinc-200/80" />
                    <div className="h-36 rounded-2xl bg-white border border-zinc-200/80" />
                  </div>
                ) : errorDetails || !inspectedDetails ? (
                  <div className="rounded-2xl border border-red-200 bg-white p-6 text-center space-y-3">
                    <div className="flex items-center justify-center gap-2 text-sm font-medium text-red-700">
                      <AlertCircle className="w-4 h-4" />
                      <span>Unable to load full user profile details.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => refetchDetails()}
                      className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Section 1: Account Overview */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-3.5">
                      <div className="flex items-center gap-2 pb-2.5 border-b border-zinc-100">
                        <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                          <UserRound className="w-4 h-4" />
                        </span>
                        <h3 className="text-sm font-semibold text-zinc-900">
                          Account Details
                        </h3>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                        <div>
                          <dt className="text-zinc-500">Email Address</dt>
                          <dd className="font-medium text-zinc-900 mt-0.5 break-all">
                            {inspectedDetails.email}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Account Phone</dt>
                          <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                            {inspectedDetails.phone}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Verification Status</dt>
                          <dd className="mt-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                inspectedDetails.is_verified
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                                  : "bg-zinc-100 text-zinc-600 border-zinc-200/80"
                              }`}
                            >
                              {inspectedDetails.is_verified
                                ? "Verified Donor"
                                : "Standard Member"}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Joined On</dt>
                          <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                            {new Date(
                              inspectedDetails.created_at,
                            ).toLocaleDateString(undefined, {
                              timeZone: "Asia/Dhaka",
                            })}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Present Address</dt>
                          <dd className="text-zinc-800 mt-0.5 leading-relaxed">
                            {inspectedDetails.present_address}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Permanent Address</dt>
                          <dd className="text-zinc-800 mt-0.5 leading-relaxed">
                            {inspectedDetails.permanent_address}
                          </dd>
                        </div>
                      </dl>
                    </section>

                    {/* Section 2: Donor Profile & Verification */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                            <ShieldCheck className="w-4 h-4" />
                          </span>
                          <h3 className="text-sm font-semibold text-zinc-900">
                            Donor Profile &amp; Verification
                          </h3>
                        </div>
                        {inspectedDetails.latest_application_status && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium capitalize bg-stone-100 text-zinc-700 border border-zinc-200">
                            App: {inspectedDetails.latest_application_status}
                          </span>
                        )}
                      </div>

                      {inspectedDetails.nid_masked && (
                        <div className="rounded-xl border border-zinc-200/80 bg-stone-50/70 px-4 py-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                              National ID (NID)
                            </p>
                            <p className="font-mono-num text-sm font-semibold text-zinc-900 mt-0.5 select-all">
                              {drawerNidRevealed && inspectedDetails.nid_number
                                ? inspectedDetails.nid_number
                                : inspectedDetails.nid_masked}
                            </p>
                          </div>
                          {inspectedDetails.nid_number && (
                            <button
                              type="button"
                              onClick={() =>
                                setDrawerNidRevealed((prev) => !prev)
                              }
                              aria-pressed={drawerNidRevealed}
                              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                drawerNidRevealed
                                  ? "bg-zinc-900 text-white border-zinc-900"
                                  : "bg-white text-zinc-700 border-zinc-200 hover:border-red-300 hover:text-red-700"
                              }`}
                            >
                              {drawerNidRevealed ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  Hide NID
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  Reveal Full NID
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                        <div>
                          <dt className="text-zinc-500">Donor Mobile</dt>
                          <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                            {inspectedDetails.mobile_number ||
                              inspectedDetails.phone}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Institution</dt>
                          <dd className="font-medium text-zinc-900 mt-0.5">
                            {inspectedDetails.education_institution ||
                              "Not provided"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Weight</dt>
                          <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                            {inspectedDetails.weight_kg !== null
                              ? `${inspectedDetails.weight_kg} kg`
                              : "Not provided"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Date of Birth</dt>
                          <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                            {inspectedDetails.date_of_birth || "Not provided"}
                          </dd>
                        </div>
                        {inspectedDetails.donor_present_address && (
                          <div>
                            <dt className="text-zinc-500">
                              Donor Present Address
                            </dt>
                            <dd className="text-zinc-800 mt-0.5">
                              {inspectedDetails.donor_present_address}
                            </dd>
                          </div>
                        )}
                        {inspectedDetails.donor_permanent_address && (
                          <div>
                            <dt className="text-zinc-500">
                              Donor Permanent Address
                            </dt>
                            <dd className="text-zinc-800 mt-0.5">
                              {inspectedDetails.donor_permanent_address}
                            </dd>
                          </div>
                        )}
                        <div className="sm:col-span-2">
                          <dt className="text-zinc-500">Medical Notes</dt>
                          <dd className="text-zinc-800 mt-0.5 bg-stone-50/70 rounded-xl border border-zinc-100 px-3.5 py-2.5">
                            {inspectedDetails.medical_notes || "None reported"}
                          </dd>
                        </div>
                      </dl>
                    </section>

                    {/* Section 3: Activity & 90-Day Cooldown */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                            <Activity className="w-4 h-4" />
                          </span>
                          <h3 className="text-sm font-semibold text-zinc-900">
                            Donation &amp; Request Activity
                          </h3>
                        </div>

                        {inspectedDetails.can_donate_now ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            <CheckCircle2 className="w-3 h-3" />
                            Eligible Now
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                            <Clock className="w-3 h-3" />
                            {inspectedDetails.days_remaining}d cooldown
                          </span>
                        )}
                      </div>

                      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="rounded-xl bg-stone-50 border border-zinc-200/70 p-3">
                          <dt className="text-zinc-500">Total Donations</dt>
                          <dd className="font-mono-num text-base font-semibold text-zinc-900 mt-0.5">
                            {inspectedDetails.total_donations}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-stone-50 border border-zinc-200/70 p-3">
                          <dt className="text-zinc-500">Blood Requests</dt>
                          <dd className="font-mono-num text-base font-semibold text-zinc-900 mt-0.5">
                            {inspectedDetails.blood_requests_count}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-stone-50 border border-zinc-200/70 p-3">
                          <dt className="text-zinc-500">Last Donation</dt>
                          <dd className="font-mono-num text-xs font-semibold text-zinc-900 mt-1">
                            {inspectedDetails.last_donation_date || "None"}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-stone-50 border border-zinc-200/70 p-3">
                          <dt className="text-zinc-500">Availability</dt>
                          <dd className="text-xs font-semibold text-zinc-900 mt-1">
                            {inspectedDetails.is_available
                              ? "Available"
                              : "Unavailable"}
                          </dd>
                        </div>
                      </dl>
                    </section>
                  </>
                )}
              </div>

              <footer className="shrink-0 border-t border-zinc-200 bg-white px-6 py-4 flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-500">
                  Read-only security &amp; donor cross-reference view
                </span>
                <button
                  type="button"
                  onClick={closeInspector}
                  className="h-9 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-stone-50 text-xs font-medium text-zinc-700 cursor-pointer"
                >
                  Close
                </button>
              </footer>
            </aside>
          </div>,
          document.body,
        )}
    </div>
  );
};
