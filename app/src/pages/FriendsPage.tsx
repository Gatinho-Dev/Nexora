import { DMSidebar } from "@/components/DMSidebar";
import { FriendsPanel } from "@/components/FriendsPanel";
import { SidebarPortal } from "@/components/SidebarPortal";
import { useOutletContext } from "react-router";
import type { AppOutletContext } from "@/lib/appOutletContext";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * Amigos em tela cheia (mobile) ou com sidebar no desktop. No celular é a
 * página dos tabs Online/Todos/Pendentes/Bloqueados + adicionar amigo.
 */
export function FriendsPage() {
  const { onOpenProfile } = useOutletContext<AppOutletContext>();
  const isMobile = useIsMobile();

  if (!isMobile) {
    return (
      <div className="flex flex-1 min-h-0">
        <SidebarPortal>
          <DMSidebar onOpenProfile={onOpenProfile} />
        </SidebarPortal>
        <FriendsPanel onOpenProfile={onOpenProfile} />
      </div>
    );
  }

  return <FriendsPanel onOpenProfile={onOpenProfile} />;
}
