import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../utils/api';
import {
  cachePreferencesLocally,
  fetchLocationById,
  fetchReviewsForLocation,
  toggleSavedLocation as apiToggleSaved,
} from '../utils/storage';
import { removeOfflineDossier, saveDossierOffline } from '../utils/offlineDossiers';

const AuthContext = createContext();

const THEME_STORAGE_KEY = 'viewpoint_theme';

const normalizeUser = (u) => {
  if (!u) return null;
  return {
    ...u,
    id: u._id || u.id,
    savedLocationIds: Array.isArray(u.savedLocations)
      ? u.savedLocations.map((item) => (typeof item === 'string' ? item : item._id || item.id))
      : [],
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  });

  // Sync theme to document root
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const hydrateUser = useCallback((rawUser) => {
    const normalized = normalizeUser(rawUser);
    setUser(normalized);
    if (normalized?.theme === 'dark' || normalized?.theme === 'light') {
      setTheme(normalized.theme);
    }
    if (normalized?.preferences) {
      cachePreferencesLocally(normalized.preferences);
    }
    return normalized;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const json = await apiRequest('/auth/me');
      const hydrated = hydrateUser(json.data);
      setAuthLoading(false);
      return hydrated;
    } catch {
      setUser(null);
      setAuthLoading(false);
      return null;
    }
  }, [hydrateUser]);

  useEffect(() => {
    refreshUser();

    const handleExpired = () => {
      setUser(null);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('authExpired', handleExpired);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('authExpired', handleExpired);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshUser]);

  const loginWithCredentials = async (identifier, password) => {
    const json = await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
    return hydrateUser(json.data.user);
  };

  const registerAccount = async ({ fullName, username, email, password }) => {
    const json = await apiRequest('/auth/register', {
      method: 'POST',
      body: { fullName, username, email, password },
    });
    return hydrateUser(json.data.user);
  };

  const loginWithGoogle = async (credential) => {
    const json = await apiRequest('/auth/google', {
      method: 'POST',
      body: { credential },
    });
    return hydrateUser(json.data.user);
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on sign out
    }
    setUser(null);
  };

  const updateUserProfile = async (updates) => {
    if (!user) return null;
    const json = await apiRequest('/users/me', {
      method: 'PUT',
      body: updates,
    });
    return hydrateUser(json.data);
  };

  const toggleSaved = async (locationId) => {
    if (!user) return null;
    const data = await apiToggleSaved(locationId);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            savedLocationIds: data.savedLocations || [],
          }
        : prev
    );

    if (data?.saved) {
      Promise.all([fetchLocationById(locationId), fetchReviewsForLocation(locationId)])
        .then(([loc, revs]) => {
          if (loc) saveDossierOffline(loc, revs);
        })
        .catch(() => {});
    } else {
      removeOfflineDossier(locationId).catch(() => {});
    }

    return data;
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (user) {
      updateUserProfile({ theme: nextTheme }).catch(() => {});
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        isOnline,
        theme,
        loginWithCredentials,
        registerAccount,
        loginWithGoogle,
        logout,
        updateUserProfile,
        toggleSaved,
        refreshUser,
        toggleTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
