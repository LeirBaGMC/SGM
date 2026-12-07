import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Pagina } from "@/shared/api/cliente";
import { Boton } from "./Boton";
import { ErrorEstado, Esqueleto, Vacio } from "./Estados";
import { cn } from "./cn";
import { Tabla, type Columna } from "./Tabla";

export type { Columna };

export interface TablaPaginadaProps<T> {
  columnas: Columna<T>[];
  datos: Pagina<T> | undefined;
  cargando: boolean;
  error: Error | null;
  reintentar?: () => void;
  claveFila: (fila: T) => string;
  alCambiarPagina: (page: number) => void;
  alCambiarTamano?: (size: number) => void;
  vacio?: string;
  acciones?: (fila: T) => ReactNode;
  etiqueta: string;
}

const TAMANOS = [10, 20, 50];

/** Tabla con paginación del servidor; en celular cada fila es una tarjeta. */
export function TablaPaginada<T>(p: TablaPaginadaProps<T>) {
  if (p.cargando && !p.datos) return <Esqueleto />;
  if (p.error && !p.datos) return <ErrorEstado mensaje={p.error.message} reintentar={p.reintentar} />;
  if (!p.datos || p.datos.items.length === 0) return <Vacio mensaje={p.vacio ?? "No hay registros para mostrar."} />;

  const { items, page, size, total } = p.datos;
  const paginas = Math.max(1, Math.ceil(total / size));
  const desde = (page - 1) * size + 1;
  const hasta = Math.min(page * size, total);

  return (
    <div className={cn(p.cargando && "opacity-60")} aria-busy={p.cargando}>
      <Tabla columnas={p.columnas} items={items} claveFila={p.claveFila} acciones={p.acciones} etiqueta={p.etiqueta} />

      <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span>
            {desde}–{hasta} de {total}
          </span>
          {p.alCambiarTamano && (
            <label className="flex items-center gap-1">
              <span className="sr-only sm:not-sr-only">Filas por página</span>
              <select
                className="rounded-md border border-tinta/30 bg-white px-2 py-1"
                value={size}
                onChange={(e) => p.alCambiarTamano?.(Number(e.target.value))}
              >
                {TAMANOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Boton variante="secundario" tam="chico" disabled={page <= 1} onClick={() => p.alCambiarPagina(page - 1)} aria-label="Página anterior">
            <ChevronLeft aria-hidden className="size-4" />
          </Boton>
          <span>
            Página {page} de {paginas}
          </span>
          <Boton variante="secundario" tam="chico" disabled={page >= paginas} onClick={() => p.alCambiarPagina(page + 1)} aria-label="Página siguiente">
            <ChevronRight aria-hidden className="size-4" />
          </Boton>
        </div>
      </nav>
    </div>
  );
}
