import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from './supabase';

const AuthContext = createContext(null);

async function loadProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, name, email, role')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async (session) => {
    if (!session?.user) {
      setUser(null);
      return null;
    }
    try {
      const profile = await loadProfile(session.user.id);
      setUser(profile);
      return profile;
    } catch (err) {
      console.error('Failed to load profile', err);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    // Defer the async work so we don't hold GoTrueClient's internal lock while
    // running queries — otherwise loadProfile can deadlock on initial load.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setTimeout(async () => {
        if (!mounted) return;
        await refreshUser(session);
        setLoading(false);
      }, 0);
    });

    return () => {
      mounted = false;
      sub?.subscription?.unsubscribe();
    };
  }, [refreshUser]);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email?.toLowerCase().trim(),
      password,
    });
    if (error) throw error;
    return refreshUser(data.session);
  };

  const signup = async (name, email, password) => {
    const trimmedName = name?.trim();
    const normalizedEmail = email?.toLowerCase().trim();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { name: trimmedName } },
    });
    if (error) throw error;
    if (data.session) {
      return refreshUser(data.session);
    }
    return null;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
