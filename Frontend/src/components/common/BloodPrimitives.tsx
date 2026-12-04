import React, { useState } from "react";
import { Check, Copy, Phone } from "lucide-react";
import toast from "react-hot-toast";
import type { RequestStatus, UrgencyLevel } from "../../types/api";

export const BloodGroupBadge: React.FC<{
  group: string;
  size?: "sm" | "md" | "lg";
}> = ({ group, size = "md" }) => {
  const sizeClasses =
    size === "sm"
      ? "px-2 py-0.5 text-xs rounded-md"
      : size === "lg"
        ? "px-3 py-1.5 text-base rounded-xl"
        : "px-2.5 py-1 text-sm rounded-lg";

  return (
    <span
      className={`inline-flex items-center justify-center font-mono-num font-semibold bg-red-600 text-white tracking-tight shrink-0 shadow-2xs shadow-red-600/20 ${sizeClasses}`}
    >
      {group}
    </span>
  );
};

export const UrgencyBadge: React.FC<{ urgency: UrgencyLevel | string }> = ({
  urgency,
}) => {
  if (urgency === "critical") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200/90 shadow-2xs shadow-red-500/10">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
        </span>
        Critical
      </span>
    );
  }
  if (urgency === "urgent") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200/90">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Urgent
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/90">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
      Scheduled
    </span>
  );
};

export const RequestStatusBadge: React.FC<{
  status: RequestStatus | string;
}> = ({ status }) => {
  const styles: Record<string, string> = {
    open: "bg-emerald-50 text-emerald-700 border-emerald-200/90",
    fulfilled: "bg-sky-50 text-sky-700 border-sky-200/90",
    cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200/90",
    expired: "bg-stone-100 text-stone-600 border-stone-200/90",
  };
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || "bg-zinc-100 text-zinc-700 border-zinc-200"}`}
    >
      {label}
    </span>
  );
};

export const CopyPhoneButton: React.FC<{
  phone?: string | null;
  compact?: boolean;
}> = ({ phone, compact = false }) => {
  const [copied, setCopied] = useState(false);
  const cleanPhone = phone?.trim() || "";

  if (!cleanPhone) {
    return null;
  }

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(cleanPhone);
      setCopied(true);
      toast.success(`Copied ${cleanPhone}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy phone number");
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy phone number ${cleanPhone}`}
      title={`Copy ${cleanPhone}`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 hover:border-zinc-300 active:scale-95 transition-all cursor-pointer ${
        compact ? "h-9 px-2.5 text-xs" : "h-9 px-3 text-xs font-medium"
      }`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} />
          <span className="text-emerald-700">Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
          {!compact && <span>Copy</span>}
        </>
      )}
    </button>
  );
};

export const CallPhoneLink: React.FC<{
  phone?: string | null;
  telHref?: string | null;
  label?: string;
  variant?: "primary" | "outline";
  className?: string;
}> = ({ phone, telHref, label, variant = "outline", className = "" }) => {
  const cleanPhone = phone?.trim() || "";
  const cleanHref = telHref?.trim() || (cleanPhone ? `tel:${cleanPhone}` : "");
  if (!cleanHref) {
    return null;
  }

  const base =
    variant === "primary"
      ? "bg-red-600 hover:bg-red-700 text-white border-red-600 shadow-xs shadow-red-600/20 hover:shadow-sm hover:shadow-red-600/25"
      : "bg-white hover:bg-red-50 text-red-700 border-red-200 hover:border-red-300";

  return (
    <a
      href={cleanHref}
      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border text-sm font-medium active:scale-[0.98] transition-all ${base} ${className}`}
    >
      <Phone className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      <span className="truncate">{label || cleanPhone}</span>
    </a>
  );
};

export const CardSkeletonGrid: React.FC<{ count?: number }> = ({
  count = 6,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 animate-pulse"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-7 w-12 rounded-lg bg-zinc-200" />
                <div className="h-6 w-20 rounded-full bg-zinc-100" />
              </div>
              <div className="h-5 w-14 rounded-full bg-zinc-100" />
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-5 w-3/4 rounded bg-zinc-200" />
              <div className="h-3.5 w-1/3 rounded bg-zinc-100" />
            </div>
            <div className="space-y-2 pt-2">
              <div className="h-4 w-full rounded bg-zinc-100" />
              <div className="h-4 w-2/3 rounded bg-zinc-100" />
              <div className="h-4 w-1/2 rounded bg-zinc-100" />
            </div>
          </div>
          <div className="pt-3 border-t border-zinc-100 flex items-center gap-2">
            <div className="h-9 flex-1 rounded-xl bg-zinc-200" />
            <div className="h-9 w-16 rounded-xl bg-zinc-100" />
          </div>
        </div>
      ))}
    </div>
  );
};
