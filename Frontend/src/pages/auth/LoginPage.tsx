import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { FaLock, FaUser, FaHandHoldingHeart } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";

const loginSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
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
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Invalid username or password";
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-base-200/40">
      <div className="card w-full max-w-md bg-base-100 shadow-md border border-base-200">
        <div className="card-body">
          <div className="text-center mb-4">
            <FaHandHoldingHeart className="text-4xl text-error mx-auto mb-2" />
            <h1 className="text-2xl font-bold">Welcome Back</h1>
            <p className="text-sm text-base-content/70">
              Sign in to your LifeDrop account
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="form-control">
              <label className="label">
                <span className="label-text font-medium">Username</span>
              </label>
              <label className="input input-bordered flex items-center gap-2 w-full">
                <FaUser className="text-base-content/50" />
                <input
                  type="text"
                  placeholder="Enter your username"
                  className="grow"
                  {...register("username")}
                />
              </label>
              {errors.username && (
                <span className="text-error text-xs mt-1">
                  {errors.username.message}
                </span>
              )}
            </div>

            <div className="form-control">
              <div className="flex justify-between items-center mb-1">
                <span className="label-text font-medium">Password</span>
                <Link to="/forgot-password" className="text-xs link link-error">
                  Forgot password?
                </Link>
              </div>
              <label className="input input-bordered flex items-center gap-2 w-full">
                <FaLock className="text-base-content/50" />
                <input
                  type="password"
                  placeholder="••••••••"
                  className="grow"
                  {...register("password")}
                />
              </label>
              {errors.password && (
                <span className="text-error text-xs mt-1">
                  {errors.password.message}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-error text-white w-full mt-2"
            >
              {submitting && (
                <span className="loading loading-spinner loading-sm"></span>
              )}
              Login
            </button>
          </form>

          <p className="text-center text-sm mt-4 text-base-content/75">
            Don't have an account?{" "}
            <Link to="/signup" className="link link-error font-semibold">
              Sign up now
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
