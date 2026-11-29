import type { GlobeTestimonial } from "@/components/ui/testimonial-globe";
import type { Locale } from "@/i18n/types";

type LocalizedSpecialist = {
  id: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  image: string;
  role: { fr: string; en: string };
  discipline: { fr: string; en: string };
  note: { fr: string; en: string };
};

/**
 * Distributed independent specialists collaborated with across Volka projects.
 * Ordered east to west so the globe rotation advances pins smoothly in spin order.
 */
const SPECIALISTS: LocalizedSpecialist[] = [
  {
    id: "chidi-okafor",
    name: "Chidi Okafor",
    city: "Lagos",
    country: "NG",
    lat: 6.52,
    lng: 3.38,
    image: "/team/chidi.webp",
    role: {
      fr: "Ingénieur Analytics & Tracking",
      en: "Analytics & Tracking Engineer",
    },
    discipline: {
      fr: "Conversion & Mesure",
      en: "Conversion & Measurement",
    },
    note: {
      fr: "Télémétrie première partie, attribution des demandes et tableaux de bord utiles à la décision.",
      en: "First-party tracking, lead attribution, and decision-ready measurement setups.",
    },
  },
  {
    id: "clarisse-houenou",
    name: "Clarisse Houénou",
    city: "Cotonou",
    country: "BJ",
    lat: 6.37,
    lng: 2.39,
    image: "/team/clarisse.webp",
    role: {
      fr: "Designer d'identité & Direction artistique",
      en: "Brand Designer & Art Director",
    },
    discipline: {
      fr: "Perception",
      en: "Perception",
    },
    note: {
      fr: "Identités visuelles sobres, packaging et systèmes graphiques pensés pour être compris au premier regard.",
      en: "Restrained visual identities, packaging systems, and brand architecture built for immediate clarity.",
    },
  },
  {
    id: "nadia-benali",
    name: "Nadia Benali",
    city: "Marseille",
    country: "FR",
    lat: 43.3,
    lng: 5.37,
    image: "/team/nadia.webp",
    role: {
      fr: "Stratège Réseaux Sociaux & Contenu",
      en: "Social Media Strategist",
    },
    discipline: {
      fr: "Acquisition",
      en: "Acquisition",
    },
    note: {
      fr: "Lignes éditoriales et contenus courts reliés à des points d'entrée concrets plutôt qu'à des vues sans suite.",
      en: "Editorial direction and short-form distribution wired to real conversion paths rather than vanity reach.",
    },
  },
  {
    id: "lotte-van-dijk",
    name: "Lotte van Dijk",
    city: "Utrecht",
    country: "NL",
    lat: 52.09,
    lng: 5.12,
    image: "/team/lotte.webp",
    role: {
      fr: "Ingénieure Automatisation & Intégrations",
      en: "Automation & Workflow Engineer",
    },
    discipline: {
      fr: "Automatisation",
      en: "Automation",
    },
    note: {
      fr: "Connexion fiable entre formulaires, messageries, CRM et notifications internes sans ressaisie.",
      en: "Reliable bridges between web intake, messaging channels, CRMs, and team alerts.",
    },
  },
  {
    id: "thomas-delacroix",
    name: "Thomas Delacroix",
    city: "Lyon",
    country: "FR",
    lat: 45.76,
    lng: 4.84,
    image: "/team/thomas.webp",
    role: {
      fr: "Développeur Web Full-Stack",
      en: "Full-Stack Web Developer",
    },
    discipline: {
      fr: "Conversion",
      en: "Conversion",
    },
    note: {
      fr: "Sites rapides, sobres et accessibles conçus pour tenir sur réseau mobile comme sur grand écran.",
      en: "Fast, accessible web platforms engineered to convert cleanly on patchy mobile connections and desktop alike.",
    },
  },
  {
    id: "hannah-gallagher",
    name: "Hannah Gallagher",
    city: "Manchester",
    country: "GB",
    lat: 53.48,
    lng: -2.24,
    image: "/team/hannah.webp",
    role: {
      fr: "Conceptrice-rédactrice Conversion",
      en: "Conversion Copywriter",
    },
    discipline: {
      fr: "Perception & Conversion",
      en: "Perception & Conversion",
    },
    note: {
      fr: "Messages sans jargon qui aident le visiteur à comprendre l'offre et passer à l'étape suivante.",
      en: "Plain, direct messaging that helps visitors grasp the value and act without friction.",
    },
  },
  {
    id: "kouassi-nguessan",
    name: "Kouassi N'Guessan",
    city: "Abidjan",
    country: "CI",
    lat: 5.36,
    lng: -4.01,
    image: "/team/kouassi.webp",
    role: {
      fr: "Architecte CRM & Suivi Commercial",
      en: "CRM & Sales Systems Architect",
    },
    discipline: {
      fr: "Ventes",
      en: "Sales",
    },
    note: {
      fr: "Pipelines clairs, qualification des prospects et routines de relance adaptées au terrain WhatsApp et e-mail.",
      en: "Structured sales pipelines, lead qualification, and follow-up cadences tailored to WhatsApp and email.",
    },
  },
  {
    id: "amara-diallo",
    name: "Amara Diallo",
    city: "Dakar",
    country: "SN",
    lat: 14.72,
    lng: -17.47,
    image: "/team/amara.webp",
    role: {
      fr: "Stratège Acquisition Payante",
      en: "Paid Media Strategist",
    },
    discipline: {
      fr: "Acquisition",
      en: "Acquisition",
    },
    note: {
      fr: "Campagnes Meta et TikTok ciblées sur la qualité des opportunités générées, pas sur le volume brut de clics.",
      en: "Meta and TikTok campaigns focused on qualified enquiry quality rather than raw click volume.",
    },
  },
  {
    id: "mateus-oliveira",
    name: "Mateus Oliveira",
    city: "São Paulo",
    country: "BR",
    lat: -23.55,
    lng: -46.63,
    image: "/team/mateus.webp",
    role: {
      fr: "Designer Produit & Interfaces",
      en: "Product & UI Designer",
    },
    discipline: {
      fr: "Conversion",
      en: "Conversion",
    },
    note: {
      fr: "Systèmes d'interface précis, parcours d'onboarding fluides et maquettes prêtes pour l'intégration.",
      en: "Clean design systems, friction-free onboarding flows, and production-ready interface handoffs.",
    },
  },
  {
    id: "hamza-malik",
    name: "Hamza Malik",
    city: "Lahore",
    country: "PK",
    lat: 31.55,
    lng: 74.34,
    image: "/team/hamza.webp",
    role: {
      fr: "Développeur Back-end & API",
      en: "Back-end & API Developer",
    },
    discipline: {
      fr: "Conversion",
      en: "Conversion",
    },
    note: {
      fr: "Formulaires, paiements et API fiables derrière chaque site, avec des temps de réponse tenus.",
      en: "Dependable forms, payments, and APIs behind every site, built to stay fast under load.",
    },
  },
  {
    id: "arjun-nair",
    name: "Arjun Nair",
    city: "Bengaluru",
    country: "IN",
    lat: 12.97,
    lng: 77.59,
    image: "/team/arjun.webp",
    role: {
      fr: "Développeur Front-end",
      en: "Front-end Developer",
    },
    discipline: {
      fr: "Conversion",
      en: "Conversion",
    },
    note: {
      fr: "Interfaces rapides et accessibles, fidèles aux maquettes et légères sur mobile.",
      en: "Fast, accessible interfaces that match the design and stay light on mobile.",
    },
  },
  {
    id: "prisca-mba",
    name: "Prisca Mba",
    city: "Libreville",
    country: "GA",
    lat: 0.39,
    lng: 9.45,
    image: "/team/prisca.webp",
    role: {
      fr: "Responsable Ventes, clients francophones",
      en: "Sales Lead, French-speaking clients",
    },
    discipline: {
      fr: "Ventes",
      en: "Sales",
    },
    note: {
      fr: "Premier contact des clients francophones : cadrage du besoin, devis et suivi jusqu'au démarrage.",
      en: "First point of contact for French-speaking clients, from scoping to quote to project kickoff.",
    },
  },
  {
    id: "taylor-brooks",
    name: "Taylor Brooks",
    city: "Los Angeles",
    country: "US",
    lat: 34.05,
    lng: -118.24,
    image: "/team/taylor.webp",
    role: {
      fr: "Responsable Ventes, clients anglophones",
      en: "Sales Lead, English-speaking clients",
    },
    discipline: {
      fr: "Ventes",
      en: "Sales",
    },
    note: {
      fr: "Premier contact des clients anglophones : cadrage du besoin, devis et suivi jusqu'au démarrage.",
      en: "First point of contact for English-speaking clients, from scoping to quote to project kickoff.",
    },
  },
];

/** Only the first name is ever shown on the site. */
function firstNameOf(fullName: string) {
  return fullName.split(" ")[0] ?? fullName;
}

/**
 * Pins for the globe. An empty `quote` makes the card show just a portrait,
 * a first name and the role (the post), nothing else.
 */
export function getStudioSpecialists(locale: Locale): GlobeTestimonial[] {
  // East to west, so the globe's rotation reaches the pins in spin order.
  return [...SPECIALISTS].sort((a, b) => b.lng - a.lng).map((s) => ({
    id: s.id,
    name: firstNameOf(s.name),
    role: s.role[locale],
    city: s.city,
    country: s.country,
    lat: s.lat,
    lng: s.lng,
    image: s.image,
    quote: "",
  }));
}

export type StudioNeedId = "visibility" | "enquiries" | "sales";

export const STUDIO_NEED_IDS: StudioNeedId[] = ["visibility", "enquiries", "sales"];

/** Who joins a project for each need. Edit the ids to change a team. */
const TEAMS: Record<StudioNeedId, string[]> = {
  visibility: ["clarisse-houenou", "nadia-benali", "amara-diallo", "hannah-gallagher"],
  enquiries: ["thomas-delacroix", "mateus-oliveira", "hannah-gallagher", "chidi-okafor"],
  sales: ["kouassi-nguessan", "lotte-van-dijk", "chidi-okafor"],
};

export type StudioTeamMember = {
  id: string;
  firstName: string;
  role: string;
  image: string;
};

export function getStudioTeam(need: StudioNeedId, locale: Locale): StudioTeamMember[] {
  return TEAMS[need].flatMap((id) => {
    const s = SPECIALISTS.find((candidate) => candidate.id === id);
    return s
      ? [{ id: s.id, firstName: firstNameOf(s.name), role: s.role[locale], image: s.image }]
      : [];
  });
}
