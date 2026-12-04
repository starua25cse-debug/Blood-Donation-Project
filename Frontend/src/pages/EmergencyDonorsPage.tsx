import React, { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiClient } from "../api/client";
import { useAuth } from "../context/useAuth";
import {
  BLOOD_GROUPS,
  type EmergencyDonorItem,
  type EmergencyDonorListResponse,
} from "../types/api";
import {
  SelectDropdown,
  type SelectOption,
} from "../components/common/SelectDropdown";
import {
  BloodGroupBadge,
  CallPhoneLink,
  CardSkeletonGrid,
  CopyPhoneButton,
} from "../components/common/BloodPrimitives";

const PAGE_SIZE = 9;

const FILTER_MODE_OPTIONS: SelectOption[] = [
  { value: "exact", label: "Exact" },
  { value: "compatible", label: "For patient" },
];

const BLOOD_GROUP_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All groups" },
  ...BLOOD_GROUPS.map((bg) => ({ value: bg, label: bg })),
];

const SORT_OPTIONS: SelectOption[] = [
  { value: "eligibility", label: "Sort: Eligible first" },
  { value: "total_donations", label: "Sort: Most donations" },
  { value: "full_name", label: "Sort: Name" },
  { value: "newest", label: "Sort: Newest" },
];

export const EmergencyDonorsPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCompatibleWith = searchParams.get("compatible_with");
  const initialBlood = searchParams.get("blood_group");

  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [filterMode, setFilterMode] = useState<"exact" | "compatible">(
    initialCompatibleWith ? "compatible" : "exact",
  );
  const [bloodGroup, setBloodGroup] = useState<string>(() => {
    const candidate = initialCompatibleWith || initialBlood;
    return candidate &&
      BLOOD_GROUPS.includes(candidate as (typeof BLOOD_GROUPS)[number])
      ? candidate
      : "ALL";
  });
  const [onlyEligibleNow, setOnlyEligibleNow] = useState(false);
  const [sortBy, setSortBy] = useState<
    "eligibility" | "full_name" | "total_donations" | "newest"
  >("eligibility");
  const [page, setPage] = useState(1);

  const {
    data: responseData,
    isLoading,
    isError,
    refetch,
  } = useQuery<EmergencyDonorListResponse>({
    queryKey: [
      "emergency-donors",
      isAuthenticated,
      filterMode,
      bloodGroup,
      onlyEligibleNow,
      sortBy,
    ],
    enabled: isAuthenticated,
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        limit: 100,
        sort_by: sortBy,
        only_eligible_now: onlyEligibleNow,
      };
      if (bloodGroup !== "ALL") {
        if (filterMode === "compatible") {
          params.compatible_with = bloodGroup;
        } else {
          params.blood_group = bloodGroup;
        }
      }
      const { data } = await apiClient.get<EmergencyDonorListResponse>(
        "/donors/emergency",
        { params },
      );
      return data;
    },
  });

  const donors: EmergencyDonorItem[] = useMemo(
    () => responseData?.donors ?? [],
    [responseData],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const areaQ = area.trim().toLowerCase();
    return donors.filter((d) => {
      if (areaQ) {
        const areaHay =
          `${d.present_address || ""} ${d.education_institution || ""}`.toLowerCase();
        if (!areaHay.includes(areaQ)) return false;
      }
      if (q) {
        const hay =
          `${d.full_name} ${d.present_address || ""} ${d.education_institution || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [donors, search, area]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const activeFilters = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (search.trim()) {
      chips.push({
        key: "search",
        label: `Search: "${search.trim()}"`,
        clear: () => {
          setSearch("");
          setPage(1);
        },
      });
    }
    if (area.trim()) {
      chips.push({
        key: "area",
        label: `Area: "${area.trim()}"`,
        clear: () => {
          setArea("");
          setPage(1);
        },
      });
    }
    if (bloodGroup !== "ALL") {
      chips.push({
        key: "blood",
        label:
          filterMode === "compatible"
            ? `Compatible with ${bloodGroup}`
            : `Group: ${bloodGroup}`,
        clear: () => {
          setBloodGroup("ALL");
          setSearchParams({});
          setPage(1);
        },
      });
    }
    if (onlyEligibleNow) {
      chips.push({
        key: "eligible",
        label: "Eligible now only",
        clear: () => {
          setOnlyEligibleNow(false);
          setPage(1);
        },
      });
    }
    return chips;
  }, [search, area, bloodGroup, filterMode, onlyEligibleNow, setSearchParams]);

  const resetAllFilters = () => {
    setSearch("");
    setArea("");
    setBloodGroup("ALL");
    setOnlyEligibleNow(false);
    setSortBy("eligibility");
    setSearchParams({});
    setPage(1);
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="surface-card rounded-2xl p-8 sm:p-10 text-center space-y-5 shadow-[0_8px_30px_-12px_rgba(24,24,27,0.08)]">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center mx-auto shadow-xs shadow-red-600/10">
            <Lock className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-zinc-900">
              Verified Emergency Donor Directory
            </h1>
            <p className="text-sm text-zinc-600 max-w-md mx-auto leading-relaxed">
              Donor mobile numbers and locations are protected for registered
              members to prevent misuse. Sign in to search verified donors and
              call contacts directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to="/login"
              state={{ from: location }}
              className="btn h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 text-sm shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all"
            >
              Sign in to access directory
            </Link>
            <Link
              to="/signup"
              className="btn h-10 px-5 rounded-xl bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50 hover:border-zinc-300 text-sm active:scale-[0.98] transition-all"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            Emergency Donors
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Admin-verified donors with active availability and live 90-day
            eligibility status
          </p>
        </div>

        <Link
          to="/dashboard/donor-apply"
          className="btn btn-sm h-10 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-800 hover:bg-red-50/70 hover:text-red-700 hover:border-red-200 gap-1.5 self-start sm:self-auto shadow-2xs hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200"
        >
          <ShieldCheck className="w-4 h-4 text-red-600" strokeWidth={1.75} />
          Apply for verification
        </Link>
      </div>

      {/* Filter Panel */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Donor Search Input with Crimson Glow */}
          <div className="relative flex items-center gap-2.5 h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white lg:col-span-4 w-full transition-all duration-200 hover:border-zinc-300 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12 focus-within:shadow-[0_0_20px_-4px_rgba(225,29,72,0.18)]">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Search donor name or institution"
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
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
                className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Area Input with Crimson Glow */}
          <div className="relative flex items-center gap-2.5 h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white lg:col-span-3 w-full transition-all duration-200 hover:border-zinc-300 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12 focus-within:shadow-[0_0_20px_-4px_rgba(225,29,72,0.18)]">
            <MapPin className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Filter by city or area"
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                setPage(1);
              }}
            />
            {area && (
              <button
                type="button"
                onClick={() => {
                  setArea("");
                  setPage(1);
                }}
                aria-label="Clear area filter"
                className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mode + Blood Group Custom Dropdowns */}
          <div className="flex gap-2 lg:col-span-3">
            <SelectDropdown
              ariaLabel="Blood filter mode"
              className="w-36 shrink-0"
              value={filterMode}
              options={FILTER_MODE_OPTIONS}
              onChange={(val) => {
                const nextMode = val as "exact" | "compatible";
                setFilterMode(nextMode);
                if (bloodGroup !== "ALL") {
                  setSearchParams(
                    nextMode === "compatible"
                      ? { compatible_with: bloodGroup }
                      : { blood_group: bloodGroup },
                  );
                }
                setPage(1);
              }}
            />

            <SelectDropdown
              ariaLabel="Select blood group"
              className="flex-1 min-w-0"
              value={bloodGroup}
              options={BLOOD_GROUP_OPTIONS}
              onChange={(val) => {
                setBloodGroup(val);
                if (val === "ALL") {
                  setSearchParams({});
                } else if (filterMode === "compatible") {
                  setSearchParams({ compatible_with: val });
                } else {
                  setSearchParams({ blood_group: val });
                }
                setPage(1);
              }}
            />
          </div>

          <SelectDropdown
            ariaLabel="Sort donors"
            className="lg:col-span-2 w-full"
            value={sortBy}
            options={SORT_OPTIONS}
            onChange={(val) => setSortBy(val as typeof sortBy)}
          />
        </div>

        {/* Toggle Pill + Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-zinc-100">
          <label
            className={`inline-flex items-center gap-2 h-8 px-3.5 rounded-full border text-xs font-medium transition-all duration-200 cursor-pointer select-none active:scale-95 ${
              onlyEligibleNow
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 shadow-2xs"
                : "bg-zinc-100/90 text-zinc-600 border-transparent hover:bg-zinc-200/70 hover:text-zinc-900"
            }`}
          >
            <input
              type="checkbox"
              className="checkbox checkbox-xs checkbox-success rounded-full"
              checked={onlyEligibleNow}
              onChange={(e) => {
                setOnlyEligibleNow(e.target.checked);
                setPage(1);
              }}
            />
            <span>Eligible to donate today</span>
          </label>

          <span className="font-mono-num text-xs text-zinc-500">
            Showing {paginated.length} of {filtered.length} donors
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

      {/* Results */}
      {isLoading ? (
        <CardSkeletonGrid count={6} />
      ) : isError ? (
        <div className="surface-card rounded-2xl p-6 border-red-200/80 bg-red-50/40 shadow-[0_6px_24px_-8px_rgba(225,29,72,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-red-800">
            <span className="w-9 h-9 rounded-xl bg-red-100/80 text-red-600 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium">
              Unable to load emergency donors list.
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
      ) : paginated.length === 0 ? (
        <div className="surface-card rounded-2xl border-dashed py-14 px-4 text-center space-y-3">
          <div className="space-y-1">
            <h3 className="font-semibold text-base text-zinc-900">
              No verified donors match your filters
            </h3>
            <p className="text-sm text-zinc-500 max-w-md mx-auto">
              Try switching to compatible blood groups or clearing location and
              eligibility filters.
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
          {paginated.map((donor, idx) => {
            const phone =
              donor.primary_contact ||
              donor.mobile_number ||
              donor.phone_number;

            return (
              <article
                key={donor.donor_id}
                className={`surface-card card-smooth rounded-2xl p-5 flex flex-col justify-between gap-4 animate-card-item stagger-${(idx % 6) + 1} hover:border-red-200/80 hover:shadow-[0_14px_30px_-10px_rgba(225,29,72,0.12)]`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-base text-zinc-900 truncate">
                        {donor.full_name}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {donor.can_donate_now ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-medium">
                            <CheckCircle2
                              className="w-3.5 h-3.5"
                              strokeWidth={1.85}
                            />
                            Eligible now
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/80 text-xs font-medium">
                            <Clock className="w-3.5 h-3.5" strokeWidth={1.85} />
                            Cooldown:{" "}
                            <span className="font-mono-num">
                              {donor.days_remaining}d
                            </span>{" "}
                            left
                          </span>
                        )}
                      </div>
                    </div>
                    <BloodGroupBadge group={donor.blood_group} />
                  </div>

                  <div className="space-y-1.5 text-xs text-zinc-600 pt-1">
                    {donor.present_address && (
                      <p className="flex items-start gap-2">
                        <MapPin
                          className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span>{donor.present_address}</span>
                      </p>
                    )}
                    {donor.education_institution && (
                      <p className="flex items-start gap-2">
                        <GraduationCap
                          className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span>{donor.education_institution}</span>
                      </p>
                    )}
                    {!donor.can_donate_now && donor.next_eligible_date && (
                      <p className="text-[11px] text-zinc-500 pl-5.5">
                        Next eligible:{" "}
                        <span className="font-mono-num">
                          {donor.next_eligible_date}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100">
                  {phone ? (
                    <div className="flex items-center gap-2">
                      <CallPhoneLink
                        phone={phone}
                        telHref={donor.tel_link}
                        variant="primary"
                        className="flex-1"
                      />
                      <CopyPhoneButton phone={phone} compact />
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      Contact number unavailable
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center pt-4">
          <div className="inline-flex items-center gap-1 bg-white border border-zinc-200/90 rounded-xl p-1 shadow-xs">
            <button
              type="button"
              className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`h-8 w-8 rounded-lg font-mono-num text-xs font-medium transition-all duration-150 cursor-pointer ${
                    safePage === p
                      ? "bg-red-600 text-white shadow-sm shadow-red-600/25"
                      : "text-zinc-700 hover:bg-red-50 hover:text-red-700"
                  }`}
                >
                  {p}
                </button>
              ),
            )}
            <button
              type="button"
              className="h-8 px-3 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
