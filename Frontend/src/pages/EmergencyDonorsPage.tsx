import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  FaPhoneAlt,
  FaSearch,
  FaMapMarkerAlt,
  FaUniversity,
  FaUserShield,
  FaExclamationCircle,
} from "react-icons/fa";
import { apiClient } from "../api/client";
import { BLOOD_GROUPS, type EmergencyDonorItem } from "../types/api";

const PAGE_SIZE = 9;

export const EmergencyDonorsPage: React.FC = () => {
  const [search, setSearch] = useState("");
  const [bloodGroup, setBloodGroup] = useState("ALL");
  const [page, setPage] = useState(1);

  const {
    data: donors = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<EmergencyDonorItem[]>({
    queryKey: ["emergency-donors"],
    queryFn: async () => {
      const { data } = await apiClient.get("/donors/emergency");
      if (Array.isArray(data)) return data;
      return data?.items ?? data?.donors ?? [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donors.filter((d) => {
      if (bloodGroup !== "ALL" && d.blood_group !== bloodGroup) return false;
      if (q) {
        const hay =
          `${d.full_name} ${d.present_address || ""} ${d.education_institution || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [donors, search, bloodGroup]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <FaUserShield className="text-error" /> Verified Emergency Donors
        </h1>
        <p className="text-sm text-base-content/70">
          Directly contact admin-verified blood donors available for emergency
          donation
        </p>
      </div>

      {/* Filter Bar */}
      <div className="card bg-base-200/60 border border-base-200">
        <div className="card-body p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="input input-bordered flex items-center gap-2 md:col-span-2 w-full bg-base-100">
            <FaSearch className="text-base-content/50" />
            <input
              type="text"
              placeholder="Search by donor name, area, or institution..."
              className="grow"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>

          <select
            className="select select-bordered w-full bg-base-100"
            value={bloodGroup}
            onChange={(e) => {
              setBloodGroup(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="min-h-[40vh] flex items-center justify-center">
          <span className="loading loading-spinner loading-lg text-error"></span>
        </div>
      ) : isError ? (
        <div className="alert alert-error">
          <FaExclamationCircle />
          <span>Unable to load emergency donors list.</span>
          <button onClick={() => refetch()} className="btn btn-sm">
            Retry
          </button>
        </div>
      ) : paginated.length === 0 ? (
        <div className="card bg-base-100 border border-dashed border-base-300 py-14 text-center">
          <div className="card-body items-center">
            <h3 className="font-bold text-lg">No Verified Donors Found</h3>
            <p className="text-sm text-base-content/70">
              Try searching with a different blood group or location.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginated.map((donor, idx) => {
            const phone =
              donor.primary_contact ||
              donor.mobile_number ||
              donor.phone_number;
            return (
              <div
                key={donor.donor_id}
                className={`card bg-base-100 border border-base-200 shadow-xs card-smooth animate-card-item stagger-${(idx % 6) + 1}`}
              >
                <div className="card-body p-5">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-bold text-lg">{donor.full_name}</h3>
                    <span className="badge badge-error badge-lg text-white font-extrabold">
                      {donor.blood_group}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-sm text-base-content/75">
                    {donor.present_address && (
                      <p className="flex items-center gap-2">
                        <FaMapMarkerAlt className="text-error shrink-0" />
                        <span>{donor.present_address}</span>
                      </p>
                    )}
                    {donor.education_institution && (
                      <p className="flex items-center gap-2">
                        <FaUniversity className="text-base-content/50 shrink-0" />
                        <span>{donor.education_institution}</span>
                      </p>
                    )}
                  </div>
                  <div className="card-actions mt-4 pt-3 border-t border-base-200">
                    {phone ? (
                      <a
                        href={donor.tel_link || `tel:${phone}`}
                        className="btn btn-error btn-sm text-white w-full gap-2"
                      >
                        <FaPhoneAlt /> Call {phone}
                      </a>
                    ) : (
                      <span className="text-xs text-base-content/50">
                        Contact number hidden
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center pt-4">
          <div className="join">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`join-item btn btn-sm ${safePage === p ? "btn-error text-white" : ""}`}
                >
                  {p}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
};
