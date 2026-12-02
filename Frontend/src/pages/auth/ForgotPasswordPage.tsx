import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import toast from "react-hot-toast";
import { FaKey, FaEnvelope } from "react-icons/fa";
import { apiClient } from "../../api/client";

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your registered email");
      return;
    }
    setLoading(true);
    try {
      const { data } = await apiClient.post("/auth/forgot-password", { email });
      toast.success(data?.message || "Password reset token generated!");
      if (data?.reset_token) {
        setToken(data.reset_token);
      }
      setStep("reset");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Could not process password reset request";
      toast.error(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim() || newPassword.length < 8) {
      toast.error("Enter the reset token and a new password (min 8 chars)");
      return;
    }
    setLoading(true);
    try {
      await apiClient.post("/auth/reset-password", {
        token,
        new_password: newPassword,
      });
      toast.success("Password reset successful! Please login.");
      navigate("/login");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || "Invalid or expired reset token";
      toast.error(detail);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-base-200/40">
      <div className="card w-full max-w-md bg-base-100 shadow-md border border-base-200">
        <div className="card-body">
          <div className="text-center mb-4">
            <FaKey className="text-3xl text-error mx-auto mb-2" />
            <h1 className="text-2xl font-bold">
              {step === "request" ? "Forgot Password" : "Reset Password"}
            </h1>
            <p className="text-sm text-base-content/70">
              {step === "request"
                ? "Enter your email address to receive a password reset token"
                : "Enter your reset token and choose a new password"}
            </p>
          </div>

          {step === "request" ? (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">
                    Registered Email
                  </span>
                </label>
                <label className="input input-bordered flex items-center gap-2 w-full">
                  <FaEnvelope className="text-base-content/50" />
                  <input
                    type="email"
                    placeholder="you@example.com"
                    className="grow"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn btn-error text-white w-full"
              >
                {loading && (
                  <span className="loading loading-spinner loading-sm"></span>
                )}
                Send Reset Token
              </button>
              <button
                type="button"
                onClick={() => setStep("reset")}
                className="btn btn-ghost btn-xs w-full"
              >
                Already have a reset token?
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">Reset Token</span>
                </label>
                <input
                  type="text"
                  placeholder="Paste reset token"
                  className="input input-bordered w-full"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label className="label">
                  <span className="label-text font-medium">New Password</span>
                </label>
                <input
                  type="password"
                  placeholder="Minimum 8 characters"
                  className="input input-bordered w-full"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn btn-error text-white w-full"
              >
                {loading && (
                  <span className="loading loading-spinner loading-sm"></span>
                )}
                Update Password
              </button>
            </form>
          )}

          <p className="text-center text-sm mt-4">
            <Link to="/login" className="link link-error font-medium">
              Back to Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
