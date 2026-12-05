import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { statusColor } from "@/lib/statusColor";
import { useState } from "react";

type Props = {
  /** Convenience: derive userId/name/src from a user-like object. */
  user?: { id: number; name: string | null; avatar: string | null } | null;
  userId?: number;
  name?: string | null;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  showStatus?: boolean;
  statusOverride?: string;
  initialStatus?: string;
  className?: string;
  /**
   * Discord-style status dots carry a solid border that must match the
   * surrounding surface color (creates the "notch" illusion).
   */
  statusBorderColor?: string;
};

const sizes = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-20 w-20 text-2xl",
  "2xl": "h-24 w-24 text-3xl sm:h-28 sm:w-28",
};

// Spec: base dot is 10x10px with a 3px surface-colored border; scale up for
// larger avatars.
const dotSizes = {
  xs: "h-[10px] w-[10px] border-2",
  sm: "h-[13px] w-[13px] border-[3px]",
  md: "h-[14px] w-[14px] border-[3px]",
  lg: "h-4 w-4 border-[3px]",
  xl: "h-[18px] w-[18px] border-[3px]",
  "2xl": "h-6 w-6 border-4",
};

// Generate consistent color from user ID for loading fallback background
function getAvatarColor(userId: number): string {
  const colors = [
    "bg-[#8b5cf6]", // violet
    "bg-[#ec4899]", // pink
    "bg-[#06b6d4]", // cyan
    "bg-[#22c55e]", // green
    "bg-[#f59e0b]", // amber
    "bg-[#ef4444]", // red
    "bg-[#3b82f6]", // blue
    "bg-[#a855f7]", // purple
  ];
  return colors[userId % colors.length];
}

export function Avatar({
  user,
  userId: userIdProp,
  name: nameProp,
  src: srcProp,
  size = "md",
  showStatus = false,
  statusOverride,
  initialStatus,
  className,
  statusBorderColor,
}: Props) {
  const userId = user?.id ?? userIdProp;
  const name = user ? user.name : nameProp;
  const src = user ? user.avatar : srcProp;
  const liveStatus = useAppStore(s =>
    userId ? s.presence[userId] : undefined
  );
  const status = statusOverride ?? liveStatus ?? initialStatus;
  const initial = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const fallbackColor = userId ? getAvatarColor(userId) : "bg-secondary";

  return (
    <div className={cn("relative shrink-0", className)}>
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden rounded-full font-semibold select-none",
          fallbackColor,
          sizes[size]
        )}
      >
        <span className="text-white/90" aria-hidden={!!src}>
          {initial}
        </span>
        {src && (
          <img
            key={src}
            src={src}
            alt={name ?? "avatar"}
            loading="lazy"
            decoding="async"
            className={cn(
              "absolute inset-0 h-full w-full object-cover motion-safe:transition-opacity",
              loadedSrc === src ? "opacity-100" : "opacity-0"
            )}
            onLoad={() => setLoadedSrc(src)}
            onError={() => setLoadedSrc(null)}
          />
        )}
      </div>
      {showStatus && (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full border-card",
            dotSizes[size],
            statusColor(status)
          )}
          style={{ borderColor: statusBorderColor ?? "hsl(var(--card))" }}
        />
      )}
    </div>
  );
}
