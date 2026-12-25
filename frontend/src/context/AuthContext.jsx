import React, { createContext, useState, useEffect, useCallback } from "react";
import { API, setAuthToken, pingServer } from "../api/api";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const loadAuth = () => {
    try {
      const raw = localStorage.getItem("auth");
      if (!raw) return { user: null, token: null };
      const parsed = JSON.parse(raw);
      const loaded = {
        user: parsed.user || null,
        token: parsed.token || null,
      };
      if (loaded.token) setAuthToken(loaded.token);
      return loaded;
    } catch {
      return { user: null, token: null };
    }
  };

  const [auth, setAuth] = useState(loadAuth);
  const [checkingSession, setCheckingSession] = useState(() => !!loadAuth().token);
  const [serverWaking, setServerWaking] = useState(false);

  const clearAuth = useCallback(() => {
    setAuthToken(null);
    localStorage.removeItem("auth");
    setAuth({ user: null, token: null });
  }, []);

  // Keep localStorage and axios header in sync
  useEffect(() => {
    if (auth?.token) {
      setAuthToken(auth.token);
      localStorage.setItem("auth", JSON.stringify(auth));
    } else {
      setAuthToken(null);
      localStorage.removeItem("auth");
    }
  }, [auth]);

  // Wake server on initial load & show subtle indicator if slow (> 1.8s)
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) setServerWaking(true);
    }, 1800);

    const check = async () => {
      try {
        if (auth?.token) {
          const { data } = await API.get("/auth/me");
          if (active) {
            setAuth((prev) => ({ ...prev, user: data.user }));
          }
        } else {
          await pingServer();
        }
      } catch (err) {
        if (active && err.response?.status === 401) {
          clearAuth();
        }
      } finally {
        clearTimeout(timer);
        if (active) {
          setServerWaking(false);
          setCheckingSession(false);
        }
      }
    };

    check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Heartbeat every 30s to keep active single-session lock alive
  useEffect(() => {
    if (!auth?.token) return;
    const interval = setInterval(async () => {
      try {
        await API.post("/auth/heartbeat");
      } catch (err) {
        if (err.response?.status === 401) {
          clearAuth();
        }
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [auth?.token, clearAuth]);

  const login = (user, token) => {
    setAuthToken(token);
    setAuth({ user, token });
  };

  const logout = async () => {
    try {
      if (auth?.token) {
        await API.post("/auth/logout");
      }
    } catch {
      // Clear locally even if request fails
    } finally {
      clearAuth();
    }
  };

  return (
    <AuthContext.Provider
      value={{ auth, login, logout, checkingSession, serverWaking }}
    >
      {children}
    </AuthContext.Provider>
  );
};
