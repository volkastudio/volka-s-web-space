import { describe, expect, it } from "vitest";
import {
  ADMIN_PERMISSIONS,
  ADMIN_ROLES,
  PERMISSION_META,
  ROLE_META,
  ROLE_PERMISSIONS,
  permissionsForPath,
  roleHasAnyPermission,
  roleHasPermission,
} from "./permissions";

describe("Admin roles and permissions matrix", () => {
  it("gives the owner every permission and the admin every one except team management", () => {
    for (const p of ADMIN_PERMISSIONS) expect(roleHasPermission("owner", p)).toBe(true);
    for (const p of ADMIN_PERMISSIONS) {
      expect(roleHasPermission("admin", p)).toBe(p !== "team.manage");
    }
  });

  it("only lets the owner manage the team", () => {
    for (const role of ADMIN_ROLES) {
      expect(roleHasPermission(role, "team.manage")).toBe(role === "owner");
    }
  });

  it("keeps the viewer read-only and the editor away from sales, outreach, mail and settings", () => {
    expect(ROLE_PERMISSIONS.viewer).toEqual(["dashboard.view", "analytics.view"]);
    for (const p of ["sales.manage", "outreach.manage", "mail.use", "mail.settings", "site.manage"] as const) {
      expect(roleHasPermission("editor", p)).toBe(false);
    }
    expect(roleHasPermission("sales", "content.manage")).toBe(false);
    expect(roleHasPermission("sales", "mail.settings")).toBe(false);
  });

  it("fails closed on a missing role", () => {
    expect(roleHasPermission(null, "dashboard.view")).toBe(false);
    expect(roleHasAnyPermission(undefined, ["dashboard.view"])).toBe(false);
  });

  it("documents every role and permission", () => {
    for (const role of ADMIN_ROLES) expect(ROLE_META[role].label.length).toBeGreaterThan(0);
    for (const p of ADMIN_PERMISSIONS) expect(PERMISSION_META[p].label.length).toBeGreaterThan(0);
  });

  it("resolves the permission of a page with the longest prefix", () => {
    expect(permissionsForPath("/admin/sales/analytics")).toEqual(["analytics.view", "sales.manage"]);
    expect(permissionsForPath("/admin/sales/buyers")).toEqual(["sales.manage"]);
    expect(permissionsForPath("/admin/mail-settings")).toEqual(["mail.settings"]);
    expect(permissionsForPath("/admin/mail")).toEqual(["mail.use"]);
    expect(permissionsForPath("/admin/team/")).toEqual(["team.manage"]);
    expect(permissionsForPath("/admin")).toBeNull();
    expect(permissionsForPath("/admin/account")).toBeNull();
  });
});
