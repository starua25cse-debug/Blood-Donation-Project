import React, { useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { FaSave, FaUserCog } from "react-icons/fa";
import { apiClient } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { BLOOD_GROUPS, type UserProfileUpdate } from "../../types/api";

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit } = useForm<UserProfileUpdate>({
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

  const onSubmit = async (values: UserProfileUpdate) => {
    setSaving(true);
    try {
      await apiClient.patch("/users/me", values);
      await refreshUser();
      toast.success("Profile updated successfully!");
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card bg-base-100 border border-base-200 shadow-xs">
      <div className="card-body">
        <h2 className="card-title text-lg flex items-center gap-2 mb-4">
          <FaUserCog className="text-error" /> Profile & Availability Settings
        </h2>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">First Name</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("first_name")}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Last Name</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("last_name")}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Phone</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("phone")}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Blood Group</span>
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
              <span className="label-text font-medium">Present Address</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("present_address")}
            />
          </div>

          <div className="form-control">
            <label className="label">
              <span className="label-text font-medium">Permanent Address</span>
            </label>
            <input
              type="text"
              className="input input-bordered w-full"
              {...register("permanent_address")}
            />
          </div>

          <div className="form-control md:col-span-2">
            <label className="label cursor-pointer justify-start gap-3">
              <input
                type="checkbox"
                className="toggle toggle-error"
                {...register("is_available")}
              />
              <span className="label-text font-medium">
                Available for emergency blood donation calls
              </span>
            </label>
          </div>

          <div className="md:col-span-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn btn-error text-white gap-2"
            >
              {saving && (
                <span className="loading loading-spinner loading-xs"></span>
              )}
              <FaSave /> Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
