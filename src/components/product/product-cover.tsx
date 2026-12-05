/**
 * Stand-in for the product picture while no image has been uploaded: it fills the frame like a real
 * cover would (dark panel, big title, gold rule), so a new product page never looks empty.
 * Place it inside a `relative` frame.
 */
export function ProductCover({ title }: { title: string }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-between overflow-hidden bg-forest-black p-7 text-paper md:p-12">
      <span
        aria-hidden="true"
        className="absolute -right-24 -top-24 size-80 rounded-full border border-gold/30 md:size-[28rem]"
      />
      <span
        aria-hidden="true"
        className="absolute -right-10 -top-10 size-52 rounded-full border border-gold/20 md:size-72"
      />
      <p className="relative font-display text-lg text-paper/70 md:text-xl">Volka Studio</p>
      <div className="relative">
        <p className="max-w-[14ch] text-balance font-display text-4xl font-light leading-[1.05] md:text-6xl">
          {title}
        </p>
        <span aria-hidden="true" className="mt-6 block h-px w-16 bg-gold" />
      </div>
    </div>
  );
}
