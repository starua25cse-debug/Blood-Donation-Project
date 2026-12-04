import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Droplet, Eye, EyeOff, Lock, User } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { getApiErrorMessage } from "../../api/client";

const loginSchema = z.object({
  username: z.string().trim().min(3, "Enter your username or email"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    setFormError(null);
    try {
      const user = await login(values);
      const from = (location.state as { from?: { pathname: string } })?.from
        ?.pathname;
      if (from) {
        navigate(from, { replace: true });
      } else {
        navigate(user.role === "admin" ? "/admin" : "/dashboard", {
          replace: true,
        });
      }
    } catch (err: unknown) {
      setFormError(getApiErrorMessage(err, "Invalid username or password"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md surface-card p-6 sm:p-8 space-y-6 animate-page-enter">
        <div className="space-y-2 text-center">
          <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center mx-auto">
            <Droplet className="w-5 h-5 fill-current" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Sign in to LifeDrop
          </h1>
          <p className="text-sm text-zinc-600">
            Access donor directory, blood requests, and cooldown tracking
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1">
            <label
              htmlFor="login-username"
              className="text-xs font-medium text-zinc-700"
            >
              Username or email
            </label>
            <label
              className={`input input-bordered h-10 flex items-center gap-2 w-full ${errors.username ? "border-red-500" : ""}`}
            >
              <User className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="Enter username or email"
                className="grow text-sm"
                aria-invalid={!!errors.username}
                {...register("username")}
              />
            </label>
            {errors.username && (
              <p className="text-xs text-red-600">{errors.username.message}</p>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-xs font-medium text-zinc-700"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-red-700 hover:text-red-800"
              >
                Forgot password?
              </Link>
            </div>
            <label
              className={`input input-bordered h-10 flex items-center gap-2 w-full ${errors.password ? "border-red-500" : ""}`}
            >
              <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="grow text-sm"
                aria-invalid={!!errors.password}
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-zinc-400 hover:text-zinc-700 p-1 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </label>
            {errors.password && (
              <p className="text-xs text-red-600">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn h-10 w-full bg-red-600 hover:bg-red-700 text-white border-0 text-sm"
          >
            {submitting && (
              <span className="loading loading-spinner loading-xs" />
            )}
            Sign in
          </button>
        </form>

        <p className="text-center text-sm text-zinc-600 pt-2 border-t border-zinc-100">
          New to LifeDrop?{" "}
          <Link
            to="/signup"
            className="font-medium text-red-700 hover:text-red-800"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
