import type { ReactNode } from "react";
import { Link } from "react-router";
import { NexoraLogo } from "@/components/NexoraBrand";
import { MigrationBanner } from "@/components/MigrationBanner";
import "./account-screen.css";

export function AccountScreen({ children }: { children: ReactNode }) {
  return (
    <div className="account-screen">
      <MigrationBanner />
      <main className="account-stage">
        <div className="account-panel">
          <Link
            className="account-brand"
            to="/"
            aria-label="Nexora — página inicial"
          >
            <NexoraLogo className="w-28" decorative />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
