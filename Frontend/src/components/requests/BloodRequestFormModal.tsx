import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { FaTimes, FaTint } from "react-icons/fa";
import {
  BLOOD_GROUPS,
  MEDICAL_CONDITIONS,
  type BloodRequestCreate,
  type BloodRequestResponse,
  type RequestStatus,
} from "../../types/api";

const requestSchema = z.object({
  patient_name: z.string().min(2, "Patient name must be at least 2 characters"),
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
  condition_details: z.string().max(500).optional().or(z.literal("")),
  hospital_name: z.string().min(2, "Hospital name is required"),
  hospital_address: z.string().min(2, "Hospital address is required"),
  ward_or_cabin: z.string().max(100).optional().or(z.literal("")),
  units_needed: z
    .number({ message: "Enter valid units" })
    .int()
    .min(1, "At least 1 bag required")
    .max(20, "Maximum 20 bags"),
  needed_date: z.string().min(1, "Needed date is required"),
  urgency: z.enum(["critical", "urgent", "normal"]),
  contact_person: z.string().min(2, "Contact person name is required"),
  contact_phone: z.string().min(6, "Valid contact phone is required"),
  present_address: z.string().optional().or(z.literal("")),
  permanent_address: z.string().optional().or(z.literal("")),
  notes: z.string().max(1000).optional().or(z.literal("")),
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

export const BloodRequestFormModal: React.FC<BloodRequestFormModalProps> = ({
  isOpen,
  initialData,
  isSubmitting,
  onClose,
  onSubmitForm,
}) => {
  const isEdit = !!initialData;
  const todayStr = new Date().toISOString().split("T")[0];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      blood_group: "O+",
      medical_condition: "surgery",
      urgency: "urgent",
      units_needed: 1,
      needed_date: todayStr,
      status: "open",
    },
  });

  useEffect(() => {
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
        contact_phone: initialData.contact_phone,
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
        needed_date: todayStr,
        urgency: "urgent",
        contact_person: "",
        contact_phone: "",
        present_address: "",
        permanent_address: "",
        notes: "",
        status: "open",
      });
    }
  }, [initialData, isOpen, reset, todayStr]);

  if (!isOpen) return null;

  const onValid = async (values: FormValues) => {
    await onSubmitForm({
      ...values,
      condition_details: values.condition_details || null,
      ward_or_cabin: values.ward_or_cabin || null,
      present_address: values.present_address || values.hospital_address,
      permanent_address: values.permanent_address || null,
      notes: values.notes || null,
    });
  };

  return (
    <div className="modal modal-open z-50">
      <div className="modal-box max-w-3xl max-h-[90vh] overflow-y-auto animate-modal-enter">
        <div className="flex items-center justify-between border-b border-base-200 pb-3 mb-4">
          <h3 className="font-bold text-lg flex items-center gap-2">
            <FaTint className="text-error" />
            {isEdit ? "Edit Blood Request" : "Post New Blood Request"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-circle"
          >
            <FaTimes />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(onValid)}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Patient Name *</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("patient_name")}
            />
            {errors.patient_name && (
              <span className="text-error text-xs mt-1">
                {errors.patient_name.message}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Patient Age *</span>
              </label>
              <input
                type="number"
                className="input input-bordered w-full"
                {...register("patient_age", { valueAsNumber: true })}
              />
              {errors.patient_age && (
                <span className="text-error text-xs mt-1">
                  {errors.patient_age.message}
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
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">
                Medical Condition *
              </span>
            </label>
            <select
              className="select select-bordered w-full"
              {...register("medical_condition")}
            >
              {MEDICAL_CONDITIONS.map((mc) => (
                <option key={mc.value} value={mc.value}>
                  {mc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Units (Bags) *</span>
              </label>
              <input
                type="number"
                className="input input-bordered w-full"
                {...register("units_needed", { valueAsNumber: true })}
              />
              {errors.units_needed && (
                <span className="text-error text-xs mt-1">
                  {errors.units_needed.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Urgency *</span>
              </label>
              <select
                className="select select-bordered w-full"
                {...register("urgency")}
              >
                <option value="critical">Critical (Immediate)</option>
                <option value="urgent">Urgent (Within 24h)</option>
                <option value="normal">Normal / Scheduled</option>
              </select>
            </div>
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Hospital Name *</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              placeholder="e.g. Dhaka Medical College Hospital"
              {...register("hospital_name")}
            />
            {errors.hospital_name && (
              <span className="text-error text-xs mt-1">
                {errors.hospital_name.message}
              </span>
            )}
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Hospital Address *</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              placeholder="Area / District"
              {...register("hospital_address")}
            />
            {errors.hospital_address && (
              <span className="text-error text-xs mt-1">
                {errors.hospital_address.message}
              </span>
            )}
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Ward / Cabin / Bed</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              placeholder="e.g. Ward 4, Bed 12"
              {...register("ward_or_cabin")}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Needed Date *</span>
            </label>
            <input
              type="date"
              min={isEdit ? undefined : todayStr}
              className="input input-bordered w-full"
              {...register("needed_date")}
            />
            {errors.needed_date && (
              <span className="text-error text-xs mt-1">
                {errors.needed_date.message}
              </span>
            )}
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Contact Person *</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("contact_person")}
            />
            {errors.contact_person && (
              <span className="text-error text-xs mt-1">
                {errors.contact_person.message}
              </span>
            )}
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Contact Phone *</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              placeholder="01XXXXXXXXX"
              {...register("contact_phone")}
            />
            {errors.contact_phone && (
              <span className="text-error text-xs mt-1">
                {errors.contact_phone.message}
              </span>
            )}
          </div>

          {isEdit && (
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Request Status</span>
              </label>
              <select
                className="select select-bordered w-full"
                {...register("status")}
              >
                <option value="open">Open</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
            </div>
          )}

          <div className="form-control md:col-span-2">
            <label className="label">
              <span className="label-text font-medium">Additional Notes</span>
            </label>
            <textarea
              className="textarea textarea-bordered w-full"
              rows={2}
              placeholder="Any specific instructions for donors..."
              {...register("notes")}
            />
          </div>

          <div className="md:col-span-2 flex justify-end gap-2 pt-2 border-t border-base-200">
            <button type="button" onClick={onClose} className="btn btn-ghost">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-error text-white"
            >
              {isSubmitting && (
                <span className="loading loading-spinner loading-xs"></span>
              )}
              {isEdit ? "Save Changes" : "Submit Request"}
            </button>
          </div>
        </form>
      </div>
      <div
        className="modal-backdrop bg-black/40 animate-backdrop-enter"
        onClick={onClose}
      ></div>
    </div>
  );
};
