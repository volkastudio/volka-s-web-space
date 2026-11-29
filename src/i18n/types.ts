export type Locale = "fr" | "en";

export interface Translations {
  locale: Locale;
  nav: {
    home: string;
    cases: string;
    journal: string;
    services: string;
    studio: string;
    start: string;
    switchLang: string;
    /** "/offres" link label */
    offres: string;
    /** "/audit" link label */
    audit: string;
  };
  hero: {
    eyebrow: string;
    titleLine1: string;
    titleLine2: string;
    subtitle: string;
    /** Shorter version of the subtitle, shown on phones */
    subtitleShort: string;
    cta: string;
    seeApproach: string;
  };
  marquee: string[];
  stats: {
    stat1Val: string;
    stat1Label: string;
    stat2Val: string;
    stat2Label: string;
    stat3Val: string;
    stat3Label: string;
    stat4Val: string;
    stat4Label: string;
    projects: string;
    experience: string;
    countries: string;
    satisfaction: string;
  };
  studio: {
    eyebrow: string;
    title: string;
    p1: string;
    p2: string;
    discoverCta: string;
  };
  studioPage: {
    metaTitle: string;
    metaDescription: string;
    heroTitle: string;
    heroIntro: string;
    heroStartCta: string;
    heroWorkCta: string;
    convictionTitle: string;
    convictionBody: string;
    whyTitle: string;
    whyParagraphs: string[];
    whyPoints: string[];
    diagramAlt: string;
    diagramClient: string;
    diagramVolka: string;
    diagramVolkaSub: string;
    diagramTeamLabel: string;
    diagramRoles: string[];
    chooseTitle: string;
    chooseIntro: string;
    chooseExpectations: { title: string; body: string }[];
    chooseClosing: string;
    sampleAltPrefix: string;
    conceptTag: string;
    whereTitle: string;
    whereParagraphs: string[];
    globeEyebrow: string;
    globeHeading: string;
    globeCaption: string;
    globeLabels: {
      previous: string;
      next: string;
      pin: string;
      itemSingular: string;
      itemPlural: string;
      countrySingular: string;
      countryPlural: string;
    };
    howTitle: string;
    howCommitments: { title: string; body: string }[];
    howLink: string;
    honestyTitle: string;
    honestyBody: string;
    honestyLink: string;
    faqTitle: string;
    faqs: { q: string; a: string }[];
    closingHeadingPlain: string;
    closingHeadingEm: string;
    closingBody: string;
    closingStartCta: string;
    closingAuditCta: string;
    closingDirectPrompt: string;
  };
  work: {
    eyebrow: string;
    title: string;
    allCases: string;
    viewProject: string;
    conceptLabel: string;
    /** Heading on the home cases section — the em part is italic */
    headingPlain: string;
    headingEm: string;
  };
  services: {
    eyebrow: string;
    /** Large heading of the services section */
    headline: string;
    subtitle: string;
    carouselAriaLabel?: string;
    carouselPlayLabel?: string;
    carouselPauseLabel?: string;
    /** "You don't need to buy everything" tagline */
    tagline: string;
    /** Carousel card link label */
    carouselLinkLabel: string;
    /** Button next to the tagline (kept different from the other "Start a project" buttons) */
    taglineCta: string;
    /** Invitation shown under the skill tabs */
    carouselHint: string;
    /** One short problem per pillar (same order as `items`), shown first on the phone cards */
    problems: string[];
    items: {
      number: string;
      title: string;
      description: string;
      imageAlt?: string;
      keywords?: string[];
    }[];
  };
  offers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    headingPlain: string;
    headingEm: string;
    currencyNote: string;
    selectOffer: string;
    /** CTA on home cards — links to the offer detail page */
    learnMore: string;
    /** Note under pricing cards */
    pricingNote: string;
    /** "Recommandé" badge on the featured card */
    recommended: string;
    /** "Ce que cela peut couvrir" / "What this can cover" label */
    whatsIncluded: string;
  };
  /** Free audit teaser section on the home page */
  auditSection: {
    eyebrow: string;
    headingPlain: string;
    headingEm: string;
    body: string;
    disclaimer: string;
    cta: string;
  };
  form: {
    eyebrow: string;
    title: string;
    subtitle: string;
    howItWorks: string;
    howItWorksText: string;
    responseTime: string;
    responseTimeText: string;
    directMail: string;
    step1: string;
    name: string;
    email: string;
    phone: string;
    preferredChannel: string;
    step2: string;
    timelineLabel: string;
    budgetLabel: string;
    step3: string;
    visionLabel: string;
    challengeLabel: string;
    referralLabel: string;
    submit: string;
    submitting: string;
    successTitle: string;
    successMessage: string;
    urgentNote: string;
    seeCases: string;
  };
  casesIndex: {
    eyebrow: string;
    title: string;
    subtitle: string;
    allWork: string;
    brandIdentity: string;
    digitalPlatform: string;
    /** Fixed canonical filter categories */
    catBranding: string;
    catDigital: string;
    catStrategy: string;
    catContent: string;
  };
  footer: {
    statement: string;
    location: string;
    rights: string;
    quickLinks: string;
    /** CTA headline above the footer links */
    ctaEyebrow: string;
    ctaHeadline: string;
    legalNotice: string;
  };
  caseStudy: {
    /** "Back" arrow link */
    allCases: string;
    /** "Sector / Location / Year / Engagement" metadata labels */
    metaSector: string;
    metaLocation: string;
    metaYear: string;
    metaEngagement: string;
    metaPillars: string;
    /** Concept-project disclaimer paragraph */
    conceptDisclaimer: string;
    /** Section headings */
    sectionContext: string;
    sectionChallenge: string;
    sectionExecution: string;
    sectionDelivered: string;
    servicesLabel: string;
    /** Results / impact section */
    targetOutcomes: string;
    theImpact: string;
    /** Small note under concept metrics */
    conceptMetricsNote: string;
    nextProject: string;
  };
  startForm: {
    company: string;
    privacyNote: string;
    scopeNotSure: string;
    scopeNotSureDetail: string;
    timelines: string[];
    budgets: string[];
  };
  legalPage: {
    eyebrow: string;
    title: string;
    subtitle: string;
    lastUpdated: string;
    publisherTitle: string;
    publisherBody: string[];
    hostingTitle: string;
    hostingBody: string[];
    ipTitle: string;
    ipBody: string[];
    conceptsTitle: string;
    conceptsBody: string[];
    privacyTitle: string;
    privacyBody: string[];
    cookiesTitle: string;
    cookiesBody: string[];
    governingTitle: string;
    governingBody: string[];
  };
  /** Journal page-specific translations */
  journal: {
    eyebrow: string;
    title: string;
    subtitle: string;
    allArticles: string;
    allTopics: string;
    minRead: string;
    videoIncluded: string;
    readArticle: string;
    read: string;
    reading: string;
    noArticles: string;
    backToJournal: string;
    nextArticle: string;
    share: string;
    copied: string;
    ctaEyebrow: string;
    ctaHeadline: string;
    ctaBody: string;
    ctaButton: string;
    studioLine: string;
    mediaTitle: string;
    mediaHeading: string;
    mediaSubheading: string;
    relatedArticles: string;
    auditCtaEyebrow: string;
    auditCtaHeadline: string;
    auditCtaBody: string;
    auditCtaButton: string;
  };
  /** Error / 404 page translations */
  errors: {
    notFoundTitle: string;
    notFoundMessage: string;
    goHome: string;
    seeOurWork: string;
    somethingWentWrong: string;
    pageDidNotLoad: string;
    pageDidNotLoadMessage: string;
    tryAgain: string;
    projectNotFoundTitle: string;
    projectNotFoundMessage: string;
  };
  errorPages: {
    notFoundTitle: string;
    notFoundMessage: string;
    goHome: string;
    seeWork: string;
    errorTitle: string;
    errorMessage: string;
    tryAgain: string;
    projectNotFoundTitle: string;
    projectNotFoundMessage: string;
  };
  /** Offer detail page translations */
  offerDetail: {
    backToOffers: string;
    formula: string;
    startProject: string;
    whatsIncluded: string;
    whatsIncludedSubtitle: string;
    howItWorks: string;
    howItWorksTitle: string;
    steps: { n: string; title: string; desc: string }[];
    readyTitle: string;
    readyHeadline: string;
    readyBody: string;
    startWith: string;
    nextFormula: string;
    forYouIfTitle: string;
    notForYouIfTitle: string;
    fitGuideTitle: string;
    fitGuideSubtitle: string;
    orientationTitle: string;
    compareTitle: string;
    compareSubtitle: string;
    currentOffer: string;
    viewOffer: string;
  };
}
