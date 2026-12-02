import React from "react";
import { FaExclamationTriangle } from "react-icons/fa";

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
  if (!isOpen) return null;

  const btnClass =
    variant === "success"
      ? "btn-success text-white"
      : variant === "primary"
        ? "btn-primary"
        : "btn-error text-white";

  return (
    <div className="modal modal-open z-50">
      <div className="modal-box max-w-md animate-modal-enter">
        <div className="flex items-center gap-3 text-error mb-3">
          <FaExclamationTriangle className="text-2xl shrink-0" />
          <h3 className="font-bold text-lg text-base-content">{title}</h3>
        </div>
        <p className="py-2 text-sm text-base-content/80">{message}</p>
        <div className="modal-action">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onCancel}
            disabled={isLoading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${btnClass}`}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading && (
              <span className="loading loading-spinner loading-xs"></span>
            )}
            {confirmLabel}
          </button>
        </div>
      </div>
      <div
        className="modal-backdrop bg-black/40 animate-backdrop-enter"
        onClick={onCancel}
      ></div>
    </div>
  );
};
