import { useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsMobile } from "@/hooks/use-mobile";

import { MobileSidebarSlot } from "@/lib/appOutletContext";

export function SidebarPortal({ children }: { children: ReactNode }) {
  const slot = useContext(MobileSidebarSlot);
  const isMobile = useIsMobile();

  if (isMobile) return slot ? createPortal(children, slot) : null;
  return <div className="flex h-full shrink-0">{children}</div>;
}
