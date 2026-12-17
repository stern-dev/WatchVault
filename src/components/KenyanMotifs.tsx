import React, { useId } from 'react';

export const KenyanBackdrop: React.FC = () => {
  const patternId = useId();
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#070709] transform-gpu"
      style={{ contain: 'strict' }}
    >
      {/* Savannah Gold atmospheric dusk glow (top-right) */}
      <div
        className="absolute -top-32 -right-24 w-[520px] h-[520px] rounded-full opacity-80"
        style={{
          background:
            'radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, rgba(245, 158, 11, 0.04) 45%, transparent 72%)',
        }}
      />
      {/* Rift Valley Crimson glow (bottom-left) */}
      <div
        className="absolute -bottom-36 -left-24 w-[560px] h-[560px] rounded-full opacity-85"
        style={{
          background:
            'radial-gradient(circle, rgba(225, 29, 72, 0.15) 0%, rgba(185, 28, 28, 0.05) 45%, transparent 72%)',
        }}
      />
      {/* Highland Emerald subtle horizon mist (center) */}
      <div
        className="absolute top-[36%] left-[44%] -translate-x-1/2 -translate-y-1/2 w-[540px] h-[420px] rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.09) 0%, rgba(5, 150, 105, 0.03) 48%, transparent 72%)',
        }}
      />

      {/* Subtle Kenyan Geometric Diamond Lattice for glass refraction */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.04]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M24 2 L46 24 L24 46 L2 24 Z"
              fill="none"
              stroke="rgba(245, 158, 11, 0.9)"
              strokeWidth="0.75"
            />
            <circle cx="24" cy="24" r="2" fill="rgba(225, 29, 72, 0.8)" />
            <circle cx="24" cy="2" r="1.2" fill="rgba(16, 185, 129, 0.8)" />
            <circle cx="46" cy="24" r="1.2" fill="rgba(16, 185, 129, 0.8)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
};

export const KenyanEmblem: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Crossed ceremonial accents behind shield */}
      <path
        d="M8 33 L32 7 M32 33 L8 7"
        stroke="rgba(245, 158, 11, 0.45)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Traditional Kenyan Shield Silhouette */}
      <path
        d="M20 3.5C25.5 7.2 29.5 13 29.5 20C29.5 27 25.5 32.8 20 36.5C14.5 32.8 10.5 27 10.5 20C10.5 13 14.5 7.2 20 3.5Z"
        fill="#0b0b0f"
        stroke="rgba(255, 255, 255, 0.22)"
        strokeWidth="1.2"
      />
      {/* Crimson & Emerald Shield Flanks */}
      <path
        d="M20 5.5C15.8 8.7 12.6 13.7 12.6 20C12.6 26.3 15.8 31.3 20 34.5Z"
        fill="#e11d48"
        fillOpacity="0.82"
      />
      <path
        d="M20 5.5C24.2 8.7 27.4 13.7 27.4 20C27.4 26.3 24.2 31.3 20 34.5Z"
        fill="#10b981"
        fillOpacity="0.78"
      />
      {/* Center Obsidian Film Aperture */}
      <circle cx="20" cy="20" r="6.4" fill="#070709" stroke="#fbbf24" strokeWidth="1.35" />
      {/* Play Reel Triangle */}
      <path d="M18.4 17.2 L23.2 20 L18.4 22.8 Z" fill="#fbbf24" />
      {/* Maasai Beadwork Pole Accents */}
      <circle cx="20" cy="8.4" r="1.15" fill="#f4f4f5" />
      <circle cx="20" cy="31.6" r="1.15" fill="#f4f4f5" />
    </svg>
  );
};

export const MaasaiBeadDivider: React.FC<{ className?: string }> = ({
  className = 'w-full h-[3px]',
}) => {
  const beadId = useId();
  return (
    <svg
      aria-hidden="true"
      className={`${className} block shrink-0`}
      preserveAspectRatio="none"
    >
      <defs>
        <pattern id={beadId} width="32" height="3" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="8" height="3" fill="#e11d48" fillOpacity="0.85" />
          <rect x="8" y="0" width="4" height="3" fill="#f4f4f5" fillOpacity="0.55" />
          <rect x="12" y="0" width="8" height="3" fill="#f59e0b" fillOpacity="0.9" />
          <rect x="20" y="0" width="4" height="3" fill="#070709" fillOpacity="0.9" />
          <rect x="24" y="0" width="8" height="3" fill="#10b981" fillOpacity="0.85" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${beadId})`} />
    </svg>
  );
};
