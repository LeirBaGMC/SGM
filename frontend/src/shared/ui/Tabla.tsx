import type { ReactNode } from "react";
import { cn } from "./cn";

export interface Columna<T> {
  clave: string;
  titulo: string;
  celda: (fila: T) => ReactNode;
  /** "secundaria": se oculta en laptop pequeña (mapa-pantallas §2). */
  prioridad?: "principal" | "secundaria";
  className?: string;
}

export interface TablaProps<T> {
  columnas: Columna<T>[];
  items: T[];
  claveFila: (fila: T) => string;
  acciones?: (fila: T) => ReactNode;
  etiqueta: string;
}

/**
 * Una sola tabla en el DOM. Desde tablet se ve como tabla; en celular cada fila
 * se muestra como tarjeta con el título de la columna junto a cada dato.
 */
export function Tabla<T>(p: TablaProps<T>) {
  // En celular todas las columnas se ven (dentro de la tarjeta); las secundarias se ocultan de 640 a 1365.
  const visible = (c: Columna<T>) => (c.prioridad === "secundaria" ? "sm:hidden laptop:table-cell" : "");
  return (
    <div className="sm:overflow-x-auto">
      <table className="block w-full text-left text-sm sm:table" aria-label={p.etiqueta}>
        <thead className="hidden bg-salvia text-tinta sm:table-header-group">
          <tr>
            {p.columnas.map((c) => (
              <th key={c.clave} scope="col" className={cn("px-3 py-2.5 font-semibold first:rounded-l-lg", visible(c), c.className)}>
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
        <tbody className="block space-y-3 sm:table-row-group sm:space-y-0">
          {p.items.map((fila) => (
            <tr
              key={p.claveFila(fila)}
              className="block rounded-lg border border-papel p-3 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:p-0 sm:last:border-0 sm:transition-colors sm:duration-150 sm:hover:bg-papel/60"
            >
              {p.columnas.map((c, i) => (
                <td
                  key={c.clave}
                  className={cn(
                    "flex justify-between gap-3 py-0.5 sm:table-cell sm:px-3 sm:py-2.5 sm:align-middle",
                    i === 0 && "font-semibold sm:font-normal",
                    visible(c),
                    c.className,
                  )}
                >
                  {i > 0 && (
                    <span aria-hidden className="text-tinta/70 sm:hidden">
                      {c.titulo}
                    </span>
                  )}
                  <span className="min-w-0 sm:contents">{c.celda(fila)}</span>
                </td>
              ))}
              {p.acciones && (
                <td className="block pt-3 sm:table-cell sm:px-3 sm:py-2.5">
                  <div className="flex flex-wrap justify-end gap-2">{p.acciones(fila)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
