import React, { createContext, useContext, useState } from 'react';

const AUTH_STORAGE_KEY = 'agrofind-auth';

const AuthContext = createContext({
  user: null,
  token: null,
  loginSession: () => {},
  continueAsGuest: () => {},
  logout: () => {},
});

function loadStoredAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { user: null, token: null };
    const parsed = JSON.parse(raw);
    return {
      user: parsed?.user || null,
      token: parsed?.token || null,
    };
  } catch {
    return { user: null, token: null };
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(loadStoredAuth);

  const persist = (next) => {
    setAuth(next);
    try {
      if (next.user) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const loginSession = ({ user, token }) => {
    persist({ user, token: token || null });
  };

  const continueAsGuest = () => {
    persist({
      user: {
        id: 0,
        full_name: 'Demo Guest',
        email: 'guest@agrofind.local',
        is_guest: true,
      },
      token: 'guest-demo-session',
    });
  };

  const logout = () => {
    persist({ user: null, token: null });
  };

  return (
    <AuthContext.Provider
      value={{
        user: auth.user,
        token: auth.token,
        loginSession,
        continueAsGuest,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
