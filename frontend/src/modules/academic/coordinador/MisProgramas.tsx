import { useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarRange, Users } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { CLAVES } from "./consultas";
import type { Programa } from "../tipos";

export const claseEnlaceBoton =
  "inline-flex items-center gap-2 rounded-lg border border-marca/40 bg-white px-3 py-1.5 text-xs font-medium text-tinta hover:bg-fondo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion";

const columnas: Columna<Programa>[] = [
  { clave: "nombre", titulo: "Programa", celda: (p) => p.nombre },
  {
    clave: "descripcion",
    titulo: "Descripción",
    prioridad: "secundaria",
    className: "max-w-md truncate",
    celda: (p) => p.descripcion || "—",
  },
  {
    clave: "estado",
    titulo: "Estado",
    celda: (p) => <span className={p.activo ? "text-riesgo-bajo" : "text-tinta/70"}>{p.activo ? "Activo" : "Inactivo"}</span>,
  },
];

/** Mis programas (coordinador, solo lectura: D-19). Punto de entrada a convocatorias y postulantes. */
export function MisProgramas() {
  const api = useApi();
  const [filtros, setFiltros] = useState({ page: 1, size: 20 });
  const consulta = useQuery({
    queryKey: [...CLAVES.programas, filtros],
    queryFn: ({ signal }) => api.get<Pagina<Programa>>("academic", "/programas", { query: filtros, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <EncabezadoPagina titulo="Mis programas" />
      <Tarjeta>
        <TablaPaginada
          etiqueta="Mis programas"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(p) => p.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          vacio="Todavía no coordinas ningún programa. Pide al administrador que te asigne uno."
          acciones={(p) => (
            <>
              <Link to={`/coordinador/programas/${p.id}/convocatorias`} className={claseEnlaceBoton} aria-label={`Convocatorias de ${p.nombre}`}>
                <CalendarRange aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Convocatorias</span>
              </Link>
              <Link to={`/coordinador/inscripciones?programa=${p.id}`} className={claseEnlaceBoton} aria-label={`Postulantes de ${p.nombre}`}>
                <Users aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Postulantes</span>
              </Link>
            </>
          )}
        />
      </Tarjeta>
    </>
  );
}
