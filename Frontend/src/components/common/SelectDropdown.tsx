import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

export const SelectDropdown: React.FC<SelectDropdownProps> = ({
  value,
  onChange,
  options,
  placeholder = "Select option",
  ariaLabel,
  className = "",
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption =
    selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const openMenu = () => {
    if (disabled) return;
    setOpen(true);
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else if (options.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else if (options.length > 0) {
        setHighlightedIndex(
          (prev) => (prev - 1 + options.length) % options.length,
        );
      }
    } else if (e.key === "Enter" && open && highlightedIndex >= 0) {
      e.preventDefault();
      const chosen = options[highlightedIndex];
      if (chosen) {
        onChange(chosen.value);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={handleKeyDown}
        className={`w-full h-10 px-3.5 rounded-xl border text-sm flex items-center justify-between gap-2 transition-all duration-200 outline-none ${
          disabled
            ? "border-zinc-200 bg-zinc-100/85 text-zinc-500 cursor-not-allowed"
            : open
              ? "bg-white border-red-500 ring-4 ring-red-500/12 shadow-[0_0_20px_-4px_rgba(225,29,72,0.2)] text-zinc-900 cursor-pointer"
              : "bg-white border-zinc-200/90 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50/70 hover:shadow-xs cursor-pointer"
        }`}
      >
        <span className="truncate font-medium">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ease-out ${
            open && !disabled ? "rotate-180 text-red-600" : "text-zinc-400"
          }`}
          strokeWidth={1.85}
        />
      </button>

      {/* Smooth Animated Dropdown Menu */}
      {!disabled && (
        <div
          role="listbox"
          aria-hidden={!open}
          className={`absolute left-0 right-0 mt-2 z-40 origin-top rounded-2xl border border-zinc-200/90 bg-white/98 backdrop-blur-md p-1.5 shadow-[0_18px_40px_-12px_rgba(24,24,27,0.16),0_0_0_1px_rgba(225,29,72,0.04)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open
              ? "opacity-100 scale-100 translate-y-0 visible pointer-events-auto"
              : "opacity-0 scale-95 -translate-y-1.5 invisible pointer-events-none"
          }`}
        >
          <div className="max-h-64 overflow-y-auto space-y-0.5">
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-sm flex items-center justify-between gap-2 text-left transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? "bg-red-50 text-red-700 font-semibold"
                      : isHighlighted
                        ? "bg-red-50/75 text-red-700 pl-3.5"
                        : "text-zinc-700 hover:bg-red-50/75 hover:text-red-700 hover:pl-3.5"
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && (
                    <Check
                      className="w-4 h-4 text-red-600 shrink-0"
                      strokeWidth={2.2}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
