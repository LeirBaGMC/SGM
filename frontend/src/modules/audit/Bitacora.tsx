import { TONO } from "@/shared/ui/tonos";
import { useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileSearch } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { deCampoFecha, formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Dialogo } from "@/shared/ui/Dialogo";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { nombreEvento, nombreOperacion, nombreRecurso, OPERACIONES, RECURSOS, ROLES, type RegistroAuditoria } from "./tipos";

const claseCampo = "rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm";
const FILTROS_VACIOS = { entidad: "", operacion: "", resultado: "", desde: "", hasta: "" };

/** Parámetros del contrato a partir de los filtros de la pantalla (las fechas van en hora de Ecuador). */
export function consultaBitacora(f: typeof FILTROS_VACIOS & { page: number; size: number }) {
  return {
    page: f.page,
    size: f.size,
    entidad: f.entidad,
    operacion: f.operacion,
    resultado: f.resultado,
    desde: f.desde ? deCampoFecha(f.desde, "inicio") : "",
    hasta: f.hasta ? deCampoFecha(f.hasta, "fin") : "",
  };
}

function Resultado({ r }: { r: RegistroAuditoria["resultado"] }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        r === "EXITO" ? TONO.ok : TONO.error,
      )}
    >
      {r === "EXITO" ? "Éxito" : "Fallo"}
    </span>
  );
}

const actor = (r: RegistroAuditoria) =>
  r.actorId === "system" ? "Sistema" : r.actorRol ? (ROLES[r.actorRol] ?? r.actorRol) : "Usuario";

const columnas: Columna<RegistroAuditoria>[] = [
  { clave: "fecha", titulo: "Fecha", celda: (r) => formatearFechaHora(r.ocurridoEn) },
  { clave: "evento", titulo: "Evento", celda: (r) => <span className="font-medium">{nombreEvento(r.tipoEvento)}</span> },
  { clave: "operacion", titulo: "Operación", celda: (r) => nombreOperacion(r.operacion) },
  {
    clave: "recurso",
    titulo: "Recurso",
    prioridad: "secundaria",
    celda: (r) => nombreRecurso(r.recurso),
  },
  { clave: "actor", titulo: "Actor", prioridad: "secundaria", celda: actor },
  { clave: "resultado", titulo: "Resultado", celda: (r) => <Resultado r={r.resultado} /> },
];

/** Bitácora de auditoría (admin y coordinador, solo lectura): todo lo que pasó en el sistema, del más reciente al más antiguo. */
export function Bitacora() {
  const api = useApi();
  const [filtros, setFiltros] = useState({ page: 1, size: 20, ...FILTROS_VACIOS });
  const [detalle, setDetalle] = useState<RegistroAuditoria | null>(null);
  const botonDetalle = useRef<HTMLButtonElement>(null);
  const cerrarDetalle = () => {
    setDetalle(null);
    requestAnimationFrame(() => botonDetalle.current?.focus());
  };
  const consulta = useQuery({
    queryKey: ["audit", "bitacora", filtros],
    queryFn: ({ signal }) => api.get<Pagina<RegistroAuditoria>>("audit", "/bitacora", { query: consultaBitacora(filtros), signal }),
    placeholderData: keepPreviousData,
  });
  const cambiar = (c: Partial<typeof FILTROS_VACIOS>) => setFiltros((f) => ({ ...f, ...c, page: 1 }));
  const hayFiltros = Object.entries(FILTROS_VACIOS).some(([k]) => filtros[k as keyof typeof FILTROS_VACIOS] !== "");

  return (
    <>
      <EncabezadoPagina titulo="Bitácora de auditoría" />
      <Tarjeta>
        <div className="mb-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3 laptop:grid-cols-6 laptop:items-end">
          <label className="flex flex-col gap-1">
            Recurso
            <select className={claseCampo} value={filtros.entidad} onChange={(e) => cambiar({ entidad: e.target.value })}>
              <option value="">Todos</option>
              {Object.entries(RECURSOS)
                .sort(([, a], [, b]) => a.localeCompare(b, "es"))
                .map(([clave, texto]) => (
                  <option key={clave} value={clave}>
                    {texto}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Operación
            <select className={claseCampo} value={filtros.operacion} onChange={(e) => cambiar({ operacion: e.target.value })}>
              <option value="">Todas</option>
              {Object.entries(OPERACIONES)
                .sort(([, a], [, b]) => a.localeCompare(b, "es"))
                .map(([clave, texto]) => (
                  <option key={clave} value={clave}>
                    {texto}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Resultado
            <select className={claseCampo} value={filtros.resultado} onChange={(e) => cambiar({ resultado: e.target.value })}>
              <option value="">Todos</option>
              <option value="EXITO">Éxito</option>
              <option value="FALLO">Fallo</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Desde
            <input
              type="date"
              className={claseCampo}
              value={filtros.desde}
              max={filtros.hasta || undefined}
              onChange={(e) => cambiar({ desde: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            Hasta
            <input
              type="date"
              className={claseCampo}
              value={filtros.hasta}
              min={filtros.desde || undefined}
              onChange={(e) => cambiar({ hasta: e.target.value })}
            />
          </label>
          <Boton variante="secundario" disabled={!hayFiltros} onClick={() => cambiar(FILTROS_VACIOS)}>
            Limpiar filtros
          </Boton>
        </div>
        <TablaPaginada
          etiqueta="Bitácora"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(r) => r.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio={hayFiltros ? "No hay registros con esos filtros." : "Todavía no hay registros en la bitácora."}
          acciones={(r) => (
            <Boton variante="secundario" tam="chico" onClick={(e) => { botonDetalle.current = e.currentTarget; setDetalle(r); }} aria-label={`Ver detalle: ${nombreEvento(r.tipoEvento)}, ${formatearFechaHora(r.ocurridoEn)}`}>
              <FileSearch aria-hidden className="size-3.5" />
              <span className="hidden laptop:inline">Detalle</span>
            </Boton>
          )}
        />
      </Tarjeta>
      {detalle && <DialogoDetalle registro={detalle} alCerrar={cerrarDetalle} />}
    </>
  );
}

function Lista({ filas, className }: { filas: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[10rem_1fr]", className)}>
      {filas.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-medium text-tinta/70">{k}</dt>
          <dd className="break-all">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DialogoDetalle({ registro: r, alCerrar }: { registro: RegistroAuditoria; alCerrar: () => void }) {
  const filas: [string, React.ReactNode][] = [
    ["Qué pasó", nombreEvento(r.tipoEvento)],
    ["Fecha", formatearFechaHora(r.ocurridoEn)],
    ["Operación", nombreOperacion(r.operacion)],
    ["Recurso", nombreRecurso(r.recurso)],
    ["Quién", actor(r)],
    ["Resultado", <Resultado key="r" r={r.resultado} />],
  ];
  const tecnicos: [string, React.ReactNode][] = [
    ["Tipo de evento", <code key="e">{r.tipoEvento}</code>],
    ["ID del recurso", r.recursoId],
    ["ID del actor", r.actorId],
    ["ID del postulante", r.postulanteId ?? "—"],
    ["ID del evento", r.eventId],
    ["Correlación", r.correlationId],
    ...Object.entries(r.detalle ?? {}).map(
      ([k, v]): [string, React.ReactNode] => [k, typeof v === "object" ? JSON.stringify(v) : String(v)],
    ),
  ];
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Detalle del registro" ancho="amplio">
      <Lista filas={filas} className="text-sm" />
      <details className="mt-4 rounded-lg bg-fondo/50 p-3 text-xs">
        <summary className="cursor-pointer text-sm font-semibold">Datos técnicos (para soporte)</summary>
        <Lista filas={tecnicos} className="mt-3 gap-y-1" />
      </details>
    </Dialogo>
  );
}
