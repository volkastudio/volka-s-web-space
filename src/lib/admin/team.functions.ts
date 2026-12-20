import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireTeamAuth } from "@/integrations/supabase/admin-middleware";
import { ADMIN_ROLES } from "./permissions";
import type { TeamActivityEntry, TeamMember } from "./team.server";

// Server functions only: the logic (and the service-role client) lives in team.server.ts,
// loaded on demand so it never reaches the browser bundle.

const roleSchema = z.enum(ADMIN_ROLES);
const userIdSchema = z.object({ userId: z.string().uuid() });

export const listAdminTeam = createServerFn({ method: "GET" })
  .middleware([requireTeamAuth])
  .handler(async (): Promise<TeamMember[]> => {
    const { listTeam } = await import("./team.server");
    return listTeam();
  });

export const listAdminTeamActivity = createServerFn({ method: "GET" })
  .middleware([requireTeamAuth])
  .handler(async (): Promise<TeamActivityEntry[]> => {
    const { listTeamActivity } = await import("./team.server");
    return listTeamActivity(60);
  });

export const addAdminTeamMember = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { email: string; role: string; displayName?: string }) =>
    z
      .object({
        email: z.string().trim().email("Adresse email invalide."),
        role: roleSchema,
        displayName: z.string().trim().max(80).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const [{ createTeamMember }, { getRequest }] = await Promise.all([
      import("./team.server"),
      import("@tanstack/react-start/server"),
    ]);
    const siteUrl = process.env["SITE_URL"] || new URL(getRequest().url).origin;
    return createTeamMember({
      actorId: context.userId,
      email: data.email,
      role: data.role,
      displayName: data.displayName ?? null,
      siteUrl,
    });
  });

export const changeAdminTeamRole = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { userId: string; role: string }) =>
    userIdSchema.extend({ role: roleSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { changeTeamRole } = await import("./team.server");
    await changeTeamRole({ actorId: context.userId, userId: data.userId, role: data.role });
    return { ok: true as const };
  });

export const setAdminTeamMemberActive = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { userId: string; active: boolean }) =>
    userIdSchema.extend({ active: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { setTeamMemberActive } = await import("./team.server");
    await setTeamMemberActive({ actorId: context.userId, userId: data.userId, active: data.active });
    return { ok: true as const };
  });

export const renameAdminTeamMember = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { userId: string; displayName: string }) =>
    userIdSchema.extend({ displayName: z.string().trim().max(80) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { updateTeamDisplayName } = await import("./team.server");
    await updateTeamDisplayName({
      actorId: context.userId,
      userId: data.userId,
      displayName: data.displayName,
    });
    return { ok: true as const };
  });

export const removeAdminTeamMember = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { userId: string }) => userIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { removeTeamMember } = await import("./team.server");
    await removeTeamMember({ actorId: context.userId, userId: data.userId });
    return { ok: true as const };
  });

export const resetAdminTeamPassword = createServerFn({ method: "POST" })
  .middleware([requireTeamAuth])
  .validator((data: { userId: string }) => userIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { resetTeamMemberPassword } = await import("./team.server");
    return resetTeamMemberPassword({ actorId: context.userId, userId: data.userId });
  });
