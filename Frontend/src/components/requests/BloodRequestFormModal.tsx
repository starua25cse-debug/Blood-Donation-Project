import React, { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Droplet, X } from "lucide-react";
import { apiClient } from "../../api/client";
import {
  BLOOD_GROUPS,
  MEDICAL_CONDITIONS,
  type BloodRequestCreate,
  type BloodRequestPledgeResponse,
  type BloodRequestResponse,
  type RequestStatus,
} from "../../types/api";
import { getLocalTodayISO } from "../../utils/date";
import { SelectDropdown, type SelectOption } from "../common/SelectDropdown";

const requestSchema = z.object({
  patient_name: z
    .string()
    .trim()
    .min(2, "Patient name must be at least 2 characters")
    .max(140, "Patient name cannot exceed 140 characters"),
  patient_age: z
    .number({ message: "Enter a valid age" })
    .int()
    .min(0, "Age cannot be negative")
    .max(120, "Age cannot exceed 120"),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  medical_condition: z.enum([
    "surgery",
    "accident",
    "dengue",
    "pregnancy_delivery",
    "thalassemia_cancer",
    "dialysis",
    "other",
  ]),
  condition_details: z
    .string()
    .trim()
    .max(500, "Condition details cannot exceed 500 characters")
    .optional()
    .or(z.literal("")),
  hospital_name: z
    .string()
    .trim()
    .min(2, "Hospital name is required")
    .max(180, "Hospital name cannot exceed 180 characters"),
  hospital_address: z
    .string()
    .trim()
    .min(2, "Hospital address is required")
    .max(255, "Hospital address cannot exceed 255 characters"),
  ward_or_cabin: z
    .string()
    .trim()
    .max(100, "Ward or cabin cannot exceed 100 characters")
    .optional()
    .or(z.literal("")),
  units_needed: z
    .number({ message: "Enter valid units" })
    .int()
    .min(1, "At least 1 bag required")
    .max(20, "Maximum 20 bags"),
  needed_date: z.string().trim().min(1, "Needed date is required"),
  urgency: z.enum(["critical", "urgent", "normal"]),
  contact_person: z
    .string()
    .trim()
    .min(2, "Contact person name is required")
    .max(140, "Contact person name cannot exceed 140 characters"),
  contact_phone: z
    .string()
    .trim()
    .min(6, "Valid contact phone is required")
    .max(30, "Contact phone cannot exceed 30 characters"),
  present_address: z
    .string()
    .trim()
    .max(255, "Present address cannot exceed 255 characters")
    .optional()
    .or(z.literal("")),
  permanent_address: z
    .string()
    .trim()
    .max(255, "Permanent address cannot exceed 255 characters")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .trim()
    .max(1000, "Additional notes cannot exceed 1000 characters")
    .optional()
    .or(z.literal("")),
  status: z.enum(["open", "fulfilled", "cancelled", "expired"]).optional(),
});

type FormValues = z.infer<typeof requestSchema>;

interface BloodRequestFormModalProps {
  isOpen: boolean;
  initialData?: BloodRequestResponse | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmitForm: (
    payload: BloodRequestCreate & { status?: RequestStatus },
  ) => Promise<void>;
}

const BLOOD_GROUP_OPTIONS: SelectOption[] = BLOOD_GROUPS.map((bg) => ({
  value: bg,
  label: bg,
}));

const MEDICAL_CONDITION_OPTIONS: SelectOption[] = MEDICAL_CONDITIONS.map(
  (mc) => ({
    value: mc.value,
    label: mc.label,
  }),
);

const URGENCY_OPTIONS: SelectOption[] = [
  { value: "critical", label: "Critical (Immediate)" },
  { value: "urgent", label: "Urgent (Within 24h)" },
  { value: "normal", label: "Scheduled / Normal" },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: "open", label: "Open" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

export const BloodRequestFormModal: React.FC<BloodRequestFormModalProps> = ({
  isOpen,
  initialData,
  isSubmitting,
  onClose,
  onSubmitForm,
}) => {
  const isEdit = !!initialData;
  const todayStr = getLocalTodayISO();

  const { data: pledges = [] } = useQuery<BloodRequestPledgeResponse[]>({
    queryKey: ["request-pledges", initialData?.id],
    enabled: Boolean(isOpen && initialData?.id),
    queryFn: async () => {
      const { data } = await apiClient.get<BloodRequestPledgeResponse[]>(
        `/blood-requests/${initialData!.id}/pledges`,
      );
      return data;
    },
  });

  const completedUnits = useMemo(
    () =>
      pledges
        .filter((p) => p.status === "completed")
        .reduce((sum, p) => sum + (p.units_pledged || 0), 0),
    [pledges],
  );

  const validationSchema = useMemo(
    () =>
      requestSchema.superRefine((data, ctx) => {
        const effectiveStatus = data.status ?? initialData?.status ?? "open";
        if (effectiveStatus === "open" && data.needed_date < getLocalTodayISO()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["needed_date"],
            message: "Needed date cannot be in the past for open requests",
          });
        }
        if (isEdit && completedUnits > 0 && data.units_needed < completedUnits) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["units_needed"],
            message: `Cannot be less than ${completedUnits} completed unit(s)`,
          });
        }
      }),
    [completedUnits, initialData?.status, isEdit],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(validationSchema),
    defaultValues: {
      blood_group: "O+",
      medical_condition: "surgery",
      urgency: "urgent",
      units_needed: 1,
      needed_date: todayStr,
      status: "open",
    },
  });

  const watchedStatus = watch("status") ?? initialData?.status ?? "open";

  useEffect(() => {
    if (!isOpen) return;
    const currentTodayStr = getLocalTodayISO();
    if (initialData) {
      reset({
        patient_name: initialData.patient_name,
        patient_age: initialData.patient_age,
        blood_group: initialData.blood_group,
        medical_condition: initialData.medical_condition,
        condition_details: initialData.condition_details || "",
        hospital_name: initialData.hospital_name,
        hospital_address: initialData.hospital_address,
        ward_or_cabin: initialData.ward_or_cabin || "",
        units_needed: initialData.units_needed,
        needed_date: initialData.needed_date,
        urgency: initialData.urgency,
        contact_person: initialData.contact_person,
        contact_phone: initialData.contact_phone || "",
        present_address: initialData.present_address || "",
        permanent_address: initialData.permanent_address || "",
        notes: initialData.notes || "",
        status: initialData.status,
      });
    } else {
      reset({
        patient_name: "",
        patient_age: 25,
        blood_group: "O+",
        medical_condition: "surgery",
        condition_details: "",
        hospital_name: "",
        hospital_address: "",
        ward_or_cabin: "",
        units_needed: 1,
        needed_date: currentTodayStr,
        urgency: "urgent",
        contact_person: "",
        contact_phone: "",
        present_address: "",
        permanent_address: "",
        notes: "",
        status: "open",
      });
    }
  }, [initialData, isOpen, reset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const inputClass = (hasError?: boolean) =>
    `w-full h-10 px-3.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
      hasError
        ? "border-red-500 ring-4 ring-red-500/12"
        : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
    }`;

  const onValid = async (values: FormValues) => {
    if (isSubmitting) return;
    await onSubmitForm({
      ...values,
      condition_details: values.condition_details || null,
      ward_or_cabin: values.ward_or_cabin || null,
      present_address: values.present_address || values.hospital_address,
      permanent_address: values.permanent_address || null,
      notes: values.notes || null,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-modal-title"
    >
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px] animate-backdrop-enter"
        onClick={isSubmitting ? undefined : onClose}
      />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-zinc-200/90 rounded-2xl shadow-2xl animate-modal-enter">
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-zinc-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center">
              <Droplet className="w-4 h-4 fill-current" />
            </span>
            <div>
              <h3
                id="request-modal-title"
                className="font-semibold text-base text-zinc-900"
              >
                {isEdit ? "Edit blood request" : "Post new blood request"}
              </h3>
              <p className="text-xs text-zinc-500">
                Matching verified donors are alerted automatically upon
                submission
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(onValid)}
          className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Patient name <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              className={inputClass(!!errors.patient_name)}
              {...register("patient_name")}
            />
            {errors.patient_name && (
              <p className="text-xs text-red-600">
                {errors.patient_name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Patient age <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                className={`${inputClass(!!errors.patient_age)} font-mono-num`}
                {...register("patient_age", { valueAsNumber: true })}
              />
              {errors.patient_age && (
                <p className="text-xs text-red-600">
                  {errors.patient_age.message}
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
                      field.onChange(val as FormValues["blood_group"])
                    }
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Medical condition <span className="text-red-600">*</span>
            </label>
            <Controller
              name="medical_condition"
              control={control}
              render={({ field }) => (
                <SelectDropdown
                  ariaLabel="Medical condition"
                  value={field.value}
                  options={MEDICAL_CONDITION_OPTIONS}
                  onChange={(val) =>
                    field.onChange(val as FormValues["medical_condition"])
                  }
                />
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Units needed <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                min={Math.max(1, completedUnits)}
                max={20}
                className={`${inputClass(!!errors.units_needed)} font-mono-num`}
                {...register("units_needed", { valueAsNumber: true })}
              />
              {isEdit && completedUnits > 0 && !errors.units_needed && (
                <p className="text-[11px] text-zinc-500">
                  Min {completedUnits} (already completed)
                </p>
              )}
              {errors.units_needed && (
                <p className="text-xs text-red-600">
                  {errors.units_needed.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Urgency <span className="text-red-600">*</span>
              </label>
              <Controller
                name="urgency"
                control={control}
                render={({ field }) => (
                  <SelectDropdown
                    ariaLabel="Urgency"
                    value={field.value}
                    options={URGENCY_OPTIONS}
                    onChange={(val) =>
                      field.onChange(val as FormValues["urgency"])
                    }
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Hospital name <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              className={inputClass(!!errors.hospital_name)}
              placeholder="e.g. Dhaka Medical College Hospital"
              {...register("hospital_name")}
            />
            {errors.hospital_name && (
              <p className="text-xs text-red-600">
                {errors.hospital_name.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Hospital address <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              className={inputClass(!!errors.hospital_address)}
              placeholder="Area / District"
              {...register("hospital_address")}
            />
            {errors.hospital_address && (
              <p className="text-xs text-red-600">
                {errors.hospital_address.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Ward / Cabin / Bed
            </label>
            <input
              type="text"
              className={inputClass(!!errors.ward_or_cabin)}
              placeholder="e.g. Ward 4, Bed 12"
              {...register("ward_or_cabin")}
            />
            {errors.ward_or_cabin && (
              <p className="text-xs text-red-600">
                {errors.ward_or_cabin.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Needed date <span className="text-red-600">*</span>
            </label>
            <input
              type="date"
              min={!isEdit || watchedStatus === "open" ? todayStr : undefined}
              className={`${inputClass(!!errors.needed_date)} font-mono-num`}
              {...register("needed_date")}
            />
            {errors.needed_date && (
              <p className="text-xs text-red-600">
                {errors.needed_date.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Contact person <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              className={inputClass(!!errors.contact_person)}
              {...register("contact_person")}
            />
            {errors.contact_person && (
              <p className="text-xs text-red-600">
                {errors.contact_person.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Contact phone <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              className={`${inputClass(!!errors.contact_phone)} font-mono-num`}
              placeholder="01XXXXXXXXX"
              {...register("contact_phone")}
            />
            {errors.contact_phone && (
              <p className="text-xs text-red-600">
                {errors.contact_phone.message}
              </p>
            )}
          </div>

          {isEdit && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">
                Request status
              </label>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <SelectDropdown
                    ariaLabel="Request status"
                    value={field.value || "open"}
                    options={STATUS_OPTIONS}
                    onChange={(val) =>
                      field.onChange(val as FormValues["status"])
                    }
                  />
                )}
              />
            </div>
          )}

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-medium text-zinc-700">
              Additional clinical notes
            </label>
            <textarea
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
                errors.notes
                  ? "border-red-500 ring-4 ring-red-500/12"
                  : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
              }`}
              rows={2}
              placeholder="Specific instructions for arriving donors..."
              {...register("notes")}
            />
            {errors.notes && (
              <p className="text-xs text-red-600">{errors.notes.message}</p>
            )}
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-200/80">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn btn-sm h-9 px-4 rounded-xl bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-sm h-9 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 active:scale-95 transition-all cursor-pointer"
            >
              {isSubmitting && (
                <span className="loading loading-spinner loading-xs" />
              )}
              {isEdit ? "Save changes" : "Submit request"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
