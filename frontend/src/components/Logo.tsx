import React from 'react';

/** The app icon as a line drawing. */
export const Logo: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="text-accent" aria-hidden="true">
    <circle cx="6.5" cy="5" r="2.6" />
    <circle cx="17.5" cy="5" r="2.6" />
    <circle cx="6.5" cy="19" r="2.6" />
    <path d="M6.5 7.6v8.8M17.5 7.6v2.6c0 1.2-.6 2.2-1.6 2.8l-9.4 4" />
  </svg>
);
