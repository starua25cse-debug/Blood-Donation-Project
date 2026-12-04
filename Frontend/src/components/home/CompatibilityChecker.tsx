import React, { useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import {
  BLOOD_GROUPS,
  COMPATIBLE_DONORS_FOR_RECEIVER,
  type BloodGroup,
} from "../../types/api";

type CheckerMode = "patient" | "donor";

const SPECIAL_ROLES: Partial<Record<BloodGroup, string>> = {
  "O-": "Universal red cell donor",
  "AB+": "Universal red cell recipient",
};

export const CompatibilityChecker: React.FC = () => {
  const [mode, setMode] = useState<CheckerMode>("patient");
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup>("O+");

  const compatibleGroups = useMemo(() => {
    if (mode === "patient") {
      return COMPATIBLE_DONORS_FOR_RECEIVER[selectedGroup];
    }
    return BLOOD_GROUPS.filter((receiver) =>
      COMPATIBLE_DONORS_FOR_RECEIVER[receiver].includes(selectedGroup),
    );
  }, [mode, selectedGroup]);

  const roleNote = SPECIAL_ROLES[selectedGroup];

  return (
    <div className="surface-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">
            Blood Compatibility Checker
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Verify safe red-cell matching before contacting donors
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Compatibility check mode"
          className="inline-flex p-1 rounded-lg bg-zinc-100 border border-zinc-200 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "patient"}
            onClick={() => setMode("patient")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "patient"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Patient needs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "donor"}
            onClick={() => setMode("donor")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "donor"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Donor is
          </button>
        </div>
      </div>

      {/* Blood Group Selector */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-zinc-600">
            {mode === "patient"
              ? "Select patient blood group"
              : "Select donor blood group"}
          </span>
          {roleNote && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
              <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
              {roleNote}
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2">
          {BLOOD_GROUPS.map((bg) => {
            const isSelected = bg === selectedGroup;
            return (
              <button
                key={bg}
                type="button"
                onClick={() => setSelectedGroup(bg)}
                className={`h-10 rounded-lg font-mono-num text-sm font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-red-600 text-white border-red-600"
                    : "bg-white text-zinc-800 border-zinc-200 hover:border-red-300 hover:bg-red-50/40"
                }`}
              >
                {bg}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compatible Output Matrix */}
      <div className="rounded-xl bg-stone-50 border border-zinc-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              strokeWidth={1.75}
            />
            {mode === "patient" ? (
              <>
                Compatible donors for{" "}
                <strong className="font-mono-num text-zinc-900">
                  {selectedGroup}
                </strong>{" "}
                patient
              </>
            ) : (
              <>
                Patients who can receive{" "}
                <strong className="font-mono-num text-zinc-900">
                  {selectedGroup}
                </strong>
              </>
            )}
          </span>
          <span className="font-mono-num text-xs text-zinc-500">
            {compatibleGroups.length}/8 groups
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
          {BLOOD_GROUPS.map((bg) => {
            const isMatch = compatibleGroups.includes(bg);
            return (
              <div
                key={bg}
                className={`h-9 rounded-md font-mono-num text-xs font-semibold flex items-center justify-center border transition-colors ${
                  isMatch
                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                    : "bg-white text-zinc-300 border-zinc-200/70"
                }`}
                aria-label={`${bg} ${isMatch ? "compatible" : "not compatible"}`}
              >
                {bg}
              </div>
            );
          })}
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70">
          <Link
            to={
              mode === "patient"
                ? `/donors?compatible_with=${encodeURIComponent(selectedGroup)}`
                : `/requests?blood_group=${encodeURIComponent(selectedGroup)}`
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 transition-colors"
          >
            <span>
              {mode === "patient"
                ? `Find compatible donors for ${selectedGroup}`
                : `Browse ${selectedGroup} blood requests`}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <span className="text-[11px] text-zinc-500">
            Cross-match required at hospital
          </span>
        </div>
      </div>
    </div>
  );
};
