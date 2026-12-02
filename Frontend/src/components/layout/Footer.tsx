import React from "react";
import { Link } from "react-router";
import { FaHandHoldingHeart, FaPhoneAlt } from "react-icons/fa";

export const Footer: React.FC = () => {
  return (
    <footer className="bg-base-200 text-base-content border-t border-base-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <Link
            to="/"
            className="flex items-center gap-2 text-xl font-bold text-error mb-2"
          >
            <FaHandHoldingHeart className="text-2xl" />
            <span>LifeDrop Blood Network</span>
          </Link>
          <p className="text-sm text-base-content/75">
            Connecting verified blood donors with patients in critical need
            across Bangladesh.
          </p>
        </div>

        <div>
          <h4 className="footer-title">Quick Navigation</h4>
          <ul className="space-y-1 text-sm">
            <li>
              <Link to="/requests" className="link link-hover">
                Active Blood Requests
              </Link>
            </li>
            <li>
              <Link to="/donors" className="link link-hover">
                Emergency Donor Directory
              </Link>
            </li>
            <li>
              <Link to="/signup" className="link link-hover">
                Become a Verified Donor
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="footer-title">24/7 Emergency Support</h4>
          <p className="text-sm flex items-center gap-2 text-error font-semibold">
            <FaPhoneAlt /> National Emergency Helpline: 999
          </p>
          <p className="text-xs text-base-content/70 mt-2">
            Safe blood saves lives. Always verify cross-matching at a licensed
            hospital blood bank.
          </p>
        </div>
      </div>
      <div className="border-t border-base-300 py-4 text-center text-xs text-base-content/70">
        © {new Date().getFullYear()} LifeDrop Blood Donation Management System.
        All rights reserved.
      </div>
    </footer>
  );
};
