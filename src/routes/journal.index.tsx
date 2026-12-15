import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, AnimatePresence, useMotionValue } from "motion/react";
import { ArrowUpRight, Clock, Calendar, Youtube, Linkedin, PlayCircle, ArrowRight, Search, X, Check } from "lucide-react";
import { z } from "zod";

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TealBackground } from "@/components/teal-background";
import { Reveal } from "@/components/reveal";
import { SplitHeading } from "@/components/split-heading";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/context";
import { getPostsList } from "@/lib/posts.functions";
import { getStaticPosts, getStaticPost } from "@/data/posts";
import { polishPost } from "@/lib/content-text";
import { useStudioSocials } from "@/lib/studio-socials";
import type { ResolvedPost } from "@/lib/post-schema";

/** Lowercase without accents, so "strategie" finds "Stratégie". */
function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

const VISIBLE_TAGS = 6;
const PAGE_SIZE = 12;

export const Route = createFileRoute("/journal/")({
  // The chosen theme and the search live in the address: a filtered list can be shared.
  validateSearch: z.object({
    theme: z.string().optional(),
    q: z.string().optional(),
  }),
  loader: async ({ context }) => {
    const posts = await getPostsList({ data: { locale: context.urlLocale } });
    return { posts };
  },
  component: JournalIndexPage,
  head: ({ match }) => {
    const isEn = match.context?.urlLocale === "en";
    return {
      meta: [
        {
          title: isEn
            ? "Volka Journal — Insights on Growth Systems, Acquisition & Conversion"
            : "Journal Volka — Analyses sur la croissance, l'acquisition et la conversion",
        },
        {
          name: "description",
          content: isEn
            ? "Practical guides and insights on business growth systems, digital acquisition, conversion architecture, and sales follow-up by Volka Studio."
            : "Guides pratiques, retours d'expérience et analyses sur les systèmes de croissance, l'acquisition digitale, la conversion et le suivi commercial. Par l'équipe Volka Studio.",
        },
        {
          property: "og:title",
          content: isEn
            ? "Volka Journal — Analysis & Practical Guides"
            : "Journal Volka — Analyses & Guides pratiques",
        },
        {
          property: "og:description",
          content: isEn
            ? "Concrete ideas to move your business growth in the right direction."
            : "Des idées concrètes pour faire avancer votre croissance dans la bonne direction : acquisition, conversion, automatisation.",
        },
        { property: "og:type", content: "website" },
      ],
    };
  },
});

function JournalIndexPage() {
  const { posts: initialPosts } = Route.useLoaderData();
  const { locale, t } = useI18n();
  const socials = useStudioSocials();
  const isFr = locale === "fr";

  // Reactive posts list that updates immediately on locale toggle
  const posts = React.useMemo(() => {
    if (initialPosts && initialPosts.length > 0) {
      return initialPosts.map((p) => polishPost(getStaticPost(p.slug, locale) || p, locale));
    }
    return getStaticPosts(locale).map((p) => polishPost(p, locale));
  }, [initialPosts, locale]);

  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  // Every theme with its number of articles, most used first.
  const tagStats = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of new Set(post.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return Array.from(counts, ([tag, count]) => ({ tag, count })).sort(
      (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, locale),
    );
  }, [posts, locale]);

  const selectedTag = React.useMemo(() => {
    const wanted = search.theme?.trim().toLowerCase();
    if (!wanted) return null;
    return tagStats.find((s) => s.tag.toLowerCase() === wanted)?.tag ?? null;
  }, [search.theme, tagStats]);

  const setTheme = (tag: string | null) => {
    void navigate({ search: (prev) => ({ ...prev, theme: tag ?? undefined }), replace: true });
  };

  // Search: the field answers instantly, the address follows after a short pause.
  const [query, setQuery] = React.useState(search.q ?? "");
  const pushedQuery = React.useRef<string | undefined>(search.q || undefined);
  React.useEffect(() => {
    const next = query.trim() || undefined;
    if (next === pushedQuery.current) return;
    const id = window.setTimeout(() => {
      pushedQuery.current = next;
      void navigate({ search: (prev) => ({ ...prev, q: next }), replace: true });
    }, 300);
    return () => window.clearTimeout(id);
  }, [query, navigate]);
  // A link to the journal without a search (header, footer) clears the field.
  React.useEffect(() => {
    const fromUrl = search.q || undefined;
    if (fromUrl !== pushedQuery.current) {
      pushedQuery.current = fromUrl;
      setQuery(fromUrl ?? "");
    }
  }, [search.q]);

  const [themesOpen, setThemesOpen] = React.useState(false);
  const [shown, setShown] = React.useState(PAGE_SIZE);

  // The six most used themes, plus the chosen one when it is not among them.
  const visibleTags = React.useMemo(() => {
    const top = tagStats.slice(0, VISIBLE_TAGS);
    if (selectedTag && !top.some((s) => s.tag === selectedTag)) {
      const chosen = tagStats.find((s) => s.tag === selectedTag);
      if (chosen) return [...top.slice(0, VISIBLE_TAGS - 1), chosen];
    }
    return top;
  }, [tagStats, selectedTag]);
  const [hoveredPost, setHoveredPost] = React.useState<ResolvedPost | null>(null);
  // Motion values follow the pointer without re-rendering the list on every mouse move.
  const previewX = useMotionValue(0);
  const previewY = useMotionValue(0);

  const needle = normalizeText(query.trim());
  const filteredPosts = React.useMemo(
    () =>
      posts.filter(
        (p) =>
          (!selectedTag || p.tags.includes(selectedTag)) &&
          (!needle || normalizeText(`${p.title} ${p.excerpt ?? ""} ${p.tags.join(" ")}`).includes(needle)),
      ),
    [posts, selectedTag, needle],
  );

  // Back to the first page of results whenever the filter changes.
  React.useEffect(() => setShown(PAGE_SIZE), [selectedTag, needle]);

  const featuredPost = filteredPosts[0];
  const remainingRows = filteredPosts.slice(1);
  const visibleRows = remainingRows.slice(0, shown);
  const hasMore = remainingRows.length > shown;
  const isFiltered = Boolean(selectedTag || needle);
  const clearFilters = () => {
    setQuery("");
    pushedQuery.current = undefined;
    void navigate({ search: () => ({}), replace: true });
  };

  const tabClass = (active: boolean) =>
    `relative shrink-0 whitespace-nowrap py-3 text-xs font-mono uppercase tracking-[0.16em] transition-colors ${
      active
        ? "text-gold-ink font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-gold"
        : "text-muted-foreground hover:text-foreground"
    }`;

  const formatDate = (isoString: string | null | undefined) => {
    if (!isoString) return "";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(isFr ? "fr-FR" : "en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "";
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    previewX.set(e.clientX + 28);
    previewY.set(e.clientY - 96);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* ─── Hero Section (Dark for consistent studio aesthetic) ─── */}
      <section className="relative isolate overflow-hidden bg-forest-black text-primary-foreground pt-36 pb-20 md:pt-48 md:pb-28 px-5 md:px-10 lg:px-14">
        <SiteHeader variant="overlay" />

        <TealBackground variant="quiet" />

        <div className="relative mx-auto max-w-7xl">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-mint">
              {t.journal.eyebrow}
            </p>
          </Reveal>

          <div className="mt-4 max-w-4xl">
            <SplitHeading
              as="h1"
              className="font-display text-5xl font-light tracking-tight md:text-7xl lg:text-8xl text-primary-foreground"
            >
              {t.journal.title}
            </SplitHeading>
          </div>

          <Reveal delay={150}>
            <p className="mt-6 max-w-2xl text-lg font-light leading-relaxed text-primary-foreground/75 md:text-xl">
              {t.journal.subtitle}
            </p>
          </Reveal>
        </div>
      </section>

      {/* ─── Light Editorial Body: Filters + Featured Article + Clean Rows ─── */}
      <div className="bg-background text-foreground px-5 py-16 md:px-10 md:py-24 lg:px-14">
        <div className="mx-auto max-w-7xl">
          {/* Search + the most used themes + a full list of themes behind one button */}
          <div className="mb-12">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFr ? "Rechercher un article" : "Search articles"}
                aria-label={isFr ? "Rechercher un article" : "Search articles"}
                autoComplete="off"
                enterKeyHint="search"
                className="h-12 w-full rounded-sm border border-border bg-background pl-11 pr-4 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-gold-ink focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {tagStats.length > 0 && (
              <div className="-mx-5 mt-6 flex items-center gap-7 overflow-x-auto border-b border-border/80 px-5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  aria-pressed={!selectedTag}
                  onClick={() => setTheme(null)}
                  className={tabClass(!selectedTag)}
                >
                  {isFr ? "Tous" : "All"}
                </button>
                {visibleTags.map(({ tag, count }) => (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selectedTag === tag}
                    onClick={() => setTheme(tag)}
                    className={tabClass(selectedTag === tag)}
                  >
                    {tag} <span className="font-normal opacity-60">({count})</span>
                  </button>
                ))}
                {tagStats.length > VISIBLE_TAGS && (
                  <button
                    type="button"
                    onClick={() => setThemesOpen(true)}
                    aria-haspopup="dialog"
                    className={`${tabClass(false)} text-foreground underline underline-offset-4`}
                  >
                    {isFr ? "Plus de thèmes" : "More topics"} ({tagStats.length})
                  </button>
                )}
              </div>
            )}

            {isFiltered && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground" aria-live="polite">
                <span>
                  {filteredPosts.length} {isFr ? (filteredPosts.length > 1 ? "articles" : "article") : filteredPosts.length === 1 ? "article" : "articles"}
                </span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setTheme(null)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-border px-3 text-foreground transition-colors hover:border-gold-ink"
                  >
                    {isFr ? "Thème" : "Topic"} : {selectedTag}
                    <X className="size-4" aria-hidden="true" />
                    <span className="sr-only">{isFr ? "Retirer le thème" : "Remove topic"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-11 px-1 text-foreground underline underline-offset-4 hover:text-gold-ink"
                >
                  {isFr ? "Tout effacer" : "Clear all"}
                </button>
              </div>
            )}
          </div>

          {filteredPosts.length === 0 && (
            <div className="mb-24 border-y border-border py-16 text-center">
              <p className="font-display text-2xl font-light md:text-3xl">
                {isFr ? "Aucun article ne correspond." : "No article matches."}
              </p>
              <p className="mt-3 text-sm text-muted-foreground">
                {isFr ? "Essayez un autre mot ou retirez le thème choisi." : "Try another word or remove the chosen topic."}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 inline-flex h-12 items-center rounded-sm border border-border px-6 text-sm font-medium transition-colors hover:border-gold-ink"
              >
                {isFr ? "Tout effacer" : "Clear all"}
              </button>
            </div>
          )}

          <ThemesDialog
            open={themesOpen}
            onClose={() => setThemesOpen(false)}
            stats={tagStats}
            selected={selectedTag}
            onSelect={(tag) => {
              setTheme(tag);
              setThemesOpen(false);
            }}
            isFr={isFr}
          />

          {/* Big Featured Article */}
          {featuredPost && (
            <section className="mb-24">
              <Reveal>
                <article className="group grid gap-8 overflow-hidden rounded-2xl border border-border bg-muted/20 p-6 md:grid-cols-12 md:gap-12 md:p-10 transition-all hover:border-gold/40">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-muted md:col-span-7">
                    {featuredPost.cover_image && (
                      <img
                        src={featuredPost.cover_image}
                        alt={featuredPost.cover_alt || featuredPost.title}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                      />
                    )}
                    {featuredPost.social_links?.youtube && (
                      <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-sm bg-black/80 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                        <PlayCircle className="size-3 text-red-500" />
                        <span>{t.journal.videoIncluded}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col justify-between md:col-span-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.14em] text-muted-foreground font-mono">
                        {featuredPost.tags[0] && (
                          <span className="text-gold-ink font-semibold">{featuredPost.tags[0]}</span>
                        )}
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" />
                          {featuredPost.reading_time_minutes} {t.journal.minRead}
                        </span>
                      </div>

                      <h2 className="mt-4 font-display text-3xl font-light leading-tight transition-colors group-hover:text-gold md:text-4xl">
                        <Link to="/journal/$slug" params={{ slug: featuredPost.slug }}>
                          {featuredPost.title}
                        </Link>
                      </h2>

                      <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base font-light">
                        {featuredPost.excerpt}
                      </p>
                    </div>

                    <div className="mt-8 flex items-center justify-between border-t border-border/60 pt-6">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                        <Calendar className="size-3" />
                        {formatDate(featuredPost.published_at)}
                      </span>

                      <Link
                        to="/journal/$slug"
                        params={{ slug: featuredPost.slug }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-gold-ink transition-colors hover:text-foreground"
                      >
                        <span>{t.journal.readArticle}</span>
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              </Reveal>
            </section>
          )}

          {/* Clean List of Rows (date, title, tag, reading time) */}
          {visibleRows.length > 0 && (
            <section onMouseMove={handleMouseMove} className="relative">
              <Reveal>
                <div className="mb-6 flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                    {t.journal.allArticles}
                  </h3>
                </div>
              </Reveal>

              <div className="divide-y divide-border border-y border-border">
                {visibleRows.map((post, idx) => (
                  <Reveal key={post.slug} delay={(idx % PAGE_SIZE) * 50}>
                    <div
                      onMouseEnter={() => setHoveredPost(post)}
                      onMouseLeave={() => setHoveredPost(null)}
                      className="group transition-colors hover:bg-muted/30"
                    >
                      <Link
                        to="/journal/$slug"
                        params={{ slug: post.slug }}
                        className="flex flex-col sm:flex-row sm:items-center justify-between py-6 md:py-8 gap-4 px-2 sm:px-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-8 md:gap-12 flex-1">
                          <span className="font-mono text-xs text-muted-foreground/80 shrink-0 sm:w-28">
                            {formatDate(post.published_at)}
                          </span>
                          <h4 className="font-display text-xl sm:text-2xl md:text-3xl font-light text-foreground group-hover:text-gold transition-colors leading-snug">
                            {post.title}
                          </h4>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-mono uppercase tracking-wider text-muted-foreground shrink-0 self-end sm:self-auto">
                          {post.tags[0] && (
                            <span className="rounded-sm border border-border/80 bg-background px-3 py-1 text-[11px] text-muted-foreground group-hover:border-gold/40">
                              {post.tags[0]}
                            </span>
                          )}
                          <span className="hidden sm:inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {post.reading_time_minutes} {t.journal.minRead}
                          </span>
                          <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-gold transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </div>
                      </Link>
                    </div>
                  </Reveal>
                ))}
              </div>

              {hasMore && (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShown((n) => n + PAGE_SIZE)}
                    className="inline-flex h-12 items-center rounded-sm border border-border px-8 text-sm font-medium transition-colors hover:border-gold-ink"
                  >
                    {isFr ? "Voir plus d'articles" : "Show more articles"}
                  </button>
                </div>
              )}

              {/* Floating Image Preview on Desktop Hover */}
              <AnimatePresence>
                {hoveredPost && hoveredPost.cover_image && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="pointer-events-none fixed left-0 top-0 z-50 hidden lg:block overflow-hidden rounded-md shadow-2xl border border-white/20 bg-forest-black w-80 h-48"
                    style={{ x: previewX, y: previewY }}
                  >
                    <img
                      src={hoveredPost.cover_image}
                      alt={hoveredPost.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 text-[11px] text-white/90 font-mono truncate">
                      {hoveredPost.title}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}
        </div>
      </div>

      {/* ─── Dark Closing Block (Points to Free Audit + Media Channels) ─── */}
      <section className="relative isolate overflow-hidden bg-forest-black px-5 py-20 text-primary-foreground md:px-10 md:py-28 lg:px-14 border-t border-white/10">
        <TealBackground variant="quiet" />

        <div className="relative mx-auto max-w-4xl text-center">
          <Reveal>
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-mint">
              {t.journal.auditCtaEyebrow}
            </p>
            <h2 className="mt-4 font-display text-4xl sm:text-5xl md:text-6xl font-light tracking-tight text-balance">
              {t.journal.auditCtaHeadline}
            </h2>
            <p className="mt-6 text-base font-light leading-relaxed text-primary-foreground/80 md:text-lg max-w-2xl mx-auto">
              {t.journal.auditCtaBody}
            </p>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Button asChild variant="volka" size="volka" className="rounded-sm">
                <Link to="/audit">
                  <span>{t.journal.auditCtaButton}</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>

            {/* Social channels */}
            <div className="mt-16 border-t border-white/10 pt-10">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-primary-foreground/60 mb-6">
                {t.journal.mediaHeading}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {socials.youtube?.trim() && (
                  <a
                    href={socials.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-sm bg-red-600 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-90"
                  >
                    <Youtube className="size-4" />
                    <span>YouTube</span>
                  </a>
                )}
                {socials.linkedin?.trim() && (
                  <a
                    href={socials.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-sm bg-[#0A66C2] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-90"
                  >
                    <Linkedin className="size-4" />
                    <span>LinkedIn</span>
                  </a>
                )}
                {socials.tiktok?.trim() && (
                  <a
                    href={socials.tiktok}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-sm bg-black px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-90 border border-white/20"
                  >
                    <span>TikTok</span>
                  </a>
                )}
                {socials.twitter?.trim() && (
                  <a
                    href={socials.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-sm bg-neutral-900 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-90 border border-white/20"
                  >
                    <span>X (Twitter)</span>
                  </a>
                )}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

/**
 * The full list of themes: a bottom sheet on phones, a centred panel on larger screens. A native
 * <dialog>, so Escape, focus trapping and the backdrop work without extra code.
 */
function ThemesDialog({
  open,
  onClose,
  stats,
  selected,
  onSelect,
  isFr,
}: {
  open: boolean;
  onClose: () => void;
  stats: { tag: string; count: number }[];
  selected: string | null;
  onSelect: (tag: string | null) => void;
  isFr: boolean;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = React.useState("");
  const [sort, setSort] = React.useState<"count" | "az">("count");

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setFilter("");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const list = React.useMemo(() => {
    const needle = normalizeText(filter.trim());
    const base = needle ? stats.filter((s) => normalizeText(s.tag).includes(needle)) : stats;
    return sort === "az" ? [...base].sort((a, b) => a.tag.localeCompare(b.tag, isFr ? "fr" : "en")) : base;
  }, [stats, filter, sort, isFr]);

  const title = isFr ? "Tous les thèmes" : "All topics";

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-0 mt-auto max-h-[85svh] w-full max-w-none overflow-hidden rounded-t-md bg-background p-0 text-foreground backdrop:bg-forest-black/60 md:m-auto md:max-h-[80svh] md:max-w-lg md:rounded-md"
    >
      <div className="flex max-h-[85svh] flex-col md:max-h-[80svh]">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-2 md:px-6">
          <h2 className="font-display text-2xl font-medium">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFr ? "Fermer" : "Close"}
            className="inline-flex size-11 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 px-5 pt-4 md:px-6">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={isFr ? "Chercher un thème" : "Find a topic"}
              aria-label={isFr ? "Chercher un thème" : "Find a topic"}
              autoComplete="off"
              className="h-12 w-full rounded-sm border border-border bg-background pl-10 pr-3 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-gold-ink"
            />
          </div>
          <button
            type="button"
            onClick={() => setSort((s) => (s === "count" ? "az" : "count"))}
            className="inline-flex h-12 shrink-0 items-center rounded-sm border border-border px-4 text-sm transition-colors hover:border-gold-ink"
          >
            {sort === "count" ? (isFr ? "Trier A–Z" : "Sort A–Z") : isFr ? "Plus utilisés" : "Most used"}
          </button>
        </div>

        <ul className="mt-3 flex-1 overflow-y-auto px-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-3">
          {list.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground">
              {isFr ? "Aucun thème trouvé." : "No topic found."}
            </li>
          )}
          {list.map(({ tag, count }) => {
            const on = tag === selected;
            return (
              <li key={tag}>
                <button
                  type="button"
                  onClick={() => onSelect(on ? null : tag)}
                  aria-pressed={on}
                  className={`flex min-h-12 w-full items-center justify-between gap-4 rounded-sm px-3 text-left text-base transition-colors hover:bg-muted ${
                    on ? "font-semibold text-gold-ink" : "text-foreground"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {on && <Check className="size-4" aria-hidden="true" />}
                    {tag}
                  </span>
                  <span className="text-sm text-muted-foreground">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
