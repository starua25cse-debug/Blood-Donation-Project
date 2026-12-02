import React, { useState } from "react";
import toast from "react-hot-toast";
import { FaCheckDouble, FaTrash, FaUserShield } from "react-icons/fa";
import { apiClient } from "../../api/client";
import { ConfirmModal } from "../../components/common/ConfirmModal";

export const AdminUsersPage: React.FC = () => {
  const [promoteUserId, setPromoteUserId] = useState("");
  const [verifyHistoryId, setVerifyHistoryId] = useState("");
  const [deleteUserId, setDeleteUserId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteUserId) return;
    setLoading(true);
    try {
      await apiClient.post(`/admin/users/${promoteUserId}/promote`);
      toast.success(`User #${promoteUserId} promoted to Admin!`);
      setPromoteUserId("");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Could not promote user";
      toast.error(typeof detail === "string" ? detail : "Promotion failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyHistoryId) return;
    setLoading(true);
    try {
      await apiClient.patch(
        `/donation-records/history/${verifyHistoryId}/verify`,
      );
      toast.success(`Donation record #${verifyHistoryId} verified!`);
      setVerifyHistoryId("");
    } catch {
      toast.error("Failed to verify donation record");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteId) return;
    setLoading(true);
    try {
      await apiClient.delete(`/users/${confirmDeleteId}`);
      toast.success(`User #${confirmDeleteId} deleted`);
      setConfirmDeleteId(null);
      setDeleteUserId("");
    } catch {
      toast.error("Failed to delete user");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">
        User & Donation Verification Controls
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Verify Donation Record */}
        <div className="card bg-base-100 border border-base-200 shadow-xs">
          <div className="card-body">
            <h2 className="card-title text-base flex items-center gap-2">
              <FaCheckDouble className="text-success" /> Verify Donation Record
            </h2>
            <p className="text-xs text-base-content/70">
              Enter a donation record ID to mark it as admin-verified.
            </p>
            <form onSubmit={handleVerifyDonation} className="flex gap-2 mt-2">
              <input
                type="number"
                placeholder="Record ID (e.g. 1)"
                className="input input-bordered input-sm flex-1"
                value={verifyHistoryId}
                onChange={(e) => setVerifyHistoryId(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="btn btn-success btn-sm text-white"
              >
                Verify
              </button>
            </form>
          </div>
        </div>

        {/* Promote User to Admin */}
        <div className="card bg-base-100 border border-base-200 shadow-xs">
          <div className="card-body">
            <h2 className="card-title text-base flex items-center gap-2">
              <FaUserShield className="text-error" /> Promote User to Admin
            </h2>
            <p className="text-xs text-base-content/70">
              Grant admin privileges to a registered user by User ID.
            </p>
            <form onSubmit={handlePromote} className="flex gap-2 mt-2">
              <input
                type="number"
                placeholder="User ID (e.g. 2)"
                className="input input-bordered input-sm flex-1"
                value={promoteUserId}
                onChange={(e) => setPromoteUserId(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="btn btn-error btn-sm text-white"
              >
                Promote
              </button>
            </form>
          </div>
        </div>

        {/* Delete User */}
        <div className="card bg-base-100 border border-base-200 shadow-xs md:col-span-2">
          <div className="card-body">
            <h2 className="card-title text-base flex items-center gap-2 text-error">
              <FaTrash /> Remove User Account
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (deleteUserId) setConfirmDeleteId(Number(deleteUserId));
              }}
              className="flex gap-2 max-w-md mt-2"
            >
              <input
                type="number"
                placeholder="User ID to delete"
                className="input input-bordered input-sm flex-1"
                value={deleteUserId}
                onChange={(e) => setDeleteUserId(e.target.value)}
                required
              />
              <button
                type="submit"
                className="btn btn-outline btn-error btn-sm"
              >
                Delete User
              </button>
            </form>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!confirmDeleteId}
        title="Delete User Account"
        message={`Are you sure you want to permanently delete User #${confirmDeleteId}?`}
        confirmLabel="Yes, Delete User"
        isLoading={loading}
        onConfirm={handleDeleteUser}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
};
