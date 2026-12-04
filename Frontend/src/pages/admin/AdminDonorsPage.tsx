import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { fetchAdminDonors } from "../../api/admin";
import { BLOOD_GROUPS, type AdminDonorListResponse } from "../../types/api";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";
import {
  BloodGroupBadge,
  CallPhoneLink,
  CopyPhoneButton,
} from "../../components/common/BloodPrimitives";

const PAGE_SIZE = 12;

const BLOOD_OPTIONS: SelectOption[] = [
  { value: "ALL", label: "All blood groups" },
  ...BLOOD_GROUPS.map((bg) => ({ value: bg, label: bg })),
];

export const AdminDonorsPage: React.FC = () => {
  const [search, setSearch] = useState("");
  const [bloodGroup, setBloodGroup] = useState("ALL");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyEligibleNow, setOnlyEligibleNow] = useState(false);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } =
    useQuery<AdminDonorListResponse>({
      queryKey: [
        "admin-donors",
        search,
        bloodGroup,
        onlyAvailable,
        onlyEligibleNow,
        page,
      ],
      queryFn: () =>
        fetchAdminDonors({
          search,
          blood_group: bloodGroup,
          is_available: onlyAvailable,
          only_eligible_now: onlyEligibleNow,
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        }),
    });

  const donors = data?.donors ?? [];
  const totalCount = data?.total_count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Verified Donors Directory
        </h1>
        <p className="text-sm text-zinc-600 mt-0.5">
          Full administrative view of vetted donors, cooldown timelines, and
          availability status
        </p>
      </div>

      {/* Filters */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="relative flex items-center gap-2 h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white sm:col-span-6 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              placeholder="Search name, address, institution, mobile..."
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
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SelectDropdown
            ariaLabel="Filter by blood group"
            className="sm:col-span-3"
            value={bloodGroup}
            options={BLOOD_OPTIONS}
            onChange={(val) => {
              setBloodGroup(val);
              setPage(1);
            }}
          />

          <div className="sm:col-span-3 flex items-center justify-end font-mono-num text-xs text-zinc-500">
            {totalCount} verified donor(s)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
          <label
            className={`inline-flex items-center gap-2 h-8 px-3 rounded-full border text-xs font-medium cursor-pointer select-none ${
              onlyAvailable
                ? "bg-sky-50 text-sky-700 border-sky-200"
                : "bg-zinc-100 text-zinc-600 border-transparent"
            }`}
          >
            <input
              type="checkbox"
              className="checkbox checkbox-xs"
              checked={onlyAvailable}
              onChange={(e) => {
                setOnlyAvailable(e.target.checked);
                setPage(1);
              }}
            />
            <span>Available for calls</span>
          </label>

          <label
            className={`inline-flex items-center gap-2 h-8 px-3 rounded-full border text-xs font-medium cursor-pointer select-none ${
              onlyEligibleNow
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-zinc-100 text-zinc-600 border-transparent"
            }`}
          >
            <input
              type="checkbox"
              className="checkbox checkbox-xs checkbox-success"
              checked={onlyEligibleNow}
              onChange={(e) => {
                setOnlyEligibleNow(e.target.checked);
                setPage(1);
              }}
            />
            <span>Eligible today (past 90d cooldown)</span>
          </label>
        </div>
      </div>

      {/* Table / List */}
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
              <span>Failed to load verified donors directory.</span>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : donors.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <UserCheck className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-800">
              No verified donors match your filter
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>Donor</th>
                    <th>Group</th>
                    <th>Location & Institute</th>
                    <th>Eligibility</th>
                    <th>Call Status</th>
                    <th className="text-right">Contact</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {donors.map((d) => {
                    const donorId = d.donor_id;
                    const phone = d.mobile_number?.trim();
                    return (
                      <tr key={donorId} className="hover:bg-stone-50/70">
                        <td>
                          <div className="font-medium text-zinc-900">
                            {d.full_name}
                          </div>
                          <div className="font-mono-num text-xs text-zinc-500">
                            Donor #{donorId} · User #{d.user_id}
                          </div>
                        </td>
                        <td>
                          <BloodGroupBadge group={d.blood_group} size="sm" />
                        </td>
                        <td className="text-xs text-zinc-600 max-w-56">
                          <p className="flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span>{d.present_address || "—"}</span>
                          </p>
                          <p className="flex items-center gap-1 truncate text-zinc-500 mt-0.5">
                            <GraduationCap className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span>{d.education_institution || "—"}</span>
                          </p>
                        </td>
                        <td>
                          {d.can_donate_now ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              Eligible now
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-medium">
                              <Clock className="w-3 h-3" />
                              {d.days_remaining}d left
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                              d.is_available
                                ? "bg-sky-50 text-sky-700 border-sky-200/80"
                                : "bg-zinc-100 text-zinc-600 border-zinc-200/80"
                            }`}
                          >
                            {d.is_available ? "Available" : "Paused"}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1.5">
                            {phone ? (
                              <>
                                <CallPhoneLink
                                  phone={phone}
                                  className="h-8 text-xs"
                                />
                                <CopyPhoneButton phone={phone} compact />
                              </>
                            ) : (
                              <span className="text-xs text-zinc-400">
                                Unavailable
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-zinc-200">
              {donors.map((d) => {
                const donorId = d.donor_id;
                const phone = d.mobile_number?.trim();
                return (
                  <div key={donorId} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-zinc-900">
                          {d.full_name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {d.present_address || "—"} ·{" "}
                          {d.education_institution || "—"}
                        </p>
                      </div>
                      <BloodGroupBadge group={d.blood_group} size="sm" />
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-medium text-zinc-700">
                        {d.can_donate_now
                          ? "Eligible today"
                          : `Cooldown: ${d.days_remaining}d remaining`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {phone ? (
                          <>
                            <CallPhoneLink
                              phone={phone}
                              className="h-8 text-xs"
                            />
                            <CopyPhoneButton phone={phone} compact />
                          </>
                        ) : (
                          <span className="text-xs text-zinc-400">
                            Unavailable
                          </span>
                        )}
                      </div>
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
    </div>
  );
};
