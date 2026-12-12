import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  HeartPulse,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import {
  fetchDonorApplications,
  reviewDonorApplication,
} from "../../api/admin";
import { getApiErrorMessage } from "../../api/client";
import type { DonorApplicationResponse } from "../../types/api";
import { getLocalTodayISO, maskNidNumber } from "../../utils/date";
import { BloodGroupBadge } from "../../components/common/BloodPrimitives";

const MS_PER_DAY = 86_400_000;
const COOLDOWN_DAYS = 90;

function parseDateOnlyUtc(dateStr: string | null): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [year, month, day] = parts;
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDateOnly(dateStr: string | null): string {
  const parsed = parseDateOnlyUtc(dateStr);
  if (!parsed) return "Not provided";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function formatDateTime(isoStr: string | null): string {
  if (!isoStr) return "Pending";
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(parsed);
}

function calculateAgeYears(dobStr: string | null): number | null {
  const dob = parseDateOnlyUtc(dobStr);
  const today = parseDateOnlyUtc(getLocalTodayISO());
  if (!dob || !today) return null;
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function getCooldownEligibility(lastDonationDate: string | null): {
  canDonateNow: boolean;
  daysRemaining: number;
  nextEligibleDate: string | null;
} {
  const last = parseDateOnlyUtc(lastDonationDate);
  const today = parseDateOnlyUtc(getLocalTodayISO());
  if (!last || !today) {
    return { canDonateNow: true, daysRemaining: 0, nextEligibleDate: null };
  }
  const nextEligible = new Date(last.getTime() + COOLDOWN_DAYS * MS_PER_DAY);
  const diffDays = Math.ceil(
    (nextEligible.getTime() - today.getTime()) / MS_PER_DAY,
  );
  const daysRemaining = Math.max(0, diffDays);
  return {
    canDonateNow: daysRemaining === 0,
    daysRemaining,
    nextEligibleDate: nextEligible.toISOString().slice(0, 10),
  };
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "approved"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
      : status === "rejected"
        ? "bg-red-50 text-red-700 border-red-200/80"
        : "bg-amber-50 text-amber-800 border-amber-200/80";

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize border ${style}`}
    >
      {status === "approved" && <CheckCircle2 className="w-3 h-3" />}
      {status === "pending" && <Clock className="w-3 h-3" />}
      {status === "rejected" && <XCircle className="w-3 h-3" />}
      {status}
    </span>
  );
}

export const AdminApplicationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [searchTerm, setSearchTerm] = useState("");
  const [revealedNids, setRevealedNids] = useState<Record<number, boolean>>({});

  const [selectedApp, setSelectedApp] =
    useState<DonorApplicationResponse | null>(null);
  const [drawerNidRevealed, setDrawerNidRevealed] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<
    "approved" | "rejected" | null
  >(null);

  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    data: applications = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<DonorApplicationResponse[]>({
    queryKey: ["admin-donor-applications"],
    queryFn: () => fetchDonorApplications(),
  });

  const closeDrawer = () => {
    setSelectedApp(null);
    setDrawerNidRevealed(false);
    setAdminNote("");
    setNoteError(null);
    setSubmitError(null);
    setConfirmingReject(false);
    setPendingDecision(null);
  };

  const openDrawer = (app: DonorApplicationResponse) => {
    setSelectedApp(app);
    setDrawerNidRevealed(false);
    setAdminNote("");
    setNoteError(null);
    setSubmitError(null);
    setConfirmingReject(false);
    setPendingDecision(null);
  };

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      admin_note,
    }: {
      id: number;
      decision: "approved" | "rejected";
      admin_note: string;
    }) => {
      setPendingDecision(decision);
      setSubmitError(null);
      return reviewDonorApplication(id, {
        decision,
        admin_note: admin_note.trim() || null,
      });
    },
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
      closeDrawer();
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, "Failed to review donor application");
      setSubmitError(msg);
      setPendingDecision(null);
      toast.error(msg);
    },
  });

  useEffect(() => {
    if (!selectedApp) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !reviewMutation.isPending) {
        closeDrawer();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedApp, reviewMutation.isPending]);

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
          `${a.full_name} ${a.username} ${a.email ?? ""} ${a.mobile_number} ${a.education_institution} ${a.blood_group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, statusFilter, searchTerm]);

  const toggleRevealNid = (appId: number) => {
    setRevealedNids((prev) => ({ ...prev, [appId]: !prev[appId] }));
  };

  const handleApproveClick = () => {
    if (!selectedApp || reviewMutation.isPending) return;
    setNoteError(null);
    setConfirmingReject(false);
    reviewMutation.mutate({
      id: selectedApp.id,
      decision: "approved",
      admin_note: adminNote,
    });
  };

  const handleRejectIntent = () => {
    if (!selectedApp || reviewMutation.isPending) return;
    if (adminNote.trim().length < 5) {
      setNoteError(
        "Please provide a clear rejection reason (at least 5 characters) before rejecting.",
      );
      noteInputRef.current?.focus();
      return;
    }
    setNoteError(null);
    setSubmitError(null);
    setConfirmingReject(true);
  };

  const handleConfirmReject = () => {
    if (!selectedApp || reviewMutation.isPending) return;
    if (adminNote.trim().length < 5) {
      setConfirmingReject(false);
      setNoteError(
        "Please provide a clear rejection reason (at least 5 characters) before rejecting.",
      );
      noteInputRef.current?.focus();
      return;
    }
    setNoteError(null);
    reviewMutation.mutate({
      id: selectedApp.id,
      decision: "rejected",
      admin_note: adminNote,
    });
  };

  const selectedAge = selectedApp
    ? calculateAgeYears(selectedApp.date_of_birth)
    : null;
  const selectedCooldown = selectedApp
    ? getCooldownEligibility(selectedApp.last_donation_date)
    : null;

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
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {filtered.map((app) => {
                    const isRevealed = Boolean(revealedNids[app.id]);
                    const isSelected = selectedApp?.id === app.id;
                    return (
                      <tr
                        key={app.id}
                        tabIndex={0}
                        onClick={() => openDrawer(app)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openDrawer(app);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus:outline-none focus-visible:bg-red-50/40 ${
                          isSelected
                            ? "bg-red-50/45"
                            : "hover:bg-stone-50/80"
                        }`}
                      >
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
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleRevealNid(app.id);
                              }}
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
                          <StatusBadge status={app.status} />
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDrawer(app);
                            }}
                            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              app.status === "pending"
                                ? "border-red-200 bg-red-50/70 text-red-700 hover:bg-red-600 hover:text-white hover:border-red-600"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-stone-50"
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Review
                          </button>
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
                  <div
                    key={app.id}
                    onClick={() => openDrawer(app)}
                    className="p-4 space-y-3 cursor-pointer hover:bg-stone-50/70 transition-colors"
                  >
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
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRevealNid(app.id);
                          }}
                          aria-label={isRevealed ? "Mask NID" : "Reveal NID"}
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
                      <StatusBadge status={app.status} />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawer(app);
                        }}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                          app.status === "pending"
                            ? "border-red-200 bg-red-50/70 text-red-700"
                            : "border-zinc-200 bg-white text-zinc-700"
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Review
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {selectedApp &&
        selectedCooldown &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-drawer-title"
          >
            <div
              className="fixed inset-0 bg-zinc-950/35 backdrop-blur-[1px] animate-backdrop-enter"
              onClick={() => {
                if (!reviewMutation.isPending) closeDrawer();
              }}
            />

            <aside className="relative z-10 w-full max-w-2xl h-dvh bg-white border-l border-zinc-200 shadow-2xl flex flex-col animate-drawer-enter">
              {/* Sticky Header */}
              <header className="shrink-0 px-6 py-4 border-b border-zinc-200 bg-white flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200/70 text-[11px] font-semibold tracking-wide uppercase">
                      Application #{selectedApp.id}
                    </span>
                    <StatusBadge status={selectedApp.status} />
                  </div>
                  <div className="flex items-center gap-2.5 pt-0.5">
                    <h2
                      id="review-drawer-title"
                      className="text-lg font-semibold text-zinc-900 truncate"
                    >
                      {selectedApp.full_name}
                    </h2>
                    <BloodGroupBadge group={selectedApp.blood_group} size="sm" />
                  </div>
                  <p className="text-xs text-zinc-500">
                    @{selectedApp.username} · User #{selectedApp.user_id}
                    {selectedApp.email ? ` · ${selectedApp.email}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={reviewMutation.isPending}
                  onClick={closeDrawer}
                  aria-label="Close review drawer"
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-stone-50/40">
                {/* Section (a): Identity & Click-to-Reveal Full NID */}
                <section
                  aria-labelledby="section-identity"
                  className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </span>
                      <h3
                        id="section-identity"
                        className="text-sm font-semibold text-zinc-900"
                      >
                        Identity &amp; NID Verification
                      </h3>
                    </div>
                  </div>

                  {/* Click-to-Reveal NID Box */}
                  <div className="rounded-xl border border-zinc-200/80 bg-stone-50/70 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                        National ID (NID)
                      </p>
                      <p className="font-mono-num text-sm font-semibold text-zinc-900 mt-0.5 select-all">
                        {drawerNidRevealed
                          ? selectedApp.nid_number
                          : maskNidNumber(selectedApp.nid_number)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerNidRevealed((prev) => !prev)}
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
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                    <div>
                      <dt className="text-zinc-500">Email Address</dt>
                      <dd className="font-medium text-zinc-900 mt-0.5 break-all">
                        {selectedApp.email || "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Mobile Number</dt>
                      <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                        {selectedApp.mobile_number ||
                          selectedApp.phone_number ||
                          "Not provided"}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-zinc-500">Institution</dt>
                      <dd className="font-medium text-zinc-900 mt-0.5">
                        {selectedApp.education_institution}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Present Address</dt>
                      <dd className="text-zinc-800 mt-0.5 leading-relaxed">
                        {selectedApp.present_address}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Permanent Address</dt>
                      <dd className="text-zinc-800 mt-0.5 leading-relaxed">
                        {selectedApp.permanent_address}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Section (b): Clinical & 90-Day Cooldown Eligibility */}
                <section
                  aria-labelledby="section-clinical"
                  className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                        <HeartPulse className="w-4 h-4" />
                      </span>
                      <h3
                        id="section-clinical"
                        className="text-sm font-semibold text-zinc-900"
                      >
                        Clinical &amp; 90-Day Cooldown Eligibility
                      </h3>
                    </div>

                    {selectedCooldown.canDonateNow ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        <CheckCircle2 className="w-3 h-3" />
                        Eligible Now
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                        <Clock className="w-3 h-3" />
                        {selectedCooldown.daysRemaining}d cooldown
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                    <div>
                      <dt className="text-zinc-500">Blood Group</dt>
                      <dd className="mt-1">
                        <BloodGroupBadge
                          group={selectedApp.blood_group}
                          size="sm"
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Weight</dt>
                      <dd className="font-mono-num font-medium text-zinc-900 mt-1 flex items-center gap-1.5">
                        <span>
                          {selectedApp.weight_kg !== null
                            ? `${selectedApp.weight_kg} kg`
                            : "Not provided"}
                        </span>
                        {selectedApp.weight_kg !== null &&
                          selectedApp.weight_kg < 50 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">
                              &lt; 50 kg
                            </span>
                          )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Date of Birth / Age</dt>
                      <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                        {selectedApp.date_of_birth
                          ? `${formatDateOnly(selectedApp.date_of_birth)}${
                              selectedAge !== null ? ` (${selectedAge} yrs)` : ""
                            }`
                          : "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Last Donation Date</dt>
                      <dd className="font-mono-num font-medium text-zinc-900 mt-0.5">
                        {selectedApp.last_donation_date
                          ? formatDateOnly(selectedApp.last_donation_date)
                          : "No prior donation"}
                      </dd>
                    </div>
                    {selectedCooldown.nextEligibleDate && (
                      <div className="sm:col-span-2 rounded-xl bg-stone-50 border border-zinc-200/70 px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-zinc-600">
                          90-Day Cooldown Window
                        </span>
                        <span className="font-mono-num font-medium text-zinc-900">
                          {selectedCooldown.canDonateNow
                            ? `Cleared (${formatDateOnly(selectedCooldown.nextEligibleDate)})`
                            : `Eligible ${formatDateOnly(selectedCooldown.nextEligibleDate)} (${selectedCooldown.daysRemaining}d left)`}
                        </span>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <dt className="text-zinc-500">Medical Notes</dt>
                      <dd className="text-zinc-800 mt-0.5 leading-relaxed bg-stone-50/70 rounded-xl border border-zinc-100 px-3.5 py-2.5">
                        {selectedApp.medical_notes || "None reported"}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Section (c): Application Timeline */}
                <section
                  aria-labelledby="section-timeline"
                  className="rounded-2xl border border-zinc-200/90 bg-white p-5 space-y-3.5"
                >
                  <div className="flex items-center gap-2 pb-2.5 border-b border-zinc-100">
                    <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                      <CalendarClock className="w-4 h-4" />
                    </span>
                    <h3
                      id="section-timeline"
                      className="text-sm font-semibold text-zinc-900"
                    >
                      Application Timeline
                    </h3>
                  </div>

                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <li className="rounded-xl bg-stone-50/70 border border-zinc-100 px-3.5 py-2.5 flex items-start gap-2.5">
                      <span className="mt-1 w-2 h-2 rounded-full bg-red-600 shrink-0" />
                      <div>
                        <p className="font-medium text-zinc-900">
                          Application Submitted
                        </p>
                        <p className="font-mono-num text-zinc-600 mt-0.5">
                          {formatDateTime(selectedApp.created_at)}
                        </p>
                        <p className="text-zinc-500 mt-0.5">
                          Applicant @{selectedApp.username}
                        </p>
                      </div>
                    </li>

                    <li className="rounded-xl bg-stone-50/70 border border-zinc-100 px-3.5 py-2.5 flex items-start gap-2.5">
                      <span
                        className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                          selectedApp.status === "approved"
                            ? "bg-emerald-600"
                            : selectedApp.status === "rejected"
                              ? "bg-red-600"
                              : "bg-amber-500"
                        }`}
                      />
                      <div>
                        <p className="font-medium text-zinc-900 capitalize">
                          Review Status: {selectedApp.status}
                        </p>
                        <p className="font-mono-num text-zinc-600 mt-0.5">
                          {selectedApp.reviewed_at
                            ? formatDateTime(selectedApp.reviewed_at)
                            : "Pending"}
                        </p>
                        <p className="text-zinc-500 mt-0.5">
                          {selectedApp.reviewed_by_admin_id
                            ? `Reviewed by Admin #${selectedApp.reviewed_by_admin_id}`
                            : "Awaiting admin decision"}
                        </p>
                      </div>
                    </li>
                  </ol>

                  {selectedApp.admin_note && (
                    <div className="rounded-xl bg-stone-50 border border-zinc-200/80 px-3.5 py-2.5 text-xs">
                      <p className="font-medium text-zinc-700">
                        Recorded Admin Note
                      </p>
                      <p className="text-zinc-600 mt-0.5 leading-relaxed">
                        {selectedApp.admin_note}
                      </p>
                    </div>
                  )}
                </section>
              </div>

              {/* Sticky Footer */}
              <footer className="shrink-0 border-t border-zinc-200 bg-white px-6 py-4 space-y-3">
                {selectedApp.status === "pending" ? (
                  <>
                    {submitError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="drawer-review-note"
                        className="block text-xs font-medium text-zinc-800"
                      >
                        Review Note / Rejection Reason
                      </label>
                      <textarea
                        ref={noteInputRef}
                        id="drawer-review-note"
                        rows={2}
                        disabled={reviewMutation.isPending}
                        className={`w-full px-3.5 py-2 rounded-xl border bg-white text-sm text-zinc-900 outline-none transition-all disabled:bg-stone-50 ${
                          noteError
                            ? "border-red-500 ring-4 ring-red-500/12"
                            : "border-zinc-200/90 focus:border-red-600 focus:ring-4 focus:ring-red-500/12"
                        }`}
                        placeholder="Optional note for approval, or required reason if rejecting (min 5 chars)"
                        value={adminNote}
                        onChange={(e) => {
                          setAdminNote(e.target.value);
                          if (noteError) setNoteError(null);
                          if (submitError) setSubmitError(null);
                        }}
                      />
                      {noteError ? (
                        <p className="text-xs text-red-600">{noteError}</p>
                      ) : (
                        <p className="text-[11px] text-zinc-500">
                          Optional when approving; required when rejecting.
                        </p>
                      )}
                    </div>

                    {confirmingReject ? (
                      <div className="rounded-xl border border-red-200 bg-red-50/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <p className="text-xs font-medium text-red-800">
                          Confirm rejecting {selectedApp.full_name}?
                        </p>
                        <div className="flex items-center justify-end gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={reviewMutation.isPending}
                            onClick={() => setConfirmingReject(false)}
                            className="h-8 px-3 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={reviewMutation.isPending}
                            onClick={handleConfirmReject}
                            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                          >
                            {reviewMutation.isPending &&
                              pendingDecision === "rejected" && (
                                <span className="loading loading-spinner loading-xs" />
                              )}
                            Confirm Reject
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={reviewMutation.isPending}
                          onClick={handleRejectIntent}
                          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reject
                        </button>

                        <button
                          type="button"
                          disabled={reviewMutation.isPending}
                          onClick={handleApproveClick}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
                        >
                          {reviewMutation.isPending &&
                          pendingDecision === "approved" ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Approve Donor
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-zinc-600">
                      This application has already been{" "}
                      <span className="font-semibold capitalize text-zinc-900">
                        {selectedApp.status}
                      </span>
                      .
                    </p>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="h-9 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-stone-50 text-xs font-medium text-zinc-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                )}
              </footer>
            </aside>
          </div>,
          document.body,
        )}
    </div>
  );
};
