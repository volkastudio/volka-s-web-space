import { ChevronLeft, ChevronRight, X } from "lucide-react";
import * as React from "react";

/**
 * Small thumbnails of the inside of the product (pages, screens). A tap opens the picture large in a
 * native <dialog> (focus trap, Escape and backdrop click come with it), with previous / next.
 */
export function PreviewGallery({ images, title }: { images: string[]; title: string }) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const [index, setIndex] = React.useState(0);
  const count = images.length;

  const openAt = (i: number) => {
    setIndex(i);
    dialogRef.current?.showModal();
  };
  const close = () => dialogRef.current?.close();
  const go = React.useCallback(
    (step: number) => setIndex((current) => (current + step + count) % count),
    [count],
  );

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowRight") go(1);
    if (event.key === "ArrowLeft") go(-1);
  };

  if (count === 0) return null;
  const current = images[index] ?? images[0];

  return (
    <>
      <ul className="grid grid-cols-4 gap-2 sm:gap-3">
        {images.map((src, i) => (
          <li key={src}>
            <button
              type="button"
              onClick={() => openAt(i)}
              aria-label={`Agrandir l'aperçu ${i + 1} sur ${count}`}
              className="group block w-full overflow-hidden border border-primary/15 bg-paper transition hover:border-primary/40"
            >
              <img
                src={src}
                alt={`Aperçu de ${title}, ${i + 1}`}
                loading="lazy"
                className="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={`Aperçu de ${title}`}
        onKeyDown={onKeyDown}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="m-auto max-h-[92svh] w-[min(92vw,34rem)] bg-transparent p-0 backdrop:bg-forest-black/85"
      >
        <div className="relative">
          <img
            src={current}
            alt={`Aperçu de ${title}, ${index + 1} sur ${count}`}
            className="max-h-[84svh] w-full bg-paper object-contain"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Fermer"
            className="absolute right-2 top-2 flex size-11 items-center justify-center bg-forest-black/80 text-paper"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Aperçu précédent"
                className="absolute left-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center bg-forest-black/80 text-paper"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Aperçu suivant"
                className="absolute right-2 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center bg-forest-black/80 text-paper"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
