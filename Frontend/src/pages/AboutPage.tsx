import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplet,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  AnimatedCounter,
  HeartbeatEcgLine,
} from "../components/common/BloodAnimations";

interface GalleryPhoto {
  id: number;
  src: string;
  title: string;
  subtitle: string;
  location: string;
  tag: string;
}

// Replace `src` with your own local images (e.g. "/images/photo-1.jpg") anytime
const HERO_SLIDES: GalleryPhoto[] = [
  {
    id: 1,
    src: "https://images.unsplash.com/photo-1615461066841-6116e61058f4?auto=format&fit=crop&w=1200&q=80",
    title: "Rapid Emergency Donor Matching",
    subtitle:
      "Connecting verified blood donors with hospital wards within minutes.",
    location: "Dhaka Medical Zone",
    tag: "Emergency Response",
  },
  {
    id: 2,
    src: "https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=1200&q=80",
    title: "Clinical Screening & Donor Safety",
    subtitle:
      "Every donor goes through NID verification and 90-day recovery tracking.",
    location: "Verified Blood Centers",
    tag: "Medical Safety",
  },
  {
    id: 3,
    src: "https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=1200&q=80",
    title: "Student & Community Blood Drives",
    subtitle:
      "University volunteers and local coordinators working together to save lives.",
    location: "Nationwide Network",
    tag: "Community Drives",
  },
  {
    id: 4,
    src: "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=1200&q=80",
    title: "Compassionate Patient Support",
    subtitle:
      "Transparent unit pledges and direct family coordination without middlemen.",
    location: "64 Districts Coverage",
    tag: "Direct Care",
  },
];

const GALLERY_ITEMS: GalleryPhoto[] = [
  {
    id: 101,
    src: "https://images.unsplash.com/photo-1615461066841-6116e61058f4?auto=format&fit=crop&w=900&q=80",
    title: "Voluntary Blood Donation Camp",
    subtitle: "Campus-wide awareness and voluntary blood grouping campaign.",
    location: "Dhaka",
    tag: "Campaign",
  },
  {
    id: 102,
    src: "https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=900&q=80",
    title: "Safe Collection & Screening",
    subtitle:
      "Ensuring sterile equipment and hemoglobin checks before every donation.",
    location: "Chattogram",
    tag: "Safety First",
  },
  {
    id: 103,
    src: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=80",
    title: "24/7 Hospital Desk Coordination",
    subtitle:
      "Real-time request verification for surgery, dengue, and thalassemia patients.",
    location: "Rajshahi",
    tag: "Coordination",
  },
  {
    id: 104,
    src: "https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=900&q=80",
    title: "Youth Volunteer Network",
    subtitle:
      "Dedicated student coordinators responding to critical midnight alerts.",
    location: "Sylhet",
    tag: "Volunteers",
  },
  {
    id: 105,
    src: "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=900&q=80",
    title: "Thalassemia Regular Support",
    subtitle:
      "Recurring compatible donor matching for children needing regular transfusions.",
    location: "Barishal",
    tag: "Ongoing Care",
  },
  {
    id: 106,
    src: "https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?auto=format&fit=crop&w=900&q=80",
    title: "Post-Donation Recovery Care",
    subtitle:
      "Automated 90-day cooldown protection so donors stay healthy and strong.",
    location: "Khulna",
    tag: "Donor Health",
  },
];

const CORE_VALUES = [
  {
    icon: ShieldCheck,
    title: "NID & Medical Verification",
    description:
      "Every emergency donor profile is reviewed by administrators before listing, preventing fake numbers and ensuring genuine availability.",
  },
  {
    icon: HeartHandshake,
    title: "Zero-Delay Direct Connection",
    description:
      "Patient families connect directly with compatible donors nearby—no hidden fees, no middlemen, and clear hospital ward details.",
  },
  {
    icon: Users,
    title: "90-Day Donor Protection",
    description:
      "Our system automatically tracks each donor's last donation date and enforces a 90-day recovery period to protect donor health.",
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

export const AboutPage: React.FC = () => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [galleryVisible, setGalleryVisible] = useState(false);
  const [valuesVisible, setValuesVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const galleryRef = useRef<HTMLDivElement | null>(null);
  const valuesRef = useRef<HTMLDivElement | null>(null);

  // Smooth sequential auto-transition for Hero Slides
  useEffect(() => {
    if (isPaused || lightboxIndex !== null) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isPaused, lightboxIndex]);

  // Sequential scroll-reveal observer for Photo Gallery & Core Values
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (entry.target === galleryRef.current) {
            setGalleryVisible(true);
          }
          if (entry.target === valuesRef.current) {
            setValuesVisible(true);
          }
        });
      },
      { threshold: 0.14 },
    );

    if (galleryRef.current) observer.observe(galleryRef.current);
    if (valuesRef.current) observer.observe(valuesRef.current);

    return () => observer.disconnect();
  }, []);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % GALLERY_ITEMS.length,
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length,
        );
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex]);

  const currentSlide = HERO_SLIDES[activeSlide];
  const activeLightboxPhoto =
    lightboxIndex !== null ? GALLERY_ITEMS[lightboxIndex] : null;

  return (
    <div className="pb-20">
      {/* Top Hero Section with Sequential Smooth Crossfade Photo Showcase */}
      <section className="bg-white border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Story & Mission */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200/80 text-xs font-medium text-red-700">
                <Sparkles className="w-3.5 h-3.5 text-red-600" />
                About LifeDrop
              </span>
              <HeartbeatEcgLine className="w-36 sm:w-44" />
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-zinc-900 leading-[1.15]">
              Built to turn urgent blood searches into timely, life-saving
              matches
            </h1>

            <p className="text-base text-zinc-600 leading-relaxed">
              Every day across Bangladesh, families struggle to find verified
              blood donors during emergencies. LifeDrop bridges the gap between
              hospital patients and NID-verified voluntary donors with real-time
              compatibility matching and medical cooldown tracking.
            </p>

            <ul className="space-y-2.5 text-sm text-zinc-700">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  100% admin-vetted emergency donor directory for trusted
                  contact
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Instant ABO & Rh compatibility filtering for patients and
                  donors
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Automated 90-day recovery window to safeguard donor wellbeing
                </span>
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/donors"
                className="btn h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 gap-2 text-sm font-medium shadow-sm shadow-red-600/20 hover:shadow-md hover:shadow-red-600/25 hover:-translate-y-0.5 active:scale-[0.98] transition-all"
              >
                <Users className="w-4 h-4" />
                Explore verified donors
              </Link>
              <Link
                to="/requests"
                className="btn h-11 px-5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 gap-2 text-sm font-medium hover:-translate-y-0.5 active:scale-[0.98] transition-all"
              >
                View active requests
                <ArrowRight className="w-4 h-4 text-red-600" />
              </Link>
            </div>
          </div>

          {/* Right: Smooth Auto-Transitioning Photo Frame */}
          <div className="lg:col-span-6">
            <div
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              className="relative rounded-3xl overflow-hidden border border-zinc-200/90 bg-zinc-900 shadow-[0_20px_50px_-15px_rgba(24,24,27,0.2)] aspect-4/3"
            >
              {HERO_SLIDES.map((slide, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive
                        ? "opacity-100 scale-100 z-10"
                        : "opacity-0 scale-105 z-0 pointer-events-none"
                    }`}
                  >
                    <SafePhoto
                      src={slide.src}
                      alt={slide.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-zinc-950/85 via-zinc-950/25 to-transparent" />
                  </div>
                );
              })}

              {/* Top Tag Pill */}
              <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/92 backdrop-blur-md text-xs font-medium text-zinc-900 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-red-600" />
                  {currentSlide.tag}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-950/60 backdrop-blur-md text-[11px] font-medium text-white/90">
                  <MapPin className="w-3 h-3 text-red-400" />
                  {currentSlide.location}
                </span>
              </div>

              {/* Bottom Caption & Controls */}
              <div className="absolute bottom-0 inset-x-0 z-20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div
                  key={currentSlide.id}
                  className="space-y-1 max-w-md animate-page-enter"
                >
                  <h2 className="text-lg sm:text-xl font-semibold text-white">
                    {currentSlide.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {currentSlide.subtitle}
                  </p>
                </div>

                {/* Slide Dots & Prev/Next */}
                <div className="flex items-center gap-2 self-start sm:self-end shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlide(
                        (prev) =>
                          (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
                      )
                    }
                    aria-label="Previous photo"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5 px-1">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveSlide(idx)}
                        aria-label={`Show slide ${idx + 1}`}
                        className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                          idx === activeSlide
                            ? "w-6 bg-red-500"
                            : "w-2 bg-white/45 hover:bg-white/75"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)
                    }
                    aria-label="Next photo"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Impact Metrics Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="surface-card rounded-2xl p-6 sm:p-8 grid grid-cols-2 lg:grid-cols-4 gap-6 shadow-[0_2px_12px_-4px_rgba(24,24,27,0.05)]">
          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              District Coverage
            </p>
            <p className="text-2xl sm:text-3xl font-semibold text-zinc-900">
              <AnimatedCounter target={64} />
            </p>
            <p className="text-xs text-zinc-500">Across Bangladesh</p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Blood Groups Supported
            </p>
            <p className="text-2xl sm:text-3xl font-semibold text-red-600">
              <AnimatedCounter target={8} />
            </p>
            <p className="text-xs text-zinc-500">Full ABO & Rh matrix</p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Donor Recovery Window
            </p>
            <p className="text-2xl sm:text-3xl font-semibold text-zinc-900">
              <AnimatedCounter target={90} suffix=" days" />
            </p>
            <p className="text-xs text-zinc-500">Automated safety lock</p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-zinc-500">
              Platform Coordination
            </p>
            <p className="text-2xl sm:text-3xl font-semibold text-emerald-700">
              24/7
            </p>
            <p className="text-xs text-zinc-500">Direct hospital alerts</p>
          </div>
        </div>
      </section>

      {/* Sequential One-by-One Animated Photo Gallery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
              Our Journey & Field Moments
            </h2>
            <p className="text-sm text-zinc-600 mt-1">
              Snapshots from voluntary blood drives, hospital coordination, and
              community volunteers
            </p>
          </div>
          <span className="text-xs text-zinc-500">
            Click any photo to view full screen
          </span>
        </div>

        <div
          ref={galleryRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {GALLERY_ITEMS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              style={{
                transitionDelay: galleryVisible ? `${idx * 160}ms` : "0ms",
              }}
              className={`group text-left surface-card rounded-2xl overflow-hidden flex flex-col transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-red-200/90 hover:shadow-[0_16px_34px_-12px_rgba(225,29,72,0.16)] hover:-translate-y-1 cursor-pointer ${
                galleryVisible
                  ? "opacity-100 translate-y-0 scale-100"
                  : "opacity-0 translate-y-7 scale-[0.95]"
              }`}
            >
              <div className="relative aspect-16/10 w-full overflow-hidden bg-zinc-100">
                <SafePhoto
                  src={item.src}
                  alt={item.title}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-zinc-950/55 via-transparent to-transparent opacity-75 group-hover:opacity-90 transition-opacity" />
                <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-white/92 backdrop-blur-xs text-[11px] font-medium text-zinc-800 shadow-2xs">
                  {item.tag}
                </span>
                <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 text-[11px] font-medium text-white">
                  <MapPin className="w-3 h-3 text-red-400" />
                  {item.location}
                </span>
              </div>

              <div className="p-4 space-y-1">
                <h3 className="font-semibold text-base text-zinc-900 group-hover:text-red-700 transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed line-clamp-2">
                  {item.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Core Values Section (Sequential Reveal) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 space-y-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
            What Stands Behind LifeDrop
          </h2>
          <p className="text-sm text-zinc-600 mt-1">
            Clinical reliability and human empathy in every step
          </p>
        </div>

        <div ref={valuesRef} className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {CORE_VALUES.map((val, idx) => {
            const Icon = val.icon;
            return (
              <div
                key={val.title}
                style={{
                  transitionDelay: valuesVisible ? `${idx * 150}ms` : "0ms",
                }}
                className={`surface-card rounded-2xl p-6 space-y-3 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-red-200/80 ${
                  valuesVisible
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-6"
                }`}
              >
                <span className="w-10 h-10 rounded-xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </span>
                <h3 className="font-semibold text-base text-zinc-900">
                  {val.title}
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  {val.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Join Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
        <div className="surface-card rounded-3xl p-6 sm:p-10 bg-linear-to-br from-white via-red-50/40 to-rose-50/50 border-red-200/70 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-xl sm:text-2xl font-semibold text-zinc-900">
              Ready to become a verified emergency donor?
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Create your account, submit your donor verification details, and
              help patients in your area when every second counts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/signup"
              className="btn h-11 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white border-0 text-sm font-medium shadow-sm shadow-red-600/20 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all"
            >
              Join as a donor
            </Link>
            <Link
              to="/dashboard/donor-apply"
              className="btn h-11 px-5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 text-sm font-medium transition-all"
            >
              Apply for verification
            </Link>
          </div>
        </div>
      </section>

      {/* Smooth Lightbox Preview Modal */}
      {activeLightboxPhoto &&
        lightboxIndex !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeLightboxPhoto.title}
          >
            <div
              className="fixed inset-0 bg-zinc-950/75 backdrop-blur-xs animate-backdrop-enter"
              onClick={() => setLightboxIndex(null)}
            />
            <div className="relative z-10 w-full max-w-4xl rounded-3xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-2xl animate-modal-enter">
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close preview"
                className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-zinc-950/70 hover:bg-zinc-950 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative aspect-16/10 bg-zinc-950">
                <SafePhoto
                  key={activeLightboxPhoto.id}
                  src={activeLightboxPhoto.src}
                  alt={activeLightboxPhoto.title}
                  className="w-full h-full object-cover animate-page-enter"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + GALLERY_ITEMS.length) %
                        GALLERY_ITEMS.length,
                    )
                  }
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-zinc-950/65 hover:bg-zinc-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex + 1) % GALLERY_ITEMS.length)
                  }
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-zinc-950/65 hover:bg-zinc-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 sm:p-6 bg-zinc-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-red-400 font-medium">
                    <span>{activeLightboxPhoto.tag}</span>
                    <span>·</span>
                    <span>{activeLightboxPhoto.location}</span>
                  </div>
                  <h3 className="text-lg font-semibold mt-0.5">
                    {activeLightboxPhoto.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-300 mt-0.5">
                    {activeLightboxPhoto.subtitle}
                  </p>
                </div>
                <span className="font-mono-num text-xs text-zinc-400 shrink-0">
                  {lightboxIndex + 1} / {GALLERY_ITEMS.length}
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
