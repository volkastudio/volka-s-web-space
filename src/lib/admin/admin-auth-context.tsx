import * as React from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  isAdminRole,
  roleHasAnyPermission,
  roleHasPermission,
  type AdminPermission,
  type AdminRole,
} from "@/lib/admin/permissions";

export type { AdminRole, AdminPermission } from "@/lib/admin/permissions";

interface AdminAuthContextValue {
  user: User | null;
  isAdmin: boolean;
  role: AdminRole | null;
  /** True when the role grants the permission. This only hides screens: the server decides. */
  can: (permission: AdminPermission) => boolean;
  /** True when the role grants at least one of the permissions. */
  canAny: (permissions: readonly AdminPermission[]) => boolean;
  isLoading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AdminAuthContext = React.createContext<AdminAuthContextValue | undefined>(undefined);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [role, setRole] = React.useState<AdminRole | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const checkAdmin = React.useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setUser(null);
      setIsAdmin(false);
      setRole(null);
      setIsLoading(false);
      return;
    }

    try {
      const { data, error: dbError } = await supabase
        .from("admin_users")
        .select("user_id, role, active")
        .eq("user_id", currentUser.id)
        .maybeSingle();

      if (dbError) {
        // Check for schema/table not found errors (migration not run on remote project)
        const isSchemaError =
          dbError.message.includes("database error querying schema") ||
          dbError.message.includes("relation") ||
          dbError.message.includes("does not exist") ||
          dbError.message.includes("column") ||
          dbError.code === "PGRST204" ||
          dbError.code === "42P01" ||
          dbError.code === "42703";

        const friendlyMsg = isSchemaError
          ? "Database schema not found. Please run the Supabase migrations on your remote project (supabase db push) and ensure the admin_users table exists."
          : `Admin check failed: ${dbError.message}`;

        console.warn("[AdminAuth] Check error:", dbError.message);
        setUser(currentUser);
        setIsAdmin(false);
        setRole(null);
        setError(friendlyMsg);
        setIsLoading(false);
        return;
      }

      if (data && data.active === false) {
        setUser(currentUser);
        setIsAdmin(false);
        setRole(null);
        setError("Ce compte administrateur est désactivé. Contactez le propriétaire du studio.");
      } else if (data && isAdminRole(data.role)) {
        setUser(currentUser);
        setIsAdmin(true);
        setRole(data.role);
        setError(null);
      } else {
        setUser(currentUser);
        setIsAdmin(false);
        setRole(null);
        setError("Your account does not have valid administrator privileges.");
      }
    } catch (err) {
      console.error("[AdminAuth] Unexpected check error:", err);
      setUser(currentUser);
      setIsAdmin(false);
      setRole(null);
      setError("Failed to verify administrator status.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refresh = React.useCallback(async () => {
    setIsLoading(true);
    const { data } = await supabase.auth.getSession();
    await checkAdmin(data.session?.user ?? null);
  }, [checkAdmin]);

  React.useEffect(() => {
    let mounted = true;

    // Initial check
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        checkAdmin(data.session?.user ?? null);
      }
    });

    // Listen for auth state changes (login, logout, token refresh)
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) {
          checkAdmin(session?.user ?? null);
        }
      },
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [checkAdmin]);

  const signOut = React.useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    setRole(null);
  }, []);

  const can = React.useCallback(
    (permission: AdminPermission) => roleHasPermission(role, permission),
    [role],
  );
  const canAny = React.useCallback(
    (permissions: readonly AdminPermission[]) => roleHasAnyPermission(role, permissions),
    [role],
  );

  const value = React.useMemo(
    () => ({
      user,
      isAdmin,
      role,
      can,
      canAny,
      isLoading,
      error,
      signOut,
      refresh,
    }),
    [user, isAdmin, role, can, canAny, isLoading, error, signOut, refresh],
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = React.useContext(AdminAuthContext);
  if (!context) {
    throw new Error("useAdminAuth must be used within an AdminAuthProvider");
  }
  return context;
}
