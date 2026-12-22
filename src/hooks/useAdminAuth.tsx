import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  signInAdmin,
  signOutAdmin,
  subscribeAdminAuth,
} from '@/lib/adminRepository';
import { isFirebaseConfigured } from '@/lib/firebase';
import type { AdminUser } from '@/types/schema';

export interface AdminAuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  isFirebaseLive: boolean;
  signIn: (email: string, password: string) => Promise<AdminUser>;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAdminAuth((nextUser) => {
      if (!active) {
        return;
      }
      setAdmin(nextUser);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AdminUser> => {
    const user = await signInAdmin(email, password);
    setAdmin(user);
    setLoading(false);
    return user;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await signOutAdmin();
    setAdmin(null);
  }, []);

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      admin,
      loading,
      isFirebaseLive: isFirebaseConfigured,
      signIn,
      signOut,
    }),
    [admin, loading, signIn, signOut],
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth yalnızca AdminAuthProvider içinde kullanılabilir.');
  }
  return context;
}
