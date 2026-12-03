/**
 * Single source of truth for the five pillar pages (/approche/<slug>).
 *
 * The same five pillars appear on the home page (src/i18n/*.ts → services.items). The order here is
 * the order of the pillars: each page links to the one before it and the one after it.
 * Edit the wording here; the layout lives in src/routes/approche.$slug.tsx and src/components/pillar/.
 *
 * Wording rules: plain words, no promises of results, no invented figures. Prices are never written
 * here: they come from src/data/offers.ts so there is one place to change them.
 */

export type PillarSlug = "perception" | "acquisition" | "conversion" | "ventes" | "automatisation";

export type PillarCopy = {
  /** Short name used in navigation and breadcrumbs. */
  name: string;
  /** The question shown as the page title: the same one as on the home page. */
  question: string;
  /** One sentence under the title. */
  intro: string;
  metaTitle: string;
  metaDescription: string;
  /** "Do you recognise this?" — four symptoms, written the way a client would say them. */
  symptoms: string[];
  /** What Volka does: four actions. */
  actions: { title: string; text: string }[];
  /** What the client receives: four concrete deliverables. */
  deliverables: { title: string; text: string }[];
  /** How this pillar depends on the one before it. Null for the first pillar. */
  upstream: string | null;
  /** What the next pillar does with this one's work. */
  downstream: string | null;
  /** Three questions specific to this pillar (a common fourth one is added by the page). */
  faq: { q: string; a: string }[];
  /** Headline of the closing block. */
  closing: string;
};

export type Pillar = {
  slug: PillarSlug;
  /** "01" … "05", matching the home page. */
  index: string;
  upstreamSlug: PillarSlug | null;
  downstreamSlug: PillarSlug | null;
  /**
   * Offer slugs (see src/data/offers.ts) recommended by the symptom check:
   * `few` when one or two symptoms ring true, `many` when three or four do.
   */
  offerFit: { few: string; many: string };
  /** Position of the matching answer in PRIMARY_GOALS on /start, so the form opens pre-answered. */
  startGoalIndex: number;
  copy: { fr: PillarCopy; en: PillarCopy };
};

const OFFER_SINGLE = "resoudre-un-probleme-precis";
const OFFER_SYSTEM = "construire-un-systeme-de-croissance-coherent";
const OFFER_ONGOING = "faire-progresser-le-systeme-dans-la-duree";

export const pillars: Pillar[] = [
  // ───────────────────────── 01 · Perception ─────────────────────────
  {
    slug: "perception",
    index: "01",
    upstreamSlug: null,
    downstreamSlug: "acquisition",
    offerFit: { few: OFFER_SINGLE, many: OFFER_SYSTEM },
    startGoalIndex: 0,
    copy: {
      fr: {
        name: "Perception",
        question: "Vos clients voient-ils la qualité de votre travail ?",
        intro:
          "Votre travail est bon, mais votre image ne le dit pas encore. Nous clarifions ce que vous apportez et nous le rendons visible, partout, de la même façon.",
        metaTitle: "Perception : positionnement et image de marque | Volka Studio",
        metaDescription:
          "Faire comprendre la valeur de votre entreprise : positionnement, message, identité de marque et cohérence entre votre site, vos réseaux et vos documents.",
        symptoms: [
          "Vos clients comparent votre prix sans comprendre votre valeur.",
          "Votre site, vos réseaux et vos documents ne semblent pas venir de la même entreprise.",
          "Vous expliquez votre métier de trois façons différentes selon la personne en face.",
          "Des concurrents moins bons que vous paraissent plus sérieux.",
        ],
        actions: [
          {
            title: "Positionnement",
            text: "Nous précisons à qui vous vous adressez, ce que vous apportez de différent et pourquoi on devrait vous choisir.",
          },
          {
            title: "Message",
            text: "Une phrase d'accroche et quelques messages clés, écrits pour être compris en dix secondes.",
          },
          {
            title: "Identité de marque",
            text: "Logo, couleurs, typographies et ton réunis dans un cadre simple à appliquer.",
          },
          {
            title: "Cohérence",
            text: "Nous alignons votre site, vos profils, vos présentations et vos documents commerciaux sur ce même cadre.",
          },
        ],
        deliverables: [
          {
            title: "Un positionnement écrit",
            text: "Une à deux pages : votre cible, votre promesse, vos preuves, et ce que vous ne faites pas.",
          },
          {
            title: "Vos messages clés",
            text: "Les phrases à reprendre partout, avec des exemples pour votre site et vos présentations.",
          },
          {
            title: "Une identité utilisable",
            text: "Logo, palette, typographies et exemples d'usage, livrés dans les formats dont vous avez besoin.",
          },
          {
            title: "Un guide d'application court",
            text: "Pour que votre équipe et vos prestataires appliquent le cadre sans nous.",
          },
        ],
        upstream: null,
        downstream:
          "Une fois votre valeur claire, l'Acquisition peut attirer les bonnes personnes avec un message qui tient.",
        faq: [
          {
            q: "Faut-il refaire tout mon logo ?",
            a: "Pas forcément. Nous gardons ce qui fonctionne et ne changeons que ce qui vous dessert. Le positionnement passe avant l'habillage.",
          },
          {
            q: "Combien de temps cela prend-il ?",
            a: "Cela dépend du périmètre. Un point précis se traite vite, une identité complète demande plus de temps. Le calendrier est indiqué avant de commencer.",
          },
          {
            q: "Mes équipes et mes prestataires pourront-ils reprendre le travail ?",
            a: "Oui. Les livrables sont conçus pour être utilisés par vos équipes, votre imprimeur ou votre développeur sans nous.",
          },
        ],
        closing: "Que vos clients voient enfin votre vrai niveau.",
      },
      en: {
        name: "Perception",
        question: "Do your clients see the quality of your work?",
        intro:
          "Your work is good, but your image doesn't say so yet. We clarify what you bring and make it visible everywhere, the same way.",
        metaTitle: "Perception: positioning and brand identity | Volka Studio",
        metaDescription:
          "Make the value of your business understood: positioning, messaging, brand identity, and consistency across your website, social profiles, and documents.",
        symptoms: [
          "Clients compare your price without understanding your value.",
          "Your website, social profiles, and documents don't look like they come from the same company.",
          "You explain what you do in three different ways depending on who is in front of you.",
          "Competitors who are less good than you look more serious.",
        ],
        actions: [
          {
            title: "Positioning",
            text: "We define who you speak to, what you bring that is different, and why someone should choose you.",
          },
          {
            title: "Messaging",
            text: "A headline and a few key messages, written to be understood in ten seconds.",
          },
          {
            title: "Brand identity",
            text: "Logo, colours, typefaces, and tone, gathered in a simple framework that is easy to apply.",
          },
          {
            title: "Consistency",
            text: "We align your website, profiles, presentations, and sales documents with that same framework.",
          },
        ],
        deliverables: [
          {
            title: "A written positioning",
            text: "One to two pages: your audience, your promise, your proof, and what you don't do.",
          },
          {
            title: "Your key messages",
            text: "The lines to reuse everywhere, with examples for your website and presentations.",
          },
          {
            title: "A usable identity",
            text: "Logo, palette, typefaces, and usage examples, delivered in the formats you need.",
          },
          {
            title: "A short application guide",
            text: "So your team and suppliers can apply the framework without us.",
          },
        ],
        upstream: null,
        downstream:
          "Once your value is clear, Acquisition can attract the right people with a message that holds.",
        faq: [
          {
            q: "Do I need to redo my whole logo?",
            a: "Not necessarily. We keep what works and only change what holds you back. Positioning comes before styling.",
          },
          {
            q: "How long does it take?",
            a: "It depends on the scope. A single point is quick; a full identity takes longer. The schedule is stated before we start.",
          },
          {
            q: "Can my team and suppliers take over the work?",
            a: "Yes. The deliverables are made to be used by your team, your printer, or your developer without us.",
          },
        ],
        closing: "Let your clients finally see your real level.",
      },
    },
  },

  // ───────────────────────── 02 · Acquisition ─────────────────────────
  {
    slug: "acquisition",
    index: "02",
    upstreamSlug: "perception",
    downstreamSlug: "conversion",
    offerFit: { few: OFFER_SINGLE, many: OFFER_ONGOING },
    startGoalIndex: 1,
    copy: {
      fr: {
        name: "Acquisition",
        question: "Les bonnes personnes vous trouvent-elles ?",
        intro:
          "Plus de visibilité ne sert à rien si elle n'attire pas ceux qui peuvent acheter. Nous attirons l'attention des personnes qui ont une vraie raison de devenir vos clients.",
        metaTitle: "Acquisition : contenu, réseaux sociaux et campagnes | Volka Studio",
        metaDescription:
          "Attirer les bonnes personnes : stratégie de contenu, réseaux sociaux, campagnes ciblées et mesure claire de ce qui amène des demandes.",
        symptoms: [
          "Vous publiez régulièrement, mais peu de gens qui comptent réagissent.",
          "Vos campagnes apportent des clics, rarement des demandes.",
          "Vous ne savez pas d'où viennent vos meilleurs clients.",
          "Vous dépendez presque uniquement du bouche-à-oreille.",
        ],
        actions: [
          {
            title: "Stratégie de contenu",
            text: "Les sujets, formats et rythmes choisis selon ce que vos clients cherchent vraiment.",
          },
          {
            title: "Réseaux sociaux",
            text: "Les canaux où se trouvent vos clients, pas tous les canaux.",
          },
          {
            title: "Campagnes ciblées",
            text: "Des campagnes payantes cadrées sur une audience précise, avec un budget fixé à l'avance.",
          },
          {
            title: "Mesure",
            text: "Un suivi simple : d'où viennent les visites, les demandes et les clients.",
          },
        ],
        deliverables: [
          {
            title: "Un plan de contenu",
            text: "Un calendrier par canal sur plusieurs semaines, avec des sujets validés avec vous.",
          },
          {
            title: "Des campagnes en place",
            text: "Audiences, annonces et budgets configurés, avec le suivi des demandes branché.",
          },
          {
            title: "Un tableau de suivi",
            text: "Les visites, les demandes et leur origine, lisibles en une page.",
          },
          {
            title: "Un bilan commenté",
            text: "Ce qui a fonctionné, ce qui a coûté sans rien rapporter, et les décisions à prendre.",
          },
        ],
        upstream:
          "Sans message clair, les campagnes attirent des curieux plutôt que des clients. C'est pourquoi la Perception passe en premier.",
        downstream:
          "Ces visites ne valent que si votre site donne envie d'écrire. C'est le rôle de la Conversion.",
        faq: [
          {
            q: "Gérez-vous mon budget publicitaire ?",
            a: "Le budget reste le vôtre et se règle directement à la plateforme. Nous le fixons avec vous, le répartissons et le suivons.",
          },
          {
            q: "Dois-je être présent sur tous les réseaux ?",
            a: "Non. Nous retenons un ou deux canaux où vos clients sont réellement présents, et nous les travaillons bien.",
          },
          {
            q: "Quand verra-t-on des résultats ?",
            a: "Les campagnes donnent leurs premiers signaux en quelques semaines, le contenu demande plus de régularité. Nous ne promettons pas de chiffre : nous mesurons et nous ajustons.",
          },
        ],
        closing: "Attirez ceux qui ont une vraie raison de vous choisir.",
      },
      en: {
        name: "Acquisition",
        question: "Can the right people find you?",
        intro:
          "More visibility is pointless if it doesn't reach people who can buy. We attract the attention of people with a real reason to become your clients.",
        metaTitle: "Acquisition: content, social media, and campaigns | Volka Studio",
        metaDescription:
          "Attract the right people: content strategy, social media, targeted campaigns, and clear measurement of what brings in enquiries.",
        symptoms: [
          "You post regularly, but few of the people who matter react.",
          "Your campaigns bring clicks, rarely enquiries.",
          "You don't know where your best clients come from.",
          "You rely almost entirely on word of mouth.",
        ],
        actions: [
          {
            title: "Content strategy",
            text: "Topics, formats, and rhythm chosen from what your clients actually look for.",
          },
          {
            title: "Social media",
            text: "The channels where your clients are, not every channel.",
          },
          {
            title: "Targeted campaigns",
            text: "Paid campaigns built around a precise audience, with a budget set in advance.",
          },
          {
            title: "Measurement",
            text: "Simple tracking: where visits, enquiries, and clients come from.",
          },
        ],
        deliverables: [
          {
            title: "A content plan",
            text: "A calendar per channel over several weeks, with topics agreed with you.",
          },
          {
            title: "Campaigns in place",
            text: "Audiences, ads, and budgets set up, with enquiry tracking connected.",
          },
          {
            title: "A tracking page",
            text: "Visits, enquiries, and where they came from, readable on one page.",
          },
          {
            title: "A commented review",
            text: "What worked, what cost money without returning anything, and the decisions to make.",
          },
        ],
        upstream:
          "Without a clear message, campaigns attract the curious rather than clients. That is why Perception comes first.",
        downstream:
          "Those visits are only worth something if your website makes people want to write. That is Conversion's job.",
        faq: [
          {
            q: "Do you manage my advertising budget?",
            a: "The budget stays yours and is paid directly to the platform. We set it with you, split it, and follow it.",
          },
          {
            q: "Do I need to be on every social network?",
            a: "No. We pick one or two channels where your clients really are, and work them well.",
          },
          {
            q: "When will we see results?",
            a: "Campaigns give first signals within weeks; content takes more consistency. We don't promise a figure: we measure and adjust.",
          },
        ],
        closing: "Reach the people with a real reason to choose you.",
      },
    },
  },

  // ───────────────────────── 03 · Conversion ─────────────────────────
  {
    slug: "conversion",
    index: "03",
    upstreamSlug: "acquisition",
    downstreamSlug: "ventes",
    offerFit: { few: OFFER_SINGLE, many: OFFER_SYSTEM },
    startGoalIndex: 2,
    copy: {
      fr: {
        name: "Conversion",
        question: "Vos visiteurs vous contactent-ils vraiment ?",
        intro:
          "Des visites sans demandes, c'est une page qui n'a pas dit quoi faire ensuite. Nous transformons l'intérêt en une étape claire : une demande, un rendez-vous, une opportunité.",
        metaTitle: "Conversion : site web, pages et parcours client | Volka Studio",
        metaDescription:
          "Transformer l'intérêt en demandes : site d'autorité, pages de conversion, parcours client et capture de demandes qualifiées.",
        symptoms: [
          "Votre site reçoit des visites, mais presque personne ne vous écrit.",
          "Les visiteurs quittent la page avant d'avoir compris ce que vous proposez.",
          "Votre formulaire est long, ou personne ne sait quoi y écrire.",
          "Vous recevez des demandes qui ne correspondent pas à votre offre.",
        ],
        actions: [
          {
            title: "Site d'autorité",
            text: "Un site qui montre vite qui vous êtes, ce que vous faites et pourquoi on peut vous faire confiance.",
          },
          {
            title: "Pages de conversion",
            text: "Des pages écrites pour une seule action : une promesse, des preuves, un seul bouton.",
          },
          {
            title: "Parcours client",
            text: "Le chemin entre l'arrivée et la prise de contact est raccourci et sans impasse.",
          },
          {
            title: "Capture de demandes",
            text: "Des formulaires courts, des questions utiles, et chaque demande arrive là où vous la traitez.",
          },
        ],
        deliverables: [
          {
            title: "Un site ou des pages refaites",
            text: "Lisibles sur téléphone, disponibles en français et en anglais, avec un texte clair.",
          },
          {
            title: "Un formulaire qui trie",
            text: "Il pose les bonnes questions pour distinguer une vraie demande d'un simple curieux.",
          },
          {
            title: "Un suivi des demandes",
            text: "Chaque demande est enregistrée avec son origine, sans ressaisie.",
          },
          {
            title: "Des mesures claires",
            text: "Visites, demandes et taux de passage, pour voir ce qui change après chaque modification.",
          },
        ],
        upstream:
          "Vos visiteurs viennent de l'Acquisition. Ils arrivent avec une promesse que la page doit tenir.",
        downstream:
          "Une demande bien captée doit arriver chez quelqu'un qui sait quoi en faire. C'est le rôle des Ventes.",
        faq: [
          {
            q: "Faut-il refaire tout mon site ?",
            a: "Pas toujours. Parfois, deux ou trois pages suffisent. Nous commençons par celles qui pèsent le plus sur les demandes.",
          },
          {
            q: "Quels outils utilisez-vous ?",
            a: "Nous choisissons selon votre situation, en évitant ceux qui vous enferment. Les abonnements et licences éventuels sont indiqués séparément.",
          },
          {
            q: "Comment savez-vous que la page fonctionne mieux ?",
            a: "Nous comparons avant et après avec les mêmes mesures : visites, demandes et origine. Sans mesure, on ne peut pas le savoir.",
          },
        ],
        closing: "Que chaque visite ait une raison de devenir une demande.",
      },
      en: {
        name: "Conversion",
        question: "Do your visitors actually get in touch?",
        intro:
          "Visits without enquiries mean a page that never said what to do next. We turn interest into one clear step: an enquiry, a meeting, an opportunity.",
        metaTitle: "Conversion: website, pages, and client journey | Volka Studio",
        metaDescription:
          "Turn interest into enquiries: authority website, conversion pages, client journey, and qualified enquiry capture.",
        symptoms: [
          "Your website gets visits, but almost nobody writes to you.",
          "Visitors leave before they understand what you offer.",
          "Your form is long, or nobody knows what to write in it.",
          "You receive enquiries that don't match your offer.",
        ],
        actions: [
          {
            title: "Authority website",
            text: "A site that quickly shows who you are, what you do, and why you can be trusted.",
          },
          {
            title: "Conversion pages",
            text: "Pages written for one action: one promise, proof, and a single button.",
          },
          {
            title: "Client journey",
            text: "The path from arrival to contact is shortened and has no dead ends.",
          },
          {
            title: "Enquiry capture",
            text: "Short forms, useful questions, and every enquiry lands where you handle it.",
          },
        ],
        deliverables: [
          {
            title: "A rebuilt site or pages",
            text: "Readable on a phone, available in French and English, with clear copy.",
          },
          {
            title: "A form that sorts",
            text: "It asks the right questions to tell a real enquiry from a casual visit.",
          },
          {
            title: "Enquiry tracking",
            text: "Each enquiry is recorded with where it came from, with no retyping.",
          },
          {
            title: "Clear measurements",
            text: "Visits, enquiries, and conversion rate, so you can see what changes after each edit.",
          },
        ],
        upstream:
          "Your visitors come from Acquisition. They arrive with a promise the page has to keep.",
        downstream:
          "A well-captured enquiry must reach someone who knows what to do with it. That is the role of Sales.",
        faq: [
          {
            q: "Do I need to rebuild my whole website?",
            a: "Not always. Sometimes two or three pages are enough. We start with the ones that weigh most on enquiries.",
          },
          {
            q: "Which tools do you use?",
            a: "We choose according to your situation and avoid tools that lock you in. Any subscriptions or licences are listed separately.",
          },
          {
            q: "How do you know a page works better?",
            a: "We compare before and after with the same measures: visits, enquiries, and source. Without measures, there's no way to know.",
          },
        ],
        closing: "Give every visit a reason to become an enquiry.",
      },
    },
  },

  // ───────────────────────── 04 · Ventes ─────────────────────────
  {
    slug: "ventes",
    index: "04",
    upstreamSlug: "conversion",
    downstreamSlug: "automatisation",
    offerFit: { few: OFFER_SINGLE, many: OFFER_SYSTEM },
    startGoalIndex: 3,
    copy: {
      fr: {
        name: "Ventes",
        question: "Vos demandes deviennent-elles des ventes ?",
        intro:
          "Une demande non suivie se refroidit en quelques jours. Nous donnons à chaque opportunité un suivi clair, du premier message à la décision.",
        metaTitle: "Ventes : CRM, pipeline et suivi commercial | Volka Studio",
        metaDescription:
          "Donner à chaque opportunité un suivi structuré : CRM, pipeline commercial, processus de relance et organisation de l'équipe.",
        symptoms: [
          "Des demandes restent sans réponse parce que personne ne sait qui s'en occupe.",
          "Vous relancez de mémoire, ou pas du tout.",
          "Vous ne savez pas combien de ventes sont en cours, ni leur valeur.",
          "Chaque personne de l'équipe suit ses prospects à sa façon.",
        ],
        actions: [
          {
            title: "CRM",
            text: "Un outil unique où chaque prospect, chaque échange et chaque prochaine action sont enregistrés.",
          },
          {
            title: "Pipeline commercial",
            text: "Des étapes simples, de « nouveau contact » à « vente gagnée ou perdue », avec une valeur par opportunité.",
          },
          {
            title: "Processus de suivi",
            text: "Quand relancer, avec quel message, et quoi faire quand un prospect ne répond plus.",
          },
          {
            title: "Organisation commerciale",
            text: "Qui fait quoi, et comment l'équipe se passe un dossier sans rien perdre.",
          },
        ],
        deliverables: [
          {
            title: "Un CRM configuré",
            text: "Vos champs, vos étapes et vos contacts importés, prêts à servir dès le premier jour.",
          },
          {
            title: "Un pipeline lisible",
            text: "Une vue des ventes en cours, de leur valeur et de celles qui attendent une relance.",
          },
          {
            title: "Des modèles de relance",
            text: "Des messages prêts à adapter, pour chaque étape du suivi.",
          },
          {
            title: "Une routine hebdomadaire",
            text: "Un point court pour revoir les opportunités et décider des relances.",
          },
        ],
        upstream:
          "Les demandes arrivent de la Conversion avec leur origine. Encore faut-il les recevoir proprement.",
        downstream:
          "Quand la routine fonctionne à la main, l'Automatisation peut prendre en charge les tâches répétitives.",
        faq: [
          {
            q: "Dois-je changer d'outil ?",
            a: "Pas forcément. Si votre outil actuel suffit, nous l'organisons. Sinon, nous recommandons une solution simple et nous en indiquons le coût.",
          },
          {
            q: "Mon équipe est petite : est-ce utile ?",
            a: "Oui, le gain y est souvent le plus net. Un seul endroit pour ne rien oublier compte davantage que la taille de l'équipe.",
          },
          {
            q: "Allez-vous vendre à ma place ?",
            a: "Non. Nous construisons l'organisation et les outils. La relation avec vos clients reste la vôtre.",
          },
        ],
        closing: "Que chaque demande reçoive la suite qu'elle mérite.",
      },
      en: {
        name: "Sales",
        question: "Do your enquiries turn into sales?",
        intro:
          "An enquiry nobody follows up cools down within days. We give every opportunity a clear follow-up, from the first message to the decision.",
        metaTitle: "Sales: CRM, pipeline, and follow-up | Volka Studio",
        metaDescription:
          "Give every opportunity a structured follow-up: CRM, sales pipeline, follow-up process, and team organisation.",
        symptoms: [
          "Enquiries sit unanswered because nobody knows who owns them.",
          "You follow up from memory, or not at all.",
          "You don't know how many sales are in progress, or what they're worth.",
          "Each person on the team tracks their prospects their own way.",
        ],
        actions: [
          {
            title: "CRM",
            text: "One tool where every prospect, every exchange, and every next action is recorded.",
          },
          {
            title: "Sales pipeline",
            text: "Simple stages, from “new contact” to “won or lost”, with a value per opportunity.",
          },
          {
            title: "Follow-up process",
            text: "When to follow up, with which message, and what to do when a prospect goes quiet.",
          },
          {
            title: "Sales organisation",
            text: "Who does what, and how the team hands over a file without losing anything.",
          },
        ],
        deliverables: [
          {
            title: "A configured CRM",
            text: "Your fields, your stages, and your contacts imported, ready to use from day one.",
          },
          {
            title: "A readable pipeline",
            text: "A view of sales in progress, their value, and which ones are waiting for a follow-up.",
          },
          {
            title: "Follow-up templates",
            text: "Messages ready to adapt, for each stage of the follow-up.",
          },
          {
            title: "A weekly routine",
            text: "A short meeting to review opportunities and decide on follow-ups.",
          },
        ],
        upstream:
          "Enquiries arrive from Conversion with their source. They still have to be received properly.",
        downstream:
          "Once the routine works by hand, Automation can take over the repetitive tasks.",
        faq: [
          {
            q: "Do I need to change tools?",
            a: "Not necessarily. If your current tool is enough, we organise it. If not, we recommend a simple one and state its cost.",
          },
          {
            q: "My team is small: is this useful?",
            a: "Yes, the gain is often clearest there. One place where nothing gets forgotten matters more than team size.",
          },
          {
            q: "Will you sell in my place?",
            a: "No. We build the organisation and the tools. The relationship with your clients stays yours.",
          },
        ],
        closing: "Give every enquiry the follow-up it deserves.",
      },
    },
  },

  // ───────────────────────── 05 · Automatisation ─────────────────────────
  {
    slug: "automatisation",
    index: "05",
    upstreamSlug: "ventes",
    downstreamSlug: "acquisition",
    offerFit: { few: OFFER_SINGLE, many: OFFER_SYSTEM },
    startGoalIndex: 4,
    copy: {
      fr: {
        name: "Automatisation",
        question: "Votre équipe refait-elle les mêmes tâches à la main ?",
        intro:
          "Recopier, relancer, notifier, classer : ces tâches prennent du temps et provoquent des oublis. Nous connectons vos outils pour qu'elles se fassent seules.",
        metaTitle: "Automatisation : workflows, intégrations et assistants IA | Volka Studio",
        metaDescription:
          "Connecter vos outils et automatiser les tâches répétitives : workflows, intégrations, notifications et assistants IA contrôlés.",
        symptoms: [
          "Vous recopiez les mêmes informations d'un outil à l'autre.",
          "Un oubli de relance ou de facture revient régulièrement.",
          "Vous apprenez trop tard qu'une demande est arrivée.",
          "Personne ne sait exactement ce qui est automatisé, ni par quoi.",
        ],
        actions: [
          {
            title: "Workflows connectés",
            text: "Quand un événement se produit (une demande, un paiement), l'étape suivante se déclenche toute seule.",
          },
          {
            title: "Intégrations d'outils",
            text: "Vos outils actuels échangent leurs données sans copier-coller.",
          },
          {
            title: "Notifications",
            text: "La bonne personne est prévenue au bon moment, sur le canal qu'elle utilise vraiment.",
          },
          {
            title: "Assistants IA",
            text: "Là où c'est utile et contrôlable : tri des demandes, brouillons de réponses, résumés. Un humain valide.",
          },
        ],
        deliverables: [
          {
            title: "Les automatisations en place",
            text: "Testées avec vos vrais cas, et branchées sur les outils que vous utilisez déjà.",
          },
          {
            title: "Une carte d'une page",
            text: "Ce qui est automatisé, quand, et avec quel outil, pour que rien ne reste caché.",
          },
          {
            title: "Des alertes en cas d'échec",
            text: "Si une étape plante, quelqu'un est prévenu au lieu de le découvrir trop tard.",
          },
          {
            title: "Une prise en main",
            text: "Une explication à votre équipe pour modifier ou couper une automatisation.",
          },
        ],
        upstream:
          "On automatise ce qui fonctionne déjà à la main dans les Ventes, pas ce qui est encore flou.",
        downstream:
          "Des données propres servent ensuite à mesurer l'Acquisition, et la boucle se referme.",
        faq: [
          {
            q: "Que n'automatisez-vous pas ?",
            a: "Les décisions qui engagent votre réputation ou votre argent : un humain valide toujours. Nous n'automatisons pas non plus un processus que vous ne maîtrisez pas encore à la main.",
          },
          {
            q: "Mes données restent-elles chez moi ?",
            a: "Elles restent dans vos outils. Nous précisons ce qui circule entre eux et limitons les accès au nécessaire.",
          },
          {
            q: "Et si un outil change ou tombe en panne ?",
            a: "Chaque automatisation est documentée et signale ses erreurs. Vous pouvez la modifier ou la couper à tout moment.",
          },
        ],
        closing: "Rendez le travail répétitif fiable, et gardez votre temps pour le reste.",
      },
      en: {
        name: "Automation",
        question: "Does your team redo the same tasks by hand?",
        intro:
          "Retyping, following up, notifying, filing: these tasks take time and cause slips. We connect your tools so they run on their own.",
        metaTitle: "Automation: workflows, integrations, and AI assistants | Volka Studio",
        metaDescription:
          "Connect your tools and automate repetitive tasks: workflows, integrations, notifications, and controlled AI assistants.",
        symptoms: [
          "You retype the same information from one tool to another.",
          "A missed follow-up or invoice keeps happening.",
          "You learn too late that an enquiry has arrived.",
          "Nobody knows exactly what is automated, or by what.",
        ],
        actions: [
          {
            title: "Connected workflows",
            text: "When something happens (an enquiry, a payment), the next step starts on its own.",
          },
          {
            title: "Tool integrations",
            text: "Your current tools exchange data without copy and paste.",
          },
          {
            title: "Notifications",
            text: "The right person is told at the right time, on the channel they actually use.",
          },
          {
            title: "AI assistants",
            text: "Where it is useful and controllable: sorting enquiries, draft replies, summaries. A person approves.",
          },
        ],
        deliverables: [
          {
            title: "Automations in place",
            text: "Tested with your real cases, and connected to the tools you already use.",
          },
          {
            title: "A one-page map",
            text: "What is automated, when, and with which tool, so nothing stays hidden.",
          },
          {
            title: "Alerts on failure",
            text: "If a step breaks, someone is told instead of finding out too late.",
          },
          {
            title: "A handover session",
            text: "An explanation for your team on how to change or switch off an automation.",
          },
        ],
        upstream:
          "We automate what already works by hand in Sales, not what is still unclear.",
        downstream:
          "Clean data then helps measure Acquisition, and the loop closes.",
        faq: [
          {
            q: "What do you not automate?",
            a: "Decisions that put your reputation or your money at stake: a person always approves. We also don't automate a process you don't yet master by hand.",
          },
          {
            q: "Does my data stay with me?",
            a: "It stays in your tools. We state what moves between them and limit access to what is needed.",
          },
          {
            q: "What if a tool changes or goes down?",
            a: "Each automation is documented and reports its errors. You can change or switch it off at any time.",
          },
        ],
        closing: "Make repetitive work reliable, and keep your time for the rest.",
      },
    },
  },
];

export function getPillar(slug: string): Pillar | undefined {
  return pillars.find((p) => p.slug === slug);
}

export function getPillarCopy(pillar: Pillar, locale: "fr" | "en"): PillarCopy {
  return pillar.copy[locale];
}
