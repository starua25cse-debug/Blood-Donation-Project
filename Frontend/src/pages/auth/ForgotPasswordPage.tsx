import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email.trim()) {
      setFormError("Please enter your registered email address");
      return;
    }
    setLoading(true);
    try {
      const { data } = await apiClient.post("/auth/forgot-password", {
        email: email.trim(),
      });
      toast.success(
        data?.message || "If an account exists, a reset token has been sent.",
      );
      const devToken = data?.dev_reset_token ?? data?.reset_token;
      if (devToken) {
        setToken(devToken);
      }
      setStep("reset");
    } catch (err: unknown) {
      setFormError(
        getApiErrorMessage(err, "Could not process password reset request"),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (token.trim().length < 16) {
      setFormError("Please enter a valid reset token");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      setFormError("New password must be between 8 and 128 characters");
      return;
    }
    setLoading(true);
    try {
      await apiClient.post("/auth/reset-password", {
        token: token.trim(),
        new_password: newPassword,
      });
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      queryClient.clear();
      await refreshUser();
      toast.success("Password updated. Please sign in.");
      navigate("/login");
    } catch (err: unknown) {
      setFormError(getApiErrorMessage(err, "Invalid or expired reset token"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md surface-card p-6 sm:p-8 space-y-6 animate-page-enter">
        <div className="space-y-2 text-center">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
            <KeyRound className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {step === "request" ? "Reset password" : "Choose new password"}
          </h1>
          <p className="text-sm text-zinc-600">
            {step === "request"
              ? "Enter your registered email to receive a 30-minute reset token"
              : "Paste your reset token and set a strong password"}
          </p>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setStep("request");
            }}
            className={`py-2 px-3 rounded-lg border text-center font-medium transition-colors cursor-pointer ${
              step === "request"
                ? "bg-red-50 border-red-200 text-red-700"
                : "bg-stone-50 border-zinc-200 text-zinc-500"
            }`}
          >
            1. Request token
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setStep("reset");
            }}
            className={`py-2 px-3 rounded-lg border text-center font-medium transition-colors cursor-pointer ${
              step === "reset"
                ? "bg-red-50 border-red-200 text-red-700"
                : "bg-stone-50 border-zinc-200 text-zinc-500"
            }`}
          >
            2. Reset password
          </button>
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

        {step === "request" ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                Registered email
              </label>
              <label className="input input-bordered h-10 flex items-center gap-2 w-full">
                <Mail className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="email"
                  placeholder="you@example.com"
                  className="grow text-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn h-10 w-full bg-red-600 hover:bg-red-700 text-white border-0 text-sm"
            >
              {loading && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Send reset token
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                Reset token
              </label>
              <input
                type="text"
                placeholder="Paste reset token"
                className="input input-bordered input-sm h-10 w-full font-mono-num text-xs"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                New password (min 8 characters)
              </label>
              <label className="input input-bordered input-sm h-10 flex items-center gap-2 w-full">
                <input
                  type={showPassword ? "text" : "password"}
                  maxLength={128}
                  placeholder="Minimum 8 characters"
                  className="grow text-sm"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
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
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn h-10 w-full bg-red-600 hover:bg-red-700 text-white border-0 text-sm"
            >
              {loading && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Update password
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-zinc-100 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
};
