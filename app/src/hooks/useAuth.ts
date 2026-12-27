import { trpc } from "@/providers/trpc";
import { useCallback, useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { LOGIN_PATH } from "@/const";
import { voiceManager } from "@/lib/rtc";
import { realtime } from "@/lib/ws";
import { loginPathWithRedirect } from "@/lib/safeRedirect";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(options?: UseAuthOptions) {
  const { redirectOnUnauthenticated = false, redirectPath = LOGIN_PATH } =
    options ?? {};

  const navigate = useNavigate();

  const utils = trpc.useUtils();

  const {
    data: user,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.auth.me.useQuery(undefined, {
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      navigate(redirectPath);
    },
  });

  const logout = useCallback(() => {
    void voiceManager.leave();
    realtime.disconnect();
    logoutMutation.mutate();
  }, [logoutMutation]);

  useEffect(() => {
    if (redirectOnUnauthenticated && !isLoading && !user) {
      const currentPath = window.location.pathname;
      if (currentPath !== redirectPath) {
        const from = `${window.location.pathname}${window.location.search}`;
        navigate(
          redirectPath === LOGIN_PATH
            ? loginPathWithRedirect(from)
            : redirectPath
        );
      }
    }
  }, [redirectOnUnauthenticated, isLoading, user, navigate, redirectPath]);

  // If query errored (e.g., 401 UNAUTHORIZED), treat as not authenticated and not loading
  const isAuthLoading = isLoading && !isError;

  return useMemo(
    () => ({
      user: user ?? null,
      isAuthenticated: !!user,
      isLoading: isAuthLoading || logoutMutation.isPending,
      error,
      logout,
      refresh: refetch,
    }),
    [user, isAuthLoading, logoutMutation.isPending, error, logout, refetch]
  );
}
