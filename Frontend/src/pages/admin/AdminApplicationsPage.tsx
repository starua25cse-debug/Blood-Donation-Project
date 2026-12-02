import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { FaCheck, FaClipboardCheck, FaTimes } from "react-icons/fa";
import { apiClient } from "../../api/client";
import type { DonorApplicationResponse } from "../../types/api";
// import { ConfirmModal } from "../../components/common/ConfirmModal";

export const AdminApplicationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [reviewAction, setReviewAction] = useState<{
    app: DonorApplicationResponse;
    decision: "approved" | "rejected";
  } | null>(null);
  const [adminNote, setAdminNote] = useState("");

  const { data: applications = [], isLoading } = useQuery<
    DonorApplicationResponse[]
  >({
    queryKey: ["admin-donor-applications"],
    queryFn: async () => {
      const { data } = await apiClient.get<DonorApplicationResponse[]>(
        "/admin/donor-applications",
      );
      return data;
    },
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
      apiClient.patch(`/admin/donor-applications/${id}/review`, {
        decision,
        admin_note: admin_note || null,
      }),
    onSuccess: () => {
      toast.success("Donor application updated!");
      queryClient.invalidateQueries({ queryKey: ["admin-donor-applications"] });
      setReviewAction(null);
      setAdminNote("");
    },
    onError: () => toast.error("Failed to review donor application"),
  });

  const filtered = applications.filter((a) =>
    statusFilter === "ALL" ? true : a.status === statusFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <FaClipboardCheck className="text-error" /> Donor Verification
          Applications
        </h1>

        <div className="join">
          {(["ALL", "pending", "approved", "rejected"] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`join-item btn btn-xs capitalize ${
                statusFilter === st ? "btn-error text-white" : ""
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          {isLoading ? (
            <div className="py-8 text-center">
              <span className="loading loading-spinner text-error"></span>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-base-content/70 py-6 text-center">
              No donor applications in this category.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Group</th>
                    <th>Mobile</th>
                    <th>NID</th>
                    <th>Institution</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((app) => (
                    <tr key={app.id}>
                      <td>
                        <div className="font-bold">{app.full_name}</div>
                        <div className="text-xs text-base-content/60">
                          @{app.username}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-error text-white font-bold">
                          {app.blood_group}
                        </span>
                      </td>
                      <td>{app.mobile_number}</td>
                      <td className="font-mono text-xs">{app.nid_number}</td>
                      <td>{app.education_institution}</td>
                      <td>
                        <span
                          className={`badge capitalize ${
                            app.status === "approved"
                              ? "badge-success text-white"
                              : app.status === "rejected"
                                ? "badge-error text-white"
                                : "badge-warning"
                          }`}
                        >
                          {app.status}
                        </span>
                      </td>
                      <td className="flex gap-1">
                        <button
                          onClick={() =>
                            setReviewAction({ app, decision: "approved" })
                          }
                          className="btn btn-success btn-xs text-white gap-1"
                        >
                          <FaCheck /> Approve
                        </button>
                        <button
                          onClick={() =>
                            setReviewAction({ app, decision: "rejected" })
                          }
                          className="btn btn-error btn-xs text-white gap-1"
                        >
                          <FaTimes /> Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {reviewAction && (
        <div className="modal modal-open z-50">
          <div className="modal-box max-w-md">
            <h3 className="font-bold text-lg capitalize mb-2">
              {reviewAction.decision} Application — {reviewAction.app.full_name}
            </h3>
            <p className="text-sm text-base-content/75 mb-3">
              Optional note for the applicant:
            </p>
            <input
              type="text"
              className="input input-bordered w-full mb-4"
              placeholder="e.g. Verified NID and eligibility"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
            />
            <div className="modal-action">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setReviewAction(null);
                  setAdminNote("");
                }}
              >
                Cancel
              </button>
              <button
                disabled={reviewMutation.isPending}
                className={`btn btn-sm text-white ${
                  reviewAction.decision === "approved"
                    ? "btn-success"
                    : "btn-error"
                }`}
                onClick={() =>
                  reviewMutation.mutate({
                    id: reviewAction.app.id,
                    decision: reviewAction.decision,
                    admin_note: adminNote,
                  })
                }
              >
                Confirm {reviewAction.decision}
              </button>
            </div>
          </div>
          <div
            className="modal-backdrop bg-black/40"
            onClick={() => setReviewAction(null)}
          ></div>
        </div>
      )}
    </div>
  );
};
