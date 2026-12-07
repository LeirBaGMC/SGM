import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "./cn";

const estilos = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variante: {
        // Texto blanco solo sobre Lacquer Red (tokens.md).
        primario: "bg-laca text-white hover:bg-laca-oscuro",
        secundario: "border border-tinta bg-white text-tinta hover:bg-coco",
        fantasma: "text-tinta hover:bg-tinta/5",
      },
      tam: { normal: "", chico: "px-3 py-1.5 text-xs", icono: "size-9 p-0" },
    },
    defaultVariants: { variante: "primario", tam: "normal" },
  },
);

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof estilos> {}

export const Boton = forwardRef<HTMLButtonElement, BotonProps>(
  // Si el botón solo muestra un ícono en pantallas medianas, el aria-label sirve también de descripción al pasar el mouse.
  ({ className, variante, tam, type = "button", title, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      title={title ?? props["aria-label"]}
      className={cn(estilos({ variante, tam }), className)}
      {...props}
    />
  ),
);
Boton.displayName = "Boton";
