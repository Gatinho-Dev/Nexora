import { createContext } from "react";

export const MobileSidebarSlot = createContext<HTMLElement | null>(null);

export type AppOutletContext = {
  onOpenContextMenu: (
    event: React.MouseEvent,
    type: "user" | "channel",
    id: number
  ) => void;
  onOpenProfile: (userId: number) => void;
};
