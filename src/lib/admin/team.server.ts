/**
 * Gestion de l'équipe du back office (serveur uniquement).
 *
 * Toutes les écritures passent par le client service-role : la table `admin_users` n'est plus
 * modifiable depuis le navigateur. Un trigger SQL protège aussi le dernier propriétaire actif ;
 * les contrôles ci-dessous donnent simplement un message clair avant d'arriver à l'erreur SQL.
 */
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logAdminAction } from "@/integrations/supabase/admin-middleware";
import type { Json } from "@/integrations/supabase/types";
import { isAdminRole, ROLE_META, type AdminRole } from "./permissions";

export interface TeamMember {
  userId: string;
  email: string | null;
  displayName: string | null;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  invitedBy: string | null;
}

export interface TeamActivityEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorEmail: string | null;
  createdAt: string;
  /** Stored as JSON; typed as Json (not unknown) so it can cross the server-function boundary. */
  diff: Json | null;
}

function generateTemporaryPassword(): string {
  // 16 caractères aléatoires + un suffixe qui garantit majuscule, minuscule, chiffre et symbole.
  return `${randomBytes(12).toString("base64url")}aA1!`;
}

async function findAuthUserByEmail(email: string) {
  const target = email.trim().toLowerCase();
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Impossible de lire les comptes : ${error.message}`);
    const found = data.users.find((u) => (u.email ?? "").toLowerCase() === target);
    if (found) return found;
    if (data.users.length < 200) break;
  }
  return null;
}

async function countActiveOwners(): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("admin_users")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "owner")
    .eq("active", true);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function getMemberRow(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("admin_users")
    .select("user_id, role, active, display_name, invited_by, created_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ce membre n'existe pas dans l'équipe.");
  return data;
}

/** Refuse toute action qui retirerait le dernier propriétaire actif. */
async function assertNotLastOwner(userId: string) {
  const row = await getMemberRow(userId);
  if (row.role === "owner" && row.active) {
    const owners = await countActiveOwners();
    if (owners <= 1) {
      throw new Error("Au moins un propriétaire actif est requis. Nommez d'abord un autre propriétaire.");
    }
  }
}

function assertNotSelf(actorId: string, targetId: string, verb: string) {
  if (actorId === targetId) {
    throw new Error(`Vous ne pouvez pas ${verb} votre propre compte. Demandez à un autre propriétaire.`);
  }
}

export async function listTeam(): Promise<TeamMember[]> {
  const { data, error } = await supabaseAdmin
    .from("admin_users")
    .select("user_id, role, active, display_name, invited_by, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const members = await Promise.all(
    rows.map(async (row): Promise<TeamMember> => {
      let email: string | null = null;
      let lastSignInAt: string | null = null;
      try {
        const { data: res } = await supabaseAdmin.auth.admin.getUserById(row.user_id);
        email = res.user?.email ?? null;
        lastSignInAt = res.user?.last_sign_in_at ?? null;
      } catch {
        // Le compte d'authentification manque : la ligne reste visible pour pouvoir la retirer.
      }
      return {
        userId: row.user_id,
        email,
        displayName: row.display_name ?? null,
        role: isAdminRole(row.role) ? row.role : "viewer",
        active: row.active !== false,
        createdAt: row.created_at,
        lastSignInAt,
        invitedBy: row.invited_by ?? null,
      };
    }),
  );
  return members;
}

export async function createTeamMember(params: {
  actorId: string;
  email: string;
  role: AdminRole;
  displayName?: string | null;
  /** Public address of the site, used to build the links in the invitation email. */
  siteUrl: string;
}): Promise<{
  member: TeamMember;
  /** Only returned when the invitation email could not be sent, so the owner can pass it on. */
  temporaryPassword: string | null;
  existingAccount: boolean;
  emailSent: boolean;
}> {
  const email = params.email.trim().toLowerCase();
  const displayName = params.displayName?.trim() || null;

  let existingAccount = false;
  let temporaryPassword: string | null = null;
  let userId: string;

  const found = await findAuthUserByEmail(email);
  if (found) {
    existingAccount = true;
    userId = found.id;
    const { data: already } = await supabaseAdmin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (already) throw new Error("Cette adresse fait déjà partie de l'équipe.");
  } else {
    temporaryPassword = generateTemporaryPassword();
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`Création du compte impossible : ${error?.message ?? "erreur inconnue"}`);
    }
    userId = data.user.id;
  }

  const { error: insertError } = await supabaseAdmin.from("admin_users").insert({
    user_id: userId,
    role: params.role,
    active: true,
    display_name: displayName,
    invited_by: params.actorId,
  });
  if (insertError) {
    // On ne laisse pas un compte orphelin créé pour rien.
    if (!existingAccount) await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => undefined);
    throw new Error(`Ajout à l'équipe impossible : ${insertError.message}`);
  }

  await logAdminAction({
    actorId: params.actorId,
    action: "team.member_added",
    entity: "admin_users",
    entityId: userId,
    diff: { email, role: params.role, existingAccount },
  });

  // Invitation email, sent by the site's own SMTP. A new account gets a link to choose its own
  // password (so no password travels by email); an existing account is only told about its new role.
  const siteUrl = params.siteUrl.replace(/\/$/, "");
  let setPasswordUrl: string | null = null;
  if (!existingAccount) {
    const { data: link } = await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email });
    const token = link?.properties?.hashed_token;
    if (token) setPasswordUrl = `${siteUrl}/admin/reset-password?token_hash=${encodeURIComponent(token)}`;
  }
  const { sendTeamInvitationEmail } = await import("@/lib/mailer.server");
  const invitation = await sendTeamInvitationEmail({
    email,
    displayName,
    roleLabel: ROLE_META[params.role].label,
    roleDescription: ROLE_META[params.role].description,
    setPasswordUrl,
    loginUrl: `${siteUrl}/admin/login`,
  });
  if (!invitation.success) {
    await logAdminAction({
      actorId: params.actorId,
      action: "team.invite_email_failed",
      entity: "admin_users",
      entityId: userId,
      diff: { error: invitation.error ?? "unknown" },
    });
  }

  const row = await getMemberRow(userId);
  return {
    member: {
      userId,
      email,
      displayName,
      role: params.role,
      active: row.active !== false,
      createdAt: row.created_at,
      lastSignInAt: null,
      invitedBy: params.actorId,
    },
    // The password is only revealed when the email failed and a brand-new account needs one.
    temporaryPassword: invitation.success ? null : temporaryPassword,
    existingAccount,
    emailSent: invitation.success,
  };
}

export async function changeTeamRole(params: { actorId: string; userId: string; role: AdminRole }) {
  assertNotSelf(params.actorId, params.userId, "modifier le rôle de");
  const current = await getMemberRow(params.userId);
  if (current.role === params.role) return;
  if (current.role === "owner" && params.role !== "owner") {
    await assertNotLastOwner(params.userId);
  }
  const { error } = await supabaseAdmin
    .from("admin_users")
    .update({ role: params.role })
    .eq("user_id", params.userId);
  if (error) throw new Error(error.message);

  await logAdminAction({
    actorId: params.actorId,
    action: "team.role_changed",
    entity: "admin_users",
    entityId: params.userId,
    diff: { from: current.role, to: params.role },
  });
}

export async function setTeamMemberActive(params: { actorId: string; userId: string; active: boolean }) {
  assertNotSelf(params.actorId, params.userId, params.active ? "réactiver" : "désactiver");
  if (!params.active) await assertNotLastOwner(params.userId);
  const { error } = await supabaseAdmin
    .from("admin_users")
    .update({ active: params.active })
    .eq("user_id", params.userId);
  if (error) throw new Error(error.message);

  await logAdminAction({
    actorId: params.actorId,
    action: params.active ? "team.member_activated" : "team.member_deactivated",
    entity: "admin_users",
    entityId: params.userId,
  });
}

export async function updateTeamDisplayName(params: {
  actorId: string;
  userId: string;
  displayName: string | null;
}) {
  const { error } = await supabaseAdmin
    .from("admin_users")
    .update({ display_name: params.displayName?.trim() || null })
    .eq("user_id", params.userId);
  if (error) throw new Error(error.message);
  await logAdminAction({
    actorId: params.actorId,
    action: "team.name_changed",
    entity: "admin_users",
    entityId: params.userId,
  });
}

/** Retire l'accès au back office. Le compte de connexion n'est pas supprimé. */
export async function removeTeamMember(params: { actorId: string; userId: string }) {
  assertNotSelf(params.actorId, params.userId, "retirer");
  await assertNotLastOwner(params.userId);
  const { error } = await supabaseAdmin.from("admin_users").delete().eq("user_id", params.userId);
  if (error) throw new Error(error.message);
  await logAdminAction({
    actorId: params.actorId,
    action: "team.member_removed",
    entity: "admin_users",
    entityId: params.userId,
  });
}

/** Génère un nouveau mot de passe temporaire, affiché une seule fois au propriétaire. */
export async function resetTeamMemberPassword(params: { actorId: string; userId: string }) {
  assertNotSelf(params.actorId, params.userId, "réinitialiser le mot de passe de");
  await getMemberRow(params.userId);
  const temporaryPassword = generateTemporaryPassword();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(params.userId, {
    password: temporaryPassword,
  });
  if (error) throw new Error(`Réinitialisation impossible : ${error.message}`);
  await logAdminAction({
    actorId: params.actorId,
    action: "team.password_reset",
    entity: "admin_users",
    entityId: params.userId,
  });
  return { temporaryPassword };
}

export async function listTeamActivity(limit = 60): Promise<TeamActivityEntry[]> {
  const { data, error } = await supabaseAdmin
    .from("admin_audit_log")
    .select("id, actor_id, action, entity, entity_id, diff, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 200));
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const actorIds = Array.from(new Set(rows.map((r) => r.actor_id).filter((id): id is string => !!id)));
  const emails = new Map<string, string | null>();
  await Promise.all(
    actorIds.map(async (id) => {
      try {
        const { data: res } = await supabaseAdmin.auth.admin.getUserById(id);
        emails.set(id, res.user?.email ?? null);
      } catch {
        emails.set(id, null);
      }
    }),
  );

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    entity: r.entity,
    entityId: r.entity_id,
    actorEmail: r.actor_id ? (emails.get(r.actor_id) ?? null) : null,
    createdAt: r.created_at,
    diff: r.diff ?? null,
  }));
}
