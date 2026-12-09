import React from 'react';

/**
 * Custom Lucide-style stroke SVG icon depicting a HelpDesk support specialist
 * wearing over-ear headphones and a boom microphone.
 */
export const HelpDeskAgentIcon: React.FC<React.SVGProps<SVGSVGElement>> = ({
  className = 'w-4 h-4',
  ...props
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    {/* Over-ear headset band */}
    <path d="M6.5 10V9a5.5 5.5 0 0 1 11 0v1" />
    {/* Left and right earcups */}
    <path d="M6.5 9.5H6a1.5 1.5 0 0 0-1.5 1.5v1a1.5 1.5 0 0 0 1.5 1.5h.5" />
    <path d="M17.5 9.5h.5a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5h-.5" />
    {/* Boom microphone */}
    <path d="M17.5 13v.5a1.8 1.8 0 0 1-1.8 1.8H13.5" />
    {/* Support specialist head */}
    <circle cx="12" cy="9.8" r="3.1" />
    {/* Support specialist shoulders */}
    <path d="M5.5 21v-.5a3.5 3.5 0 0 1 3.5-3.5h6a3.5 3.5 0 0 1 3.5 3.5v.5" />
  </svg>
);

export default HelpDeskAgentIcon;
