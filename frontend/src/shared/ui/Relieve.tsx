import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

const reducido = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const punteroFino = () => typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;

/**
 * Relieve 3D: la tarjeta se inclina levemente hacia el puntero (máx. 6°) y un brillo sigue al mouse.
 * Solo con mouse y sin "reducir movimiento"; en táctil o con movimiento reducido no hace nada.
 */
export function Relieve({ children, className, intensidad = 6 }: { children: ReactNode; className?: string; intensidad?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const activo = useRef(false);
  useEffect(() => {
    activo.current = punteroFino() && !reducido();
  }, []);

  const mover = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !activo.current) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * intensidad).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * intensidad).toFixed(2)}deg`);
    el.style.setProperty("--bx", `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--by", `${((y + 0.5) * 100).toFixed(1)}%`);
    el.dataset.relieve = "1";
  };
  const salir = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    delete el.dataset.relieve;
  };

  return (
    <div className={cn("[perspective:900px]", className)}>
      <div
        ref={ref}
        onPointerMove={mover}
        onPointerLeave={salir}
        className={cn(
          "group/relieve relative h-full transition-transform duration-300 ease-(--ease-salida) [transform-style:preserve-3d]",
          "[transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] data-[relieve]:duration-100",
        )}
      >
        {children}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-tarjeta opacity-0 transition-opacity duration-300 group-data-[relieve]/relieve:opacity-100"
          style={{ background: "radial-gradient(240px circle at var(--bx,50%) var(--by,50%), rgb(255 255 255 / 0.55), transparent 60%)" }}
        />
      </div>
    </div>
  );
}

/** Cuenta animada desde el valor anterior hasta `valor` (700 ms); con movimiento reducido salta directo. */
export function useConteo(valor: number, ms = 700): number {
  const [mostrado, setMostrado] = useState(reducido() ? valor : 0);
  const desde = useRef(mostrado);
  useEffect(() => {
    if (reducido()) {
      setMostrado(valor);
      return;
    }
    const inicio = performance.now();
    const origen = desde.current;
    let id = 0;
    const paso = (t: number) => {
      const p = Math.min(1, (t - inicio) / ms);
      const v = origen + (valor - origen) * (1 - Math.pow(1 - p, 3));
      setMostrado(v);
      desde.current = v;
      if (p < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor, ms]);
  return mostrado;
}

/** Número que cuenta hasta su valor. */
export function Conteo({ valor, sufijo = "" }: { valor: number; sufijo?: string }) {
  const v = useConteo(valor);
  return (
    <>
      <span aria-hidden>{Math.round(v)}{sufijo}</span>
      <span className="sr-only">{Math.round(valor)}{sufijo}</span>
    </>
  );
}
