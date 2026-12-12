import React, { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Droplet,
  HandHeart,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/useAuth";
import {
  BLOOD_GROUPS,
  type BloodRequestCreate,
  type BloodRequestResponse,
  type RequestStatus,
} from "../types/api";
import { getLocalTodayISO } from "../utils/date";
import { BloodRequestFormModal } from "../components/requests/BloodRequestFormModal";
import {
  PledgeSubmitModal,
  RequestPledgesModal,
} from "../components/requests/PledgeModals";
import { ConfirmModal } from "../components/common/ConfirmModal";
import {
  SelectDropdown,
  type SelectOption,
} from "../components/common/SelectDropdown";
import {
  BloodGroupBadge,
  CallPhoneLink,
  CardSkeletonGrid,
  CopyPhoneButton,
  RequestStatusBadge,
  UrgencyBadge,
} from "../components/common/BloodPrimitives";
import { PledgeCelebrationBurst } from "../components/common/BloodAnimations";

const ITEMS_PER_PAGE = 6;

const COMPATIBLE_DONORS: Record<string, string[]> = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

function getRelativeDateBadge(
  neededDate: string,
  status: RequestStatus,
  todayStr: string,
): { text: string; className: string } | null {
  if (status !== "open") return null;
  const parts = neededDate.split("-").map(Number);
  const todayParts = todayStr.split("-").map(Number);
  if (
    parts.length !== 3 ||
    todayParts.length !== 3 ||
    parts.some(Number.isNaN) ||
    todayParts.some(Number.isNaN)
  ) {
    return null;
  }

  const targetMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const todayMs = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const diffDays = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      text: "Overdue",
      className: "bg-red-50 text-red-700 border-red-200/80",
    };
  }
  if (diffDays === 0) {
    return {
      text: "Today",
      className: "bg-red-50 text-red-700 border-red-200/80 font-semibold",
    };
  }
  if (diffDays === 1) {
    return {
      text: "Tomorrow",
      className: "bg-amber-50 text-amber-700 border-amber-200/80 font-medium",
    };
  }
  if (diffDays <= 7) {
    return {
      text: `In ${diffDays} days`,
      className: "bg-zinc-100 text-zinc-700 border-zinc-200/80",
    };
  }
  return null;
}

const BLOOD_GROUP_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All blood groups" },
  ...BLOOD_GROUPS.map((bg) => ({ value: bg, label: bg })),
];

const URGENCY_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All urgencies" },
  { value: "critical", label: "Critical" },
  { value: "urgent", label: "Urgent" },
  { value: "normal", label: "Scheduled" },
];

const SORT_OPTIONS: SelectOption[] = [
  { value: "urgency", label: "Sort: Urgency first" },
  { value: "needed_date", label: "Sort: Needed date" },
  { value: "newest", label: "Sort: Most recent" },
  { value: "units", label: "Sort: Units needed" },
];

export const BloodRequestsPage: React.FC = () => {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialBlood = searchParams.get("blood_group");
  const validInitialBlood =
    initialBlood &&
    BLOOD_GROUPS.includes(initialBlood as (typeof BLOOD_GROUPS)[number])
      ? initialBlood
      : "ALL";

  // Search, Filter, Sort, Pagination States
  const [searchTerm, setSearchTerm] = useState("");
  const [bloodFilter, setBloodFilter] = useState(validInitialBlood);
  const [urgencyFilter, setUrgencyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("open");
  const [sortBy, setSortBy] = useState<
    "newest" | "needed_date" | "urgency" | "units"
  >("urgency");
  const [currentPage, setCurrentPage] = useState(1);
  const [pledgeBurstKey, setPledgeBurstKey] = useState(0);

  // Modals State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRequest, setEditingRequest] =
    useState<BloodRequestResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BloodRequestResponse | null>(
    null,
  );
  const [pledgeTarget, setPledgeTarget] = useState<BloodRequestResponse | null>(
    null,
  );
  const [pledgesViewTarget, setPledgesViewTarget] =
    useState<BloodRequestResponse | null>(null);

  const {
    data: requests = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<BloodRequestResponse[]>({
    queryKey: ["blood-requests", isAuthenticated, user?.id ?? null],
    queryFn: async () => {
      const { data } = await apiClient.get<BloodRequestResponse[]>(
        "/blood-requests/",
        { params: { status_filter: "all", limit: 100 } },
      );
      return data;
    },
  });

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
      toast.success("Blood request posted");
      invalidateRequestCaches();
      setIsFormOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Failed to create blood request"));
    },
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
      toast.success("Blood request updated");
      invalidateRequestCaches();
      setEditingRequest(null);
      setIsFormOpen(false);
    },
    onError: (err: unknown) =>
      toast.error(getApiErrorMessage(err, "Failed to update blood request")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/blood-requests/${id}`),
    onSuccess: () => {
      toast.success("Blood request deleted");
      invalidateRequestCaches();
      setDeleteTarget(null);
    },
    onError: (err: unknown) =>
      toast.error(getApiErrorMessage(err, "Failed to delete blood request")),
  });

  const pledgeMutation = useMutation({
    mutationFn: ({
      id,
      units_pledged,
      message,
    }: {
      id: number;
      units_pledged: number;
      message: string;
    }) =>
      apiClient.post(`/blood-requests/${id}/pledge`, {
        units_pledged,
        message: message || null,
      }),
    onSuccess: (_, vars) => {
      toast.success("Donation pledge recorded");
      setPledgeBurstKey((k) => k + 1);
      setPledgeTarget(null);
      invalidateRequestCaches();
      queryClient.invalidateQueries({
        queryKey: ["request-pledges", vars.id],
      });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Could not submit pledge"));
    },
  });

  const todayStr = getLocalTodayISO();

  const processedRequests = useMemo(() => {
    const urgencyWeight: Record<string, number> = {
      critical: 3,
      urgent: 2,
      normal: 1,
    };
    const q = searchTerm.trim().toLowerCase();

    return requests
      .filter((item) => {
        if (bloodFilter !== "ALL" && item.blood_group !== bloodFilter)
          return false;
        if (urgencyFilter !== "ALL" && item.urgency !== urgencyFilter)
          return false;
        if (statusFilter !== "ALL") {
          const isEffectivelyExpired =
            item.status === "expired" ||
            (item.status === "open" && item.needed_date < todayStr);
          if (statusFilter === "expired") {
            if (!isEffectivelyExpired) return false;
          } else if (statusFilter === "open") {
            if (item.status !== "open" || item.needed_date < todayStr)
              return false;
          } else if (item.status !== statusFilter) {
            return false;
          }
        }
        if (q) {
          const hay =
            `${item.patient_name} ${item.hospital_name} ${item.hospital_address} ${item.contact_person} ${item.blood_group}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "needed_date") {
          return a.needed_date.localeCompare(b.needed_date);
        }
        if (sortBy === "urgency") {
          const diff =
            (urgencyWeight[b.urgency] || 0) - (urgencyWeight[a.urgency] || 0);
          if (diff !== 0) return diff;
          return a.needed_date.localeCompare(b.needed_date);
        }
        if (sortBy === "units") {
          return b.units_needed - a.units_needed;
        }
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
  }, [
    requests,
    searchTerm,
    bloodFilter,
    urgencyFilter,
    statusFilter,
    sortBy,
    todayStr,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(processedRequests.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRequests = processedRequests.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );

  const activeFilters = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (searchTerm.trim()) {
      chips.push({
        key: "search",
        label: `Search: "${searchTerm.trim()}"`,
        clear: () => {
          setSearchTerm("");
          setCurrentPage(1);
        },
      });
    }
    if (bloodFilter !== "ALL") {
      chips.push({
        key: "blood",
        label: `Group: ${bloodFilter}`,
        clear: () => {
          setBloodFilter("ALL");
          setSearchParams((prev) => {
            prev.delete("blood_group");
            return prev;
          });
          setCurrentPage(1);
        },
      });
    }
    if (urgencyFilter !== "ALL") {
      chips.push({
        key: "urgency",
        label: `Urgency: ${urgencyFilter}`,
        clear: () => {
          setUrgencyFilter("ALL");
          setCurrentPage(1);
        },
      });
    }
    if (statusFilter !== "ALL") {
      chips.push({
        key: "status",
        label: `Status: ${statusFilter}`,
        clear: () => {
          setStatusFilter("ALL");
          setCurrentPage(1);
        },
      });
    }
    return chips;
  }, [searchTerm, bloodFilter, urgencyFilter, statusFilter, setSearchParams]);

  const resetAllFilters = () => {
    setSearchTerm("");
    setBloodFilter("ALL");
    setUrgencyFilter("ALL");
    setStatusFilter("ALL");
    setSearchParams({});
    setCurrentPage(1);
  };

  const handleShareRequest = async (req: BloodRequestResponse) => {
    const cleanPhone = req.contact_phone?.trim();
    const shareText = [
      `Urgent Blood Needed (${req.blood_group})`,
      `Patient: ${req.patient_name} (${req.units_needed} ${req.units_needed > 1 ? "units" : "unit"})`,
      `Hospital: ${req.hospital_name}, ${req.hospital_address}${req.ward_or_cabin ? ` (${req.ward_or_cabin})` : ""}`,
      `Needed by: ${req.needed_date}`,
      `Contact: ${req.contact_person}${cleanPhone ? ` (${cleanPhone})` : ""}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(shareText);
      toast.success(
        "Emergency post copied — ready to share on WhatsApp/Facebook",
      );
    } catch {
      toast.error("Could not copy request details");
    }
  };

  const handleFormSubmit = async (
    payload: BloodRequestCreate & { status?: RequestStatus },
  ) => {
    if (editingRequest) {
      await updateMutation.mutateAsync({ id: editingRequest.id, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
  };

  const handleOpenCreateModal = () => {
    if (!isAuthenticated) {
      toast("Sign in to post a blood request");
      navigate("/login", { state: { from: { pathname: "/requests" } } });
      return;
    }
    setEditingRequest(null);
    setIsFormOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PledgeCelebrationBurst triggerKey={pledgeBurstKey} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            Blood Requests
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Filter active patient blood requests by group, hospital, and urgency
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateModal}
          className="btn h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-2 text-sm self-start sm:self-auto shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          Post blood request
        </button>
      </div>

      {/* Filter & Sort Panel */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Custom Rounded Search Input with Crimson Glow */}
          <div className="relative flex items-center gap-2.5 h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white lg:col-span-5 w-full transition-all duration-200 hover:border-zinc-300 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12 focus-within:shadow-[0_0_20px_-4px_rgba(225,29,72,0.18)]">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Search patient, hospital, area, or contact"
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SelectDropdown
            ariaLabel="Filter by blood group"
            className="lg:col-span-2 w-full"
            value={bloodFilter}
            options={BLOOD_GROUP_OPTIONS}
            onChange={(val) => {
              setBloodFilter(val);
              setSearchParams((prev) => {
                if (val === "ALL") prev.delete("blood_group");
                else prev.set("blood_group", val);
                return prev;
              });
              setCurrentPage(1);
            }}
          />

          <SelectDropdown
            ariaLabel="Filter by urgency"
            className="lg:col-span-2 w-full"
            value={urgencyFilter}
            options={URGENCY_OPTIONS}
            onChange={(val) => {
              setUrgencyFilter(val);
              setCurrentPage(1);
            }}
          />

          <SelectDropdown
            ariaLabel="Sort requests"
            className="lg:col-span-3 w-full"
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={(val) => setSortBy(val as typeof sortBy)}
          />
        </div>

        {/* Status Pills + Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-zinc-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ["open", "ALL", "fulfilled", "cancelled", "expired"] as const
            ).map((st) => {
              const label =
                st === "ALL" ? "All" : st.charAt(0).toUpperCase() + st.slice(1);
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`h-8 px-3.5 rounded-full text-xs font-medium transition-all duration-200 cursor-pointer active:scale-95 ${
                    active
                      ? "bg-zinc-900 text-white shadow-sm shadow-zinc-900/20"
                      : "bg-zinc-100/90 text-zinc-600 hover:bg-red-50 hover:text-red-700 hover:-translate-y-0.5"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <span className="font-mono-num text-xs text-zinc-500">
            Showing {paginatedRequests.length} of {processedRequests.length}{" "}
            requests
          </span>
        </div>

        {/* Active Filter Chips */}
        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-zinc-100">
            <span className="text-xs text-zinc-500">Active filters:</span>
            {activeFilters.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-red-50 text-red-700 border border-red-200/80 text-xs font-medium hover:bg-red-100 hover:shadow-2xs active:scale-95 transition-all duration-150 cursor-pointer"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset all
            </button>
          </div>
        )}
      </div>

      {/* Loading, Error, Empty, or Cards */}
      {isLoading ? (
        <CardSkeletonGrid count={6} />
      ) : isError ? (
        <div className="surface-card rounded-2xl p-6 border-red-200/80 bg-red-50/40 shadow-[0_6px_24px_-8px_rgba(225,29,72,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-800">
            <span className="w-9 h-9 rounded-xl bg-red-100/80 text-red-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium">
              Unable to load blood requests from the server.
            </span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 hover:shadow-xs active:scale-95 transition-all cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : paginatedRequests.length === 0 ? (
        <div className="surface-card rounded-2xl border-dashed py-14 px-4 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mx-auto">
            <Droplet className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-semibold text-base text-zinc-900">
              No matching blood requests
            </h3>
            <p className="text-sm text-zinc-500 max-w-md mx-auto">
              Adjust your search terms or clear active filters to view available
              requests.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 hover:shadow-xs active:scale-95 transition-all cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginatedRequests.map((req, idx) => {
            const canManage = isAdmin || user?.id === req.requester_id;
            const isCriticalOpen =
              req.urgency === "critical" && req.status === "open";
            const isCompatibleDonor =
              isAuthenticated &&
              req.status === "open" &&
              req.needed_date >= todayStr &&
              user?.id !== req.requester_id &&
              Boolean(
                user?.blood_group &&
                COMPATIBLE_DONORS[req.blood_group]?.includes(user.blood_group),
              );
            const canPledge =
              isCompatibleDonor &&
              Boolean(user?.is_verified) &&
              Boolean(user?.can_donate_now);
            const relativeDate = getRelativeDateBadge(
              req.needed_date,
              req.status,
              todayStr,
            );

            return (
              <article
                key={req.id}
                className={`surface-card card-smooth rounded-2xl p-5 flex flex-col justify-between gap-4 animate-card-item stagger-${(idx % 6) + 1} hover:border-red-200/80 hover:shadow-[0_14px_30px_-10px_rgba(225,29,72,0.12)] ${
                  isCriticalOpen ? "border-l-4 border-l-red-600" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BloodGroupBadge group={req.blood_group} />
                      <UrgencyBadge urgency={req.urgency} />
                    </div>
                    <RequestStatusBadge status={req.status} />
                  </div>

                  {isCompatibleDonor && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>You can donate ({user?.blood_group})</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-semibold text-base text-zinc-900 truncate">
                        {req.patient_name}
                      </h3>
                      <span className="font-mono-num text-xs text-zinc-500 shrink-0">
                        {req.units_needed}{" "}
                        {req.units_needed > 1 ? "units" : "unit"}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 capitalize mt-0.5">
                      {req.medical_condition.replace(/_/g, " ")} · Age{" "}
                      <span className="font-mono-num">{req.patient_age}</span>
                    </p>
                  </div>

                  <div className="space-y-2 text-xs text-zinc-600 pt-1">
                    <p className="flex items-start gap-2">
                      <MapPin
                        className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span>
                        <strong className="font-medium text-zinc-800">
                          {req.hospital_name}
                        </strong>
                        , {req.hospital_address}
                        {req.ward_or_cabin ? ` (${req.ward_or_cabin})` : ""}
                      </span>
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2">
                        <Calendar
                          className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span>
                          Needed by{" "}
                          <strong className="font-mono-num font-medium text-zinc-800">
                            {req.needed_date}
                          </strong>
                        </span>
                      </p>
                      {relativeDate && (
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[11px] shrink-0 ${relativeDate.className}`}
                        >
                          {relativeDate.text}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-zinc-600 truncate">
                        Contact:{" "}
                        <strong className="font-medium text-zinc-800">
                          {req.contact_person}
                        </strong>
                      </span>
                      {req.contact_phone?.trim() ? (
                        <span className="font-mono-num text-zinc-800 font-medium shrink-0">
                          {req.contact_phone.trim()}
                        </span>
                      ) : (
                        <Link
                          to="/login"
                          state={{ from: location }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800 shrink-0"
                        >
                          <Lock className="w-3 h-3" />
                          Login to view contact details
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-zinc-100 space-y-2">
                  <div className="flex items-center gap-2">
                    {canPledge ? (
                      <button
                        type="button"
                        onClick={() => setPledgeTarget(req)}
                        className="btn btn-sm h-9 flex-1 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-1.5 shadow-xs shadow-red-600/20 hover:shadow-sm hover:shadow-red-600/25 cursor-pointer"
                      >
                        <HandHeart className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Pledge blood
                      </button>
                    ) : req.contact_phone?.trim() ? (
                      <CallPhoneLink
                        phone={req.contact_phone}
                        label="Call contact"
                        className="flex-1"
                      />
                    ) : (
                      <Link
                        to="/login"
                        state={{ from: location }}
                        className="btn btn-sm h-9 flex-1 rounded-xl bg-white border border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300 gap-1.5 text-xs font-medium"
                      >
                        <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Login to view contact details
                      </Link>
                    )}
                    <CopyPhoneButton phone={req.contact_phone} compact />
                    <button
                      type="button"
                      onClick={() => handleShareRequest(req)}
                      title="Copy post to share"
                      aria-label="Copy post to share"
                      className="h-9 w-9 rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:text-red-600 hover:bg-red-50 hover:border-red-200 active:scale-95 flex items-center justify-center transition-all cursor-pointer shrink-0"
                    >
                      <Share2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  {canManage && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPledgesViewTarget(req)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-zinc-500" />
                        View pledges
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRequest(req);
                            setIsFormOpen(true);
                          }}
                          className="p-1.5 rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 active:scale-95 transition-all cursor-pointer"
                          title="Edit request"
                          aria-label="Edit request"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(req)}
                          className="p-1.5 rounded-xl text-zinc-500 hover:text-red-600 hover:bg-red-50 active:scale-95 transition-all cursor-pointer"
                          title="Delete request"
                          aria-label="Delete request"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center pt-4">
          <div className="inline-flex items-center gap-1 bg-white border border-zinc-200/90 rounded-xl p-1 shadow-xs">
            <button
              type="button"
              className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`h-8 w-8 rounded-lg font-mono-num text-xs font-medium transition-all duration-150 cursor-pointer ${
                    safePage === page
                      ? "bg-red-600 text-white shadow-sm shadow-red-600/25"
                      : "text-zinc-700 hover:bg-red-50 hover:text-red-700"
                  }`}
                >
                  {page}
                </button>
              ),
            )}
            <button
              type="button"
              className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      <BloodRequestFormModal
        isOpen={isFormOpen}
        initialData={editingRequest}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onClose={() => {
          setIsFormOpen(false);
          setEditingRequest(null);
        }}
        onSubmitForm={handleFormSubmit}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete blood request"
        message={`Permanently delete the request for "${deleteTarget?.patient_name}"? This action cannot be undone.`}
        confirmLabel="Delete request"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />

      <PledgeSubmitModal
        request={pledgeTarget}
        isSubmitting={pledgeMutation.isPending}
        onClose={() => setPledgeTarget(null)}
        onSubmit={({ units_pledged, message }) => {
          if (pledgeTarget) {
            pledgeMutation.mutate({
              id: pledgeTarget.id,
              units_pledged,
              message,
            });
          }
        }}
      />

      <RequestPledgesModal
        request={pledgesViewTarget}
        onClose={() => setPledgesViewTarget(null)}
      />
    </div>
  );
};
