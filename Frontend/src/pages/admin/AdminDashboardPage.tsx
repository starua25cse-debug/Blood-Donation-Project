import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  cleanupExpiredBloodRequests,
  deleteAdminBloodRequest,
  fetchAdminBloodRequests,
  fetchAdminDashboardStats,
  updateAdminBloodRequest,
} from "../../api/admin";
import { getApiErrorMessage } from "../../api/client";
import {
  BLOOD_GROUPS,
  type AdminBloodRequestListResponse,
  type AdminDashboardStats,
  type BloodRequestCreate,
  type BloodRequestResponse,
  type RequestStatus,
} from "../../types/api";
import { BloodRequestFormModal } from "../../components/requests/BloodRequestFormModal";
import { RequestPledgesModal } from "../../components/requests/PledgeModals";
import { ConfirmModal } from "../../components/common/ConfirmModal";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";
import {
  BloodGroupBadge,
  RequestStatusBadge,
  UrgencyBadge,
} from "../../components/common/BloodPrimitives";

const PAGE_SIZE = 10;

const STATUS_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

const BLOOD_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All blood groups" },
  ...BLOOD_GROUPS.map((bg) => ({ value: bg, label: bg })),
];

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [bloodFilter, setBloodFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [editingReq, setEditingReq] = useState<BloodRequestResponse | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<BloodRequestResponse | null>(
    null,
  );
  const [pledgesTarget, setPledgesTarget] =
    useState<BloodRequestResponse | null>(null);
  const [confirmCleanup, setConfirmCleanup] = useState(false);

  const {
    data: stats,
    isLoading: loadingStats,
    isError: errorStats,
    refetch: refetchStats,
  } = useQuery<AdminDashboardStats>({
    queryKey: ["admin-stats"],
    queryFn: fetchAdminDashboardStats,
  });

  const {
    data: requestPage,
    isLoading: loadingReqs,
    isError: errorReqs,
    refetch: refetchReqs,
  } = useQuery<AdminBloodRequestListResponse>({
    queryKey: ["admin-blood-requests", search, statusFilter, bloodFilter, page],
    queryFn: () =>
      fetchAdminBloodRequests({
        search,
        status_filter: statusFilter,
        blood_group: bloodFilter,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
  });

  const requests = requestPage?.requests ?? [];
  const totalRequests = requestPage?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRequests / PAGE_SIZE));

  useEffect(() => {
    if (!loadingReqs && page > totalPages) {
      setPage(totalPages);
    }
  }, [loadingReqs, page, totalPages]);

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<BloodRequestCreate> & { status?: RequestStatus };
    }) => updateAdminBloodRequest(id, payload),
    onSuccess: () => {
      toast.success("Blood request updated");
      queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setEditingReq(null);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Update failed")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteAdminBloodRequest(id),
    onSuccess: () => {
      toast.success("Blood request removed");
      queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Delete failed")),
  });

  const cleanupMutation = useMutation({
    mutationFn: cleanupExpiredBloodRequests,
    onSuccess: (res) => {
      toast.success(
        res.message ||
          `Marked ${res.expired_count} overdue request(s) as expired`,
      );
      queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setConfirmCleanup(false);
    },
    onError: (err) =>
      toast.error(
        getApiErrorMessage(err, "Failed to clean up expired requests"),
      ),
  });

  const maxBloodGroupCount = useMemo(() => {
    if (!stats?.donors?.by_blood_group) return 1;
    const vals = Object.values(stats.donors.by_blood_group);
    return Math.max(1, ...vals);
  }, [stats]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Admin Overview
          </h1>
          <p className="text-sm text-zinc-600 mt-0.5">
            Platform metrics, donor readiness, and paginated request management
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setConfirmCleanup(true)}
            className="btn btn-sm h-9 px-3.5 rounded-xl bg-white border border-zinc-200 text-zinc-700 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 gap-1.5 transition-all cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            Expire overdue requests
          </button>

          {(stats?.donors?.pending_applications ?? 0) > 0 && (
            <Link
              to="/admin/applications"
              className="btn btn-sm h-9 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-1.5 shadow-xs shadow-red-600/20"
            >
              <span className="font-mono-num">
                {stats?.donors.pending_applications}
              </span>
              pending application(s)
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* KPI Stat Cards */}
      {loadingStats ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="surface-card rounded-2xl p-4 h-24 bg-zinc-100"
            />
          ))}
        </div>
      ) : errorStats ? (
        <div className="surface-card rounded-2xl p-5 border-red-200/80 bg-red-50/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>Could not load platform dashboard statistics.</span>
          </div>
          <button
            type="button"
            onClick={() => refetchStats()}
            className="btn btn-xs h-8 px-3 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-4 space-y-1">
              <p className="text-xs text-zinc-500">Registered users</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900">
                {stats.users.total}
              </p>
              <p className="text-xs text-zinc-500">
                {stats.users.active} active · {stats.users.admins} admin(s)
              </p>
            </div>

            <div className="surface-card rounded-2xl p-4 space-y-1">
              <p className="text-xs text-zinc-500">Verified donors</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900">
                {stats.donors.total_verified}
              </p>
              <p className="text-xs text-emerald-700 font-medium">
                {stats.donors.eligible_now} eligible today
              </p>
            </div>

            <div className="surface-card rounded-2xl p-4 space-y-1">
              <p className="text-xs text-zinc-500">Open blood requests</p>
              <p className="font-mono-num text-2xl font-semibold text-red-600">
                {stats.blood_requests.open}
              </p>
              <p className="text-xs text-zinc-500">
                {stats.blood_requests.critical_open} critical ·{" "}
                {stats.blood_requests.fulfilled} fulfilled
              </p>
            </div>

            <div className="surface-card rounded-2xl p-4 space-y-1">
              <p className="text-xs text-zinc-500">Units donated</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900">
                {stats.donations.total_units_donated}
              </p>
              <p className="text-xs text-zinc-500">
                {stats.donations.verified_records}/
                {stats.donations.total_records} records verified
              </p>
            </div>
          </div>

          {/* Verified Donors by Blood Group */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  Verified Donor Distribution by Blood Group
                </h2>
                <p className="text-xs text-zinc-500">
                  Available verified donors:{" "}
                  <span className="font-mono-num font-medium text-zinc-800">
                    {stats.donors.available}
                  </span>{" "}
                  · Pending applications:{" "}
                  <span className="font-mono-num font-medium text-zinc-800">
                    {stats.donors.pending_applications}
                  </span>
                </p>
              </div>
              <Link
                to="/admin/donors"
                className="text-xs font-medium text-red-700 hover:text-red-800 inline-flex items-center gap-1"
              >
                Open donor directory <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {BLOOD_GROUPS.map((bg) => {
                const count = stats.donors.by_blood_group?.[bg] ?? 0;
                const pct = Math.round((count / maxBloodGroupCount) * 100);
                return (
                  <div
                    key={bg}
                    className="rounded-xl border border-zinc-200 bg-stone-50/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-semibold text-zinc-900">
                        {bg}
                      </span>
                      <span className="font-mono-num text-sm font-semibold text-red-700">
                        {count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-red-600 transition-all duration-500"
                        style={{
                          width: `${count > 0 ? Math.max(12, pct) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : null}

      {/* Paginated Blood Requests Management */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-zinc-900">
                All Blood Requests
              </h2>
              <span className="font-mono-num text-xs text-zinc-500">
                ({totalRequests} total)
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              Server-side search & pagination across all patient blood requests
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center gap-2 h-10 px-3 rounded-xl border border-zinc-200/90 bg-white w-full sm:w-56 transition-all focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                type="text"
                placeholder="Patient, hospital, ID..."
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
              ariaLabel="Filter by blood group"
              className="w-40"
              value={bloodFilter}
              options={BLOOD_OPTIONS}
              onChange={(val) => {
                setBloodFilter(val);
                setPage(1);
              }}
            />

            <SelectDropdown
              ariaLabel="Filter requests by status"
              className="w-36"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            />
          </div>
        </div>

        {loadingReqs ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
          </div>
        ) : errorReqs ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-red-700">
              Failed to load blood requests.
            </p>
            <button
              type="button"
              onClick={() => refetchReqs()}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-zinc-600">
              No blood requests match the selected filter.
            </p>
            {(search || statusFilter !== "ALL" || bloodFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setBloodFilter("ALL");
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>ID</th>
                    <th>Patient</th>
                    <th>Group</th>
                    <th>Hospital</th>
                    <th>Needed</th>
                    <th>Urgency</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-stone-50/70">
                      <td className="font-mono-num text-xs text-zinc-500">
                        #{req.id}
                      </td>
                      <td className="font-medium text-zinc-900">
                        {req.patient_name}
                      </td>
                      <td>
                        <BloodGroupBadge group={req.blood_group} size="sm" />
                      </td>
                      <td className="text-zinc-600 max-w-44 truncate">
                        {req.hospital_name}
                      </td>
                      <td className="font-mono-num text-xs text-zinc-700">
                        {req.needed_date}
                      </td>
                      <td>
                        <UrgencyBadge urgency={req.urgency} />
                      </td>
                      <td>
                        <RequestStatusBadge status={req.status} />
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPledgesTarget(req)}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Users className="w-3 h-3" />
                            Pledges
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReq(req)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                            title="Edit request"
                            aria-label="Edit request"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(req)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete request"
                            aria-label="Delete request"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-zinc-200">
              {requests.map((req) => (
                <div key={req.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-[11px] text-zinc-400">
                        #{req.id} · Needed {req.needed_date}
                      </span>
                      <p className="font-semibold text-sm text-zinc-900">
                        {req.patient_name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {req.hospital_name}
                      </p>
                    </div>
                    <BloodGroupBadge group={req.blood_group} size="sm" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <UrgencyBadge urgency={req.urgency} />
                    <RequestStatusBadge status={req.status} />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setPledgesTarget(req)}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Pledges
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingReq(req)}
                        className="p-2 rounded-lg text-zinc-600 hover:bg-zinc-100"
                        aria-label="Edit request"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(req)}
                        className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                        aria-label="Delete request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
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

      <BloodRequestFormModal
        isOpen={!!editingReq}
        initialData={editingReq}
        isSubmitting={updateMutation.isPending}
        onClose={() => setEditingReq(null)}
        onSubmitForm={async (payload) => {
          if (editingReq) {
            await updateMutation.mutateAsync({ id: editingReq.id, payload });
          }
        }}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete blood request"
        message={`Permanently delete blood request #${deleteTarget?.id} for ${deleteTarget?.patient_name}?`}
        confirmLabel="Delete request"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        isOpen={confirmCleanup}
        title="Expire overdue blood requests"
        message="This will automatically mark all open blood requests whose needed date has passed as expired. Continue?"
        confirmLabel="Run cleanup"
        variant="primary"
        isLoading={cleanupMutation.isPending}
        onConfirm={() => cleanupMutation.mutate()}
        onCancel={() => setConfirmCleanup(false)}
      />

      <RequestPledgesModal
        request={pledgesTarget}
        onClose={() => setPledgesTarget(null)}
      />
    </div>
  );
};
