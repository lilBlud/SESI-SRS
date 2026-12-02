import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { syncUserProfile } from '../services/userService';
import { AUTH_EXPIRED_EVENT, IS_LOCAL_SSMS, getAuthToken, getGateToken, setAuthToken, setGateToken } from '../services/apiConfig';
import { isDemoUser } from '../utils/rbac';

const AuthContext = createContext({
  user: null,
  isPasscodeUnlocked: false,
  setIsPasscodeUnlocked: () => { },
  handleUpdateUser: () => { },
  login: () => { },
  logout: () => { }
});

export function AuthProvider({ children }) {
  const [isPasscodeUnlocked, setIsPasscodeUnlocked] = useState(() => {
    try {
      const unlocked = localStorage.getItem('sesi_passcode_unlocked') === 'true';
      if (unlocked && IS_LOCAL_SSMS && !getAuthToken() && !getGateToken()) {
        localStorage.removeItem('sesi_passcode_unlocked');
        return false;
      }
      return unlocked;
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('sesi_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (isDemoUser(parsed)) {
          parsed.division = 'Information & Digital';
          parsed.role = 'Staff';
          try { localStorage.setItem('sesi_user', JSON.stringify(parsed)); } catch { }
          return parsed;
        }
        if (IS_LOCAL_SSMS && !getAuthToken()) {
          try { localStorage.removeItem('sesi_user'); } catch { }
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const syncedSessionRef = useRef('');

  const handleUpdateUser = useCallback((updatedData) => {
    setUser(prev => {
      if (!prev) return prev;
      let hasChange = false;
      for (const [k, v] of Object.entries(updatedData)) {
        if (prev[k] !== v) {
          hasChange = true;
          break;
        }
      }
      if (!hasChange) return prev;
      const next = { ...prev, ...updatedData };
      try { localStorage.setItem('sesi_user', JSON.stringify(next)); } catch { }
      return next;
    });
  }, []);

  const login = useCallback((userData) => {
    const { token, ...safeUser } = userData || {};
    if (token) setAuthToken(token);
    try { localStorage.setItem('sesi_user', JSON.stringify(safeUser)); } catch { }
    try { sessionStorage.removeItem('dismissedInstallPrompt'); } catch { }
    setUser(safeUser);
  }, []);

  const logout = useCallback(() => {
    syncedSessionRef.current = '';
    setAuthToken(null);
    setGateToken(null);
    try {
      localStorage.removeItem('sesi_user');
      sessionStorage.removeItem('dismissedInstallPrompt');
      localStorage.removeItem('sesi_passcode_unlocked');
    } catch { }
    setIsPasscodeUnlocked(false);
    setUser(null);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleAuthExpired = () => logout();
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [logout]);

  const userId = user?.id ?? null;
  const userEmail = user?.email || '';
  const userFullName = user?.fullName || '';
  const userPreferredName = user?.preferredName || '';
  const userDivision = user?.division || '';
  const userStaffId = user?.staffId || '';
  const userCreatedAt = user?.createdAt || '';

  // Sync latest user profile & reconcile missing cloud records once per session (skip offline demo user)
  useEffect(() => {
    const isDemo =
      (!userEmail && !userFullName && !userStaffId) ||
      isDemoUser({ id: userId, email: userEmail, fullName: userFullName, staffId: userStaffId });
    if (isDemo) return;

    const sessionKey = [userEmail, userFullName, userStaffId]
      .map(v => v.trim().toLowerCase())
      .join('|');
    if (!sessionKey.replace(/\|/g, '') || syncedSessionRef.current === sessionKey) {
      return;
    }

    syncedSessionRef.current = sessionKey;
    let cancelled = false;
    let completed = false;

    syncUserProfile({
      id: userId,
      email: userEmail,
      fullName: userFullName,
      preferredName: userPreferredName,
      division: userDivision,
      staffId: userStaffId,
      createdAt: userCreatedAt
    })
      .then(data => {
        completed = true;
        if (cancelled) return;
        if (data?.deleted) {
          logout();
          return;
        }
        if (data) {
          if (data.token) setAuthToken(data.token);
          handleUpdateUser({
            ...(data.id != null ? { id: data.id } : {}),
            ...(data.fullName ? { fullName: data.fullName } : {}),
            ...(data.staffId ? { staffId: data.staffId } : {}),
            ...(data.profilePicture !== undefined ? { profilePicture: data.profilePicture || '' } : {}),
            ...(data.preferredName !== undefined ? { preferredName: data.preferredName || '' } : {}),
            ...(data.division ? { division: data.division } : {}),
            ...(data.department !== undefined ? { department: data.department || '' } : {}),
            ...(data.unitSection !== undefined ? { unitSection: data.unitSection || '' } : {}),
            ...(data.role ? { role: data.role } : {})
          });
        }
      })
      .catch(err => {
        if (!cancelled) {
          syncedSessionRef.current = '';
          console.warn("User profile sync failed:", err);
        }
      });

    return () => {
      cancelled = true;
      if (!completed) syncedSessionRef.current = '';
    };
  }, [userId, userEmail, userFullName, userPreferredName, userDivision, userStaffId, userCreatedAt, handleUpdateUser, logout]);

  return (
    <AuthContext.Provider value={{
      user,
      setUser,
      isPasscodeUnlocked,
      setIsPasscodeUnlocked,
      handleUpdateUser,
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
