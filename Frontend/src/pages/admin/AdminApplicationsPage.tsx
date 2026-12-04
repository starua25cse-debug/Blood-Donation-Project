import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  fetchDonorApplications,
  reviewDonorApplication,
} from "../../api/admin";
import { getApiErrorMessage } from "../../api/client";
import type { DonorApplicationResponse } from "../../types/api";
import { maskNidNumber } from "../../utils/date";
import { BloodGroupBadge } from "../../components/common/BloodPrimitives";

export const AdminApplicationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [searchTerm, setSearchTerm] = useState("");
  const [revealedNids, setRevealedNids] = useState<Record<number, boolean>>({});
  const [reviewAction, setReviewAction] = useState<{
    app: DonorApplicationResponse;
    decision: "approved" | "rejected";
  } | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const {
    data: applications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<DonorApplicationResponse[]>({
    queryKey: ["admin-donor-applications"],
    queryFn: () => fetchDonorApplications(),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      admin_note,
    }: {
      id: number;
      decision: "approved" | "rejected";
      admin_note: string;
    }) =>
      reviewDonorApplication(id, {
        decision,
        admin_note: admin_note.trim() || null,
      }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.decision === "approved"
          ? "Donor application approved"
          : "Donor application rejected",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-donor-applications"] });
      queryClient.invalidateQueries({ queryKey: ["my-donor-application"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      setReviewAction(null);
      setAdminNote("");
      setNoteError(null);
    },
    onError: (err) =>
      toast.error(
        getApiErrorMessage(err, "Failed to review donor application"),
      ),
  });

  const counts = useMemo(
    () => ({
      ALL: applications.length,
      pending: applications.filter((a) => a.status === "pending").length,
      approved: applications.filter((a) => a.status === "approved").length,
      rejected: applications.filter((a) => a.status === "rejected").length,
    }),
    [applications],
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${a.full_name} ${a.username} ${a.mobile_number} ${a.education_institution} ${a.blood_group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, statusFilter, searchTerm]);

  const toggleRevealNid = (appId: number) => {
    setRevealedNids((prev) => ({ ...prev, [appId]: !prev[appId] }));
  };

  const handleConfirmReview = () => {
    if (!reviewAction) return;
    if (reviewAction.decision === "rejected" && adminNote.trim().length < 5) {
      setNoteError(
        "Please provide a clear rejection reason (at least 5 characters) for the applicant.",
      );
      return;
    }
    setNoteError(null);
    reviewMutation.mutate({
      id: reviewAction.app.id,
      decision: reviewAction.decision,
      admin_note: adminNote,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Donor Applications
          </h1>
          <p className="text-sm text-zinc-600 mt-0.5">
            Verify applicant NID and eligibility details before listing in the
            emergency directory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center gap-2 h-9 px-3 rounded-xl border border-zinc-200/90 bg-white w-full sm:w-56 transition-all focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12">
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Search name, phone, institute"
              className="w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 outline-none"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex p-1 rounded-xl bg-white border border-zinc-200">
            {(["pending", "ALL", "approved", "rejected"] as const).map((st) => {
              const label =
                st === "ALL" ? "All" : st.charAt(0).toUpperCase() + st.slice(1);
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {label}{" "}
                  <span className="font-mono-num opacity-75">
                    ({counts[st]})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-14 rounded-xl bg-zinc-100" />
            <div className="h-14 rounded-xl bg-zinc-100" />
            <div className="h-14 rounded-xl bg-zinc-100" />
          </div>
        ) : isError ? (
          <div className="p-8 text-center space-y-3">
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="w-4 h-4" />
              <span>Failed to load donor applications.</span>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No donor applications match this filter.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>Applicant</th>
                    <th>Group</th>
                    <th>Mobile</th>
                    <th>NID (Masked)</th>
                    <th>Institution</th>
                    <th>Status</th>
                    <th className="text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {filtered.map((app) => {
                    const isRevealed = Boolean(revealedNids[app.id]);
                    return (
                      <tr key={app.id} className="hover:bg-stone-50/70">
                        <td>
                          <div className="font-medium text-zinc-900">
                            {app.full_name}
                          </div>
                          <div className="text-xs text-zinc-500">
                            @{app.username}
                          </div>
                        </td>
                        <td>
                          <BloodGroupBadge group={app.blood_group} size="sm" />
                        </td>
                        <td className="font-mono-num text-xs text-zinc-700">
                          {app.mobile_number}
                        </td>
                        <td>
                          <div className="inline-flex items-center gap-1.5 font-mono-num text-xs text-zinc-700">
                            <span>
                              {isRevealed
                                ? app.nid_number
                                : maskNidNumber(app.nid_number)}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRevealNid(app.id)}
                              aria-label={
                                isRevealed ? "Mask NID" : "Reveal NID"
                              }
                              title={
                                isRevealed ? "Hide full NID" : "Show full NID"
                              }
                              className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="text-zinc-600 max-w-44 truncate">
                          {app.education_institution}
                        </td>
                        <td>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${
                              app.status === "approved"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                                : app.status === "rejected"
                                  ? "bg-red-50 text-red-700 border-red-200/80"
                                  : "bg-amber-50 text-amber-800 border-amber-200/80"
                            }`}
                          >
                            {app.status === "approved" && (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            {app.status === "pending" && (
                              <Clock className="w-3 h-3" />
                            )}
                            {app.status === "rejected" && (
                              <XCircle className="w-3 h-3" />
                            )}
                            {app.status}
                          </span>
                        </td>
                        <td>
                          {app.status === "pending" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminNote("");
                                  setNoteError(null);
                                  setReviewAction({
                                    app,
                                    decision: "approved",
                                  });
                                }}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminNote("");
                                  setNoteError(null);
                                  setReviewAction({
                                    app,
                                    decision: "rejected",
                                  });
                                }}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="block text-right text-xs text-zinc-400">
                              Reviewed
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-zinc-200">
              {filtered.map((app) => {
                const isRevealed = Boolean(revealedNids[app.id]);
                return (
                  <div key={app.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-zinc-900">
                          {app.full_name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          @{app.username} · {app.education_institution}
                        </p>
                      </div>
                      <BloodGroupBadge group={app.blood_group} size="sm" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-zinc-600">
                      <span>
                        Mobile:{" "}
                        <strong className="font-mono-num text-zinc-800">
                          {app.mobile_number}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        NID:{" "}
                        <strong className="font-mono-num text-zinc-800">
                          {isRevealed
                            ? app.nid_number
                            : maskNidNumber(app.nid_number)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => toggleRevealNid(app.id)}
                          className="p-0.5 text-zinc-500"
                        >
                          {isRevealed ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-medium capitalize text-zinc-700">
                        Status: {app.status}
                      </span>
                      {app.status === "pending" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAdminNote("");
                              setNoteError(null);
                              setReviewAction({ app, decision: "approved" });
                            }}
                            className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdminNote("");
                              setNoteError(null);
                              setReviewAction({ app, decision: "rejected" });
                            }}
                            className="h-8 px-3 rounded-lg border border-red-200 text-red-700 text-xs font-medium"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {reviewAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] animate-backdrop-enter"
            onClick={() => {
              setReviewAction(null);
              setAdminNote("");
              setNoteError(null);
            }}
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 animate-modal-enter space-y-4">
            <div>
              <h3 className="font-semibold text-base text-zinc-900 capitalize">
                {reviewAction.decision} application —{" "}
                {reviewAction.app.full_name}
              </h3>
              <p className="text-xs text-zinc-500 mt-1">
                NID:{" "}
                <span className="font-mono-num">
                  {reviewAction.app.nid_number}
                </span>{" "}
                · Group:{" "}
                <span className="font-mono-num">
                  {reviewAction.app.blood_group}
                </span>
                {reviewAction.app.weight_kg
                  ? ` · ${reviewAction.app.weight_kg} kg`
                  : ""}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                {reviewAction.decision === "rejected" ? (
                  <>
                    Rejection reason <span className="text-red-600">*</span>
                  </>
                ) : (
                  "Admin review note (optional)"
                )}
              </label>
              <textarea
                rows={2}
                className={`w-full px-3.5 py-2 rounded-xl border bg-white text-sm text-zinc-900 outline-none transition-all ${
                  noteError
                    ? "border-red-500 ring-4 ring-red-500/12"
                    : "border-zinc-200/90 focus:border-red-500 focus:ring-4 focus:ring-red-500/12"
                }`}
                placeholder={
                  reviewAction.decision === "rejected"
                    ? "e.g. Unclear NID details or weight below eligibility threshold"
                    : "e.g. Verified NID and eligibility"
                }
                value={adminNote}
                onChange={(e) => {
                  setAdminNote(e.target.value);
                  if (noteError) setNoteError(null);
                }}
              />
              {noteError && <p className="text-xs text-red-600">{noteError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
                onClick={() => {
                  setReviewAction(null);
                  setAdminNote("");
                  setNoteError(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewMutation.isPending}
                className={`btn btn-sm h-9 px-4 rounded-xl border-0 text-white cursor-pointer ${
                  reviewAction.decision === "approved"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
                onClick={handleConfirmReview}
              >
                {reviewMutation.isPending && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                Confirm {reviewAction.decision}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
