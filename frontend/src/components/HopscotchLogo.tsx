import React from 'react';

export default function HopscotchLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#2E3A60" />
      <path
        d="M16.5 8.5H23.5V16.5H31.5V23.5H23.5V31.5H16.5V23.5H8.5V16.5H16.5V8.5Z"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M11 29C15.5 28 17.5 22 20.5 19.5C23.5 17 26.5 16 30 12"
        stroke="#FF6B54"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="M31.5 9L32.4 11.1L34.5 12L32.4 12.9L31.5 15L30.6 12.9L28.5 12L30.6 11.1L31.5 9Z" fill="#FF6B54" />
    </svg>
  );
}
