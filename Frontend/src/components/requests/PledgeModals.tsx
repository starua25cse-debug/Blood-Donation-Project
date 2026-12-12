import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Check, HandHeart, Phone, X } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import type {
  BloodRequestPledgeResponse,
  BloodRequestResponse,
} from "../../types/api";
import { BloodGroupBadge, CopyPhoneButton } from "../common/BloodPrimitives";

interface PledgeSubmitModalProps {
  request: BloodRequestResponse | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { units_pledged: number; message: string }) => void;
}

export const PledgeSubmitModal: React.FC<PledgeSubmitModalProps> = ({
  request,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [units, setUnits] = useState(1);
  const [message, setMessage] = useState(
    "Available to donate blood for this patient.",
  );

  useEffect(() => {
    setUnits(1);
    setMessage("Available to donate blood for this patient.");
  }, [request?.id]);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [request, isSubmitting, onClose]);

  if (!request || typeof document === "undefined") return null;

  const maxUnits = Math.min(5, Math.max(1, request.units_needed));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    onSubmit({ units_pledged: units, message: message.trim() });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pledge-modal-title"
    >
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] animate-backdrop-enter"
        onClick={isSubmitting ? undefined : onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 animate-modal-enter">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center shrink-0">
              <HandHeart className="w-4 h-4" strokeWidth={1.75} />
            </span>
            <div>
              <h3
                id="pledge-modal-title"
                className="font-semibold text-base text-zinc-900"
              >
                Pledge blood donation
              </h3>
              <p className="text-xs text-zinc-500">
                For {request.patient_name} ({request.blood_group}) at{" "}
                {request.hospital_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              Units to pledge (max {maxUnits})
            </label>
            <input
              type="number"
              min={1}
              max={maxUnits}
              value={units}
              onChange={(e) =>
                setUnits(
                  Math.max(1, Math.min(maxUnits, Number(e.target.value) || 1)),
                )
              }
              className="input input-bordered input-sm h-10 w-full font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              Message for patient contact
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share estimated arrival time or contact note..."
              className="textarea textarea-bordered w-full text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn btn-sm h-9 px-4 bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-sm h-9 px-4 bg-red-600 hover:bg-red-700 text-white border-0"
            >
              {isSubmitting && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Confirm pledge
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

interface RequestPledgesModalProps {
  request: BloodRequestResponse | null;
  onClose: () => void;
}

export const RequestPledgesModal: React.FC<RequestPledgesModalProps> = ({
  request,
  onClose,
}) => {
  const queryClient = useQueryClient();

  const { data: pledges = [], isLoading } = useQuery<
    BloodRequestPledgeResponse[]
  >({
    queryKey: ["request-pledges", request?.id],
    enabled: !!request,
    queryFn: async () => {
      const { data } = await apiClient.get<BloodRequestPledgeResponse[]>(
        `/blood-requests/${request!.id}/pledges`,
      );
      return data;
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({
      pledgeId,
      status,
    }: {
      pledgeId: number;
      status: "completed" | "cancelled";
    }) => apiClient.patch(`/blood-requests/pledges/${pledgeId}`, { status }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.status === "completed"
          ? "Donation marked completed and cooldown started"
          : "Pledge cancelled",
      );
      queryClient.invalidateQueries({
        queryKey: ["request-pledges", request?.id],
      });
      queryClient.invalidateQueries({ queryKey: ["blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-blood-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-donations"] });
      queryClient.invalidateQueries({ queryKey: ["my-donations"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Failed to update pledge status"));
    },
  });

  const isUpdating = updateStatusMutation.isPending;

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isUpdating) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [request, isUpdating, onClose]);

  if (!request || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pledges-list-title"
    >
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] animate-backdrop-enter"
        onClick={isUpdating ? undefined : onClose}
      />
      <div className="relative z-10 w-full max-w-xl max-h-[85vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 animate-modal-enter">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-200">
          <div>
            <h3
              id="pledges-list-title"
              className="font-semibold text-base text-zinc-900"
            >
              Donor pledges for {request.patient_name}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {request.hospital_name} · {request.units_needed} unit(s) requested
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUpdating}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {isLoading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-16 rounded-xl bg-zinc-100" />
              <div className="h-16 rounded-xl bg-zinc-100" />
            </div>
          ) : pledges.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
              No donor pledges recorded for this request yet.
            </div>
          ) : (
            pledges.map((pledge) => {
              const donorPhone = pledge.donor_phone?.trim();
              return (
                <div
                  key={pledge.id}
                  className="p-4 rounded-xl border border-zinc-200 bg-stone-50/70 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <BloodGroupBadge
                        group={pledge.donor_blood_group}
                        size="sm"
                      />
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">
                          {pledge.donor_name}
                        </p>
                        <p className="text-xs text-zinc-500 font-mono-num">
                          {pledge.units_pledged} unit(s) ·{" "}
                          {new Date(pledge.created_at).toLocaleDateString(
                            undefined,
                            { timeZone: "Asia/Dhaka" },
                          )}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize border ${
                        pledge.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : pledge.status === "cancelled"
                            ? "bg-zinc-100 text-zinc-600 border-zinc-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {pledge.status}
                    </span>
                  </div>

                  {pledge.message && (
                    <p className="text-xs text-zinc-600 bg-white border border-zinc-200/80 rounded-lg px-3 py-2">
                      {pledge.message}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {donorPhone ? (
                        <>
                          <a
                            href={`tel:${donorPhone}`}
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                          >
                            <Phone className="w-3 h-3 text-red-600" />
                            <span className="font-mono-num">{donorPhone}</span>
                          </a>
                          <CopyPhoneButton phone={donorPhone} compact />
                        </>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          Phone unavailable
                        </span>
                      )}
                    </div>

                    {request.status === "open" && pledge.status === "pledged" && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={updateStatusMutation.isPending}
                          onClick={() =>
                            updateStatusMutation.mutate({
                              pledgeId: pledge.id,
                              status: "completed",
                            })
                          }
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark completed
                        </button>
                        <button
                          type="button"
                          disabled={updateStatusMutation.isPending}
                          onClick={() =>
                            updateStatusMutation.mutate({
                              pledgeId: pledge.id,
                              status: "cancelled",
                            })
                          }
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 text-xs font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
