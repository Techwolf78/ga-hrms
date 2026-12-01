import React from "react";

export interface GaHrmsLogoProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  variant?: "dark" | "light" | "auto";
  iconOnly?: boolean;
  emblemType?: "silver" | "white" | "gradient" | "square" | "auto";
}

export const GaHrmsLogo: React.FC<GaHrmsLogoProps> = ({
  className = "",
  size = "md",
  variant = "auto",
  iconOnly = false,
  emblemType = "auto",
}) => {
  const sizeMap = {
    xs: {
      icon: "h-4 w-auto",
      squareIcon: "w-4 h-4 rounded",
      gaText: "text-xs",
      hrmsText: "text-xs",
      gap: "gap-1.5",
      subText: "text-[8px]",
    },
    sm: {
      icon: "h-5 w-auto",
      squareIcon: "w-5 h-5 rounded-md",
      gaText: "text-sm",
      hrmsText: "text-sm",
      gap: "gap-2",
      subText: "text-[9px]",
    },
    md: {
      icon: "h-7 w-auto",
      squareIcon: "w-7 h-7 rounded-lg",
      gaText: "text-lg",
      hrmsText: "text-lg",
      gap: "gap-2.5",
      subText: "text-[10px]",
    },
    lg: {
      icon: "h-8 w-auto",
      squareIcon: "w-8 h-8 rounded-xl",
      gaText: "text-xl",
      hrmsText: "text-xl",
      gap: "gap-3",
      subText: "text-[11px]",
    },
    xl: {
      icon: "h-11 w-auto",
      squareIcon: "w-11 h-11 rounded-2xl",
      gaText: "text-3xl",
      hrmsText: "text-3xl",
      gap: "gap-3.5",
      subText: "text-xs",
    },
  }[size];

  // ServiceNow Color Mapping (#032D42 for deep brand, #1F8476 for calm green)
  const gaColor =
    variant === "dark"
      ? "text-white"
      : "text-[#032D42]";

  const hrmsColor =
    variant === "dark"
      ? "text-[#80B6A1]"
      : "text-[#1F8476]";

  // Determine Emblem Asset
  const renderEmblem = () => {
    if (emblemType === "square") {
      return (
        <img
          src="/favicon.png"
          alt="GA"
          className={`${sizeMap.squareIcon} object-cover shadow-sm`}
        />
      );
    }

    if (emblemType === "silver") {
      return (
        <img
          src="/brand/gryphon360-emblem-silver.png"
          alt="GA"
          className={`${sizeMap.icon} object-contain`}
        />
      );
    }

    if (emblemType === "white") {
      return (
        <img
          src="/ga-icon-white.png"
          alt="GA"
          className={`${sizeMap.icon} object-contain brightness-110 drop-shadow-[0_2px_8px_rgba(255,255,255,0.25)]`}
        />
      );
    }

    // Auto / Default: Exact GA Monogram masked in brand color (no border-radius clipping)
    const boxSize = {
      xs: "w-3.5 h-3.5",
      sm: "w-4 h-4",
      md: "w-5 h-5",
      lg: "w-6 h-6",
      xl: "w-8 h-8",
    }[size];

    return (
      <div
        role="img"
        aria-label="GA"
        className={`${boxSize} shrink-0 ${
          variant === "dark" ? "bg-white" : "bg-[#032D42]"
        }`}
        style={{
          maskImage: "url('/brand/gryphon360-emblem-silver.png')",
          WebkitMaskImage: "url('/brand/gryphon360-emblem-silver.png')",
          maskSize: "contain",
          WebkitMaskSize: "contain",
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
          maskPosition: "center",
          WebkitMaskPosition: "center",
        }}
      />
    );
  };

  return (
    <div
      className={`inline-flex items-center select-none group gap-1 ${className}`}
    >
      {/* 🦅 Authentic Geometric G/A Emblem */}
      <div className="shrink-0 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
        {renderEmblem()}
      </div>

      {/* 🏛️ Unified Bold Italic Wordmark: HRMS with People-Hub 'M' */}
      {!iconOnly && (
        <div
          className={`font-heading font-black italic uppercase leading-none inline-flex items-center tracking-[-0.045em] ${sizeMap.hrmsText} ${gaColor} transition-colors`}
        >
          <span>HR</span>
          {/* Custom People-Hub 'M' Lettermark */}
          <svg
            viewBox="0 0 24 20"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[0.92em] w-auto mx-[0.03em] -skew-x-6 shrink-0"
            aria-label="M"
          >
            {/* Left & Right Person Heads */}
            <circle cx="6.5" cy="3.5" r="2.2" fill="#A3E635" />
            <circle cx="17.5" cy="3.5" r="2.2" fill="#1F8476" />
            {/* Unified 'M' Shoulders / Bridge */}
            <path
              d="M2.5 18V10.5C2.5 8.5 4.2 7.2 6.5 7.2C8.8 7.2 10.5 8.8 12 11.2C13.5 8.8 15.2 7.2 17.5 7.2C19.8 7.2 21.5 8.5 21.5 10.5V18"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>S</span>
        </div>
      )}
    </div>
  );
};

export default GaHrmsLogo;
