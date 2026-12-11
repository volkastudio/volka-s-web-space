/**
 * Rôles et permissions du back office.
 *
 * Fichier pur (aucun import serveur) : utilisé par le middleware serveur (qui décide vraiment),
 * par le menu et par les pages (qui ne font que masquer ce qui n'est pas accessible).
 * Un nouveau rôle = une ligne dans ROLE_PERMISSIONS + une entrée dans ROLE_META.
 */

export const ADMIN_ROLES = ["owner", "admin", "sales", "editor", "viewer"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_PERMISSIONS = [
  "dashboard.view",
  "analytics.view",
  "content.manage",
  "media.manage",
  "inquiries.manage",
  "audits.manage",
  "sales.manage",
  "outreach.manage",
  "mail.use",
  "mail.settings",
  "site.manage",
  "integrations.manage",
  "security.view",
  "team.manage",
] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const PERMISSION_META: Record<AdminPermission, { label: string; description: string }> = {
  "dashboard.view": {
    label: "Tableau de bord",
    description: "Voir l'accueil du back office.",
  },
  "analytics.view": {
    label: "Statistiques",
    description: "Consulter les statistiques du site et des pages produit.",
  },
  "content.manage": {
    label: "Contenu éditorial",
    description: "Créer, modifier, publier et supprimer les études de cas et les articles du journal.",
  },
  "media.manage": {
    label: "Médiathèque",
    description: "Envoyer, renommer et supprimer des fichiers.",
  },
  "inquiries.manage": {
    label: "Briefs clients",
    description: "Lire et traiter les briefs reçus, suivre le pipeline.",
  },
  "audits.manage": {
    label: "Audits",
    description: "Traiter les demandes d'audit et publier les rapports.",
  },
  "sales.manage": {
    label: "Outils & ventes",
    description: "Pages produit, acheteurs, séquences email, contacts collectés.",
  },
  "outreach.manage": {
    label: "Prospection",
    description: "Fichier prospects, campagnes, imports, règles de conformité.",
  },
  "mail.use": {
    label: "Messagerie",
    description: "Lire la boîte de réception et répondre aux emails.",
  },
  "mail.settings": {
    label: "Réglages mail",
    description: "Boîtes d'envoi, mots de passe, signatures et modèles.",
  },
  "site.manage": {
    label: "Réglages du site",
    description: "Apparence, réseaux, contact, suivi et réglages des audits.",
  },
  "integrations.manage": {
    label: "Intégrations",
    description: "Instagram et opérations techniques sur les statistiques.",
  },
  "security.view": {
    label: "Santé & sécurité",
    description: "Journal de sécurité et contrôles de santé du site.",
  },
  "team.manage": {
    label: "Équipe",
    description: "Inviter des admins, changer leurs rôles, les désactiver.",
  },
};

export const ROLE_META: Record<AdminRole, { label: string; description: string }> = {
  owner: {
    label: "Propriétaire",
    description: "Accès complet, y compris la gestion de l'équipe. Au moins un propriétaire actif est toujours requis.",
  },
  admin: {
    label: "Administrateur",
    description: "Accès complet au back office, sauf la gestion de l'équipe.",
  },
  sales: {
    label: "Commercial",
    description: "Briefs, prospection, messagerie, outils et ventes, statistiques.",
  },
  editor: {
    label: "Rédacteur",
    description: "Études de cas, journal, médiathèque, briefs et audits.",
  },
  viewer: {
    label: "Lecteur",
    description: "Lecture seule : tableau de bord et statistiques.",
  },
};

const ALL_PERMISSIONS: readonly AdminPermission[] = ADMIN_PERMISSIONS;

export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS.filter((p) => p !== "team.manage"),
  sales: [
    "dashboard.view",
    "analytics.view",
    "inquiries.manage",
    "sales.manage",
    "outreach.manage",
    "mail.use",
  ],
  editor: [
    "dashboard.view",
    "analytics.view",
    "content.manage",
    "media.manage",
    "inquiries.manage",
    "audits.manage",
  ],
  viewer: ["dashboard.view", "analytics.view"],
};

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

export function roleHasPermission(role: AdminRole | null | undefined, permission: AdminPermission) {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Vrai si le rôle possède au moins une des permissions demandées. */
export function roleHasAnyPermission(
  role: AdminRole | null | undefined,
  permissions: readonly AdminPermission[],
) {
  return permissions.some((p) => roleHasPermission(role, p));
}

/**
 * Permission requise pour ouvrir une page, par préfixe d'adresse (le plus long gagne).
 * Les pages absentes de la liste restent ouvertes à tout admin actif.
 */
export const ROUTE_PERMISSIONS: ReadonlyArray<{
  prefix: string;
  permissions: readonly AdminPermission[];
}> = [
  { prefix: "/admin/insights", permissions: ["analytics.view"] },
  { prefix: "/admin/cases", permissions: ["content.manage"] },
  { prefix: "/admin/posts", permissions: ["content.manage"] },
  { prefix: "/admin/media", permissions: ["media.manage"] },
  { prefix: "/admin/inquiries", permissions: ["inquiries.manage"] },
  { prefix: "/admin/audits", permissions: ["audits.manage"] },
  { prefix: "/admin/sales/analytics", permissions: ["analytics.view", "sales.manage"] },
  { prefix: "/admin/sales", permissions: ["sales.manage"] },
  { prefix: "/admin/outreach", permissions: ["outreach.manage"] },
  { prefix: "/admin/prospects", permissions: ["outreach.manage"] },
  { prefix: "/admin/mail-settings", permissions: ["mail.settings"] },
  { prefix: "/admin/mail", permissions: ["mail.use"] },
  { prefix: "/admin/appearance", permissions: ["site.manage"] },
  { prefix: "/admin/socials", permissions: ["site.manage"] },
  { prefix: "/admin/integrations", permissions: ["site.manage"] },
  { prefix: "/admin/instagram", permissions: ["integrations.manage"] },
  { prefix: "/admin/health", permissions: ["security.view"] },
  { prefix: "/admin/team", permissions: ["team.manage"] },
];

export function permissionsForPath(pathname: string): readonly AdminPermission[] | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  let best: { prefix: string; permissions: readonly AdminPermission[] } | null = null;
  for (const rule of ROUTE_PERMISSIONS) {
    if (clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)) {
      if (!best || rule.prefix.length > best.prefix.length) best = rule;
    }
  }
  return best ? best.permissions : null;
}
