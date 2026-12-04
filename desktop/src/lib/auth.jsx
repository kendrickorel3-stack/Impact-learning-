import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const Ctx = createContext({ session: undefined, profile: null, firstName: '' });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) { setProfile(null); return; }
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle().then(({ data }) => setProfile(data));
  }, [uid]);

  const fullName = profile?.full_name || profile?.name || '';
  const firstName = (fullName || session?.user?.email || '').split(/[ @]/)[0];
  return <Ctx.Provider value={{ session, profile, firstName, fullName }}>{children}</Ctx.Provider>;
}
