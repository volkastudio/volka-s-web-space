import { createMiddleware } from '@tanstack/react-start';
import { requireSupabaseAuth } from './auth-middleware';
import type { Json } from './types';

export type AdminRole = 'owner' | 'sales' | 'editor';

const VALID_ADMIN_ROLES: ReadonlySet<string> = new Set<AdminRole>(['owner', 'sales', 'editor']);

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

export const requireAdminAuth = createMiddleware({ type: 'function' })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { supabaseAdmin } = await import('./client.server');

    const { data, error } = await supabaseAdmin
      .from('admin_users')
      .select('user_id, role')
      .eq('user_id', context.userId)
      .maybeSingle();

    const role = data?.role;
    if (error || !data || !role || !VALID_ADMIN_ROLES.has(role)) {
      console.warn(`[AdminAuth] Access denied for user ${context.userId}: not an active admin with valid role`);
      try {
        const { logSecurityEvent } = await import('@/lib/admin/security.server');
        await logSecurityEvent({
          type: 'admin_forbidden',
          severity: 'warning',
          actorId: context.userId,
          details: { error: error?.message, role: role ?? null, action: 'requireAdminAuth' },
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
 * Middleware requiring specifically the 'owner' role (D19, Phase 5c).
 * Rejects and logs 'role_denied' for sales or editor roles.
 */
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

/**
 * Middleware allowing 'owner' or 'sales' roles (rejects 'editor').
 */
export const requireSalesAuth = createMiddleware({ type: 'function' })
  .middleware([requireAdminAuth])
  .server(async ({ next, context }) => {
    if (context.adminRole !== 'owner' && context.adminRole !== 'sales') {
      console.warn(`[SalesAuth] Access denied for user ${context.userId}: role '${context.adminRole}' lacks sales access`);
      await logRoleDenied({
        userId: context.userId,
        requiredRole: 'sales',
        userRole: context.adminRole,
      });
      throw new Error('Forbidden: Accès réservé aux rôles Propriétaire et Commercial.');
    }

    return next({ context });
  });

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

