import { AlertOctagon, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "./cn";

export type NivelRiesgo = "SIN_RIESGO" | "BAJO" | "MEDIO" | "ALTO";

// Color + ícono + texto, nunca solo color. Ámbar como fondo con texto Tinta (D-26).
const NIVELES = {
  SIN_RIESGO: { texto: "Sin riesgo", Icono: CheckCircle2, clase: "bg-riesgo-bajo/15 text-tinta" },
  BAJO: { texto: "Riesgo bajo", Icono: CheckCircle2, clase: "bg-riesgo-bajo text-white" },
  MEDIO: { texto: "Riesgo medio", Icono: AlertTriangle, clase: "bg-riesgo-medio/25 text-tinta" },
  ALTO: { texto: "Riesgo alto", Icono: AlertOctagon, clase: "bg-riesgo-alto text-white" },
} as const;

export function Semaforo({ nivel, className }: { nivel: NivelRiesgo | null | undefined; className?: string }) {
  if (!nivel) return <span className="text-xs text-tinta/70">Por iniciar</span>;
  const { texto, Icono, clase } = NIVELES[nivel];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", clase, className)}>
      <Icono aria-hidden className="size-3.5" />
      {texto}
    </span>
  );
}
