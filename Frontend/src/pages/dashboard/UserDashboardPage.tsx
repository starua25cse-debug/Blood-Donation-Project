import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  FaBell,
  FaCheckCircle,
  FaClock,
  FaEdit,
  FaPlus,
  FaTrash,
} from "react-icons/fa";
import { apiClient } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type {
  BloodRequestCreate,
  BloodRequestResponse,
  RequestStatus,
} from "../../types/api";
import { BloodRequestFormModal } from "../../components/requests/BloodRequestFormModal";
import { ConfirmModal } from "../../components/common/ConfirmModal";

interface NotificationItem {
  id: number;
  title?: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export const UserDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<BloodRequestResponse | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<BloodRequestResponse | null>(
    null,
  );

  const { data: allRequests = [], isLoading: loadingReqs } = useQuery<
    BloodRequestResponse[]
  >({
    queryKey: ["blood-requests"],
    queryFn: async () => {
      const { data } =
        await apiClient.get<BloodRequestResponse[]>("/blood-requests/");
      return data;
    },
  });

  const { data: notifications = [] } = useQuery<NotificationItem[]>({
    queryKey: ["donor-notifications"],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get("/donors/notifications");
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });

  const myRequests = allRequests.filter((r) => r.requester_id === user?.id);

  const createMutation = useMutation({
    mutationFn: (payload: BloodRequestCreate) =>
      apiClient.post("/blood-requests/", payload),
    onSuccess: () => {
      toast.success("Blood request created!");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setIsFormOpen(false);
    },
    onError: () => toast.error("Could not create blood request"),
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
      toast.success("Request updated!");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setEditingReq(null);
      setIsFormOpen(false);
    },
    onError: () => toast.error("Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/blood-requests/${id}`),
    onSuccess: () => {
      toast.success("Request deleted");
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      setDeleteTarget(null);
    },
    onError: () => toast.error("Delete failed"),
  });

  const markAllRead = async () => {
    try {
      await apiClient.patch("/donors/notifications/read-all");
      queryClient.invalidateQueries({ queryKey: ["donor-notifications"] });
      toast.success("All notifications marked as read");
    } catch {
      toast.error("Failed to update notifications");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Stats */}
      <div className="stats stats-vertical sm:stats-horizontal shadow-xs border border-base-200 w-full bg-base-100">
        <div className="stat">
          <div className="stat-title">Your Blood Group</div>
          <div className="stat-value text-error">{user?.blood_group}</div>
          <div className="stat-desc">
            Status: {user?.is_available ? "Available to Donate" : "Unavailable"}
          </div>
        </div>

        <div className="stat">
          <div className="stat-title">Donation Eligibility</div>
          <div className="stat-value text-lg flex items-center gap-2 mt-1">
            {user?.can_donate_now ? (
              <span className="text-success flex items-center gap-1">
                <FaCheckCircle /> Eligible Now
              </span>
            ) : (
              <span className="text-warning flex items-center gap-1">
                <FaClock /> {user?.days_remaining} Days Left
              </span>
            )}
          </div>
          <div className="stat-desc">
            {user?.next_eligible_date
              ? `Next eligible: ${user.next_eligible_date}`
              : "No recent donation cooldown"}
          </div>
        </div>

        <div className="stat">
          <div className="stat-title">My Active Requests</div>
          <div className="stat-value">{myRequests.length}</div>
          <div className="stat-desc">Created by @{user?.username}</div>
        </div>
      </div>

      {/* My Blood Requests */}
      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="card-title text-lg">My Blood Requests</h2>
            <button
              onClick={() => {
                setEditingReq(null);
                setIsFormOpen(true);
              }}
              className="btn btn-error btn-sm text-white gap-1"
            >
              <FaPlus /> New Request
            </button>
          </div>

          {loadingReqs ? (
            <div className="py-8 text-center">
              <span className="loading loading-spinner text-error"></span>
            </div>
          ) : myRequests.length === 0 ? (
            <p className="text-sm text-base-content/70 py-6 text-center">
              You haven't posted any blood requests yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Group</th>
                    <th>Hospital</th>
                    <th>Needed Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myRequests.map((req) => (
                    <tr key={req.id}>
                      <td className="font-medium">{req.patient_name}</td>
                      <td>
                        <span className="badge badge-error text-white font-bold">
                          {req.blood_group}
                        </span>
                      </td>
                      <td>{req.hospital_name}</td>
                      <td>{req.needed_date}</td>
                      <td>
                        <span className="badge badge-outline capitalize">
                          {req.status}
                        </span>
                      </td>
                      <td className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingReq(req);
                            setIsFormOpen(true);
                          }}
                          className="btn btn-ghost btn-xs"
                          title="Edit"
                        >
                          <FaEdit />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(req)}
                          className="btn btn-ghost btn-xs text-error"
                          title="Delete"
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

      {/* Donor Alerts / Notifications */}
      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          <div className="flex items-center justify-between mb-2">
            <h2 className="card-title text-lg flex items-center gap-2">
              <FaBell className="text-error" /> Notifications (
              {notifications.length})
            </h2>
            {notifications.some((n) => !n.is_read) && (
              <button onClick={markAllRead} className="btn btn-ghost btn-xs">
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-base-content/60">
              No notifications yet.
            </p>
          ) : (
            <ul className="divide-y divide-base-200">
              {notifications.slice(0, 6).map((n) => (
                <li
                  key={n.id}
                  className="py-2.5 flex items-start justify-between gap-3"
                >
                  <div>
                    <p
                      className={`text-sm ${!n.is_read ? "font-semibold" : ""}`}
                    >
                      {n.message}
                    </p>
                    <span className="text-xs text-base-content/60">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  {!n.is_read && (
                    <span className="badge badge-error badge-xs">New</span>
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
        title="Delete Blood Request"
        message={`Delete request for ${deleteTarget?.patient_name}?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
