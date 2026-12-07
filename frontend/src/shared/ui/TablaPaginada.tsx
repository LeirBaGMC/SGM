import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Pagina } from "@/shared/api/cliente";
import { Boton } from "./Boton";
import { ErrorEstado, Esqueleto, Vacio } from "./Estados";
import { cn } from "./cn";

export interface Columna<T> {
  clave: string;
  titulo: string;
  celda: (fila: T) => ReactNode;
  /** "secundaria": se oculta en laptop pequeña (mapa-pantallas §2). */
  prioridad?: "principal" | "secundaria";
  className?: string;
}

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
  const oculta = (c: Columna<T>) => (c.prioridad === "secundaria" ? "hidden laptop:table-cell" : "");

  return (
    <div className={cn(p.cargando && "opacity-60")} aria-busy={p.cargando}>
      {/* Tablet en adelante: tabla con scroll horizontal propio */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-sm" aria-label={p.etiqueta}>
          <thead className="bg-denim text-tinta">
            <tr>
              {p.columnas.map((c) => (
                <th key={c.clave} scope="col" className={cn("px-3 py-2.5 font-semibold first:rounded-l-lg", oculta(c), c.className)}>
                  {c.titulo}
                </th>
              ))}
              {p.acciones && (
                <th scope="col" className="rounded-r-lg px-3 py-2.5 text-right font-semibold">
                  Acciones
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((fila) => (
              <tr key={p.claveFila(fila)} className="border-b border-coco last:border-0 hover:bg-coco/50">
                {p.columnas.map((c) => (
                  <td key={c.clave} className={cn("px-3 py-2.5", oculta(c), c.className)}>
                    {c.celda(fila)}
                  </td>
                ))}
                {p.acciones && <td className="px-3 py-2.5 text-right">{p.acciones(fila)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: tarjetas con el dato principal arriba y acciones al final */}
      <ul className="space-y-3 sm:hidden" aria-label={p.etiqueta}>
        {items.map((fila) => (
          <li key={p.claveFila(fila)} className="rounded-lg border border-coco p-3">
            <dl className="space-y-1 text-sm">
              {p.columnas.map((c, i) => (
                <div key={c.clave} className={i === 0 ? "font-semibold" : "flex justify-between gap-3"}>
                  {i > 0 && <dt className="text-tinta/70">{c.titulo}</dt>}
                  <dd>{c.celda(fila)}</dd>
                </div>
              ))}
            </dl>
            {p.acciones && <div className="mt-3 flex justify-end gap-2">{p.acciones(fila)}</div>}
          </li>
        ))}
      </ul>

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
