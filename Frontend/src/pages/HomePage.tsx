import React from "react";
import { Link } from "react-router";
import {
  FaHandHoldingHeart,
  FaSearch,
  FaUserPlus,
  FaTint,
  FaHospital,
  FaShieldAlt,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";

export const HomePage: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-linear-to-br from-red-50 via-base-100 to-rose-50 border-b border-base-200">
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-error/10 text-error text-sm font-semibold">
              <FaTint /> Emergency Blood Donor Network
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold leading-tight text-base-content">
              Every Drop of Blood Can{" "}
              <span className="text-error">Save a Life</span> Today
            </h1>
            <p className="text-base md:text-lg text-base-content/75 max-w-xl">
              Find verified emergency blood donors near your hospital, post
              urgent blood requests, and track your 90-day donation eligibility
              in one secure platform.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/requests" className="btn btn-error text-white gap-2">
                <FaSearch /> Find Blood Requests
              </Link>
              <Link to="/donors" className="btn btn-outline btn-error gap-2">
                <FaHandHoldingHeart /> Emergency Donors
              </Link>
              {!isAuthenticated && (
                <Link to="/signup" className="btn btn-ghost gap-2">
                  <FaUserPlus /> Register as Donor
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="card bg-base-100 shadow-sm border border-base-200 card-smooth animate-card-item stagger-1">
              <div className="card-body">
                <FaHospital className="text-3xl text-error mb-2" />
                <h3 className="card-title text-lg">Hospital-First Matching</h3>
                <p className="text-sm text-base-content/70">
                  Filter urgent requests by blood group, medical condition, and
                  hospital location.
                </p>
              </div>
            </div>
            <div className="card bg-base-100 shadow-sm border border-base-200 card-smooth animate-card-item stagger-2">
              <div className="card-body">
                <FaShieldAlt className="text-3xl text-error mb-2" />
                <h3 className="card-title text-lg">Admin-Verified Donors</h3>
                <p className="text-sm text-base-content/70">
                  Every emergency donor is verified with NID and medical
                  eligibility checks.
                </p>
              </div>
            </div>
            <div className="card bg-base-100 shadow-sm border border-base-200 sm:col-span-2 card-smooth animate-card-item stagger-3">
              <div className="card-body flex-row items-center justify-between">
                <div>
                  <h3 className="font-bold text-lg">Need Blood Urgently?</h3>
                  <p className="text-sm text-base-content/70">
                    Post a request in under a minute and alert compatible
                    donors.
                  </p>
                </div>
                <Link
                  to={isAuthenticated ? "/dashboard" : "/login"}
                  className="btn btn-error btn-sm text-white shrink-0"
                >
                  Post Request
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Blood Compatibility Quick Guide */}
      <section className="max-w-7xl mx-auto px-4 py-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl md:text-3xl font-bold mb-2">
            How LifeDrop Works
          </h2>
          <p className="text-sm text-base-content/70">
            Simple, transparent, and built for rapid response during medical
            emergencies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="card bg-base-200/50 border border-base-200 card-smooth animate-card-item stagger-1">
            <div className="card-body">
              <span className="badge badge-error text-white font-bold">
                Step 1
              </span>
              <h3 className="card-title text-lg mt-1">
                Create Account & Apply
              </h3>
              <p className="text-sm text-base-content/75">
                Sign up with your blood group and apply for donor verification
                to appear in the emergency directory.
              </p>
            </div>
          </div>
          <div className="card bg-base-200/50 border border-base-200 card-smooth animate-card-item stagger-2">
            <div className="card-body">
              <span className="badge badge-error text-white font-bold">
                Step 2
              </span>
              <h3 className="card-title text-lg mt-1">
                Search or Post Requests
              </h3>
              <p className="text-sm text-base-content/75">
                Browse active blood requests with smart filters or post a new
                patient request with urgency level.
              </p>
            </div>
          </div>
          <div className="card bg-base-200/50 border border-base-200 card-smooth animate-card-item stagger-3">
            <div className="card-body">
              <span className="badge badge-error text-white font-bold">
                Step 3
              </span>
              <h3 className="card-title text-lg mt-1">
                Donate & Track Cooldown
              </h3>
              <p className="text-sm text-base-content/75">
                Pledge to donate, log verified donations, and automatically
                track your 90-day recovery window.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
