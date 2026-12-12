import React, { useMemo } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Clock,
  History,
  PlusCircle,
  ShieldAlert,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";
import type { DonationRecordResponse } from "../../types/api";
import { getLocalTodayISO } from "../../utils/date";
import {
  AnimatedCounter,
  LiquidDropletProgress,
  RecoveryCooldownRing,
} from "../../components/common/BloodAnimations";

const donationSchema = z.object({
  donation_date: z
    .string()
    .trim()
    .min(1, "Donation date is required")
    .refine((val) => val <= getLocalTodayISO(), {
      message: "Donation date cannot be in the future",
    }),
  location: z
    .string()
    .trim()
    .min(2, "Hospital or blood bank location is required")
    .max(180, "Location cannot exceed 180 characters"),
  units_donated: z.number().int().min(1).max(10),
  notes: z.string().trim().optional().or(z.literal("")),
});

type DonationFormValues = z.infer<typeof donationSchema>;

export const DonationHistoryPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const todayStr = getLocalTodayISO();

  const { data: records = [], isLoading } = useQuery<DonationRecordResponse[]>({
    queryKey: ["my-donations"],
    queryFn: async () => {
      const { data } = await apiClient.get<DonationRecordResponse[]>(
        "/donation-records/me",
      );
      return data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DonationFormValues>({
    resolver: zodResolver(donationSchema),
    defaultValues: {
      donation_date: todayStr,
      units_donated: 1,
    },
  });

  const addMutation = useMutation({
    mutationFn: (values: DonationFormValues) =>
      apiClient.post("/donation-records/", {
        ...values,
        notes: values.notes || null,
      }),
    onSuccess: async () => {
      toast.success("Donation record submitted for verification");
      reset({
        donation_date: getLocalTodayISO(),
        location: "",
        units_donated: 1,
        notes: "",
      });
      queryClient.invalidateQueries({ queryKey: ["my-donations"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-donations"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-donors"] });
      queryClient.invalidateQueries({ queryKey: ["admin-donors"] });
      queryClient.invalidateQueries({ queryKey: ["home-donor-count"] });
      await refreshUser();
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Could not log donation"));
    },
  });

  const verifiedStats = useMemo(() => {
    const verified = records.filter((r) => r.verified_by_admin);
    const totalUnits = verified.reduce((sum, r) => sum + r.units_donated, 0);
    return {
      count: verified.length,
      units: totalUnits,
    };
  }, [records]);

  const canLogDonation = Boolean(user?.is_verified && user?.can_donate_now);
  const daysRemaining = user?.can_donate_now ? 0 : (user?.days_remaining ?? 0);
  const readinessPct = Math.max(
    0,
    Math.min(100, Math.round(((90 - daysRemaining) / 90) * 100)),
  );

  const inputClass =
    "w-full h-10 px-3.5 rounded-xl border border-zinc-200/90 bg-white text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition-all duration-200 hover:border-zinc-300 focus:border-red-500 focus:ring-4 focus:ring-red-500/12 focus:shadow-[0_0_20px_-4px_rgba(225,29,72,0.16)] disabled:bg-zinc-100/80 disabled:text-zinc-400 disabled:cursor-not-allowed";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Donation History
        </h1>
        <p className="text-sm text-zinc-600 mt-0.5">
          Log completed donations and review admin verification status
        </p>
      </div>

      {user?.is_verified && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="surface-card rounded-2xl p-5 flex items-center gap-4 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
            <RecoveryCooldownRing daysRemaining={daysRemaining} size={96} />
            <div className="space-y-1">
              <span className="text-xs font-medium text-zinc-500">
                90-Day Medical Recovery
              </span>
              <h2 className="text-base font-semibold text-zinc-900">
                {user.can_donate_now
                  ? "Eligible to donate today"
                  : `${daysRemaining} days left in cooldown`}
              </h2>
              <p className="text-xs text-zinc-600">
                {user.can_donate_now
                  ? "Your recovery window is complete."
                  : `Next eligible date: ${user.next_eligible_date}`}
              </p>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-5 flex items-center justify-between gap-4 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
            <div className="space-y-1">
              <span className="text-xs font-medium text-zinc-500">
                Verified Donation Impact
              </span>
              <p className="text-2xl font-semibold text-zinc-900">
                <AnimatedCounter target={verifiedStats.units} suffix=" bags" />
              </p>
              <p className="text-xs text-zinc-600">
                Across{" "}
                <AnimatedCounter
                  target={verifiedStats.count}
                  className="font-medium text-zinc-800"
                />{" "}
                admin-verified donation(s)
              </p>
            </div>
            <LiquidDropletProgress
              percentage={readinessPct}
              size={58}
              label={`${readinessPct}%`}
            />
          </div>
        </div>
      )}

      {/* Log Donation Card */}
      <div className="surface-card rounded-2xl p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="flex items-center gap-2.5">
          <PlusCircle className="w-4 h-4 text-red-600" strokeWidth={1.75} />
          <h2 className="text-base font-semibold text-zinc-900">
            Log a Blood Donation
          </h2>
        </div>

        {!user?.is_verified ? (
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-zinc-700">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Only verified donors can submit donation records. Complete donor
                verification first.
              </span>
            </div>
            <Link
              to="/dashboard/donor-apply"
              className="btn btn-xs h-8 px-3 rounded-xl bg-white border border-amber-300 text-amber-900"
            >
              Verify profile
            </Link>
          </div>
        ) : !user?.can_donate_now ? (
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 flex items-start gap-2.5 text-xs text-zinc-700">
            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              You are currently in your 90-day recovery cooldown (
              <strong className="font-mono-num">{user.days_remaining}</strong>{" "}
              days remaining). Next eligible date:{" "}
              <strong className="font-mono-num">
                {user.next_eligible_date}
              </strong>
              .
            </span>
          </div>
        ) : null}

        <form
          onSubmit={handleSubmit((vals) => {
            if (!canLogDonation || addMutation.isPending) return;
            addMutation.mutate(vals);
          })}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Donation date <span className="text-red-600">*</span>
            </label>
            <input
              type="date"
              max={todayStr}
              disabled={!canLogDonation}
              className={`${inputClass} font-mono-num`}
              {...register("donation_date")}
            />
            {errors.donation_date && (
              <p className="text-xs text-red-600">
                {errors.donation_date.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Hospital / Blood bank <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              disabled={!canLogDonation}
              placeholder="e.g. Red Crescent Blood Center"
              className={inputClass}
              {...register("location")}
            />
            {errors.location && (
              <p className="text-xs text-red-600">{errors.location.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700">
              Units donated <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              min={1}
              max={10}
              disabled={!canLogDonation}
              className={`${inputClass} font-mono-num`}
              {...register("units_donated", { valueAsNumber: true })}
            />
          </div>

          <div className="space-y-1.5 md:col-span-3">
            <label className="text-xs font-medium text-zinc-700">
              Notes (optional)
            </label>
            <input
              type="text"
              disabled={!canLogDonation}
              placeholder="Recipient or campaign details..."
              className={inputClass}
              {...register("notes")}
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={!canLogDonation || addMutation.isPending}
              className="btn btn-sm h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-zinc-200 disabled:text-zinc-500 text-white border-0 shadow-xs shadow-red-600/20 active:scale-95 transition-all cursor-pointer"
            >
              {addMutation.isPending && (
                <span className="loading loading-spinner loading-xs" />
              )}
              Save donation record
            </button>
          </div>
        </form>
      </div>

      {/* History List */}
      <div className="surface-card rounded-2xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
        <div className="px-5 py-4 border-b border-zinc-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-red-600" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-zinc-900">
              Recorded Donations
            </h2>
          </div>
          <span className="font-mono-num text-xs text-zinc-500">
            {records.length} entries
          </span>
        </div>

        {isLoading ? (
          <div className="p-5 space-y-3 animate-pulse">
            <div className="h-12 rounded-xl bg-zinc-100" />
            <div className="h-12 rounded-xl bg-zinc-100" />
          </div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No donation records found yet.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="table w-full">
                <thead className="bg-stone-50 text-zinc-600 text-xs">
                  <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Location</th>
                    <th>Units</th>
                    <th>Notes</th>
                    <th>Verification</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-zinc-100">
                  {records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-stone-50/70">
                      <td className="font-mono-num text-xs text-zinc-500">
                        #{rec.id}
                      </td>
                      <td className="font-mono-num text-zinc-800">
                        {rec.donation_date}
                      </td>
                      <td className="font-medium text-zinc-900">
                        {rec.location}
                      </td>
                      <td className="font-mono-num text-zinc-700">
                        {rec.units_donated} bag(s)
                      </td>
                      <td className="text-xs text-zinc-500 max-w-52 truncate">
                        {rec.notes || "—"}
                      </td>
                      <td>
                        {rec.verified_by_admin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                            <Clock className="w-3.5 h-3.5" />
                            Pending review
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-zinc-200">
              {records.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs text-zinc-500">
                      #{rec.id} · {rec.donation_date}
                    </span>
                    {rec.verified_by_admin ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200/80">
                        Pending
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-zinc-900">
                    {rec.location}
                  </p>
                  <p className="text-xs text-zinc-600 font-mono-num">
                    {rec.units_donated} bag(s)
                    {rec.notes ? ` · ${rec.notes}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
