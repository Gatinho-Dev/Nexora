import { lazy, Suspense, useState, type ReactNode } from "react";
import { Routes, Route, useLocation, useParams } from "react-router";
import { hasStoredListenSession } from "@/cider/sessionKey";

const SavedMessagesPage = lazy(() => import("./pages/SavedMessagesPage").then(m => ({ default: m.SavedMessagesPage })));
const GlobalSearchPage = lazy(() => import("./pages/GlobalSearchPage").then(m => ({ default: m.GlobalSearchPage })));
const FavoritesPage = lazy(() => import("./pages/FavoritesPage").then(m => ({ default: m.FavoritesPage })));
const FollowedThreadsPage = lazy(() => import("./pages/FollowedThreadsPage").then(m => ({ default: m.FollowedThreadsPage })));
const ScheduledMessagesPage = lazy(() => import("./pages/ScheduledMessagesPage").then(m => ({ default: m.ScheduledMessagesPage })));

const Landing = lazy(() => import("./pages/Landing"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const CompanionPage = lazy(() => import("./pages/CompanionPage"));
const MobileCameraPage = lazy(() => import("./pages/MobileCameraPage"));
const CliLoginPage = lazy(() => import("./pages/CliLoginPage"));
const CliPage = lazy(() => import("./pages/CliPage"));
const CliReleasesPage = lazy(() => import("./pages/CliReleasesPage"));
// Player do Cider: rota de tela cheia, fora do AppLayout, como o /cli.
const CiderPage = lazy(() => import("./pages/CiderPage"));
const CiderProvider = lazy(() =>
  import("@/cider/provider").then(module => ({ default: module.CiderProvider }))
);
const NotFound = lazy(() => import("./pages/NotFound"));
const AppLayout = lazy(() =>
  import("./pages/AppLayout").then(module => ({ default: module.AppLayout }))
);
const ServerChannel = lazy(() =>
  import("./pages/ServerChannel").then(module => ({
    default: module.ServerChannel,
  }))
);
const DMHome = lazy(() =>
  import("./pages/DMHome").then(module => ({ default: module.DMHome }))
);
const DMConversation = lazy(() =>
  import("./pages/DMConversation").then(module => ({
    default: module.DMConversation,
  }))
);
const DMRequests = lazy(() =>
  import("./pages/DMRequests").then(module => ({ default: module.DMRequests }))
);
const FriendsPage = lazy(() =>
  import("./pages/FriendsPage").then(module => ({
    default: module.FriendsPage,
  }))
);
const OfficialAnnouncements = lazy(() =>
  import("./pages/OfficialAnnouncements").then(module => ({
    default: module.OfficialAnnouncements,
  }))
);
const NexoraAdminPanel = lazy(() =>
  import("./pages/NexoraAdminPanel").then(module => ({
    default: module.NexoraAdminPanel,
  }))
);
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const InvitePage = lazy(() =>
  import("./pages/InvitePage").then(module => ({ default: module.InvitePage }))
);
const GroupInvitePage = lazy(() =>
  import("./pages/GroupInvitePage").then(module => ({
    default: module.GroupInvitePage,
  }))
);
const ThreadViewPage = lazy(() =>
  import("./components/ThreadView").then(module => ({
    default: module.ThreadView,
  }))
);
const LegalPage = lazy(() =>
  import("./pages/LegalPage").then(module => ({ default: module.LegalPage }))
);
const PrivacyPage = lazy(() =>
  import("./pages/LegalDocs").then(module => ({ default: module.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import("./pages/LegalDocs").then(module => ({ default: module.TermsPage }))
);
const LiveLobby = lazy(() => import("./pages/LiveLobby"));
const LiveRoomPage = lazy(() => import("./pages/LiveRoomPage"));

function PageLoader() {
  return (
    <main
      className="flex min-h-[100dvh] items-center justify-center bg-chat"
      aria-busy="true"
    >
      <img src="/icon.svg" width={48} height={48} alt="" />
      <span className="sr-only" role="status">
        Carregando...
      </span>
    </main>
  );
}

function ThreadViewWrapper() {
  const params = useParams();
  return (
    <ThreadViewPage
      serverId={Number(params.serverId)}
    />
  );
}

function Deferred({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

// Uma sessão de escuta continua montada durante a navegação, inclusive ao
// sair do player. Páginas públicas só precisam do motor ao retomar uma sessão.
function PlaybackBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [active, setActive] = useState(hasStoredListenSession);
  if (!active && /^\/(cider|channels|explore|nexora-admin)(?:\/|$)/i.test(pathname)) {
    setActive(true);
  }

  if (!active) return children;
  return (
    <Deferred>
      <CiderProvider>{children}</CiderProvider>
    </Deferred>
  );
}

export default function App() {
  return (
    <PlaybackBoundary>
      <Routes>
      <Route
        path="/"
        element={
          <Deferred>
            <Landing />
          </Deferred>
        }
      />
      <Route
        path="/login"
        element={
          <Deferred>
            <Login />
          </Deferred>
        }
      />
      <Route
        path="/register"
        element={
          <Deferred>
            <Register />
          </Deferred>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <Deferred>
            <ForgotPassword />
          </Deferred>
        }
      />
      <Route
        path="/reset-password"
        element={
          <Deferred>
            <ResetPassword />
          </Deferred>
        }
      />
      <Route
        path="/verify-email"
        element={
          <Deferred>
            <VerifyEmail />
          </Deferred>
        }
      />
      <Route
        path="/companion"
        element={
          <Deferred>
            <CompanionPage />
          </Deferred>
        }
      />
      <Route
        path="/mobile-camera"
        element={
          <Deferred>
            <MobileCameraPage />
          </Deferred>
        }
      />
      <Route
        path="/cli"
        element={
          <Deferred>
            <CliPage />
          </Deferred>
        }
      />
      {/*
        O asterisco é necessário: as telas do Cider (Explorar, Biblioteca,
        Configurações…) são rotas aninhadas roteadas pelo próprio `CiderApp`,
        então a rota da Nexora precisa casar `/cider/...` inteiro.
      */}
      <Route
        path="/cider/*"
        element={
          <Deferred>
            <CiderPage />
          </Deferred>
        }
      />
      <Route
        path="/cli/releases"
        element={
          <Deferred>
            <CliReleasesPage />
          </Deferred>
        }
      />
      <Route
        path="/cli/login"
        element={
          <Deferred>
            <CliLoginPage />
          </Deferred>
        }
      />
      <Route
        path="/live"
        element={
          <Deferred>
            <LiveLobby />
          </Deferred>
        }
      />
      <Route
        path="/live/:roomCode"
        element={
          <Deferred>
            <LiveRoomPage />
          </Deferred>
        }
      />
      <Route
        path="/invite/:code"
        element={
          <Deferred>
            <InvitePage />
          </Deferred>
        }
      />
      <Route
        path="/invite/group/:code"
        element={
          <Deferred>
            <GroupInvitePage />
          </Deferred>
        }
      />
      <Route
        path="/privacy"
        element={
          <Deferred>
            <PrivacyPage />
          </Deferred>
        }
      />
      <Route
        path="/terms"
        element={
          <Deferred>
            <TermsPage />
          </Deferred>
        }
      />
      <Route
        path="/legal/terms"
        element={
          <Deferred>
            <LegalPage kind="terms" />
          </Deferred>
        }
      />
      <Route
        path="/legal/guidelines"
        element={
          <Deferred>
            <LegalPage kind="guidelines" />
          </Deferred>
        }
      />
      <Route
        element={
          <Deferred>
            <AppLayout />
          </Deferred>
        }
      >
        <Route
          path="/channels/@me"
          element={
            <Deferred>
              <DMHome />
            </Deferred>
          }
        />
        <Route
          path="/channels/@me/friends"
          element={
            <Deferred>
              <FriendsPage />
            </Deferred>
          }
        />
        <Route
          path="/channels/@me/official"
          element={
            <Deferred>
              <OfficialAnnouncements />
            </Deferred>
          }
        />
        <Route
          path="/channels/@me/requests"
          element={
            <Deferred>
              <DMRequests />
            </Deferred>
          }
        />
        <Route path="/channels/@me/saved" element={<Deferred><SavedMessagesPage /></Deferred>} />
        <Route path="/channels/@me/search" element={<Deferred><GlobalSearchPage /></Deferred>} />
        <Route path="/channels/@me/favorites" element={<Deferred><FavoritesPage /></Deferred>} />
        <Route path="/channels/@me/threads" element={<Deferred><FollowedThreadsPage /></Deferred>} />
        <Route path="/channels/@me/scheduled" element={<Deferred><ScheduledMessagesPage /></Deferred>} />
        <Route
          path="/channels/@me/:conversationId"
          element={
            <Deferred>
              <DMConversation />
            </Deferred>
          }
        />
        <Route
          path="/explore"
          element={
            <Deferred>
              <ExplorePage />
            </Deferred>
          }
        />
        <Route
          path="/nexora-admin"
          element={
            <Deferred>
              <NexoraAdminPanel />
            </Deferred>
          }
        />
        <Route
          path="/channels/:serverId/:channelId/t/:threadId"
          element={
            <Deferred>
              <ThreadViewWrapper />
            </Deferred>
          }
        />
        <Route
          path="/channels/:serverId/:channelId"
          element={
            <Deferred>
              <ServerChannel />
            </Deferred>
          }
        />
        <Route
          path="/channels/:serverId"
          element={
            <Deferred>
              <ServerChannel />
            </Deferred>
          }
        />
      </Route>
        <Route
          path="*"
          element={
            <Deferred>
              <NotFound />
            </Deferred>
          }
        />
      </Routes>
    </PlaybackBoundary>
  );
}
