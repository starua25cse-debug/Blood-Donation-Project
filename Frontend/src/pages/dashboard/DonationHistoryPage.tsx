import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import {
  FaCheckCircle,
  FaClock,
  FaHistory,
  FaPlusCircle,
} from "react-icons/fa";
import { apiClient } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type { DonationRecordResponse } from "../../types/api";

const donationSchema = z.object({
  donation_date: z.string().min(1, "Donation date is required"),
  location: z.string().min(2, "Hospital or blood bank location is required"),
  units_donated: z.number().int().min(1).max(10),
  notes: z.string().optional().or(z.literal("")),
});

type DonationFormValues = z.infer<typeof donationSchema>;

export const DonationHistoryPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = new Date().toISOString().split("T")[0];

  const { data: records = [], isLoading } = useQuery<DonationRecordResponse[]>({
    queryKey: ["my-donations"],
    queryFn: async () => {
      const { data } = await apiClient.get<DonationRecordResponse[]>(
        "/donation-records/me",
      );
      return data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DonationFormValues>({
    resolver: zodResolver(donationSchema),
    defaultValues: {
      donation_date: todayStr,
      units_donated: 1,
    },
  });

  const addMutation = useMutation({
    mutationFn: (values: DonationFormValues) =>
      apiClient.post("/donation-records/", {
        ...values,
        notes: values.notes || null,
      }),
    onSuccess: async () => {
      toast.success("Donation record logged!");
      reset({
        donation_date: todayStr,
        location: "",
        units_donated: 1,
        notes: "",
      });
      queryClient.invalidateQueries({ queryKey: ["my-donations"] });
      await refreshUser();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Could not log donation";
      toast.error(
        typeof detail === "string" ? detail : "Invalid donation date",
      );
    },
  });

  return (
    <div className="space-y-6">
      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          <h2 className="card-title text-lg flex items-center gap-2 mb-3">
            <FaPlusCircle className="text-error" /> Log a Blood Donation
          </h2>
          <form
            onSubmit={handleSubmit((vals) => addMutation.mutate(vals))}
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Donation Date *</span>
              </label>
              <input
                type="date"
                max={todayStr}
                className="input input-bordered w-full"
                {...register("donation_date")}
              />
              {errors.donation_date && (
                <span className="text-error text-xs">
                  {errors.donation_date.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">
                  Hospital / Blood Bank *
                </span>
              </label>
              <input
                type="text"
                placeholder="e.g. Red Crescent Blood Center"
                className="input input-bordered w-full"
                {...register("location")}
              />
              {errors.location && (
                <span className="text-error text-xs">
                  {errors.location.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Units Donated *</span>
              </label>
              <input
                type="number"
                className="input input-bordered w-full"
                {...register("units_donated", { valueAsNumber: true })}
              />
            </div>

            <div className="form-control md:col-span-3">
              <label className="label">
                <span className="label-text font-medium">Notes (Optional)</span>
              </label>
              <input
                type="text"
                placeholder="Recipient or campaign details..."
                className="input input-bordered w-full"
                {...register("notes")}
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={addMutation.isPending}
                className="btn btn-error text-white btn-sm"
              >
                {addMutation.isPending && (
                  <span className="loading loading-spinner loading-xs"></span>
                )}
                Save Donation Record
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card bg-base-100 border border-base-200 shadow-xs">
        <div className="card-body">
          <h2 className="card-title text-lg flex items-center gap-2 mb-3">
            <FaHistory className="text-error" /> My Donation History
          </h2>

          {isLoading ? (
            <div className="py-8 text-center">
              <span className="loading loading-spinner text-error"></span>
            </div>
          ) : records.length === 0 ? (
            <p className="text-sm text-base-content/70 py-4 text-center">
              No donation records found yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Location</th>
                    <th>Units</th>
                    <th>Verification</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec) => (
                    <tr key={rec.id}>
                      <td>#{rec.id}</td>
                      <td>{rec.donation_date}</td>
                      <td>{rec.location}</td>
                      <td>{rec.units_donated} bag(s)</td>
                      <td>
                        {rec.verified_by_admin ? (
                          <span className="badge badge-success text-white gap-1">
                            <FaCheckCircle /> Verified
                          </span>
                        ) : (
                          <span className="badge badge-warning gap-1">
                            <FaClock /> Pending Review
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
