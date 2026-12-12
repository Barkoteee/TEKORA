import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, setApiToken } from './api.ts';
import {
  Agency,
  AgencyMembership,
  EmailOutboxEntry,
  PlanConfig,
  PublicUser,
} from '../shared/types.ts';

interface AuthContextValue {
  user: PublicUser | null;
  agency: Agency | null;
  membership: AgencyMembership | null;
  plan: PlanConfig | null;
  emailOutbox: EmailOutboxEntry[];
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    agencyName: string;
  }) => Promise<{ verificationPreviewToken?: string }>;
  adminBootstrap: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<PublicUser>;
  adminPasscodeLogin: (payload: {
    email: string;
    passcode: string;
  }) => Promise<PublicUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setAuthData: (data: {
    user?: PublicUser;
    agency?: Agency;
    plan?: PlanConfig;
  }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [agency, setAgency] = useState<Agency | null>(null);
  const [membership, setMembership] = useState<AgencyMembership | null>(null);
  const [plan, setPlan] = useState<PlanConfig | null>(null);
  const [emailOutbox, setEmailOutbox] = useState<EmailOutboxEntry[]>([]);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: PublicUser;
        agency: Agency;
        membership: AgencyMembership;
        plan: PlanConfig;
        emailOutbox: EmailOutboxEntry[];
      }>('/api/auth/me');
      setUser(data.user);
      setAgency(data.agency);
      setMembership(data.membership);
      setPlan(data.plan);
      setEmailOutbox(data.emailOutbox || []);
    } catch {
      setApiToken(null);
      setUser(null);
      setAgency(null);
      setMembership(null);
      setPlan(null);
      setEmailOutbox([]);
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{
      token: string;
      user: PublicUser;
      agency: Agency;
      membership: AgencyMembership;
      plan: PlanConfig;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setApiToken(data.token);
    setUser(data.user);
    setAgency(data.agency);
    setMembership(data.membership);
    setPlan(data.plan);
    try {
      const me = await apiRequest<{ emailOutbox: EmailOutboxEntry[] }>('/api/auth/me');
      setEmailOutbox(me.emailOutbox || []);
    } catch {
      // ignore
    }
    return data.user;
  }, []);

  const adminBootstrap = useCallback(
    async (payload: { name: string; email: string; password: string }) => {
      const data = await apiRequest<{
        token: string;
        user: PublicUser;
        agency: Agency;
        membership: AgencyMembership;
        plan: PlanConfig;
      }>('/api/auth/admin-bootstrap', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setApiToken(data.token);
      setUser(data.user);
      setAgency(data.agency);
      setMembership(data.membership);
      setPlan(data.plan);
      return data.user;
    },
    []
  );

  const adminPasscodeLogin = useCallback(
    async (payload: { email: string; passcode: string }) => {
      const data = await apiRequest<{
        token: string;
        user: PublicUser;
        agency: Agency;
        membership: AgencyMembership;
        plan: PlanConfig;
      }>('/api/auth/admin-passcode-login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setApiToken(data.token);
      setUser(data.user);
      setAgency(data.agency);
      setMembership(data.membership);
      setPlan(data.plan);
      return data.user;
    },
    []
  );

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; agencyName: string }) => {
      const data = await apiRequest<{
        token: string;
        user: PublicUser;
        agency: Agency;
        membership: AgencyMembership;
        plan: PlanConfig;
        verificationPreviewToken?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setApiToken(data.token);
      setUser(data.user);
      setAgency(data.agency);
      setMembership(data.membership);
      setPlan(data.plan);
      try {
        const me = await apiRequest<{ emailOutbox: EmailOutboxEntry[] }>('/api/auth/me');
        setEmailOutbox(me.emailOutbox || []);
      } catch {
        // ignore
      }
      return { verificationPreviewToken: data.verificationPreviewToken };
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed clearing local state
    }
    setApiToken(null);
    setUser(null);
    setAgency(null);
    setMembership(null);
    setPlan(null);
    setEmailOutbox([]);
  }, []);

  const setAuthData = useCallback(
    (data: { user?: PublicUser; agency?: Agency; plan?: PlanConfig }) => {
      if (data.user) setUser(data.user);
      if (data.agency) setAgency(data.agency);
      if (data.plan) setPlan(data.plan);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        agency,
        membership,
        plan,
        emailOutbox,
        isAuthenticated: Boolean(user && agency),
        login,
        register,
        adminBootstrap,
        adminPasscodeLogin,
        logout,
        refreshSession,
        setAuthData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
