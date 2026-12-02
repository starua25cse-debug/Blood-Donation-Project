import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { FaUserPlus } from "react-icons/fa";
import { apiClient } from "../../api/client";
import { BLOOD_GROUPS, type BloodGroup } from "../../types/api";

const signupSchema = z
  .object({
    first_name: z.string().min(1, "First name is required"),
    last_name: z.string().min(1, "Last name is required"),
    username: z
      .string()
      .min(3, "At least 3 characters")
      .max(50)
      .regex(/^[A-Za-z0-9_.-]+$/, "Only letters, numbers, _, ., - allowed"),
    email: z.string().email("Enter a valid email address"),
    phone: z.string().min(6, "Enter a valid phone number"),
    blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
    present_address: z.string().min(2, "Present address is required"),
    permanent_address: z.string().min(2, "Permanent address is required"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      blood_group: "O+" as BloodGroup,
    },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setSubmitting(true);
    try {
      const { confirm_password: _unused, ...payload } = values;
      await apiClient.post("/auth/register", payload);
      toast.success("Account created successfully! Please login.");
      navigate("/login");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Registration failed. Please check your details.";
      toast.error(
        typeof detail === "string" ? detail : "Validation error occurred",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10 bg-base-200/40">
      <div className="card w-full max-w-2xl bg-base-100 shadow-md border border-base-200">
        <div className="card-body">
          <div className="text-center mb-4">
            <FaUserPlus className="text-3xl text-error mx-auto mb-2" />
            <h1 className="text-2xl font-bold">Create a LifeDrop Account</h1>
            <p className="text-sm text-base-content/70">
              Join our community to request blood or register as a donor
            </p>
          </div>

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
              {errors.first_name && (
                <span className="text-error text-xs mt-1">
                  {errors.first_name.message}
                </span>
              )}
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
              {errors.last_name && (
                <span className="text-error text-xs mt-1">
                  {errors.last_name.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Username</span>
              </label>
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder="e.g. rahim_bd"
                {...register("username")}
              />
              {errors.username && (
                <span className="text-error text-xs mt-1">
                  {errors.username.message}
                </span>
              )}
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
              {errors.blood_group && (
                <span className="text-error text-xs mt-1">
                  {errors.blood_group.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Email</span>
              </label>
              <input
                type="email"
                className="input input-bordered w-full"
                placeholder="you@example.com"
                {...register("email")}
              />
              {errors.email && (
                <span className="text-error text-xs mt-1">
                  {errors.email.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Phone Number</span>
              </label>
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder="017XXXXXXXX"
                {...register("phone")}
              />
              {errors.phone && (
                <span className="text-error text-xs mt-1">
                  {errors.phone.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Present Address</span>
              </label>
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder="District / Area"
                {...register("present_address")}
              />
              {errors.present_address && (
                <span className="text-error text-xs mt-1">
                  {errors.present_address.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">
                  Permanent Address
                </span>
              </label>
              <input
                type="text"
                className="input input-bordered w-full"
                placeholder="Home District"
                {...register("permanent_address")}
              />
              {errors.permanent_address && (
                <span className="text-error text-xs mt-1">
                  {errors.permanent_address.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">
                  Password (min 8 chars)
                </span>
              </label>
              <input
                type="password"
                className="input input-bordered w-full"
                {...register("password")}
              />
              {errors.password && (
                <span className="text-error text-xs mt-1">
                  {errors.password.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Confirm Password</span>
              </label>
              <input
                type="password"
                className="input input-bordered w-full"
                {...register("confirm_password")}
              />
              {errors.confirm_password && (
                <span className="text-error text-xs mt-1">
                  {errors.confirm_password.message}
                </span>
              )}
            </div>

            <div className="md:col-span-2 mt-2">
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-error text-white w-full"
              >
                {submitting && (
                  <span className="loading loading-spinner loading-sm"></span>
                )}
                Create Account
              </button>
            </div>
          </form>

          <p className="text-center text-sm mt-4 text-base-content/75">
            Already have an account?{" "}
            <Link to="/login" className="link link-error font-semibold">
              Login here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
