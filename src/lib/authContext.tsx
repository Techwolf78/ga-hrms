import React, { createContext, useContext, useState, useEffect } from "react";
import { CurrentUser, UserRole } from "../types/hrms";
import { storage, STORAGE_KEYS } from "./storage";
import { DEFAULT_USER } from "./storageInit";
import { apiRequest, clearAuthToken, getAuthToken, setAuthToken } from "./apiClient";

interface AuthContextType {
  user: CurrentUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, role: UserRole, customUser?: CurrentUser) => void;
  loginWithEmailPassword: (email: string, pass: string) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  switchRole: (role: UserRole) => void;
  switchPersona: (personaKey: string) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const DEMO_USERS: Record<UserRole, CurrentUser> = {
  SUPER_ADMIN: {
    id: "YWmP98G025VnFtifjgHUd3EpzPy1",
    name: "Ajay Pawar",
    email: "ajay.pawar@ga-hrms.io",
    role: "SUPER_ADMIN",
    avatar: "",
    employeeId: "EMP-1001",
    designation: "Head of Engineering",
    department: "Engineering & Cloud Platforms",
  },
  HR_ADMIN: {
    id: "8pZyI0Yd3kMLoQypufAL32telJz1",
    name: "Priya Sharma",
    email: "priya.sharma@ga-hrms.io",
    role: "HR_ADMIN",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
    employeeId: "EMP-1002",
    designation: "Senior HR Business Partner",
    department: "Human Resources & People Ops",
  },
  MANAGER: {
    id: "BpVxx1XXsCcUjtCBIj1cTvMNyqv1",
    name: "Rajesh Kulkarni",
    email: "rajesh.kulkarni@ga-hrms.io",
    role: "MANAGER",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    employeeId: "EMP-1003",
    designation: "Lead Architect & People Manager",
    department: "Engineering & Cloud Platforms",
  },
  EMPLOYEE: {
    id: "Tk8Z2hT4wNReoURy2SM7LsemVNy2",
    name: "Ananya Iyer",
    email: "ananya.iyer@ga-hrms.io",
    role: "EMPLOYEE",
    avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80",
    employeeId: "EMP-1004",
    designation: "Senior Software Engineer",
    department: "Engineering & Cloud Platforms",
  },
};

export const DEMO_PERSONAS: Record<string, CurrentUser> = {
  SUPER_ADMIN: DEMO_USERS.SUPER_ADMIN,
  HR_ADMIN: DEMO_USERS.HR_ADMIN,
  MANAGER: DEMO_USERS.MANAGER,
  EMPLOYEE: DEMO_USERS.EMPLOYEE,
  NEW_HIRE: {
    id: "E8KfCV6asYO5MrSYBI32ejQXJgq2",
    name: "Ramesh Patil",
    email: "ramesh.patil@ga-hrms.io",
    role: "EMPLOYEE",
    avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
    employeeId: "EMP-1033",
    designation: "Full Stack Developer",
    department: "Engineering & Cloud Platforms",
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
      .catch(() => {
        if (cancelled) return;
        clearAuthToken();
        storage.set<CurrentUser | null>(STORAGE_KEYS.USER, null);
        setUser(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const clearError = () => setError(null);

  const loginWithEmailPassword = async (emailInput: string, pass: string): Promise<CurrentUser> => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiRequest<{ token: string; user: CurrentUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: emailInput.trim(), password: pass }),
      });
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
    } else if (email === "ramesh.patil@ga-hrms.io") {
      demoUser = DEMO_PERSONAS.NEW_HIRE;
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

  const logout = async () => {
    clearAuthToken();
    storage.set<CurrentUser | null>(STORAGE_KEYS.USER, null);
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
