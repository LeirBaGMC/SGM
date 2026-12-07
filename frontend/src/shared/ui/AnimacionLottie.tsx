import { useEffect, useRef } from "react";

type Props = {
  /** Carga perezosa del JSON de la animación (Lottie). */
  cargar: () => Promise<{ default: unknown }>;
  className?: string;
};

/**
 * Reproduce una animación Lottie en SVG (vectorial, nítida a cualquier tamaño).
 * El reproductor y el JSON se cargan aparte para no frenar la primera pintura.
 * Con "reducir movimiento" muestra un cuadro fijo y no anima.
 */
export function AnimacionLottie({ cargar, className }: Props) {
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let destruir: (() => void) | undefined;
    let cancelado = false;
    const reducido =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    void Promise.all([
      import("lottie-web/build/player/lottie_svg"),
      cargar(),
    ]).then(([{ default: lottie }, { default: datos }]) => {
      if (cancelado || !caja.current) return;
      const anim = lottie.loadAnimation({
        container: caja.current,
        renderer: "svg",
        loop: !reducido,
        autoplay: !reducido,
        animationData: datos,
        rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
      });
      if (reducido) anim.goToAndStop(anim.totalFrames - 1, true);
      destruir = () => anim.destroy();
    });
    return () => {
      cancelado = true;
      destruir?.();
    };
  }, [cargar]);

  return <div ref={caja} aria-hidden className={className} />;
}
