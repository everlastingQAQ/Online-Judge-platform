import { useEffect, useState } from "react";

import { clearAuthSession, getAccessToken, getStoredUser, subscribeAuthChange } from "../services/authStorage";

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

  return {
    token: authState.token,
    user: authState.user,
    isAuthenticated: Boolean(authState.token),
    logout: clearAuthSession,
  };
}
