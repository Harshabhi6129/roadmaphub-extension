import React from "react";

interface IconProps {
  size?: number;
  style?: React.CSSProperties;
  className?: string;
}

type SVGProps = React.SVGAttributes<SVGSVGElement>;

function I({
  d,
  children,
  size = 18,
  sw = 1.7,
  fill = "none",
  style,
  className,
  ...rest
}: { d?: string; children?: React.ReactNode; sw?: number; fill?: string } & IconProps & SVGProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill}
      stroke={fill === "none" ? "currentColor" : "none"}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block", flexShrink: 0, ...style }}
      className={className}
      {...rest}
    >
      {children || (d ? <path d={d} /> : null)}
    </svg>
  );
}

/* ---- The RoadmapHUB mark: a roadmap checkpoint + git commit node ---- */
export function Logo({ size = 28 }: IconProps) {
  const id = React.useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <defs>
        <linearGradient id={id + "g"} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="color-mix(in srgb, var(--rh-accent, #3b82f6) 70%, white)" />
          <stop offset="1" stopColor="var(--rh-accent, #3b82f6)" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill={`url(#${id}g)`} />
      <g stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M9 23 L9 16 C9 13.7 10.8 12 13 12 L17 12" opacity="0.95" />
        <path d="M9 9.5 L9 12" opacity="0.95" />
      </g>
      <circle cx="9" cy="23.5" r="2.4" fill="#fff" />
      <circle cx="9" cy="8" r="2.2" fill="#fff" />
      <path d="M19.4 9.3 L22.8 12 L19.4 14.7 Z" fill="#fff" />
    </svg>
  );
}

export const Check = (p: IconProps) => <I {...p} d="M5 12.5l4.2 4.2L19 7" sw={2} />;
export const CheckCircle = (p: IconProps) => <I {...p}><circle cx="12" cy="12" r="9" /><path d="M8.4 12.2l2.5 2.5 4.7-4.9" strokeWidth={1.7} /></I>;
export const X = (p: IconProps) => <I {...p} d="M6 6l12 12M18 6L6 18" />;
export const ChevR = (p: IconProps) => <I {...p} d="M9 5l7 7-7 7" />;
export const ChevD = (p: IconProps) => <I {...p} d="M5 9l7 7 7-7" />;
export const ChevL = (p: IconProps) => <I {...p} d="M15 5l-7 7 7 7" />;
export const ArrowR = (p: IconProps) => <I {...p} d="M5 12h14M13 6l6 6-6 6" />;
export const Sparkle = (p: IconProps) => (
  <I {...p}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" strokeWidth={1.3} />
  </I>
);
export const Git = (p: IconProps) => (
  <I {...p}>
    <circle cx="6" cy="6" r="2.4" /><circle cx="6" cy="18" r="2.4" /><circle cx="17" cy="9" r="2.4" />
    <path d="M6 8.4v7.2M8.3 7.4C12 8 14.6 8.4 14.6 11.4V14" strokeWidth={1.6} />
  </I>
);
export const GitHub = (p: IconProps) => (
  <I {...p} fill="currentColor">
    <path d="M12 2a10 10 0 00-3.16 19.49c.5.09.68-.22.68-.48l-.01-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.36 1.09 2.94.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 015 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85l-.01 2.74c0 .27.18.58.69.48A10 10 0 0012 2z" />
  </I>
);
export const Sync = (p: IconProps) => (
  <I {...p}>
    <path d="M20 11a8 8 0 00-13.7-5.3L4 8" /><path d="M4 4v4h4" />
    <path d="M4 13a8 8 0 0013.7 5.3L20 16" /><path d="M20 20v-4h-4" />
  </I>
);
export const Bolt = (p: IconProps) => <I {...p} fill="currentColor"><path d="M13 2L4 13h6l-1 9 9-11h-6z" /></I>;
export const Layers = (p: IconProps) => <I {...p}><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></I>;
export const Book = (p: IconProps) => (
  <I {...p}>
    <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 016.5 18H20" strokeWidth={1.4} />
  </I>
);
export const Brain = (p: IconProps) => (
  <I {...p}>
    <path d="M9.5 4.5A2.5 2.5 0 007 7a2.6 2.6 0 00-1.6 4.6A2.7 2.7 0 007 16a2.5 2.5 0 002.5 2.5c.8 0 1.5-.3 2-.8V5.3c-.5-.5-1.2-.8-2-.8z" />
    <path d="M14.5 4.5A2.5 2.5 0 0117 7a2.6 2.6 0 011.6 4.6A2.7 2.7 0 0117 16a2.5 2.5 0 01-2.5 2.5c-.8 0-1.5-.3-2-.8" />
  </I>
);
export const Settings = (p: IconProps) => (
  <I {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 13a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.6 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.6-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H11a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V11a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z" strokeWidth={1.4} />
  </I>
);
export const Alert = (p: IconProps) => (
  <I {...p}>
    <path d="M12 3l9.5 16.5H2.5z" /><path d="M12 10v4M12 17.2v.1" strokeWidth={1.8} />
  </I>
);
export const Shield = (p: IconProps) => <I {...p}><path d="M12 3l7 2.5v5.5c0 4.6-3 8-7 9.5-4-1.5-7-4.9-7-9.5V5.5z" /></I>;
export const Link = (p: IconProps) => (
  <I {...p}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 10-5.7-5.7l-1.6 1.6" />
    <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 105.7 5.7l1.6-1.6" />
  </I>
);
export const Copy = (p: IconProps) => (
  <I {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" strokeWidth={1.5} />
  </I>
);
export const Download = (p: IconProps) => <I {...p}><path d="M12 3v12M7 11l5 5 5-5" /><path d="M4 20h16" /></I>;
export const Upload = (p: IconProps) => <I {...p}><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 20h16" /></I>;
export const External = (p: IconProps) => (
  <I {...p}>
    <path d="M14 5h5v5M19 5l-8 8" /><path d="M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4" strokeWidth={1.5} />
  </I>
);
export const LinkedIn = (p: IconProps) => (
  <I {...p} fill="currentColor">
    <path d="M4.5 3.5A1.75 1.75 0 104.5 7a1.75 1.75 0 000-3.5zM3 8.5h3V20H3zM9 8.5h2.9v1.6h.04c.4-.74 1.4-1.6 2.96-1.6 3.1 0 3.7 2 3.7 4.7V20h-3v-4.9c0-1.2 0-2.7-1.7-2.7s-2 1.3-2 2.6V20H9z" />
  </I>
);
export const Twitter = (p: IconProps) => (
  <I {...p} fill="currentColor">
    <path d="M17.5 3h3l-6.6 7.5L21.7 21h-5.9l-4.2-5.5L6.7 21H3.7l7-8L2.6 3h6l3.8 5z" />
  </I>
);
export const Notion = (p: IconProps) => (
  <I {...p}>
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M8.5 8v8M8.5 8l7 8M15.5 8v8" strokeWidth={1.5} />
  </I>
);
export const Obsidian = (p: IconProps) => (
  <I {...p}>
    <path d="M12 2.5l6 4.5-2 11-8 1.5-4-6z" />
    <path d="M12 2.5L10 11l6 .5M10 11l-2 7" strokeWidth={1.3} />
  </I>
);
export const Globe = (p: IconProps) => (
  <I {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.5 2.4 2.5 14.6 0 17M12 3.5c-2.5 2.4-2.5 14.6 0 17" strokeWidth={1.3} />
  </I>
);
export const Refresh = (p: IconProps) => <I {...p}><path d="M20 8a8 8 0 10.5 5" /><path d="M20 4v4h-4" /></I>;
export const Plug = (p: IconProps) => (
  <I {...p}>
    <path d="M9 3v5M15 3v5" /><path d="M7 8h10v3a5 5 0 01-10 0z" /><path d="M12 16v5" strokeWidth={1.6} />
  </I>
);
export const Retry = (p: IconProps) => (
  <I {...p}>
    <path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8" /><path d="M3 4v4h4" strokeWidth={1.6} />
  </I>
);
export const Lock = (p: IconProps) => (
  <I {...p}>
    <rect x="4.5" y="10" width="15" height="10" rx="2" />
    <path d="M8 10V7a4 4 0 018 0v3" strokeWidth={1.5} />
  </I>
);
export const Trophy = (p: IconProps) => (
  <I {...p}>
    <path d="M7 4h10v4a5 5 0 01-10 0z" />
    <path d="M7 5H4v2a3 3 0 003 3M17 5h3v2a3 3 0 01-3 3M9 14h6M10 18h4M12 14v4" strokeWidth={1.5} />
  </I>
);
export const Pencil = (p: IconProps) => <I {...p}><path d="M16.5 4.5l3 3L8 19l-4 1 1-4z" /></I>;
export const Back = (p: IconProps) => <I {...p} d="M11 5l-7 7 7 7M4 12h16" />;
export const User = (p: IconProps) => <I {...p}><circle cx="12" cy="8" r="3.6" /><path d="M5 20a7 7 0 0114 0" /></I>;
export const Clock = (p: IconProps) => <I {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" strokeWidth={1.6} /></I>;

/* Animated flame for streak display */
export function Flame({ size = 22, animated = true }: { size?: number; animated?: boolean }) {
  return (
    <span style={{
      display: "inline-flex",
      animation: animated ? "rh-flicker 1.6s ease-in-out infinite" : "none",
      transformOrigin: "center bottom",
    }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block" }}>
        <defs>
          <linearGradient id="rh-fl" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--rh-flame-1, #ffc24b)" />
            <stop offset="0.55" stopColor="var(--rh-flame-2, #ff7a2f)" />
            <stop offset="1" stopColor="var(--rh-flame-3, #ff4d4d)" />
          </linearGradient>
        </defs>
        <path d="M13 2c.7 3.4-1.5 5-3 6.7C8.5 10.4 7 12.2 7 14.8a5 5 0 0010 0c0-2.1-1-3.9-2.1-5.1-.4 1.1-1 1.8-1.9 2.1.8-2.6-.2-6.2-1-9.8z" fill="url(#rh-fl)" />
        <path d="M12 13c.4 1.4-.6 2-1 2.8-.4.6-.7 1.3-.7 2a2.2 2.2 0 004.4 0c0-1.4-1-2.4-1.8-3.3-.3.5-.6.7-1 .8.3-1 .3-1.6.1-2.3z" fill="#fff6d8" opacity="0.85" />
      </svg>
    </span>
  );
}

/* Circular progress ring */
export function Ring({
  value, max = 100, size = 64, stroke = 6,
  color = "var(--rh-accent, #3b82f6)",
  track = "var(--rh-s3, #1d2530)",
  children,
}: {
  value: number; max?: number; size?: number; stroke?: number;
  color?: string; track?: string; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)" }} />
      </svg>
      {children && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
          {children}
        </div>
      )}
    </div>
  );
}
