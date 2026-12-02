import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import {
  FaUserCheck,
  FaCheckCircle,
  FaClock,
  FaTimesCircle,
} from "react-icons/fa";
import { apiClient } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { BLOOD_GROUPS, type DonorApplicationResponse } from "../../types/api";

const donorApplySchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  mobile_number: z.string().min(6, "Mobile number is required"),
  phone_number: z.string().optional().or(z.literal("")),
  nid_number: z.string().min(5, "Valid NID number is required"),
  education_institution: z
    .string()
    .min(2, "Institution / Workplace is required"),
  date_of_birth: z.string().optional().or(z.literal("")),
  weight_kg: z.string().optional().or(z.literal("")),
  present_address: z.string().min(2, "Present address is required"),
  permanent_address: z.string().min(2, "Permanent address is required"),
  last_donation_date: z.string().optional().or(z.literal("")),
  medical_notes: z.string().max(1000).optional().or(z.literal("")),
});

type DonorApplyValues = z.infer<typeof donorApplySchema>;

export const DonorApplyPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: existingApp, isLoading } =
    useQuery<DonorApplicationResponse | null>({
      queryKey: ["my-donor-application"],
      queryFn: async () => {
        try {
          const { data } = await apiClient.get<DonorApplicationResponse>(
            "/donors/my-application",
          );
          return data;
        } catch {
          return null;
        }
      },
    });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DonorApplyValues>({
    resolver: zodResolver(donorApplySchema),
    defaultValues: {
      full_name: user ? `${user.first_name} ${user.last_name}` : "",
      blood_group: user?.blood_group || "O+",
      mobile_number: user?.phone || "",
      present_address: user?.present_address || "",
      permanent_address: user?.permanent_address || "",
    },
  });

  const applyMutation = useMutation({
    mutationFn: (values: DonorApplyValues) => {
      const weight = values.weight_kg ? Number(values.weight_kg) : null;
      if (
        weight !== null &&
        (Number.isNaN(weight) || weight < 30 || weight > 250)
      ) {
        throw new Error("Weight must be between 30 and 250 kg");
      }
      return apiClient.post("/donors/apply", {
        ...values,
        phone_number: values.phone_number || null,
        date_of_birth: values.date_of_birth || null,
        weight_kg: weight,
        last_donation_date: values.last_donation_date || null,
        medical_notes: values.medical_notes || null,
      });
    },
    onSuccess: () => {
      toast.success("Donor verification application submitted!");
      queryClient.invalidateQueries({ queryKey: ["my-donor-application"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } }; message?: string })
          ?.response?.data?.detail ||
        (err as Error)?.message ||
        "Submission failed";
      toast.error(
        typeof detail === "string" ? detail : "Please check your form fields",
      );
    },
  });

  if (isLoading) {
    return (
      <div className="py-12 text-center">
        <span className="loading loading-spinner loading-lg text-error"></span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {existingApp && (
        <div className="card bg-base-100 border border-base-200 shadow-xs">
          <div className="card-body">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="card-title text-lg">
                Your Donor Application Status
              </h2>
              <span
                className={`badge badge-lg gap-1 capitalize ${
                  existingApp.status === "approved"
                    ? "badge-success text-white"
                    : existingApp.status === "rejected"
                      ? "badge-error text-white"
                      : "badge-warning"
                }`}
              >
                {existingApp.status === "approved" && <FaCheckCircle />}
                {existingApp.status === "pending" && <FaClock />}
                {existingApp.status === "rejected" && <FaTimesCircle />}
                {existingApp.status}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mt-3">
              <p>
                <strong>Full Name:</strong> {existingApp.full_name}
              </p>
              <p>
                <strong>Blood Group:</strong> {existingApp.blood_group}
              </p>
              <p>
                <strong>NID (Masked):</strong> {existingApp.nid_number}
              </p>
              <p>
                <strong>Institution:</strong>{" "}
                {existingApp.education_institution}
              </p>
            </div>
            {existingApp.admin_note && (
              <div className="alert alert-info mt-3 text-sm">
                <span>
                  <strong>Admin Note:</strong> {existingApp.admin_note}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {(!existingApp || existingApp.status === "rejected") && (
        <div className="card bg-base-100 border border-base-200 shadow-xs">
          <div className="card-body">
            <h2 className="card-title text-lg flex items-center gap-2 mb-2">
              <FaUserCheck className="text-error" /> Apply for Verified
              Emergency Donor Badge
            </h2>
            <p className="text-xs text-base-content/70 mb-4">
              Once approved by an admin, your profile will appear in the public
              Emergency Donors directory.
            </p>

            <form
              onSubmit={handleSubmit((vals) => applyMutation.mutate(vals))}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">Full Name *</span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("full_name")}
                />
                {errors.full_name && (
                  <span className="text-error text-xs">
                    {errors.full_name.message}
                  </span>
                )}
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">Blood Group *</span>
                </label>
                <select
                  className="select select-bordered w-full"
                  {...register("blood_group")}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Mobile Number *
                  </span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("mobile_number")}
                />
                {errors.mobile_number && (
                  <span className="text-error text-xs">
                    {errors.mobile_number.message}
                  </span>
                )}
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">NID Number *</span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("nid_number")}
                />
                {errors.nid_number && (
                  <span className="text-error text-xs">
                    {errors.nid_number.message}
                  </span>
                )}
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    University / Institution *
                  </span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("education_institution")}
                />
                {errors.education_institution && (
                  <span className="text-error text-xs">
                    {errors.education_institution.message}
                  </span>
                )}
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Weight (kg, min 30)
                  </span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  className="input input-bordered w-full"
                  placeholder="e.g. 62"
                  {...register("weight_kg")}
                />
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">Date of Birth</span>
                </label>
                <input
                  type="date"
                  className="input input-bordered w-full"
                  {...register("date_of_birth")}
                />
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Last Donation Date
                  </span>
                </label>
                <input
                  type="date"
                  max={new Date().toISOString().split("T")[0]}
                  className="input input-bordered w-full"
                  {...register("last_donation_date")}
                />
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Present Address *
                  </span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("present_address")}
                />
                {errors.present_address && (
                  <span className="text-error text-xs">
                    {errors.present_address.message}
                  </span>
                )}
              </div>

              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Permanent Address *
                  </span>
                </label>
                <input
                  type="text"
                  className="input input-bordered w-full"
                  {...register("permanent_address")}
                />
                {errors.permanent_address && (
                  <span className="text-error text-xs">
                    {errors.permanent_address.message}
                  </span>
                )}
              </div>

              <div className="form-control md:col-span-2">
                <label className="label">
                  <span className="label-text font-medium">
                    Medical Notes (Optional)
                  </span>
                </label>
                <textarea
                  className="textarea textarea-bordered w-full"
                  rows={2}
                  {...register("medical_notes")}
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={applyMutation.isPending}
                  className="btn btn-error text-white"
                >
                  {applyMutation.isPending && (
                    <span className="loading loading-spinner loading-xs"></span>
                  )}
                  Submit Verification Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
