import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export interface Miga {
  texto: string;
  a?: string;
}

/** Ruta de navegación (programa › convocatoria › curso). La última miga es la página actual. */
export function Migas({ items }: { items: Miga[] }) {
  return (
    <nav aria-label="Ruta de navegación" className="mb-2 text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-tinta/70">
        {items.map((m, i) => (
          <li key={`${i}-${m.texto}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight aria-hidden className="size-3.5" />}
            {m.a ? (
              <Link to={m.a} className="underline-offset-2 hover:text-tinta hover:underline">
                {m.texto}
              </Link>
            ) : (
              <span aria-current="page" className="font-medium text-tinta">
                {m.texto}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
