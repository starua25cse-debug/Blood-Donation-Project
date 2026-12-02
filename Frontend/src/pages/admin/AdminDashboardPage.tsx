import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { FaEdit, FaTrash, FaUserShield } from "react-icons/fa";
import { apiClient } from "../../api/client";
import type {
  BloodRequestCreate,
  BloodRequestResponse,
  RequestStatus,
} from "../../types/api";
import { BloodRequestFormModal } from "../../components/requests/BloodRequestFormModal";
import { ConfirmModal } from "../../components/common/ConfirmModal";

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editingReq, setEditingReq] = useState<BloodRequestResponse | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<BloodRequestResponse | null>(
    null,
  );

  const { data: stats = {} } = useQuery<Record<string, unknown>>({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get("/admin/dashboard/stats");
        return data;
      } catch {
        return {};
      }
    },
  });

  const { data: requests = [], isLoading } = useQuery<BloodRequestResponse[]>({
    queryKey: ["blood-requests"],
    queryFn: async () => {
      const { data } =
        await apiClient.get<BloodRequestResponse[]>("/blood-requests/");
      return data;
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
      toast.success("Blood request updated by admin");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setEditingReq(null);
    },
    onError: () => toast.error("Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/blood-requests/${id}`),
    onSuccess: () => {
      toast.success("Blood request removed");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setDeleteTarget(null);
    },
    onError: () => toast.error("Delete failed"),
  });

  const statEntries = Object.entries(stats).filter(
    ([, val]) => typeof val === "number" || typeof val === "string",
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <FaUserShield className="text-2xl text-error" />
        <h1 className="text-2xl font-bold">Admin Dashboard Overview</h1>
      </div>

      {/* Dynamic Stats Grid */}
      {statEntries.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statEntries.map(([key, val]) => (
            <div
              key={key}
              className="stat bg-base-100 border border-base-200 rounded-box shadow-xs p-4"
            >
              <div className="stat-title capitalize text-xs">
                {key.replace(/_/g, " ")}
              </div>
              <div className="stat-value text-2xl text-error">
                {String(val)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* All Blood Requests CRUD Table */}
      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          <h2 className="card-title text-lg mb-3">
            Manage All Blood Requests (CRUD)
          </h2>

          {isLoading ? (
            <div className="py-8 text-center">
              <span className="loading loading-spinner text-error"></span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Patient</th>
                    <th>Group</th>
                    <th>Hospital</th>
                    <th>Urgency</th>
                    <th>Status</th>
                    <th>Admin Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((req) => (
                    <tr key={req.id}>
                      <td>#{req.id}</td>
                      <td className="font-medium">{req.patient_name}</td>
                      <td>
                        <span className="badge badge-error text-white font-bold">
                          {req.blood_group}
                        </span>
                      </td>
                      <td>{req.hospital_name}</td>
                      <td className="capitalize">{req.urgency}</td>
                      <td>
                        <span className="badge badge-outline capitalize">
                          {req.status}
                        </span>
                      </td>
                      <td className="flex gap-1">
                        <button
                          onClick={() => setEditingReq(req)}
                          className="btn btn-ghost btn-xs"
                          title="Edit Request"
                        >
                          <FaEdit />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(req)}
                          className="btn btn-ghost btn-xs text-error"
                          title="Delete Request"
                        >
                          <FaTrash />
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
        title="Admin Delete Confirmation"
        message={`Permanently delete blood request #${deleteTarget?.id} for ${deleteTarget?.patient_name}?`}
        confirmLabel="Delete Request"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
