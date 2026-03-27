import { useEffect, useState } from "react";

import { fetchCurrentUser } from "../services/auth";
import { clearAuthSession, getAccessToken, getStoredUser, persistAuthSession, subscribeAuthChange } from "../services/authStorage";

function readAuthState() {
  return {
    token: getAccessToken(),
    user: getStoredUser(),
  };
}

export function useAuth() {
  const [authState, setAuthState] = useState(readAuthState);

  useEffect(() => {
    return subscribeAuthChange(() => {
      setAuthState(readAuthState());
    });
  }, []);

  useEffect(() => {
    const token = authState.token;
    if (!token) {
      return undefined;
    }

    let cancelled = false;

    fetchCurrentUser()
      .then((user) => {
        if (!cancelled) {
          persistAuthSession(token, user);
        }
      })
      .catch(() => {
        // Preserve the existing local session here. If the token is actually
        // expired, the shared API interceptor will clear it on a protected request.
      });

    return () => {
      cancelled = true;
    };
  }, [authState.token]);

  return {
    token: authState.token,
    user: authState.user,
    isAuthenticated: Boolean(authState.token),
    logout: clearAuthSession,
  };
}
