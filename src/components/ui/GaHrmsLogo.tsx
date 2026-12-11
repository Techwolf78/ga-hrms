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

    // Auto / Default: Fresh standalone geometric mark (no G monogram)
    const boxSize = {
      xs: "w-4 h-4",
      sm: "w-5 h-5",
      md: "w-6 h-6",
      lg: "w-7 h-7",
      xl: "w-10 h-10",
    }[size];

    const primaryFill = variant === "dark" ? "#FFFFFF" : "#032D42";
    const accentFill = variant === "dark" ? "#A3E635" : "#1F8476";

    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${boxSize} shrink-0`}
        aria-label="FLOU"
      >
        {/* Top flowing ribbon */}
        <path
          d="M5 10.5C5 7.46243 7.46243 5 10.5 5H25.5C26.3284 5 27 5.67157 27 6.5C27 8.98528 24.9853 11 22.5 11H12.5C10.567 11 9 12.567 9 14.5V15.5C6.79086 15.5 5 13.7091 5 11.5V10.5Z"
          fill={primaryFill}
        />
        {/* Middle flowing wave */}
        <path
          d="M5 19.5C5 16.4624 7.46243 14 10.5 14H20.5C21.3284 14 22 14.6716 22 15.5C22 17.9853 19.9853 20 17.5 20H12.5C10.567 20 9 21.567 9 23.5V25.5C9 26.3284 8.32843 27 7.5 27C6.11929 27 5 25.8807 5 24.5V19.5Z"
          fill={accentFill}
        />
        {/* Crisp lime flow accent */}
        <circle cx="24" cy="22" r="3" fill="#A3E635" />
      </svg>
    );
  };

  return (
    <div
      className={`inline-flex items-center select-none group ${sizeMap.gap} ${className}`}
    >
      {/* 🦅 Authentic Geometric G/A Emblem */}
      <div className="shrink-0 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
        {renderEmblem()}
      </div>

      {/* Custom Wordmark: FLO + U/W */}
      {!iconOnly && (
        <span
          className={`font-heading font-extrabold uppercase tracking-[0.04em] leading-none inline-flex items-center ${sizeMap.hrmsText} transition-colors`}
        >
          <span className={gaColor}>FLO</span>
          <svg
            viewBox="0 0 26 20"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[0.82em] w-auto ml-[0.02em] shrink-0"
            aria-label="U"
          >
            <path
              d="M2.5 3.5V12.5C2.5 15.5 4.8 17.2 7.2 17.2C9.6 17.2 11.4 15.2 13 11.5C14.6 15.2 16.4 17.2 18.8 17.2C21.2 17.2 23.5 15.5 23.5 12.5V3.5"
              stroke={variant === "dark" ? "#A3E635" : "#1F8476"}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
    </div>
  );
};

export default GaHrmsLogo;
