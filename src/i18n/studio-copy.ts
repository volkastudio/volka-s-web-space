import type { Locale } from "./types";

/** The three goals a visitor could pick on the (removed) /studio page. */
type StudioNeedId = "visibility" | "enquiries" | "sales";

/**
 * Copy for the /studio page (everything except the meta tags, the globe's
 * button labels and the closing footer call to action, which still come from
 * `t.studioPage`). Kept short on purpose: this page shows the people, it does
 * not repeat what the other pages already say.
 */
export type StudioCopy = {
  heroTitle: string;
  heroIntro: string;
  globeHeading: string;
  globeCaption: string;
  teamTitle: string;
  teamIntro: string;
  teamLead: string;
  needs: Record<StudioNeedId, string>;
  standardTitle: string;
  standardIntro: string;
  standards: { title: string; body: string }[];
};

export const studioCopy: Record<Locale, StudioCopy> = {
  fr: {
    heroTitle: "Les meilleurs indépendants du monde, réunis autour de votre projet.",
    heroIntro:
      "Stratèges, designers, développeurs, spécialistes de l'acquisition et des ventes : pour chaque projet, nous réunissons ceux qui conviennent.",
    globeHeading: "Les profils que nous réunissons.",
    globeCaption: "Chaque projet fait appel à ceux dont il a besoin.",
    teamTitle: "Votre équipe, composée pour vous.",
    teamIntro: "Choisissez ce que vous voulez améliorer.",
    teamLead: "Volka coordonne l'équipe.",
    needs: {
      visibility: "Me faire connaître",
      enquiries: "Obtenir plus de demandes",
      sales: "Mieux suivre mes ventes",
    },
    standardTitle: "Triés sur le volet.",
    standardIntro: "Ce que nous attendons de chaque professionnel qui rejoint un projet.",
    standards: [
      {
        title: "Un travail qu'ils peuvent montrer.",
        body: "Des réalisations réelles, examinées avant de commencer.",
      },
      {
        title: "Des explications simples.",
        body: "Chaque choix expliqué, sans jargon.",
      },
      {
        title: "Une parole tenue.",
        body: "Des délais respectés, des problèmes signalés tôt.",
      },
      {
        title: "Le sens du client.",
        body: "Ils travaillent pour votre entreprise, pas pour leur portfolio.",
      },
    ],
  },
  en: {
    heroTitle: "The world's best independents, brought together around your project.",
    heroIntro:
      "Strategists, designers, developers, acquisition and sales specialists: for each project, we bring together the ones who fit.",
    globeHeading: "The profiles we bring together.",
    globeCaption: "Each project calls on the ones it needs.",
    teamTitle: "Your team, put together for you.",
    teamIntro: "Pick what you want to improve.",
    teamLead: "Volka coordinates the team.",
    needs: {
      visibility: "Get known",
      enquiries: "Get more enquiries",
      sales: "Follow up sales better",
    },
    standardTitle: "Hand-picked.",
    standardIntro: "What we expect from every professional who joins a project.",
    standards: [
      {
        title: "Work they can show.",
        body: "Real projects, examined before we start.",
      },
      {
        title: "Plain explanations.",
        body: "Every choice explained, without jargon.",
      },
      {
        title: "Their word, kept.",
        body: "Deadlines met, problems flagged early.",
      },
      {
        title: "A client-first mindset.",
        body: "They work for your business, not their portfolio.",
      },
    ],
  },
};
