"use client";

import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";

interface User {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role?: string | null;
  twoFactorEnabled?: boolean | number;
  twoFactorMethod?: string | null;
  plan: string;
  watchlistUsed: number;
  watchlistLimit: number;
  notificationsUsed: number;
  notificationsLimit: number;
}

interface LoginResult {
  requiresTwoFactor?: boolean;
  userId?: string;
  method?: "email" | "sms";
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyTwoFactorLogin: (userId: string, code: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<LoginResult>;
  signup: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshIdRef = useRef(0);

  useEffect(() => {
    const storedToken = localStorage.getItem("auth-token");
    setToken(storedToken);

    if (!storedToken && ["/login", "/signup", "/forgot-password"].includes(window.location.pathname)) {
      setIsLoading(false);
      return;
    }

    refreshUserData(storedToken);
  }, []);

  const refreshUserData = async (authToken: string | null) => {
    const refreshId = ++refreshIdRef.current;

    try {
      const response = await fetch("/api/user", {
        credentials: "same-origin",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (refreshId !== refreshIdRef.current) return;

      if (response.ok) {
        const { user } = await response.json();
        setUser(user);
      } else {
        await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
        localStorage.removeItem("auth-token");
        setUser(null);
        setToken(null);
        if (!["/login", "/signup", "/forgot-password"].includes(window.location.pathname)) {
          window.location.replace("/login");
        }
      }
    } catch (error) {
      console.error("Error fetching user:", error);
    } finally {
      if (refreshId === refreshIdRef.current) setIsLoading(false);
    }
  };

  const login = async (email: string, password: string): Promise<LoginResult> => {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Login failed");
    }

    const data = await response.json();
    if (data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        userId: data.userId,
        method: data.method === "sms" ? "sms" : "email",
      };
    }

    const { token: newToken } = data;
    setToken(newToken);
    localStorage.setItem("auth-token", newToken);
    await refreshUserData(newToken);
    return {};
  };

  const verifyTwoFactorLogin = async (userId: string, code: string) => {
    const response = await fetch("/api/auth/2fa/verify", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, code }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Verification failed");
    }

    const { token: newToken } = await response.json();
    setToken(newToken);
    localStorage.setItem("auth-token", newToken);
    await refreshUserData(newToken);
  };

  const signup = async (email: string, password: string, name?: string) => {
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Signup failed");
    }

    const { token: newToken } = await response.json();
    setToken(newToken);
    localStorage.setItem("auth-token", newToken);
    await refreshUserData(newToken);
  };

  const loginWithGoogle = async (credential: string): Promise<LoginResult> => {
    const response = await fetch("/api/auth/google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Google sign-in failed");
    }

    const data = await response.json();
    if (data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        userId: data.userId,
        method: data.method === "sms" ? "sms" : "email",
      };
    }

    const { token: newToken } = data;
    setToken(newToken);
    localStorage.setItem("auth-token", newToken);
    await refreshUserData(newToken);
    return {};
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      setUser(null);
      setToken(null);
      localStorage.removeItem("auth-token");
    }
  };

  const refreshUser = async () => {
    if (token) {
      await refreshUserData(token);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, verifyTwoFactorLogin, loginWithGoogle, signup, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
