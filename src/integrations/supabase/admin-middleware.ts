import { createMiddleware } from '@tanstack/react-start';
import { requireSupabaseAuth } from './auth-middleware';
import type { Json } from './types';
import {
  ADMIN_ROLES,
  roleHasAnyPermission,
  type AdminPermission,
  type AdminRole,
} from '@/lib/admin/permissions';

export type { AdminRole, AdminPermission } from '@/lib/admin/permissions';

const VALID_ADMIN_ROLES: ReadonlySet<string> = new Set<AdminRole>(ADMIN_ROLES);

async function logRoleDenied(params: {
  userId: string;
  requiredRole: string;
  userRole: AdminRole;
}) {
  try {
    const { logSecurityEvent } = await import('@/lib/admin/security.server');
    await logSecurityEvent({
      type: 'role_denied',
      severity: 'warning',
      actorId: params.userId,
      details: { requiredRole: params.requiredRole, userRole: params.userRole },
    });
  } catch (logErr) {
    console.error('[RoleAuth] Failed to log role_denied security event:', logErr);
  }
}

/**
 * Any active administrator, whatever the role. Fails closed: unknown role, missing row
 * or deactivated account are all refused.
 */
export const requireAdminAuth = createMiddleware({ type: 'function' })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { supabaseAdmin } = await import('./client.server');

    const { data, error } = await supabaseAdmin
      .from('admin_users')
      .select('user_id, role, active')
      .eq('user_id', context.userId)
      .maybeSingle();

    const role = data?.role;
    if (error || !data || !role || !VALID_ADMIN_ROLES.has(role) || data.active !== true) {
      console.warn(`[AdminAuth] Access denied for user ${context.userId}: not an active admin with valid role`);
      try {
        const { logSecurityEvent } = await import('@/lib/admin/security.server');
        await logSecurityEvent({
          type: 'admin_forbidden',
          severity: 'warning',
          actorId: context.userId,
          details: {
            error: error?.message,
            role: role ?? null,
            active: data?.active ?? null,
            action: 'requireAdminAuth',
          },
        });
      } catch (logErr) {
        console.error('[AdminAuth] Failed to log admin_forbidden security event:', logErr);
      }
      throw new Error('Forbidden: User is not an administrator');
    }

    return next({
      context: {
        ...context,
        isAdmin: true as const,
        adminRole: role as AdminRole,
      },
    });
  });

/**
 * Builds a middleware that lets through the administrators whose role grants AT LEAST ONE of the
 * given permissions. The matrix lives in `@/lib/admin/permissions`.
 */
export function requirePermission(...permissions: AdminPermission[]) {
  return createMiddleware({ type: 'function' })
    .middleware([requireAdminAuth])
    .server(async ({ next, context }) => {
      if (!roleHasAnyPermission(context.adminRole, permissions)) {
        console.warn(
          `[PermissionAuth] Access denied for user ${context.userId}: role '${context.adminRole}' lacks ${permissions.join(' | ')}`,
        );
        await logRoleDenied({
          userId: context.userId,
          requiredRole: permissions.join(' | '),
          userRole: context.adminRole,
        });
        throw new Error("Forbidden: Votre rôle n'a pas accès à cette action.");
      }
      return next({ context });
    });
}

/** Strictly the 'owner' role (security-critical actions). */
export const requireOwnerAuth = createMiddleware({ type: 'function' })
  .middleware([requireAdminAuth])
  .server(async ({ next, context }) => {
    if (context.adminRole !== 'owner') {
      console.warn(`[OwnerAuth] Access denied for user ${context.userId}: role '${context.adminRole}' is not owner`);
      await logRoleDenied({
        userId: context.userId,
        requiredRole: 'owner',
        userRole: context.adminRole,
      });
      throw new Error('Forbidden: Exclusivement réservé au rôle Propriétaire (owner)');
    }

    return next({ context });
  });

// One ready-made middleware per area of the back office.
export const requireDashboardAuth = requirePermission('dashboard.view');
export const requireAnalyticsAuth = requirePermission('analytics.view');
export const requireContentAuth = requirePermission('content.manage');
export const requireMediaAuth = requirePermission('media.manage');
export const requireInquiriesAuth = requirePermission('inquiries.manage');
export const requireAuditsAuth = requirePermission('audits.manage');
export const requireSalesToolsAuth = requirePermission('sales.manage');
export const requireOutreachAuth = requirePermission('outreach.manage');
export const requireMailAuth = requirePermission('mail.use');
export const requireMailSettingsAuth = requirePermission('mail.settings');
/** Reading mailboxes, signatures and templates: needed to reply, to run campaigns and to configure mail. */
export const requireMailForCampaignsAuth = requirePermission(
  'mail.settings',
  'outreach.manage',
  'mail.use',
);
export const requireSiteAuth = requirePermission('site.manage');
export const requireIntegrationsAuth = requirePermission('integrations.manage');
export const requireSecurityAuth = requirePermission('security.view');
export const requireTeamAuth = requirePermission('team.manage');
/** Uploading a file is shared by the editors, the media library and the product pages. */
export const requireUploadAuth = requirePermission('content.manage', 'media.manage', 'sales.manage');

/**
 * Audit log recording utility (F7)
 */
export async function logAdminAction(params: {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  diff?: Record<string, unknown> | null;
}) {
  try {
    const { supabaseAdmin } = await import('./client.server');
    const { error } = await supabaseAdmin.from('admin_audit_log').insert({
      actor_id: params.actorId ?? null,
      action: params.action,
      entity: params.entity,
      entity_id: params.entityId ?? null,
      diff: (params.diff as unknown as Json) ?? null,
    });
    if (error) {
      console.warn('[AdminAuditLog] Failed to record audit log:', error.message);
    }
  } catch (err) {
    console.warn('[AdminAuditLog] Unexpected error logging action:', err);
  }
}
