import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  FaSearch,
  FaPlus,
  FaHospital,
  FaPhoneAlt,
  FaCalendarAlt,
  FaHandHoldingHeart,
  FaEdit,
  FaTrash,
  FaExclamationCircle,
  FaTint,
} from "react-icons/fa";
import { apiClient } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  BLOOD_GROUPS,
  type BloodRequestCreate,
  type BloodRequestResponse,
  type RequestStatus,
} from "../types/api";
import { BloodRequestFormModal } from "../components/requests/BloodRequestFormModal";
import { ConfirmModal } from "../components/common/ConfirmModal";

const ITEMS_PER_PAGE = 6;

export const BloodRequestsPage: React.FC = () => {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Search, Filter, Sort, Pagination States
  const [searchTerm, setSearchTerm] = useState("");
  const [bloodFilter, setBloodFilter] = useState("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<
    "newest" | "needed_date" | "urgency" | "units"
  >("newest");
  const [currentPage, setCurrentPage] = useState(1);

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

  const {
    data: requests = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<BloodRequestResponse[]>({
    queryKey: ["blood-requests"],
    queryFn: async () => {
      const { data } =
        await apiClient.get<BloodRequestResponse[]>("/blood-requests/");
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: BloodRequestCreate) =>
      apiClient.post("/blood-requests/", payload),
    onSuccess: () => {
      toast.success("Blood request posted successfully!");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setIsFormOpen(false);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Failed to create blood request";
      toast.error(typeof detail === "string" ? detail : "Validation failed");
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
      toast.success("Blood request updated!");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setEditingRequest(null);
      setIsFormOpen(false);
    },
    onError: () => toast.error("Failed to update blood request"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/blood-requests/${id}`),
    onSuccess: () => {
      toast.success("Blood request deleted");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setDeleteTarget(null);
    },
    onError: () => toast.error("Failed to delete blood request"),
  });

  const pledgeMutation = useMutation({
    mutationFn: (id: number) =>
      apiClient.post(`/blood-requests/${id}/pledges`, {
        units_pledged: 1,
        message: "I am available to donate blood for this patient.",
      }),
    onSuccess: () => {
      toast.success("Thank you! Your donation pledge has been recorded.");
      setPledgeTarget(null);
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Could not submit pledge";
      toast.error(typeof detail === "string" ? detail : "Pledge failed");
      setPledgeTarget(null);
    },
  });

  // Filtered & Sorted Data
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
        if (statusFilter !== "ALL" && item.status !== statusFilter)
          return false;
        if (q) {
          const hay =
            `${item.patient_name} ${item.hospital_name} ${item.hospital_address} ${item.blood_group}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "needed_date") {
          return a.needed_date.localeCompare(b.needed_date);
        }
        if (sortBy === "urgency") {
          return (
            (urgencyWeight[b.urgency] || 0) - (urgencyWeight[a.urgency] || 0)
          );
        }
        if (sortBy === "units") {
          return b.units_needed - a.units_needed;
        }
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
  }, [requests, searchTerm, bloodFilter, urgencyFilter, statusFilter, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(processedRequests.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRequests = processedRequests.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );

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
      toast("রক্তের রিকোয়েস্ট পোস্ট করতে আগে লগইন করুন");
      navigate("/login", { state: { from: { pathname: "/requests" } } });
      return;
    }
    setEditingRequest(null);
    setIsFormOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <FaTint className="text-error" /> Blood Requests
          </h1>
          <p className="text-sm text-base-content/70">
            Search, filter, and respond to urgent patient blood requests
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="btn btn-error text-white gap-2"
        >
          <FaPlus /> Post Blood Request
        </button>
      </div>

      {/* Search, Filter & Sorting Bar */}
      <div className="card bg-base-200/60 border border-base-200">
        <div className="card-body p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="input input-bordered flex items-center gap-2 lg:col-span-2 w-full bg-base-100">
            <FaSearch className="text-base-content/50" />
            <input
              type="text"
              placeholder="Search patient, hospital, or city..."
              className="grow"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </label>

          <select
            className="select select-bordered w-full bg-base-100"
            value={bloodFilter}
            onChange={(e) => {
              setBloodFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="ALL">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>

          <select
            className="select select-bordered w-full bg-base-100"
            value={urgencyFilter}
            onChange={(e) => {
              setUrgencyFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="ALL">All Urgencies</option>
            <option value="critical">Critical</option>
            <option value="urgent">Urgent</option>
            <option value="normal">Normal</option>
          </select>

          <div className="flex gap-2">
            <select
              className="select select-bordered w-full bg-base-100"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="newest">Sort: Newest</option>
              <option value="urgency">Sort: Urgency</option>
              <option value="needed_date">Sort: Needed Date</option>
              <option value="units">Sort: Units Needed</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-base-content/70">
            <div className="flex items-center gap-2">
              <span>Status:</span>
              {(["ALL", "open", "fulfilled", "cancelled"] as const).map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => {
                      setStatusFilter(st);
                      setCurrentPage(1);
                    }}
                    className={`btn btn-xs capitalize ${
                      statusFilter === st ? "btn-error text-white" : "btn-ghost"
                    }`}
                  >
                    {st}
                  </button>
                ),
              )}
            </div>
            <span>
              Showing <strong>{paginatedRequests.length}</strong> of{" "}
              <strong>{processedRequests.length}</strong> requests
            </span>
          </div>
        </div>
      </div>

      {/* Loading, Error, Empty, or Data Grid */}
      {isLoading ? (
        <div className="min-h-[40vh] flex flex-col items-center justify-center gap-3">
          <span className="loading loading-spinner loading-lg text-error"></span>
          <p className="text-sm text-base-content/70">
            Loading blood requests...
          </p>
        </div>
      ) : isError ? (
        <div className="alert alert-error">
          <FaExclamationCircle className="text-xl" />
          <span>Failed to load blood requests from the server.</span>
          <button onClick={() => refetch()} className="btn btn-sm">
            Retry
          </button>
        </div>
      ) : paginatedRequests.length === 0 ? (
        <div className="card bg-base-100 border border-dashed border-base-300 py-14 text-center">
          <div className="card-body items-center">
            <FaTint className="text-4xl text-base-content/30 mb-2" />
            <h3 className="font-bold text-lg">No Matching Blood Requests</h3>
            <p className="text-sm text-base-content/70 max-w-md">
              Try clearing your search filters or check back shortly for new
              patient requests.
            </p>
            <button
              onClick={() => {
                setSearchTerm("");
                setBloodFilter("ALL");
                setUrgencyFilter("ALL");
                setStatusFilter("ALL");
              }}
              className="btn btn-outline btn-sm mt-2"
            >
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginatedRequests.map((req, idx) => {
            const canManage = isAdmin || user?.id === req.requester_id;
            const urgencyBadge =
              req.urgency === "critical"
                ? "badge-error text-white"
                : req.urgency === "urgent"
                  ? "badge-warning"
                  : "badge-info text-white";

            return (
              <div
                key={req.id}
                className={`card bg-base-100 border border-base-200 shadow-xs card-smooth animate-card-item stagger-${(idx % 6) + 1}`}
              >
                <div className="card-body p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="badge badge-error badge-lg text-white font-extrabold px-3">
                          {req.blood_group}
                        </span>
                        <span
                          className={`badge badge-sm uppercase font-semibold ${urgencyBadge}`}
                        >
                          {req.urgency}
                        </span>
                      </div>
                      <span
                        className={`badge badge-outline badge-sm capitalize ${
                          req.status === "open" ? "badge-success" : ""
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <h3 className="font-bold text-lg text-base-content">
                      {req.patient_name}{" "}
                      <span className="text-xs font-normal text-base-content/60">
                        ({req.patient_age} yrs • {req.units_needed} bag
                        {req.units_needed > 1 ? "s" : ""})
                      </span>
                    </h3>
                    <p className="text-xs uppercase tracking-wide text-error font-semibold mt-0.5">
                      {req.medical_condition.replace("_", " ")}
                    </p>

                    <div className="mt-3 space-y-1.5 text-sm text-base-content/80">
                      <p className="flex items-start gap-2">
                        <FaHospital className="text-error mt-1 shrink-0" />
                        <span>
                          <strong>{req.hospital_name}</strong>,{" "}
                          {req.hospital_address}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <FaCalendarAlt className="text-base-content/50 shrink-0" />
                        <span>
                          Needed by: <strong>{req.needed_date}</strong>
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <FaPhoneAlt className="text-base-content/50 shrink-0" />
                        <span>
                          {req.contact_person}:{" "}
                          <a
                            href={`tel:${req.contact_phone}`}
                            className="link link-error font-medium"
                          >
                            {req.contact_phone}
                          </a>
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-base-200 flex items-center justify-between gap-2">
                    {isAuthenticated &&
                    req.status === "open" &&
                    user?.id !== req.requester_id ? (
                      <button
                        onClick={() => setPledgeTarget(req)}
                        className="btn btn-error btn-sm text-white flex-1 gap-1"
                      >
                        <FaHandHoldingHeart /> Pledge to Donate
                      </button>
                    ) : (
                      <a
                        href={`tel:${req.contact_phone}`}
                        className="btn btn-outline btn-error btn-sm flex-1 gap-1"
                      >
                        <FaPhoneAlt /> Call Contact
                      </a>
                    )}

                    {canManage && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingRequest(req);
                            setIsFormOpen(true);
                          }}
                          className="btn btn-ghost btn-sm btn-square"
                          title="Edit Request"
                        >
                          <FaEdit />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(req)}
                          className="btn btn-ghost btn-sm btn-square text-error"
                          title="Delete Request"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center pt-4">
          <div className="join">
            <button
              className="join-item btn btn-sm"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              « Prev
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
              (page) => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`join-item btn btn-sm ${safePage === page ? "btn-error text-white" : ""}`}
                >
                  {page}
                </button>
              ),
            )}
            <button
              className="join-item btn btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next »
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Form Modal */}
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

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete Blood Request"
        message={`Are you sure you want to delete the blood request for "${deleteTarget?.patient_name}"? This action cannot be undone.`}
        confirmLabel="Yes, Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Pledge Confirmation Modal */}
      <ConfirmModal
        isOpen={!!pledgeTarget}
        title="Confirm Blood Donation Pledge"
        message={`Confirm that you wish to pledge 1 unit of ${pledgeTarget?.blood_group} blood for patient ${pledgeTarget?.patient_name} at ${pledgeTarget?.hospital_name}?`}
        confirmLabel="Confirm Pledge"
        variant="success"
        isLoading={pledgeMutation.isPending}
        onConfirm={() => pledgeTarget && pledgeMutation.mutate(pledgeTarget.id)}
        onCancel={() => setPledgeTarget(null)}
      />
    </div>
  );
};
