import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { deCampoFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import type { Convocatoria, Curso, Programa } from "@/modules/academic/tipos";

export interface ValorFiltros {
  programaId: string;
  convocatoriaId: string;
  cursoId: string;
  /** "yyyy-MM-dd" de los <input type="date">; vacío = sin límite. */
  desde: string;
  hasta: string;
}

export const FILTROS_VACIOS: ValorFiltros = { programaId: "", convocatoriaId: "", cursoId: "", desde: "", hasta: "" };

/** Parámetros para reports: ids vacíos se omiten y las fechas van en hora de Ecuador. */
export function consultaFiltros(f: ValorFiltros, conFechas = true) {
  return {
    programaId: f.programaId || undefined,
    convocatoriaId: f.convocatoriaId || undefined,
    cursoId: f.cursoId || undefined,
    desde: conFechas && f.desde ? deCampoFecha(f.desde, "inicio") : undefined,
    hasta: conFechas && f.hasta ? deCampoFecha(f.hasta, "fin") : undefined,
  };
}

const claseCampo = "rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-tinta/5 disabled:text-tinta/70";

/**
 * Filtros en una fila sobre los datos (programa → convocatoria → curso, y periodo).
 * Cambiar un nivel limpia los de abajo. El backend ya limita los programas al alcance del rol.
 */
export function Filtros({
  valor,
  cambiar,
  conFechas = true,
}: {
  valor: ValorFiltros;
  cambiar: (v: ValorFiltros) => void;
  conFechas?: boolean;
}) {
  const api = useApi();
  const programas = useQuery({
    queryKey: ["academic", "programas", "filtro"],
    queryFn: ({ signal }) => api.get<Pagina<Programa>>("academic", "/programas", { query: { size: 100 }, signal }),
    staleTime: 60_000,
  });
  const convocatorias = useQuery({
    queryKey: ["academic", "convocatorias", "filtro", valor.programaId],
    queryFn: ({ signal }) =>
      api.get<Pagina<Convocatoria>>("academic", `/programas/${valor.programaId}/convocatorias`, { query: { size: 100 }, signal }),
    enabled: !!valor.programaId,
    staleTime: 60_000,
  });
  const cursos = useQuery({
    queryKey: ["academic", "cursos", "filtro", valor.convocatoriaId],
    queryFn: ({ signal }) =>
      api.get<Pagina<Curso>>("academic", `/convocatorias/${valor.convocatoriaId}/cursos`, { query: { size: 100 }, signal }),
    enabled: !!valor.convocatoriaId,
    staleTime: 60_000,
  });

  const hayFiltros = Object.values(valor).some(Boolean);

  return (
    <div role="group" aria-label="Filtros" className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-3 text-sm">
      <label className="flex flex-col gap-1">
        Programa
        <select
          className={claseCampo}
          value={valor.programaId}
          onChange={(e) => cambiar({ ...valor, programaId: e.target.value, convocatoriaId: "", cursoId: "" })}
        >
          <option value="">Todos</option>
          {programas.data?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Convocatoria
        <select
          className={claseCampo}
          value={valor.convocatoriaId}
          disabled={!valor.programaId}
          onChange={(e) => cambiar({ ...valor, convocatoriaId: e.target.value, cursoId: "" })}
        >
          <option value="">{valor.programaId ? "Todas" : "Elige programa"}</option>
          {convocatorias.data?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Curso
        <select
          className={claseCampo}
          value={valor.cursoId}
          disabled={!valor.convocatoriaId}
          onChange={(e) => cambiar({ ...valor, cursoId: e.target.value })}
        >
          <option value="">{valor.convocatoriaId ? "Todos" : "Elige convocatoria"}</option>
          {cursos.data?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      {conFechas && (
        <>
          <label className="flex flex-col gap-1">
            Desde
            <input
              type="date"
              className={claseCampo}
              value={valor.desde}
              max={valor.hasta || undefined}
              onChange={(e) => cambiar({ ...valor, desde: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            Hasta
            <input
              type="date"
              className={claseCampo}
              value={valor.hasta}
              min={valor.desde || undefined}
              onChange={(e) => cambiar({ ...valor, hasta: e.target.value })}
            />
          </label>
        </>
      )}
      {hayFiltros && (
        <Boton variante="fantasma" tam="chico" onClick={() => cambiar(FILTROS_VACIOS)}>
          Limpiar filtros
        </Boton>
      )}
    </div>
  );
}
