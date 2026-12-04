import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { AlertCircle, Droplet, Eye, EyeOff } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { BLOOD_GROUPS, type BloodGroup } from "../../types/api";
import {
  SelectDropdown,
  type SelectOption,
} from "../../components/common/SelectDropdown";

const signupSchema = z
  .object({
    first_name: z.string().trim().min(1, "First name is required"),
    last_name: z.string().trim().min(1, "Last name is required"),
    username: z
      .string()
      .trim()
      .min(3, "At least 3 characters")
      .max(50)
      .regex(/^[A-Za-z0-9_.-]+$/, "Letters, numbers, _, ., - only"),
    email: z.string().trim().email("Enter a valid email address"),
    phone: z.string().trim().min(5, "Enter a valid phone number"),
    blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
    present_address: z.string().trim().min(1, "Present address is required"),
    permanent_address: z.string().trim().min(1, "Permanent address is required"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

const BLOOD_GROUP_OPTIONS: SelectOption[] = BLOOD_GROUPS.map((bg) => ({
  value: bg,
  label: bg,
}));

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: "onTouched",
    defaultValues: {
      blood_group: "O+" as BloodGroup,
    },
  });

  const inputClass = (hasError?: boolean) =>
    `w-full h-10 px-3.5 rounded-xl border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 ${
      hasError
        ? "border-red-500 ring-4 ring-red-500/12"
        : "border-zinc-200/90 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
    }`;

  const passwordWrapperClass = (hasError?: boolean) =>
    `w-full h-10 px-3.5 rounded-xl border bg-white flex items-center gap-2 transition-all duration-200 ${
      hasError
        ? "border-red-500 ring-4 ring-red-500/12"
        : "border-zinc-200/90 hover:border-zinc-300 focus-within:border-red-500 focus-within:ring-4 focus-within:ring-red-500/12 focus-within:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)]"
    }`;

  const onSubmit = async (values: SignupFormValues) => {
    setSubmitting(true);
    setFormError(null);
    try {
      const { confirm_password: _unused, ...payload } = values;
      void _unused;
      await apiClient.post("/auth/register", payload);
      toast.success("Account created. Please sign in.");
      navigate("/login");
    } catch (err: unknown) {
      setFormError(
        getApiErrorMessage(
          err,
          "Registration failed. Please check your details.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl surface-card rounded-2xl p-6 sm:p-8 space-y-6 animate-page-enter shadow-[0_8px_30px_-12px_rgba(24,24,27,0.08)]">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center mx-auto shadow-sm shadow-red-600/25">
            <Droplet className="w-5 h-5 fill-current" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Create your LifeDrop account
          </h1>
          <p className="text-sm text-zinc-600">
            Register to post patient blood requests or apply for donor
            verification
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200/80 bg-red-50/70 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{formError}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              First name <span className="text-red-600">*</span>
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
              Last name <span className="text-red-600">*</span>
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
              Username <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. rahim_bd"
              className={inputClass(!!errors.username)}
              {...register("username")}
            />
            {errors.username && (
              <p className="text-xs text-red-600">{errors.username.message}</p>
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
                    field.onChange(val as SignupFormValues["blood_group"])
                  }
                />
              )}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Email <span className="text-red-600">*</span>
            </label>
            <input
              type="email"
              placeholder="you@example.com"
              className={inputClass(!!errors.email)}
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-red-600">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Phone number <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="017XXXXXXXX"
              className={`${inputClass(!!errors.phone)} font-mono-num`}
              {...register("phone")}
            />
            {errors.phone && (
              <p className="text-xs text-red-600">{errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Present address <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="Area / District"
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
              placeholder="Home District"
              className={inputClass(!!errors.permanent_address)}
              {...register("permanent_address")}
            />
            {errors.permanent_address && (
              <p className="text-xs text-red-600">
                {errors.permanent_address.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Password (min 8 chars) <span className="text-red-600">*</span>
            </label>
            <div className={passwordWrapperClass(!!errors.password)}>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-red-600">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Confirm password <span className="text-red-600">*</span>
            </label>
            <div className={passwordWrapperClass(!!errors.confirm_password)}>
              <input
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
                {...register("confirm_password")}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? "Hide password" : "Show password"}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                {showConfirm ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errors.confirm_password && (
              <p className="text-xs text-red-600">
                {errors.confirm_password.message}
              </p>
            )}
          </div>

          <div className="md:col-span-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="btn h-10 w-full rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 text-sm shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
            >
              {submitting && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Create account
            </button>
          </div>
        </form>

        <p className="text-center text-sm text-zinc-600 pt-2 border-t border-zinc-100">
          Already registered?{" "}
          <Link
            to="/login"
            className="font-medium text-red-700 hover:text-red-800 transition-colors"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
