/**
 * Stand-in for the product picture, shown when no cover image has been uploaded yet: a book-like
 * cover in the site's colours, so a new product page never looks empty.
 */
export function ProductCover({ title }: { title: string }) {
  return (
    <div className="relative mx-auto aspect-[3/4] w-[56%] -rotate-3 bg-forest-black p-[8%] text-paper shadow-[0_30px_60px_-25px_rgba(10,35,25,0.55)]">
      <p className="font-display text-sm text-paper/70 md:text-base">Volka Studio</p>
      <p className="mt-[26%] text-balance font-display text-2xl font-light leading-[1.1] md:text-4xl">
        {title}
      </p>
      <span aria-hidden="true" className="absolute inset-x-[8%] bottom-[8%] h-px bg-gold/70" />
    </div>
  );
}
