"use client";

import React, { useId } from "react";

interface CliniOwlProps {
  size?: number;
  className?: string;
}

/**
 * Clini — exact minimal geometric owl from docs/design/clinioo-prototype.html.
 * Strictly rendered ONLY in empty states and the Overview Act 4 brand story.
 */
export function CliniOwl({ size = 44, className = "" }: CliniOwlProps) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      aria-label="Clini the minimal geometric owl"
      className={className}
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="12"
          y1="10"
          x2="84"
          y2="88"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#007A3D" />
          <stop offset="60%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#84CC16" />
        </linearGradient>
      </defs>
      <path d="M22 24L32 14L38 24H22Z" fill="#007A3D" />
      <path d="M74 24L64 14L58 24H74Z" fill="#16A34A" />
      <rect x="16" y="20" width="64" height="66" rx="32" fill={`url(#${gradId})`} />
      <path
        d="M32 62C32 54.268 38.268 48 46 48H50C57.732 48 64 54.268 64 62V72C64 79.732 57.732 86 50 86H46C38.268 86 32 79.732 32 72V62Z"
        fill="#FFFFFF"
      />
      <rect x="46" y="61" width="4" height="12" rx="2" fill="#007A3D" />
      <rect x="42" y="65" width="12" height="4" rx="2" fill="#007A3D" />
      <circle cx="35" cy="41" r="11" fill="#FFFFFF" stroke="#052E16" strokeWidth="2.5" />
      <circle cx="61" cy="41" r="11" fill="#FFFFFF" stroke="#052E16" strokeWidth="2.5" />
      <line x1="46" y1="41" x2="50" y2="41" stroke="#052E16" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="36" cy="41" r="4.2" fill="#000000" />
      <circle cx="60" cy="41" r="4.2" fill="#000000" />
      <circle cx="37.5" cy="39.5" r="1.4" fill="#FFFFFF" />
      <circle cx="61.5" cy="39.5" r="1.4" fill="#FFFFFF" />
      <path
        d="M44 48H52L48 55L44 48Z"
        fill="#BEF264"
        stroke="#052E16"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
