import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "error" | "success" | "primary";
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "error",
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) {
        onCancel();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen || typeof document === "undefined") return null;

  const iconWrap =
    variant === "success"
      ? "bg-emerald-50 text-emerald-600 border-emerald-200"
      : variant === "primary"
        ? "bg-zinc-100 text-zinc-700 border-zinc-200"
        : "bg-red-50 text-red-600 border-red-200";

  const confirmBtn =
    variant === "success"
      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
      : variant === "primary"
        ? "bg-zinc-900 hover:bg-zinc-800 text-white"
        : "bg-red-600 hover:bg-red-700 text-white";

  const Icon =
    variant === "success"
      ? CheckCircle2
      : variant === "primary"
        ? Info
        : AlertTriangle;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] animate-backdrop-enter"
        onClick={isLoading ? undefined : onCancel}
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-xl p-6 animate-modal-enter">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconWrap}`}
            >
              <Icon className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h3
                id="confirm-modal-title"
                className="font-semibold text-base text-zinc-900"
              >
                {title}
              </h3>
              <p className="mt-1.5 text-sm text-zinc-600 leading-relaxed">
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            className="btn btn-sm h-9 px-4 bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            onClick={onCancel}
            disabled={isLoading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-sm h-9 px-4 border-0 ${confirmBtn}`}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading && (
              <span className="loading loading-spinner loading-xs" />
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
