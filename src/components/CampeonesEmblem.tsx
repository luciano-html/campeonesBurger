import React from "react";

interface CampeonesEmblemProps {
  className?: string;
}

export function CampeonesEmblem({ className = "h-10 w-10" }: CampeonesEmblemProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill="#071930" stroke="#F8FAFC" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="25.5" stroke="#6CC4EE" strokeWidth="1" strokeOpacity="0.45" />
      {/* Base del trofeo */}
      <path d="M23 51H41L39 45H25L23 51Z" fill="#F5C518" />
      <path d="M26.5 45L28.5 34H35.5L37.5 45H26.5Z" fill="#EAB308" />
      {/* Bandas celestes en la copa */}
      <path d="M25.2 38H38.8L38 35H26L25.2 38Z" fill="#6CC4EE" />
      {/* Burger coronando la copa */}
      <path
        d="M21 21C21 15.5 25.9 12 32 12C38.1 12 43 15.5 43 21H21Z"
        fill="#F5C518"
      />
      <rect x="20" y="22.5" width="24" height="3.5" rx="1.75" fill="#7C3F1D" />
      <path d="M20.5 26H43.5L40 29L35 26.5L32 29.5L28 26.5L24 29L20.5 26Z" fill="#FDE047" />
      <rect x="20" y="28.5" width="24" height="3.5" rx="1.75" fill="#7C3F1D" />
      <path d="M21.5 33H42.5C42.5 34.9 40.8 36 38.5 36H25.5C23.2 36 21.5 34.9 21.5 33Z" fill="#F5C518" />
    </svg>
  );
}
