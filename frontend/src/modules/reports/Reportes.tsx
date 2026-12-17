import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { guardarArchivo, type Pagina } from "@/shared/api/cliente";
import { aCampoFecha } from "@/shared/fechas";
import { ErrorEstado } from "@/shared/ui/Estados";
import { Boton } from "@/shared/ui/Boton";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import type { Postulacion } from "@/modules/academic/tipos";
import { consultaFiltros, Filtros, FILTROS_VACIOS, type ValorFiltros } from "./Filtros";
import type { Formato } from "./tipos";

type Query = Record<string, string | undefined>;

/** Descarga con el token y guarda el archivo; recuerda qué botón está ocupado. */
export function useDescarga() {
  const api = useApi();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const descargar = async (clave: string, ruta: string, respaldo: string, query?: Query) => {
    setOcupado(clave);
    try {
      guardarArchivo(await api.descargar("reports", ruta, respaldo, { query }));
      toast.success("Reporte descargado.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };
  return { ocupado, descargar };
}

/** Fecha de hoy en Ecuador, para el nombre de respaldo del archivo. */
const hoy = () => aCampoFecha(new Date().toISOString());

/** Reportes (RF-33 a RF-35): matriz consolidada, trazabilidad e individual, en PDF o Excel. */
export function Reportes() {
  const api = useApi();
  const [filtros, setFiltros] = useState<ValorFiltros>(FILTROS_VACIOS);
  const [postulanteId, setPostulanteId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const { ocupado, descargar } = useDescarga();

  const postulaciones = useQuery({
    queryKey: ["academic", "postulaciones", "reporte", filtros.programaId],
    queryFn: async ({ signal }) => {
      const ruta = `/programas/${filtros.programaId}/postulaciones`;
      const pagina = (page: number) =>
        api.get<Pagina<Postulacion>>("academic", ruta, { query: { size: 100, page }, signal });
      const primera = await pagina(1);
      const items = [...primera.items];
      for (let page = 2; (page - 1) * primera.size < primera.total; page++) {
        items.push(...(await pagina(page)).items);
      }
      return items;
    },
    enabled: !!filtros.programaId,
  });
  const normalizar = (valor: string) => valor.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const postulantes = [...new Map(
    (postulaciones.data ?? []).map((p) => [p.postulanteId, {
      id: p.postulanteId,
      nombre: [p.postulante?.nombres, p.postulante?.apellidos].filter(Boolean).join(" ") || p.postulante?.email || "Postulante",
      correo: p.postulante?.email ?? "",
    }]),
  ).values()]
    .filter((p) => p.id === postulanteId || normalizar(`${p.nombre} ${p.correo}`).includes(normalizar(busqueda)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  const cambiarFiltros = (v: ValorFiltros) => {
    if (v.programaId !== filtros.programaId) {
      setPostulanteId("");
      setBusqueda("");
    }
    setFiltros(v);
  };

  const botones = (tipo: "matriz" | "trazabilidad", conFechas: boolean) =>
    (["pdf", "xlsx"] as Formato[]).map((formato) => {
      const clave = `${tipo}-${formato}`;
      return (
        <Boton
          key={formato}
          variante={formato === "pdf" ? "primario" : "secundario"}
          disabled={ocupado !== null}
          onClick={() =>
            void descargar(clave, `/reportes/${tipo}`, `${tipo}-${hoy()}.${formato}`, {
              formato,
              ...consultaFiltros(filtros, conFechas),
            })
          }
        >
          {ocupado === clave ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : formato === "pdf" ? (
            <FileText aria-hidden className="size-4" />
          ) : (
            <FileSpreadsheet aria-hidden className="size-4" />
          )}
          {formato === "pdf" ? "PDF" : "Excel"}
        </Boton>
      );
    });

  return (
    <>
      <EncabezadoPagina titulo="Reportes" />
      <Filtros valor={filtros} cambiar={cambiarFiltros} />
      <p className="-mt-2 mb-4 text-xs text-tinta/70">
        El periodo se aplica a la trazabilidad. Para el reporte individual, elige un programa y un postulante.
      </p>

      <div className="grid gap-4 xl:grid-cols-3">
        <TarjetaReporte
          titulo="Matriz consolidada"
          descripcion="Una fila por inscripción: postulante, programa, fecha de inscripción, avance, días pendientes, tutor, seguimientos, estado y riesgo."
        >
          {botones("matriz", false)}
        </TarjetaReporte>

        <TarjetaReporte
          titulo="Trazabilidad de seguimientos"
          descripcion="Una fila por seguimiento: número, fecha, responsable, tipo de contacto, acción, resultado, respuesta, próxima acción y estado final."
        >
          {botones("trazabilidad", true)}
        </TarjetaReporte>

        <TarjetaReporte
          titulo="Reporte individual"
          descripcion="Datos del postulante, cursos, actividades, evidencias, seguimientos, observaciones y nivel de cumplimiento."
        >
          {postulaciones.isError ? (
            <ErrorEstado mensaje={postulaciones.error.message} reintentar={() => void postulaciones.refetch()} />
          ) : (
            <div className="w-full min-w-0 space-y-3">
              {filtros.programaId && (
                <label className="flex flex-col gap-1 text-sm">
                  Buscar por nombre o correo
                  <input
                    type="search"
                    className="w-full rounded-lg border border-tinta/30 bg-white px-3 py-2"
                    value={busqueda}
                    disabled={postulaciones.isLoading}
                    onChange={(e) => {
                      setBusqueda(e.target.value);
                      setPostulanteId("");
                    }}
                  />
                </label>
              )}
              <label className="flex flex-col gap-1 text-sm">
                Postulante
                <select
                  className="w-full rounded-lg border border-tinta/30 bg-white px-3 py-2 disabled:bg-tinta/5"
                  value={postulanteId}
                  disabled={postulantes.length === 0}
                  onChange={(e) => setPostulanteId(e.target.value)}
                >
                  <option value="">Selecciona…</option>
                  {postulantes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.correo && p.correo !== p.nombre ? `${p.nombre} · ${p.correo}` : p.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <p role="status" className="text-xs text-tinta/70">
                {!filtros.programaId ? "Primero elige un programa." : postulaciones.isLoading
                  ? "Cargando postulantes…" : !postulantes.length ? "No se encontraron postulantes." : ""}
              </p>
            </div>
          )}
          <Boton
            disabled={!postulanteId || postulaciones.isError || ocupado !== null}
            onClick={() => void descargar("individual", `/reportes/individual/${postulanteId}`, `reporte-individual-${hoy()}.pdf`)}
          >
            {ocupado === "individual" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileText aria-hidden className="size-4" />}
            PDF
          </Boton>
        </TarjetaReporte>
      </div>
    </>
  );
}

function TarjetaReporte({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: ReactNode }) {
  return (
    <Tarjeta className="flex flex-col">
      <h2 className="text-base font-semibold">{titulo}</h2>
      <p className="mt-1 flex-1 text-sm text-tinta/80">{descripcion}</p>
      <div className="mt-4 flex flex-wrap items-end gap-2">{children}</div>
    </Tarjeta>
  );
}
