import * as React from "react";

type LazyOnViewProps = {
  children: React.ReactNode;
  /** Space kept free before the content appears, so the page doesn't jump. */
  minHeight?: number;
  /** How far ahead of the screen to start loading. */
  rootMargin?: string;
  className?: string;
};

/**
 * Renders its children only once the block is about to scroll into view.
 * Used for heavy blocks (the WebGL globe) so they cost nothing on first load,
 * which matters on slow phones and connections.
 */
export function LazyOnView({
  children,
  minHeight = 0,
  rootMargin = "400px 0px",
  className,
}: LazyOnViewProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  return (
    <div ref={ref} className={className} style={visible ? undefined : { minHeight }}>
      {visible ? children : null}
    </div>
  );
}
