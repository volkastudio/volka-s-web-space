import * as React from "react";
import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { AdminAuthProvider, useAdminAuth } from "@/lib/admin/admin-auth-context";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminTopBar } from "@/components/admin/admin-topbar";
import { listAdminInquiries } from "@/lib/admin/inquiries.functions";
import { getMailUnreadCount } from "@/lib/admin/mail.functions";
import { permissionsForPath, ROLE_META } from "@/lib/admin/permissions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Admin — Volka Studio" },
    ],
  }),
  component: AdminLayoutContainer,
});

function AdminLayoutContainer() {
  return (
    <AdminAuthProvider>
      <AdminLayoutInner />
    </AdminAuthProvider>
  );
}

function AdminLayoutInner() {
  const { user, role, isAdmin, isLoading, can, canAny } = useAdminAuth();
  const canSeeInquiries = can("inquiries.manage");
  const canUseMail = can("mail.use");
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = React.useState<number>(0);
  const [unreadMail, setUnreadMail] = React.useState<number>(0);
  const [mobileNavOpen, setMobileNavOpen] = React.useState<boolean>(false);

  // The sign-in and password-reset pages are reachable without being signed in.
  const isLoginPage =
    location.pathname === "/admin/login" || location.pathname === "/admin/reset-password";

  // Automatically close mobile nav drawer upon route change
  React.useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  // Fetch unread inquiries count periodically when authenticated
  React.useEffect(() => {
    if (!isAdmin || isLoginPage || !canSeeInquiries) return;

    let mounted = true;
    const fetchUnread = async () => {
      try {
        const res = await listAdminInquiries({ data: { limit: 1 } });
        if (mounted && res) {
          setUnreadCount(res.unreadCount);
        }
      } catch (err) {
        // Silently handle if network or function fails
      }
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 30_000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [isAdmin, isLoginPage, canSeeInquiries]);

  // Unread mail count: refreshed every 2 minutes, and right away when a message is read or answered.
  // Skipped for roles without mail access and when the mailbox is not connected.
  React.useEffect(() => {
    if (!isAdmin || isLoginPage || !canUseMail) return;

    let mounted = true;
    let enabled = true;
    const fetchMail = async () => {
      if (!enabled || document.hidden) return;
      try {
        const res = await getMailUnreadCount();
        if (!mounted) return;
        if (!res.configured) enabled = false;
        setUnreadMail(res.unread);
      } catch {
        // Not critical: the badge simply stays as it was.
      }
    };

    void fetchMail();
    const interval = setInterval(fetchMail, 120_000);
    const onChange = () => void fetchMail();
    window.addEventListener("volka:mail-changed", onChange);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener("volka:mail-changed", onChange);
    };
  }, [isAdmin, isLoginPage, canUseMail]);

  // Redirect to login when not authenticated/admin — must be in an effect, not render body
  React.useEffect(() => {
    if (!isLoading && !isLoginPage && (!user || !isAdmin)) {
      navigate({
        to: "/admin/login",
        search: { redirect: location.pathname },
        replace: true,
      });
    }
  }, [isLoading, isLoginPage, user, isAdmin, navigate, location.pathname]);

  // If on login page, render child directly
  if (isLoginPage) {
    return <Outlet />;
  }

  // Show loading screen while auth state is being verified
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-primary text-primary-foreground">
        <div className="text-center">
          <span className="font-display text-3xl font-light tracking-[0.14em]">VOLKA</span>
          <div className="mt-4 flex items-center justify-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">
            <span className="size-2 rounded-full bg-gold animate-ping" />
            <span>Vérification des accès administrateur...</span>
          </div>
        </div>
      </div>
    );
  }

  // Not yet redirected (effect runs after render) — render nothing to avoid flash
  if (!user || !isAdmin) {
    return null;
  }

  // Central page guard: a role that cannot open this page sees a clear message. The server
  // functions refuse the data anyway; this only avoids a page full of errors.
  const required = permissionsForPath(location.pathname);
  const pageAllowed = !required || canAny(required);

  return (
    <div className="admin-root flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      <AdminSidebar
        unreadInquiriesCount={unreadCount}
        unreadMailCount={unreadMail}
        mobileOpen={mobileNavOpen}
        onMobileOpenChange={setMobileNavOpen}
      />
      {/* No overflow here: an overflow container would stop the sticky top bar from sticking to the
          screen on phones, and min-w-0 keeps wide content from pushing the page sideways. */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar
          unreadInquiriesCount={unreadCount}
          unreadMailCount={unreadMail}
          isMobileNavOpen={mobileNavOpen}
          onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        />
        <main className="min-w-0 flex-1">
          {pageAllowed ? (
            <Outlet />
          ) : (
            <div className="mx-auto max-w-xl p-6 sm:p-10">
              <div className="border border-border bg-card p-6">
                <h1 className="font-display text-2xl text-foreground">Accès refusé</h1>
                <p className="mt-3 text-sm text-muted-foreground">
                  Votre rôle{role ? ` (${ROLE_META[role].label})` : ""} n'a pas accès à cette page.
                  Demandez au propriétaire du studio de modifier votre rôle si besoin.
                </p>
                <Link
                  to="/admin"
                  className="mt-5 inline-flex min-h-11 items-center rounded-sm border border-border px-4 text-sm font-medium hover:bg-muted"
                >
                  Retour au tableau de bord
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
