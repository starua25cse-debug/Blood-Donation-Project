import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Droplet,
  HeartPulse,
  Lock,
  MapPin,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { apiClient } from "../api/client";
import { useAuth } from "../context/useAuth";
import {
  BLOOD_GROUPS,
  type AdminDashboardStats,
  type BloodRequestResponse,
  type EmergencyDonorListResponse,
} from "../types/api";
import { getLocalTodayISO } from "../utils/date";
import { CompatibilityChecker } from "../components/home/CompatibilityChecker";
import {
  BloodGroupBadge,
  UrgencyBadge,
} from "../components/common/BloodPrimitives";
import {
  AnimatedCounter,
  HeartbeatEcgLine,
  LiquidDropletProgress,
} from "../components/common/BloodAnimations";
import { CrimsonPulseBackdrop } from "../components/animations/CrimsonPulseBackdrop";

const ELIGIBILITY_ITEMS = [
  {
    icon: HeartPulse,
    title: "Age 18 to 60 Years",
    detail:
      "Healthy adults within the standard clinical age range with normal blood pressure and pulse.",
  },
  {
    icon: Scale,
    title: "Minimum 50 kg Weight",
    detail:
      "Ensures safe whole-blood collection (350–450 ml) without dizziness or post-donation fatigue.",
  },
  {
    icon: Clock,
    title: "90-Day Recovery Gap",
    detail:
      "At least 3 months since your previous whole-blood donation so hemoglobin levels fully replenish.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Verify donor identity",
    description:
      "Members submit NID, institution, weight, and last donation date. Administrators approve eligible profiles before listing.",
  },
  {
    step: "02",
    title: "Match & pledge units",
    description:
      "Patient families publish hospital ward details and urgency. Compatible verified donors receive alerts and pledge bags directly.",
  },
  {
    step: "03",
    title: "Enforce 90-day cooldown",
    description:
      "Completed donations automatically lock donor availability for 90 days and track the exact next eligible date.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Does donating blood make the body weak?",
    answer:
      "No. Your body replaces the donated fluid volume within 24–48 hours and regenerates red blood cells over the following weeks. Drinking water and eating a light meal beforehand keeps you completely comfortable.",
  },
  {
    question: "How long does the actual blood donation take?",
    answer:
      "The blood collection itself usually takes only 8 to 10 minutes. Including basic health screening and 10 minutes of post-donation rest, the entire hospital visit takes around 30–40 minutes.",
  },
  {
    question: "Why does LifeDrop enforce a 90-day cooldown period?",
    answer:
      "Medical guidelines require a minimum 90-day recovery window between whole-blood donations to protect donor iron stores and hemoglobin health. LifeDrop automatically tracks this countdown for every verified donor.",
  },
  {
    question: "How are emergency donors verified on this platform?",
    answer:
      "Applicants submit their NID number, blood group, weight, institution/workplace, and contact number. An administrator reviews and approves the record before the donor appears in the Emergency Directory.",
  },
];

const SafePhoto: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = "" }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-linear-to-br from-red-50 via-rose-50 to-stone-100 text-red-600/80 ${className}`}
      >
        <Droplet className="w-10 h-10 mb-2 fill-red-500/20" strokeWidth={1.6} />
        <span className="text-xs font-medium text-zinc-600 px-4 text-center">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const HomePage: React.FC = () => {
  const { user, isAuthenticated, isAdmin } = useAuth();
  const todayStr = getLocalTodayISO();

  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [demandVisible, setDemandVisible] = useState(false);
  const [eligibilityVisible, setEligibilityVisible] = useState(false);
  const [workflowVisible, setWorkflowVisible] = useState(false);

  const heroRef = useRef<HTMLElement | null>(null);
  const demandRef = useRef<HTMLDivElement | null>(null);
  const eligibilityRef = useRef<HTMLDivElement | null>(null);
  const workflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (entry.target === demandRef.current) setDemandVisible(true);
          if (entry.target === eligibilityRef.current)
            setEligibilityVisible(true);
          if (entry.target === workflowRef.current) setWorkflowVisible(true);
        });
      },
      { threshold: 0.14 },
    );

    if (demandRef.current) observer.observe(demandRef.current);
    if (eligibilityRef.current) observer.observe(eligibilityRef.current);
    if (workflowRef.current) observer.observe(workflowRef.current);

    return () => observer.disconnect();
  }, []);

  const { data: requests = [], isLoading: loadingRequests } = useQuery<
    BloodRequestResponse[]
  >({
    queryKey: ["home-blood-requests", isAuthenticated, user?.id ?? null],
    queryFn: async () => {
      const { data } = await apiClient.get<BloodRequestResponse[]>(
        "/blood-requests/",
        {
          params: { status_filter: "all", limit: 100 },
        },
      );
      return data;
    },
  });

  const { data: donorStats, isLoading: loadingDonors } = useQuery<{
    verifiedCount: number | null;
  }>({
    queryKey: ["home-donor-count", isAuthenticated, isAdmin],
    queryFn: async () => {
      if (!isAuthenticated) {
        return { verifiedCount: null };
      }
      if (isAdmin) {
        try {
          const { data } = await apiClient.get<AdminDashboardStats>(
            "/admin/dashboard/stats",
          );
          return { verifiedCount: data.donors.total_verified };
        } catch {
          // Fallback to emergency donor total_count
        }
      }
      try {
        const { data } = await apiClient.get<EmergencyDonorListResponse>(
          "/donors/emergency",
          { params: { limit: 1 } },
        );
        return { verifiedCount: data.total_count };
      } catch {
        return { verifiedCount: null };
      }
    },
  });

  const metrics = useMemo(() => {
    const activeOpen = requests.filter(
      (r) => r.status === "open" && r.needed_date >= todayStr,
    );
    const criticalCount = activeOpen.filter(
      (r) => r.urgency === "critical",
    ).length;
    const fulfilledUnits = requests
      .filter((r) => r.status === "fulfilled")
      .reduce((sum, r) => sum + (r.units_needed || 0), 0);

    const prioritySort = [...activeOpen].sort((a, b) => {
      const weight: Record<string, number> = {
        critical: 3,
        urgent: 2,
        normal: 1,
      };
      const diff = (weight[b.urgency] || 0) - (weight[a.urgency] || 0);
      if (diff !== 0) return diff;
      return a.needed_date.localeCompare(b.needed_date);
    });

    // Live per-blood-group demand calculation
    const rawGroupStats = BLOOD_GROUPS.map((group) => {
      const groupReqs = activeOpen.filter((r) => r.blood_group === group);
      const units = groupReqs.reduce(
        (sum, r) => sum + (r.units_needed || 1),
        0,
      );
      const hasCritical = groupReqs.some((r) => r.urgency === "critical");
      return {
        group,
        requestCount: groupReqs.length,
        units,
        hasCritical,
      };
    });

    const maxUnits = Math.max(1, ...rawGroupStats.map((g) => g.units));
    const groupDemand = rawGroupStats.map((g) => ({
      ...g,
      fillPct:
        g.units === 0
          ? 12
          : Math.min(100, Math.max(28, Math.round((g.units / maxUnits) * 100))),
    }));

    return {
      activeCount: activeOpen.length,
      criticalCount,
      fulfilledUnits,
      urgentPreview: prioritySort.slice(0, 3),
      groupDemand,
    };
  }, [requests, todayStr]);

  return (
    <div className="pb-20">
      <style>{`
        @keyframes home-dash-flow {
          to { stroke-dashoffset: -36; }
        }
      `}</style>

      {/* 1. Authoritative Emergency Hero with Interactive Blood-Cell & ECG Canvas */}
      <section
        ref={heroRef}
        className="relative overflow-hidden bg-linear-to-br from-white via-rose-50/35 to-red-50/55 border-b border-zinc-200/80"
      >
        {/* Subtle Clinical Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] bg-size-[24px_24px] opacity-40"
        />
        <CrimsonPulseBackdrop
          containerRef={heroRef}
          criticalCount={metrics.criticalCount}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 md:pt-16 md:pb-20 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Clinical Headline & Actions */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50/90 border border-red-200/70 text-xs font-medium text-red-800 shadow-2xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
                </span>
                <span>Bangladesh Emergency Blood Coordination</span>
              </div>
              <HeartbeatEcgLine className="w-36 sm:w-44" />
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-semibold tracking-tight text-zinc-900 leading-[1.12]">
              Verified blood donors, ready when minutes matter
            </h1>

            <p className="text-base sm:text-lg text-zinc-600 max-w-xl leading-relaxed">
              Locate NID-verified emergency donors near your hospital, publish
              urgent patient blood requests, and coordinate safe donations with
              built-in 90-day eligibility tracking.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/requests"
                className="btn h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-2 text-sm font-medium shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all"
              >
                <Search className="w-4 h-4" strokeWidth={1.75} />
                Browse blood requests
              </Link>

              <Link
                to="/donors"
                className="btn h-11 px-5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 gap-2 text-sm font-medium hover:-translate-y-0.5 active:scale-[0.98] transition-all"
              >
                <Users className="w-4 h-4 text-red-600" strokeWidth={1.75} />
                Emergency donor directory
              </Link>
            </div>

            {/* Live Platform Metrics Strip */}
            <div className="pt-5 border-t border-zinc-200/80 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-zinc-500">Active requests</p>
                {loadingRequests ? (
                  <div className="h-8 w-14 mt-1 rounded-lg bg-zinc-200 animate-pulse" />
                ) : (
                  <p className="text-2xl sm:text-3xl font-semibold text-zinc-900 mt-1">
                    <AnimatedCounter target={metrics.activeCount} />
                  </p>
                )}
                <p className="text-xs text-red-700 mt-0.5 font-medium">
                  {metrics.criticalCount} critical
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Verified donors</p>
                {loadingDonors ? (
                  <div className="h-8 w-14 mt-1 rounded-lg bg-zinc-200 animate-pulse" />
                ) : donorStats?.verifiedCount !== null &&
                  donorStats?.verifiedCount !== undefined ? (
                  <p className="text-2xl sm:text-3xl font-semibold text-zinc-900 mt-1">
                    <AnimatedCounter target={donorStats.verifiedCount} />
                  </p>
                ) : (
                  <p className="text-sm font-medium text-zinc-800 mt-2">
                    <Link to="/login" className="text-red-700 hover:underline">
                      Sign in to view
                    </Link>
                  </p>
                )}
                <p className="text-xs text-zinc-500 mt-0.5">
                  NID & medically vetted
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Fulfilled units</p>
                {loadingRequests ? (
                  <div className="h-8 w-14 mt-1 rounded-lg bg-zinc-200 animate-pulse" />
                ) : (
                  <p className="text-2xl sm:text-3xl font-semibold text-zinc-900 mt-1">
                    <AnimatedCounter target={metrics.fulfilledUnits} />
                  </p>
                )}
                <p className="text-xs text-zinc-500 mt-0.5">
                  Hospital bags matched
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Compatibility Checker + Floating Glass Pill */}
          <div className="lg:col-span-6 relative">
            <div className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-zinc-200/90 shadow-md text-xs font-medium text-zinc-800 mb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>64 Districts · Instant ABO & Rh Compatibility</span>
            </div>
            <CompatibilityChecker />
          </div>
        </div>
      </section>

      {/* 2. Interactive 8-Blood-Group Live Liquid Demand Matrix */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
              Live Blood Group Demand
            </h2>
            <p className="text-sm text-zinc-600 mt-0.5">
              Select any blood group to view active hospital requests matching
              that type
            </p>
          </div>
          <Link
            to="/about"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Learn how we verify donors
          </Link>
        </div>

        <div
          ref={demandRef}
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5"
        >
          {metrics.groupDemand.map((item, idx) => (
            <Link
              key={item.group}
              to={`/requests?blood_group=${encodeURIComponent(item.group)}`}
              style={{
                transitionDelay: demandVisible ? `${idx * 75}ms` : "0ms",
              }}
              className={`group surface-card rounded-2xl p-3.5 flex flex-col items-center text-center gap-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-red-300 hover:shadow-[0_12px_26px_-10px_rgba(225,29,72,0.18)] ${
                demandVisible
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-5"
              }`}
            >
              <div className="w-full flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-zinc-900 group-hover:text-red-700 transition-colors">
                  {item.group}
                </span>
                {item.hasCritical ? (
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 group-hover:bg-red-400 transition-colors" />
                )}
              </div>

              <LiquidDropletProgress percentage={item.fillPct} size={46} />

              <div className="space-y-0.5">
                <p className="font-mono-num text-xs font-semibold text-zinc-800">
                  {item.units} {item.units === 1 ? "bag" : "bags"}
                </p>
                <p className="text-[11px] text-zinc-500">
                  {item.requestCount}{" "}
                  {item.requestCount === 1 ? "request" : "requests"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Active Urgent Requests Feed */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
              Current urgent patient needs
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Live open blood requests prioritized by clinical urgency and
              needed date
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to={isAuthenticated ? "/requests" : "/login"}
              className="btn btn-sm h-9 px-3.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 hover:bg-red-50/70 hover:text-red-700 hover:border-red-200 gap-1.5 transition-all"
            >
              <Plus className="w-3.5 h-3.5 text-red-600" />
              Post request
            </Link>
            <Link
              to="/requests"
              className="inline-flex items-center gap-1 text-sm font-medium text-red-700 hover:text-red-800"
            >
              View all requests
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {loadingRequests ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="surface-card rounded-2xl p-5 space-y-3 animate-pulse"
              >
                <div className="flex justify-between">
                  <div className="h-7 w-12 bg-zinc-200 rounded-lg" />
                  <div className="h-6 w-20 bg-zinc-100 rounded-full" />
                </div>
                <div className="h-5 w-2/3 bg-zinc-200 rounded" />
                <div className="h-4 w-full bg-zinc-100 rounded" />
                <div className="h-4 w-1/2 bg-zinc-100 rounded" />
              </div>
            ))}
          </div>
        ) : metrics.urgentPreview.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-800">
              No open blood requests right now
            </p>
            <p className="text-xs text-zinc-500">
              All active patient requests have been fulfilled or closed.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {metrics.urgentPreview.map((req, idx) => (
              <article
                key={req.id}
                className={`surface-card card-smooth rounded-2xl p-5 flex flex-col justify-between gap-4 animate-card-item stagger-${idx + 1} hover:border-red-200/80 hover:shadow-[0_14px_30px_-10px_rgba(225,29,72,0.12)] ${
                  req.urgency === "critical"
                    ? "border-l-4 border-l-red-600"
                    : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BloodGroupBadge group={req.blood_group} />
                      <UrgencyBadge urgency={req.urgency} />
                    </div>
                    <span className="font-mono-num text-xs text-zinc-500">
                      {req.units_needed}{" "}
                      {req.units_needed > 1 ? "units" : "unit"}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-semibold text-base text-zinc-900 truncate">
                      {req.patient_name}
                    </h3>
                    <p className="text-xs text-zinc-500 capitalize mt-0.5">
                      {req.medical_condition.replace(/_/g, " ")} · Age{" "}
                      <span className="font-mono-num">{req.patient_age}</span>
                    </p>
                  </div>

                  <div className="space-y-1.5 text-xs text-zinc-600">
                    <p className="flex items-start gap-2">
                      <MapPin
                        className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span className="line-clamp-1">
                        {req.hospital_name}, {req.hospital_address}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Calendar
                        className="w-3.5 h-3.5 text-zinc-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <span>
                        Needed{" "}
                        <span className="font-mono-num text-zinc-800 font-medium">
                          {req.needed_date}
                        </span>
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                  {req.contact_phone?.trim() ? (
                    <a
                      href={`tel:${req.contact_phone.trim()}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
                    >
                      <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span className="font-mono-num">
                        {req.contact_phone.trim()}
                      </span>
                    </a>
                  ) : (
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
                    >
                      <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Login to view contact details</span>
                    </Link>
                  )}
                  <Link
                    to={`/requests?blood_group=${encodeURIComponent(req.blood_group)}`}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center gap-1"
                  >
                    Details <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 4. Photo + Donor Eligibility Split Showcase */}
      <section
        ref={eligibilityRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 pt-16"
      >
        <div className="surface-card rounded-3xl p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center shadow-[0_6px_30px_-12px_rgba(24,24,27,0.06)]">
          {/* Left Photo Card with Smooth Hover Zoom */}
          <div
            className={`lg:col-span-5 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              eligibilityVisible
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-6"
            }`}
          >
            <div className="group relative rounded-2xl overflow-hidden border border-zinc-200/90 aspect-4/3 bg-zinc-100 shadow-md">
              <SafePhoto
                src="https://images.unsplash.com/photo-1615461066841-6116e61058f4?auto=format&fit=crop&w=1000&q=80"
                alt="Voluntary blood donor ready for safe donation"
                className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-linear-to-t from-zinc-950/75 via-zinc-950/15 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 text-white">
                <div>
                  <p className="text-xs font-medium text-red-300">
                    1 Donation = Up to 3 Lives Saved
                  </p>
                  <p className="text-sm font-semibold">
                    Safe, Screened & Voluntary
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Verified
                </span>
              </div>
            </div>
          </div>

          {/* Right Eligibility Checklist */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <ShieldCheck className="w-4 h-4" />
                Donor Eligibility Criteria
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
                Are you eligible to donate blood today?
              </h2>
              <p className="text-sm text-zinc-600">
                Before applying for emergency donor verification, make sure you
                meet these three basic health standards.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {ELIGIBILITY_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    style={{
                      transitionDelay: eligibilityVisible
                        ? `${(idx + 1) * 140}ms`
                        : "0ms",
                    }}
                    className={`rounded-2xl border border-zinc-200/80 bg-stone-50/70 p-4 space-y-2 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-red-200 hover:bg-white ${
                      eligibilityVisible
                        ? "opacity-100 translate-y-0"
                        : "opacity-0 translate-y-5"
                    }`}
                  >
                    <span className="w-9 h-9 rounded-xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center">
                      <Icon className="w-4 h-4" strokeWidth={1.8} />
                    </span>
                    <h3 className="text-sm font-semibold text-zinc-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Link
                to={isAuthenticated ? "/dashboard/donor-apply" : "/signup"}
                className="btn h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 text-sm font-medium shadow-xs shadow-red-600/20 hover:-translate-y-0.5 active:scale-[0.98] transition-all"
              >
                {isAuthenticated
                  ? "Apply for donor verification"
                  : "Register as a donor"}
              </Link>
              <Link
                to="/about"
                className="text-sm font-medium text-zinc-700 hover:text-red-700 inline-flex items-center gap-1 transition-colors"
              >
                See our gallery & mission <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Connected Animated Workflow Strip */}
      <section
        ref={workflowRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 pt-16"
      >
        <div className="surface-card rounded-3xl overflow-hidden">
          <div className="px-6 py-5 border-b border-zinc-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                How coordination works
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Designed for fast hospital verification and donor safety
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
              <ShieldCheck
                className="w-4 h-4 text-emerald-600"
                strokeWidth={1.75}
              />
              90-day medical recovery protection
            </div>
          </div>

          <div className="relative p-6 sm:p-8">
            {/* Animated Dashed SVG Flow Line connecting steps on Desktop */}
            <svg
              aria-hidden="true"
              className="hidden md:block absolute top-14 left-[16%] right-[16%] w-[68%] h-4 pointer-events-none"
              viewBox="0 0 600 16"
              preserveAspectRatio="none"
            >
              <line
                x1="0"
                y1="8"
                x2="600"
                y2="8"
                stroke="#fecaca"
                strokeWidth="2"
              />
              <line
                x1="0"
                y1="8"
                x2="600"
                y2="8"
                stroke="#dc2626"
                strokeWidth="2"
                strokeDasharray="10 8"
                style={{ animation: "home-dash-flow 1.8s linear infinite" }}
              />
            </svg>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {WORKFLOW_STEPS.map((item, idx) => (
                <div
                  key={item.step}
                  style={{
                    transitionDelay: workflowVisible ? `${idx * 160}ms` : "0ms",
                  }}
                  className={`rounded-2xl bg-stone-50/80 border border-zinc-200/80 p-5 space-y-2.5 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white hover:border-red-200/80 ${
                    workflowVisible
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-6"
                  }`}
                >
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-red-600 text-white font-mono-num text-xs font-bold shadow-xs shadow-red-600/25">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-zinc-900">
                    {item.title}
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Smooth Accordion FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-16 space-y-6">
        <div className="text-center space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-zinc-600">
            Quick answers about safe blood donation and donor verification
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={faq.question}
                className={`surface-card rounded-2xl transition-all duration-200 ${
                  isOpen
                    ? "border-red-200/90 shadow-[0_8px_24px_-12px_rgba(225,29,72,0.14)]"
                    : "hover:border-zinc-300"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-medium text-zinc-900">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-300 ${
                      isOpen ? "rotate-180 text-red-600" : ""
                    }`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-4 text-sm text-zinc-600 leading-relaxed border-t border-zinc-100 pt-3">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
