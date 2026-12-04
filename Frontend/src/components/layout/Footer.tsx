import React from "react";
import { Link } from "react-router";
import { Droplet, Phone } from "lucide-react";

const CURRENT_YEAR = new Date().getFullYear();

export const Footer: React.FC = () => {
  return (
    <footer className="bg-white border-t border-zinc-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-2.5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-zinc-900 font-semibold text-base"
          >
            <span className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center">
              <Droplet className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />
            </span>
            <span>LifeDrop Blood Network</span>
          </Link>
          <p className="text-sm text-zinc-600 max-w-sm leading-relaxed">
            Coordinating verified blood donors, hospital requests, and 90-day
            donor recovery schedules across Bangladesh.
          </p>
        </div>

        <div className="md:col-span-3 space-y-2.5">
          <h4 className="text-xs font-semibold text-zinc-900">Directory</h4>
          <ul className="space-y-1.5 text-sm text-zinc-600">
            <li>
              <Link
                to="/requests"
                className="hover:text-red-700 transition-colors"
              >
                Active blood requests
              </Link>
            </li>
            <li>
              <Link
                to="/donors"
                className="hover:text-red-700 transition-colors"
              >
                Emergency donor directory
              </Link>
            </li>
            <li>
              <Link
                to="/signup"
                className="hover:text-red-700 transition-colors"
              >
                Donor registration
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-zinc-900">
            Emergency Clinical Notice
          </h4>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>National Emergency Helpline: 999</span>
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Always verify blood cross-matching and screening at a licensed
            hospital blood bank before transfusion.
          </p>
        </div>
      </div>

      <div className="border-t border-zinc-100 py-4 px-4 sm:px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
        <span>
          © {CURRENT_YEAR} LifeDrop Blood Donation Management System
        </span>
        <span>90-day donor safety cooldown enforced</span>
      </div>
    </footer>
  );
};
