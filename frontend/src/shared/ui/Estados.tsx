import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Boton } from "./Boton";

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-tinta/80">
      <Loader2 aria-hidden className="size-5 animate-spin" />
      {texto}
    </div>
  );
}

export function Esqueleto({ filas = 5 }: { filas?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="space-y-2 p-2">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-md bg-salvia/30" />
      ))}
    </div>
  );
}

export function Vacio({ mensaje, accion }: { mensaje: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 p-10 text-center text-sm text-tinta/80">
      <Inbox aria-hidden className="size-8 text-bosque" />
      <p>{mensaje}</p>
      {accion}
    </div>
  );
}

export function ErrorEstado({ mensaje, reintentar }: { mensaje: string; reintentar?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 p-10 text-center text-sm">
      <AlertTriangle aria-hidden className="size-8 text-riesgo-alto" />
      <p>{mensaje}</p>
      {reintentar && (
        <Boton variante="secundario" onClick={reintentar}>
          Reintentar
        </Boton>
      )}
    </div>
  );
}
