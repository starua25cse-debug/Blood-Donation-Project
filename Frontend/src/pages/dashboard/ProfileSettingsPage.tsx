import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { Info, Save, Settings } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";
import { BLOOD_GROUPS, type UserProfileUpdate } from "../../types/api";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";

const profileSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required"),
  last_name: z.string().trim().min(1, "Last name is required"),
  phone: z.string().trim().min(5, "Phone must be at least 5 characters"),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  present_address: z.string().trim().min(1, "Present address is required"),
  permanent_address: z.string().trim().min(1, "Permanent address is required"),
  is_available: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const BLOOD_GROUP_OPTIONS: SelectOption[] = BLOOD_GROUPS.map((bg) => ({
  value: bg,
  label: bg,
}));

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const inCooldown = Boolean(user && !user.can_donate_now);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: user?.first_name || "",
      last_name: user?.last_name || "",
      phone: user?.phone || "",
      blood_group: user?.blood_group || "O+",
      present_address: user?.present_address || "",
      permanent_address: user?.permanent_address || "",
      is_available: user?.is_available ?? true,
    },
  });

  useEffect(() => {
    if (user) {
      reset({
        first_name: user.first_name,
        last_name: user.last_name,
        phone: user.phone,
        blood_group: user.blood_group,
        present_address: user.present_address,
        permanent_address: user.permanent_address,
        is_available: user.is_available,
      });
    }
  }, [user, reset]);

  const inputClass = (hasError?: boolean) =>
    `w-full h-10 px-3.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
      hasError
        ? "border-red-500 ring-4 ring-red-500/12"
        : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
    }`;

  const onSubmit = async (values: ProfileFormValues) => {
    setSaving(true);
    try {
      const payload: UserProfileUpdate = {
        first_name: values.first_name,
        last_name: values.last_name,
        phone: values.phone,
        present_address: values.present_address,
        permanent_address: values.permanent_address,
        ...(inCooldown ? {} : { is_available: values.is_available }),
        ...(user?.is_verified ? {} : { blood_group: values.blood_group }),
      };
      await apiClient.patch("/users/me", payload);
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      await refreshUser();
      toast.success("Profile settings saved");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Profile Settings
        </h1>
        <p className="text-sm text-zinc-600 mt-0.5">
          Manage your contact information, address, and donor availability
        </p>
      </div>

      <div className="surface-card rounded-2xl p-6 space-y-5 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="flex items-center gap-3 pb-4 border-b border-zinc-100">
          <span className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center shrink-0">
            <Settings className="w-4 h-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Account & Availability
            </h2>
            <p className="text-xs text-zinc-500">
              Keep your phone number and location up to date for urgent donor
              matching
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              First name
            </label>
            <input
              type="text"
              className={inputClass(!!errors.first_name)}
              {...register("first_name")}
            />
            {errors.first_name && (
              <p className="text-xs text-red-600">
                {errors.first_name.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Last name
            </label>
            <input
              type="text"
              className={inputClass(!!errors.last_name)}
              {...register("last_name")}
            />
            {errors.last_name && (
              <p className="text-xs text-red-600">{errors.last_name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Phone number
            </label>
            <input
              type="text"
              className={`${inputClass(!!errors.phone)} font-mono-num`}
              {...register("phone")}
            />
            {errors.phone && (
              <p className="text-xs text-red-600">{errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Blood group
            </label>
            <Controller
              name="blood_group"
              control={control}
              render={({ field }) => (
                <SelectDropdown
                  ariaLabel="Blood group"
                  disabled={Boolean(user?.is_verified)}
                  value={field.value}
                  options={BLOOD_GROUP_OPTIONS}
                  onChange={(val) =>
                    field.onChange(val as ProfileFormValues["blood_group"])
                  }
                />
              )}
            />
            {user?.is_verified && (
              <p className="inline-flex items-center gap-1 text-[11px] text-zinc-500 mt-0.5">
                <Info className="w-3 h-3 shrink-0" />
                Verified donors cannot change blood group directly.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Present address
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
              Permanent address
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

          <div className="md:col-span-2 pt-2">
            <label
              className={`flex items-center justify-between gap-4 p-4 rounded-2xl border border-zinc-200/90 bg-stone-50/70 transition-all duration-200 ${
                inCooldown
                  ? "opacity-75 cursor-not-allowed"
                  : "hover:bg-red-50/30 hover:border-red-200/70 cursor-pointer"
              }`}
            >
              <div>
                <p className="text-sm font-medium text-zinc-900">
                  Available for emergency donation calls
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {inCooldown
                    ? `Unavailable during 90-day cooldown (${user?.days_remaining ?? 0}d left${user?.next_eligible_date ? ` · next eligible ${user.next_eligible_date}` : ""}).`
                    : "Toggle off temporarily if you are traveling or unavailable to answer requests."}
                </p>
              </div>
              <input
                type="checkbox"
                disabled={inCooldown}
                className="toggle toggle-error toggle-sm"
                {...register("is_available")}
              />
            </label>
          </div>

          <div className="md:col-span-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-2 text-sm shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
            >
              {saving ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
