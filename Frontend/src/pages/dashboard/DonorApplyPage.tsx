import React, { useEffect } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";
import { BLOOD_GROUPS, type DonorApplicationResponse } from "../../types/api";
import { getLocalTodayISO } from "../../utils/date";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";

const donorApplySchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name is required")
    .max(140, "Full name cannot exceed 140 characters"),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  mobile_number: z
    .string()
    .trim()
    .min(6, "Mobile number is required")
    .max(30, "Mobile number cannot exceed 30 characters"),
  phone_number: z
    .string()
    .trim()
    .max(30, "Alternate phone cannot exceed 30 characters")
    .optional()
    .or(z.literal("")),
  nid_number: z
    .string()
    .trim()
    .min(5, "Valid NID number is required")
    .max(40, "NID number cannot exceed 40 characters"),
  education_institution: z
    .string()
    .trim()
    .min(2, "Institution / Workplace is required")
    .max(180, "Institution cannot exceed 180 characters"),
  date_of_birth: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || val <= getLocalTodayISO(), {
      message: "Date of birth cannot be in the future",
    }),
  weight_kg: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine(
      (val) => {
        if (!val) return true;
        const num = Number(val);
        return !Number.isNaN(num) && num >= 30 && num <= 250;
      },
      { message: "Weight must be between 30 and 250 kg" },
    ),
  present_address: z
    .string()
    .trim()
    .min(2, "Present address is required")
    .max(255, "Present address cannot exceed 255 characters"),
  permanent_address: z
    .string()
    .trim()
    .min(2, "Permanent address is required")
    .max(255, "Permanent address cannot exceed 255 characters"),
  last_donation_date: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || val <= getLocalTodayISO(), {
      message: "Last donation date cannot be in the future",
    }),
  medical_notes: z
    .string()
    .trim()
    .max(1000, "Medical notes cannot exceed 1000 characters")
    .optional()
    .or(z.literal("")),
});

type DonorApplyValues = z.infer<typeof donorApplySchema>;

const BLOOD_GROUP_OPTIONS: SelectOption[] = BLOOD_GROUPS.map((bg) => ({
  value: bg,
  label: bg,
}));

export const DonorApplyPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const todayLocal = getLocalTodayISO();

  const { data: existingApp, isLoading } =
    useQuery<DonorApplicationResponse | null>({
      queryKey: ["my-donor-application", user?.id],
      queryFn: async () => {
        try {
          const { data } = await apiClient.get<DonorApplicationResponse>(
            "/donors/my-application",
          );
          return data;
        } catch (err: unknown) {
          const status = (err as { response?: { status?: number } })?.response
            ?.status;
          if (status === 404) return null;
          throw err;
        }
      },
    });

  const {
    control,
    register,
    handleSubmit,
    reset,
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

  useEffect(() => {
    if (existingApp?.status === "rejected") {
      reset({
        full_name: existingApp.full_name,
        blood_group: existingApp.blood_group,
        mobile_number: existingApp.mobile_number,
        phone_number: existingApp.phone_number ?? "",
        nid_number: "",
        education_institution: existingApp.education_institution,
        date_of_birth: existingApp.date_of_birth ?? "",
        weight_kg:
          existingApp.weight_kg !== null && existingApp.weight_kg !== undefined
            ? String(existingApp.weight_kg)
            : "",
        present_address: existingApp.present_address,
        permanent_address: existingApp.permanent_address,
        last_donation_date: existingApp.last_donation_date ?? "",
        medical_notes: existingApp.medical_notes ?? "",
      });
      return;
    }
    if (user && !existingApp) {
      reset((prev) => ({
        ...prev,
        full_name: prev.full_name || `${user.first_name} ${user.last_name}`,
        blood_group: user.blood_group,
        mobile_number: prev.mobile_number || user.phone,
        present_address: prev.present_address || user.present_address,
        permanent_address: prev.permanent_address || user.permanent_address,
      }));
    }
  }, [user, existingApp, reset]);

  const inputClass = (hasError?: boolean) =>
    `w-full h-10 px-3.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
      hasError
        ? "border-red-500 ring-4 ring-red-500/12"
        : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
    }`;

  const applyMutation = useMutation({
    mutationFn: (values: DonorApplyValues) => {
      const weight = values.weight_kg ? Number(values.weight_kg) : null;
      return apiClient.post("/donors/apply", {
        ...values,
        phone_number: values.phone_number || null,
        date_of_birth: values.date_of_birth || null,
        weight_kg: weight,
        last_donation_date: values.last_donation_date || null,
        medical_notes: values.medical_notes || null,
      });
    },
    onSuccess: async () => {
      toast.success("Donor verification application submitted");
      queryClient.invalidateQueries({ queryKey: ["my-donor-application"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donor-applications"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      await refreshUser();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Submission failed"));
    },
  });

  if (isLoading) {
    return (
      <div className="surface-card rounded-2xl p-6 space-y-4 animate-pulse">
        <div className="h-6 w-48 bg-zinc-200 rounded-lg" />
        <div className="h-24 bg-zinc-100 rounded-xl" />
      </div>
    );
  }

  const isApproved =
    existingApp?.status === "approved" || Boolean(user?.is_verified);
  const isPending = !isApproved && existingApp?.status === "pending";
  const isRejected = !isApproved && existingApp?.status === "rejected";
  const showApplicationForm = !isApproved && !isPending;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Donor Verification
        </h1>
        <p className="text-sm text-zinc-600 mt-0.5">
          Submit identity and eligibility details for admin approval
        </p>
      </div>

      {isApproved && (
        <div className="surface-card rounded-2xl p-6 border border-emerald-200/80 bg-white space-y-5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  Verified Emergency Donor Active
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Your donor profile is approved and active in the Emergency
                  Donors directory.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified Donor
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <span className="text-xs text-zinc-500 block">Donor Name</span>
              <span className="font-medium text-zinc-900">
                {existingApp?.full_name ||
                  `${user?.first_name ?? ""} ${user?.last_name ?? ""}`.trim()}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-500 block">Blood Group</span>
              <span className="font-mono-num font-semibold text-red-700">
                {existingApp?.blood_group || user?.blood_group}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-500 block">Approved On</span>
              <span className="font-mono-num text-zinc-800">
                {existingApp?.reviewed_at
                  ? new Date(existingApp.reviewed_at).toLocaleDateString(
                      undefined,
                      { timeZone: "Asia/Dhaka" },
                    )
                  : existingApp?.created_at
                    ? new Date(existingApp.created_at).toLocaleDateString(
                        undefined,
                        { timeZone: "Asia/Dhaka" },
                      )
                    : "Active"}
              </span>
            </div>
          </div>

          {existingApp?.admin_note && (
            <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-3.5 text-xs text-zinc-700">
              <strong className="font-medium text-zinc-900">Admin note:</strong>{" "}
              {existingApp.admin_note}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              to="/donors"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              View Emergency Donors
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/dashboard/profile"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl border border-zinc-200 bg-white hover:bg-stone-50 text-zinc-700 text-xs font-medium transition-colors"
            >
              Update Profile &amp; Availability
            </Link>
          </div>
        </div>
      )}

      {isPending && existingApp && (
        <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-zinc-900">
                  Application Under Review
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Submitted{" "}
                  <span className="font-mono-num">
                    {new Date(existingApp.created_at).toLocaleDateString(
                      undefined,
                      { timeZone: "Asia/Dhaka" },
                    )}
                  </span>{" "}
                  · An administrator is verifying your details. Duplicate
                  submissions are disabled while pending.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium capitalize border bg-amber-50 text-amber-800 border-amber-200/80">
              <Clock className="w-3.5 h-3.5" />
              {existingApp.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-xs text-zinc-500 block">Full name</span>
              <span className="font-medium text-zinc-900">
                {existingApp.full_name}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-500 block">Blood group</span>
              <span className="font-mono-num font-semibold text-red-700">
                {existingApp.blood_group}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-500 block">NID (masked)</span>
              <span className="font-mono-num text-zinc-800">
                {existingApp.nid_number}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-500 block">Institution</span>
              <span className="text-zinc-800">
                {existingApp.education_institution}
              </span>
            </div>
          </div>
        </div>
      )}

      {isRejected && existingApp && (
        <div
          role="alert"
          className="surface-card rounded-2xl p-5 sm:p-6 border border-red-200 bg-red-50/40 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-red-900">
                  Previous Application Rejected
                </h2>
                <p className="text-xs text-red-700">
                  Reviewed{" "}
                  {existingApp.reviewed_at
                    ? new Date(existingApp.reviewed_at).toLocaleDateString(
                        undefined,
                        { timeZone: "Asia/Dhaka" },
                      )
                    : new Date(existingApp.created_at).toLocaleDateString(
                        undefined,
                        { timeZone: "Asia/Dhaka" },
                      )}{" "}
                  · Review the feedback below, correct your details, and
                  re-submit.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 border border-red-200">
              <XCircle className="w-3.5 h-3.5" />
              Rejected
            </span>
          </div>

          {existingApp.admin_note && (
            <div className="rounded-xl bg-white border border-red-200/90 p-3.5 text-xs text-zinc-800">
              <strong className="font-semibold text-red-800">
                Rejection reason / admin note:
              </strong>{" "}
              {existingApp.admin_note}
            </div>
          )}
        </div>
      )}

      {showApplicationForm && (
        <div className="surface-card rounded-2xl p-6 space-y-5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
          <div className="flex items-start gap-3 pb-4 border-b border-zinc-100">
            <span className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Apply for Verified Emergency Donor Status
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Once approved by an administrator, your profile becomes visible
                in the Emergency Donors directory.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit((vals) => {
              if (applyMutation.isPending) return;
              applyMutation.mutate(vals);
            })}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Full name <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={inputClass(!!errors.full_name)}
                {...register("full_name")}
              />
              {errors.full_name && (
                <p className="text-xs text-red-600">
                  {errors.full_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Blood group <span className="text-red-600">*</span>
              </label>
              <Controller
                name="blood_group"
                control={control}
                render={({ field }) => (
                  <SelectDropdown
                    ariaLabel="Blood group"
                    value={field.value}
                    options={BLOOD_GROUP_OPTIONS}
                    onChange={(val) =>
                      field.onChange(val as DonorApplyValues["blood_group"])
                    }
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Mobile number <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={`${inputClass(!!errors.mobile_number)} font-mono-num`}
                {...register("mobile_number")}
              />
              {errors.mobile_number && (
                <p className="text-xs text-red-600">
                  {errors.mobile_number.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                NID number <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={`${inputClass(!!errors.nid_number)} font-mono-num`}
                {...register("nid_number")}
              />
              {errors.nid_number && (
                <p className="text-xs text-red-600">
                  {errors.nid_number.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                University / Institution <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={inputClass(!!errors.education_institution)}
                {...register("education_institution")}
              />
              {errors.education_institution && (
                <p className="text-xs text-red-600">
                  {errors.education_institution.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Weight (kg, min 30)
              </label>
              <input
                type="number"
                step="0.1"
                placeholder="e.g. 62"
                className={`${inputClass(!!errors.weight_kg)} font-mono-num`}
                {...register("weight_kg")}
              />
              {errors.weight_kg && (
                <p className="text-xs text-red-600">
                  {errors.weight_kg.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Date of birth
              </label>
              <input
                type="date"
                max={todayLocal}
                className={`${inputClass(!!errors.date_of_birth)} font-mono-num`}
                {...register("date_of_birth")}
              />
              {errors.date_of_birth && (
                <p className="text-xs text-red-600">
                  {errors.date_of_birth.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Last donation date
              </label>
              <input
                type="date"
                max={todayLocal}
                className={`${inputClass(!!errors.last_donation_date)} font-mono-num`}
                {...register("last_donation_date")}
              />
              {errors.last_donation_date && (
                <p className="text-xs text-red-600">
                  {errors.last_donation_date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Present address <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={inputClass(!!errors.present_address)}
                {...register("present_address")}
              />
              {errors.present_address && (
                <p className="text-xs text-red-600">
                  {errors.present_address.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Permanent address <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className={inputClass(!!errors.permanent_address)}
                {...register("permanent_address")}
              />
              {errors.permanent_address && (
                <p className="text-xs text-red-600">
                  {errors.permanent_address.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-medium text-zinc-700">
                Medical notes (optional)
              </label>
              <textarea
                rows={2}
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
                  errors.medical_notes
                    ? "border-red-500 ring-4 ring-red-500/12"
                    : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
                }`}
                {...register("medical_notes")}
              />
              {errors.medical_notes && (
                <p className="text-xs text-red-600">
                  {errors.medical_notes.message}
                </p>
              )}
            </div>

            <div className="md:col-span-2 pt-2">
              <button
                type="submit"
                disabled={applyMutation.isPending}
                className="btn h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 text-sm shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
              >
                {applyMutation.isPending && (
                  <span className="loading loading-spinner loading-xs" />
                )}
                Submit verification application
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
