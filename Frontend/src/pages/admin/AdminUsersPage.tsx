import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import {
  deleteAdminUser,
  fetchAdminList,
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
      queryClient.invalidateQueries({ queryKey: ["admin-list"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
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
                          ? new Date(admin.created_at).toLocaleDateString()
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
                    return (
                      <tr key={u.id} className="hover:bg-stone-50/70">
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
                          {isSelf ? (
                            <span className="inline-flex items-center justify-end gap-1 w-full text-xs text-zinc-400">
                              <Lock className="w-3.5 h-3.5" />
                              Protected
                            </span>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              {u.role === "user" ? (
                                <button
                                  type="button"
                                  disabled={updateUserMutation.isPending}
                                  onClick={() =>
                                    setRoleConfirmTarget({
                                      target: u,
                                      nextRole: "admin",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-zinc-700 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  Promote
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={updateUserMutation.isPending}
                                  onClick={() =>
                                    setRoleConfirmTarget({
                                      target: u,
                                      nextRole: "user",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 text-xs font-medium text-zinc-700 cursor-pointer"
                                >
                                  <ShieldOff className="w-3 h-3" />
                                  Demote
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={updateUserMutation.isPending}
                                onClick={() =>
                                  updateUserMutation.mutate({
                                    userId: u.id,
                                    payload: { is_active: !u.is_active },
                                  })
                                }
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
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Delete user"
                                aria-label="Delete user"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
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
                  <div key={u.id} className="p-4 space-y-3">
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

                    {!isSelf && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRoleConfirmTarget({
                              target: u,
                              nextRole: u.role === "user" ? "admin" : "user",
                            })
                          }
                          className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700"
                        >
                          {u.role === "user" ? "Promote to Admin" : "Demote"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateUserMutation.mutate({
                              userId: u.id,
                              payload: { is_active: !u.is_active },
                            })
                          }
                          className="h-8 px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700"
                        >
                          {u.is_active ? "Suspend" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="h-8 px-3 rounded-lg border border-red-200 text-xs font-medium text-red-700"
                        >
                          Delete
                        </button>
                      </div>
                    )}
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
    </div>
  );
};
