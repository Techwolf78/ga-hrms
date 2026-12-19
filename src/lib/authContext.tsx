import React, { createContext, useContext, useState, useEffect } from "react";
import { CurrentUser, UserRole } from "../types/hrms";
import { storage, STORAGE_KEYS } from "./storage";
import { DEFAULT_USER } from "./storageInit";
import { ApiClientError, apiRequest, clearAuthToken, getAuthToken, setAuthToken } from "./apiClient";

interface AuthContextType {
  user: CurrentUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, role: UserRole, customUser?: CurrentUser) => void;
  loginWithEmailPassword: (email: string, pass: string) => Promise<CurrentUser>;
  establishSession: (token: string, nextUser: CurrentUser) => void;
  logout: () => Promise<void>;
  switchRole: (role: UserRole) => void;
  switchPersona: (personaKey: string) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const DEMO_USERS: Record<UserRole, CurrentUser> = {
  SUPER_ADMIN: {
    id: "DEV-001",
    name: "Super Admin (Dev)",
    email: "superadmin@company.local",
    role: "SUPER_ADMIN",
    avatar: "",
    employeeId: "DEV-001",
    designation: "System Administrator",
    department: "Administration",
  },
  HR_ADMIN: {
    id: "DEV-002",
    name: "HR Admin (Dev)",
    email: "hr@company.local",
    role: "HR_ADMIN",
    avatar: "",
    employeeId: "DEV-002",
    designation: "HR Manager",
    department: "Human Resources",
  },
  MANAGER: {
    id: "DEV-003",
    name: "Manager (Dev)",
    email: "manager@company.local",
    role: "MANAGER",
    avatar: "",
    employeeId: "DEV-003",
    designation: "Engineering Manager",
    department: "Engineering",
  },
  EMPLOYEE: {
    id: "DEV-004",
    name: "Employee (Dev)",
    email: "employee@company.local",
    role: "EMPLOYEE",
    avatar: "",
    employeeId: "DEV-004",
    designation: "Software Engineer",
    department: "Engineering",
  },
};

export const DEMO_PERSONAS: Record<string, CurrentUser> = {
  SUPER_ADMIN: DEMO_USERS.SUPER_ADMIN,
  HR_ADMIN: DEMO_USERS.HR_ADMIN,
  MANAGER: DEMO_USERS.MANAGER,
  EMPLOYEE: DEMO_USERS.EMPLOYEE,
  NEW_HIRE: {
    id: "GA144",
    name: "Monika Barad",
    email: "baradmonika29123@gmail.com",
    role: "EMPLOYEE",
    avatar: "",
    employeeId: "GA144",
    designation: "MT - Learning & Development",
    department: "Learning & Development",
  },
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<CurrentUser | null>(() => {
    if (!getAuthToken()) return null;
    return storage.get<CurrentUser | null>(STORAGE_KEYS.USER, null);
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync state with storage updates
  useEffect(() => {
    const unsubscribe = storage.subscribe(({ key, value }) => {
      if (key === STORAGE_KEYS.USER) {
        setUser(value);
      }
    });
    return unsubscribe;
  }, []);

  // Hydrate current user from backend JWT session on mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    let cancelled = false;
    apiRequest<CurrentUser>("/auth/me")
      .then((me) => {
        if (cancelled) return;
        storage.set(STORAGE_KEYS.USER, me);
        setUser(me);
      })
      .catch((err) => {
        if (cancelled) return;
        // Only clear local session when the backend explicitly rejects the token (401).
        // Transient 502/503/timeout errors during Render cold-start or deploy must not log the user out.
        if (err instanceof ApiClientError && err.status === 401) {
          clearAuthToken();
          storage.clearSessionData();
          setUser(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const clearError = () => setError(null);

  const loginWithEmailPassword = async (
    emailInput: string,
    pass: string,
    rememberMe = true
  ): Promise<CurrentUser> => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiRequest<{ token: string; user: CurrentUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: emailInput.trim().toLowerCase(),
          password: pass,
          rememberMe,
        }),
      });
      storage.clearSessionData();
      setAuthToken(result.token);
      storage.set(STORAGE_KEYS.USER, result.user);
      setUser(result.user);
      setIsLoading(false);
      return result.user;
    } catch (err: any) {
      setIsLoading(false);
      const msg = err?.message || "Failed to sign in. Please check your email and password.";
      setError(msg);
      throw err;
    }
  };

  const login = (email: string, role: UserRole, customUser?: CurrentUser) => {
    let demoUser: CurrentUser;
    if (customUser) {
      demoUser = customUser;
    } else {
      demoUser = DEMO_USERS[role] || {
        ...DEFAULT_USER,
        email,
        role,
      };
    }
    storage.set(STORAGE_KEYS.USER, demoUser);
    setUser(demoUser);
  };

  const establishSession = (token: string, nextUser: CurrentUser) => {
    storage.clearSessionData();
    setAuthToken(token);
    storage.set(STORAGE_KEYS.USER, nextUser);
    setUser(nextUser);
    setError(null);
  };

  const logout = async () => {
    if (getAuthToken()) {
      await apiRequest("/auth/logout", { method: "POST" }).catch(() => undefined);
    }
    clearAuthToken();
    storage.clearSessionData();
    setUser(null);
  };

  const switchRole = (newRole: UserRole) => {
    const updated = DEMO_USERS[newRole];
    storage.set(STORAGE_KEYS.USER, updated);
    setUser(updated);
  };

  const switchPersona = (personaKey: string) => {
    const persona = DEMO_PERSONAS[personaKey];
    if (persona) {
      storage.set(STORAGE_KEYS.USER, persona);
      setUser(persona);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        error,
        login,
        loginWithEmailPassword,
        establishSession,
        logout,
        switchRole,
        switchPersona,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
