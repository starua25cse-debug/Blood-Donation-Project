import React, { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";
import type {
  BloodRequestCreate,
  BloodRequestResponse,
  DonorNotificationResponse,
  RequestStatus,
} from "../../types/api";
import { getLocalTodayISO } from "../../utils/date";
import { BloodRequestFormModal } from "../../components/requests/BloodRequestFormModal";
import { RequestPledgesModal } from "../../components/requests/PledgeModals";
import { ConfirmModal } from "../../components/common/ConfirmModal";
import {
  BloodGroupBadge,
  RequestStatusBadge,
  UrgencyBadge,
} from "../../components/common/BloodPrimitives";
import {
  AnimatedCounter,
  LiquidDropletProgress,
  RecoveryCooldownRing,
} from "../../components/common/BloodAnimations";

const COOLDOWN_DAYS = 90;

export const UserDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = getLocalTodayISO();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<BloodRequestResponse | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<BloodRequestResponse | null>(
    null,
  );
  const [pledgesTarget, setPledgesTarget] =
    useState<BloodRequestResponse | null>(null);

  const {
    data: allRequests = [],
    isLoading: loadingReqs,
    isError: errorReqs,
    refetch: refetchReqs,
  } = useQuery<BloodRequestResponse[]>({
    queryKey: ["blood-requests"],
    queryFn: async () => {
      const { data } = await apiClient.get<BloodRequestResponse[]>(
        "/blood-requests/",
        { params: { status_filter: "all", limit: 100 } },
      );
      return data;
    },
  });

  const { data: notifications = [] } = useQuery<DonorNotificationResponse[]>({
    queryKey: ["donor-notifications", user?.id, user?.is_verified],
    enabled: Boolean(user?.is_verified),
    queryFn: async () => {
      const { data } = await apiClient.get<DonorNotificationResponse[]>(
        "/donors/notifications",
      );
      return Array.isArray(data) ? data : [];
    },
  });

  const myRequests = allRequests.filter((r) => r.requester_id === user?.id);
  const openRequestsCount = myRequests.filter(
    (r) => r.status === "open" && r.needed_date >= todayStr,
  ).length;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const daysRemaining = Math.max(0, user?.days_remaining ?? 0);
  const canDonateNow = user?.can_donate_now ?? true;
  const effectiveDaysRemaining = canDonateNow ? 0 : daysRemaining;
  const daysElapsed = canDonateNow
    ? COOLDOWN_DAYS
    : Math.max(0, COOLDOWN_DAYS - daysRemaining);
  const cooldownPercent = canDonateNow
    ? 100
    : Math.min(
        99,
        Math.max(4, Math.round((daysElapsed / COOLDOWN_DAYS) * 100)),
      );

  const invalidateRequestCaches = () => {
    queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
    queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
    queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
    queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
    queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: BloodRequestCreate) =>
      apiClient.post("/blood-requests/", payload),
    onSuccess: () => {
      toast.success("Blood request created");
      invalidateRequestCaches();
      setIsFormOpen(false);
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Could not create blood request")),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<BloodRequestCreate> & { status?: RequestStatus };
    }) => apiClient.patch(`/blood-requests/${id}`, payload),
    onSuccess: () => {
      toast.success("Request updated");
      invalidateRequestCaches();
      setEditingReq(null);
      setIsFormOpen(false);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Update failed")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/blood-requests/${id}`),
    onSuccess: () => {
      toast.success("Request deleted");
      invalidateRequestCaches();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(getApiErrorMessage(err, "Delete failed")),
  });

  const markSingleReadMutation = useMutation({
    mutationFn: (id: number) => apiClient.patch(`/donors/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Could not update alert status"));
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiClient.patch("/donors/notifications/read-all"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
      toast.success("All alerts marked as read");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Failed to update notifications"));
    },
  });

  const isNotifUpdating =
    markSingleReadMutation.isPending || markAllReadMutation.isPending;

  const markSingleRead = (id: number) => {
    if (isNotifUpdating) return;
    markSingleReadMutation.mutate(id);
  };

  const markAllRead = () => {
    if (isNotifUpdating) return;
    markAllReadMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Member Dashboard
          </h1>
          <p className="text-sm text-zinc-600 mt-0.5">
            Track your donation recovery window, active requests, and donor
            alerts
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingReq(null);
            setIsFormOpen(true);
          }}
          className="btn btn-sm h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-1.5 self-start sm:self-auto shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New blood request
        </button>
      </div>

      {!user?.is_verified && (
        <div className="surface-card rounded-2xl p-4 border-amber-200/90 bg-amber-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
              strokeWidth={1.75}
            />
            <div>
              <p className="text-sm font-medium text-zinc-900">
                Complete donor verification to appear in the Emergency Directory
              </p>
              <p className="text-xs text-zinc-600 mt-0.5">
                Verified donors can pledge units on urgent patient requests and
                receive hospital alerts.
              </p>
            </div>
          </div>
          <Link
            to="/dashboard/donor-apply"
            className="btn btn-sm h-9 px-3.5 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100/60 gap-1.5 shrink-0 self-start sm:self-auto transition-all"
          >
            Verify profile
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-4 space-y-1 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.04)] hover:border-red-200/80 transition-colors">
          <p className="text-xs text-zinc-500">Blood group</p>
          <p className="font-mono-num text-2xl font-semibold text-red-600">
            {user?.blood_group}
          </p>
          <p className="text-xs text-zinc-600">
            {user?.is_available ? "Available for calls" : "Marked unavailable"}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.04)] hover:border-red-200/80 transition-colors">
          <p className="text-xs text-zinc-500">Eligibility</p>
          <p className="font-mono-num text-2xl font-semibold text-zinc-900">
            {canDonateNow ? (
              "Ready"
            ) : (
              <AnimatedCounter target={daysRemaining} suffix="d" />
            )}
          </p>
          <p className="text-xs text-zinc-600">
            {canDonateNow ? "Past 90-day cooldown" : "Days remaining"}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.04)] hover:border-red-200/80 transition-colors">
          <p className="text-xs text-zinc-500">My blood requests</p>
          <p className="text-2xl font-semibold text-zinc-900">
            <AnimatedCounter target={myRequests.length} />
          </p>
          <p className="text-xs text-zinc-600">
            {openRequestsCount} currently open
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4 space-y-1 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.04)] hover:border-red-200/80 transition-colors">
          <p className="text-xs text-zinc-500">Unread alerts</p>
          <p className="text-2xl font-semibold text-zinc-900">
            <AnimatedCounter target={unreadCount} />
          </p>
          <p className="text-xs text-zinc-600">
            {user?.is_verified ? "Compatible matches" : "Verify to unlock"}
          </p>
        </div>
      </div>

      {/* 90-Day Cooldown Tracker */}
      <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              90-Day Donation Cooldown Tracker
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Mandatory recovery window between whole-blood donations
            </p>
          </div>
          {canDonateNow ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 self-start">
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              Eligible to donate today
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200/80 self-start">
              <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
              {daysRemaining} days until eligible
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-stone-50/80 border border-zinc-200/70">
          <RecoveryCooldownRing
            daysRemaining={effectiveDaysRemaining}
            totalCooldownDays={COOLDOWN_DAYS}
            size={104}
          />

          <div className="flex-1 w-full space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 font-mono-num">
                Day {daysElapsed} of {COOLDOWN_DAYS}
              </span>
              <span className="font-mono-num text-zinc-500">
                {cooldownPercent}% recovery complete
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full bg-white overflow-hidden border border-zinc-200/80"
              role="progressbar"
              aria-valuenow={daysElapsed}
              aria-valuemin={0}
              aria-valuemax={COOLDOWN_DAYS}
            >
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  canDonateNow ? "bg-emerald-600" : "bg-red-600"
                }`}
                style={{ width: `${cooldownPercent}%` }}
              />
            </div>
            <p className="text-xs text-zinc-500">
              {canDonateNow
                ? "Your hemoglobin and red blood cell recovery window is complete."
                : "Rest, stay hydrated, and allow full recovery before your next donation."}
            </p>
          </div>

          <div className="shrink-0 pl-2 sm:border-l sm:border-zinc-200/80 flex flex-col items-center">
            <LiquidDropletProgress
              percentage={cooldownPercent}
              size={52}
              label={`${cooldownPercent}%`}
            />
            <span className="text-[10px] text-zinc-400 mt-0.5">Readiness</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-zinc-600">
          <div className="rounded-xl bg-stone-50 border border-zinc-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span>Last recorded donation</span>
            <span className="font-mono-num font-medium text-zinc-900">
              {user?.last_donation_date || "None recorded"}
            </span>
          </div>
          <div className="rounded-xl bg-stone-50 border border-zinc-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <span>Next eligible date</span>
            <span className="font-mono-num font-medium text-zinc-900">
              {user?.next_eligible_date || "Eligible now"}
            </span>
          </div>
        </div>
      </div>

      {/* My Blood Requests */}
      <div className="surface-card rounded-2xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              My Blood Requests
            </h2>
            <p className="text-xs text-zinc-500">
              Review incoming donor pledges or update request status
            </p>
          </div>
          <span className="font-mono-num text-xs text-zinc-500">
            {myRequests.length} total
          </span>
        </div>

        {loadingReqs ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
          </div>
        ) : errorReqs ? (
          <div className="p-6 flex items-center justify-between gap-3 text-sm text-red-700 bg-red-50/40">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Unable to load your blood requests.
            </span>
            <button
              type="button"
              onClick={() => refetchReqs()}
              className="btn btn-xs h-8 px-3 rounded-lg bg-white border border-red-200 text-red-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : myRequests.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-800">
              No blood requests created yet
            </p>
            <p className="text-xs text-zinc-500">
              Create a request whenever a patient needs urgent blood support.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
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
                  {myRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-stone-50/70">
                      <td className="font-medium text-zinc-900">
                        {req.patient_name}
                      </td>
                      <td>
                        <BloodGroupBadge group={req.blood_group} size="sm" />
                      </td>
                      <td className="text-zinc-600 max-w-48 truncate">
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
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                          >
                            <Users className="w-3 h-3" />
                            Pledges
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReq(req);
                              setIsFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
                            title="Edit"
                            aria-label="Edit request"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(req)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete"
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
              {myRequests.map((req) => (
                <div key={req.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-zinc-900">
                        {req.patient_name}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {req.hospital_name}
                      </p>
                    </div>
                    <BloodGroupBadge group={req.blood_group} size="sm" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <UrgencyBadge urgency={req.urgency} />
                    <RequestStatusBadge status={req.status} />
                    <span className="font-mono-num text-xs text-zinc-500 ml-auto">
                      {req.needed_date}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPledgesTarget(req)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-red-50 hover:text-red-700"
                    >
                      <Users className="w-3.5 h-3.5" />
                      View pledges
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReq(req);
                          setIsFormOpen(true);
                        }}
                        className="p-2 rounded-xl text-zinc-600 hover:bg-zinc-100"
                        aria-label="Edit request"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(req)}
                        className="p-2 rounded-xl text-red-600 hover:bg-red-50"
                        aria-label="Delete request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Donor Alerts / Notifications */}
      <div className="surface-card rounded-2xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-red-600" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-zinc-900">
              Donor Alerts
            </h2>
            <span className="font-mono-num text-xs text-zinc-500">
              ({notifications.length})
            </span>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={isNotifUpdating}
              onClick={markAllRead}
              className="text-xs font-medium text-red-700 hover:text-red-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="p-5">
          {!user?.is_verified ? (
            <p className="text-sm text-zinc-500">
              Alerts appear here once your donor verification application is
              approved.
            </p>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-zinc-500">No donor alerts yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {notifications.slice(0, 8).map((n) => (
                <li
                  key={n.id}
                  onClick={() => !n.is_read && markSingleRead(n.id)}
                  className={`py-3 flex items-start justify-between gap-3 ${
                    !n.is_read ? "cursor-pointer" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-semibold text-red-700">
                        {n.blood_group}
                      </span>
                      <span className="text-xs font-medium text-zinc-900 truncate">
                        {n.title || n.hospital_name}
                      </span>
                    </div>
                    <p
                      className={`text-sm ${
                        !n.is_read
                          ? "font-medium text-zinc-900"
                          : "text-zinc-600"
                      }`}
                    >
                      {n.message}
                    </p>
                    <p className="font-mono-num text-[11px] text-zinc-400">
                      {new Date(n.created_at).toLocaleString(undefined, {
                        timeZone: "Asia/Dhaka",
                      })}
                    </p>
                  </div>
                  {!n.is_read && (
                    <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200/80 text-[11px] font-medium text-red-700 shrink-0">
                      Unread
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <BloodRequestFormModal
        isOpen={isFormOpen}
        initialData={editingReq}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setIsFormOpen(false);
          setEditingReq(null);
        }}
        onSubmitForm={async (payload) => {
          if (editingReq) {
            await updateMutation.mutateAsync({ id: editingReq.id, payload });
          } else {
            await createMutation.mutateAsync(payload);
          }
        }}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete blood request"
        message={`Delete request for ${deleteTarget?.patient_name}?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />

      <RequestPledgesModal
        request={pledgesTarget}
        onClose={() => setPledgesTarget(null)}
      />
    </div>
  );
};
