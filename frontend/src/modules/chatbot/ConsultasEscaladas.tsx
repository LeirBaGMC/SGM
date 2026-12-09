import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { Dialogo } from "@/shared/ui/Dialogo";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { OPCIONES_CATEGORIA, type CategoriaFaq, type EstadoPregunta, type PreguntaPendiente } from "./tipos";

const CLAVE = ["chatbot", "bandeja"] as const;
const campo = "rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm";
const ESTADOS: Record<EstadoPregunta, string> = { PENDIENTE: "Pendientes", RESPONDIDA: "Respondidas", DESCARTADA: "Descartadas" };

/** Bandeja de preguntas que el asistente no supo responder (coordinador). */
export function ConsultasEscaladas() {
  const api = useApi();
  const [estado, setEstado] = useState<EstadoPregunta>("PENDIENTE");
  const [page, setPage] = useState(1);
  const [abierta, setAbierta] = useState<PreguntaPendiente | null>(null);

  const datos = useQuery({
    queryKey: [...CLAVE, estado, page],
    queryFn: ({ signal }) =>
      api.get<Pagina<PreguntaPendiente>>("chatbot", "/bandeja/preguntas", { query: { estado, page, size: 20 }, signal }),
    placeholderData: keepPreviousData,
  });

  const columnas: Columna<PreguntaPendiente>[] = [
    { clave: "codigo", titulo: "Código", prioridad: "secundaria", celda: (p) => p.codigo },
    { clave: "pregunta", titulo: "Pregunta", celda: (p) => <span className="font-medium">{p.pregunta}</span> },
    { clave: "veces", titulo: "Veces", celda: (p) => p.vecesPreguntada ?? 1 },
    { clave: "fecha", titulo: "Recibida", celda: (p) => formatearFechaHora(p.creadaEn) },
    ...(estado === "RESPONDIDA"
      ? [{ clave: "respuesta", titulo: "Respuesta", celda: (p: PreguntaPendiente) => p.respuesta }]
      : []),
  ];

  return (
    <div>
      <EncabezadoPagina titulo="Consultas escaladas" />
      <Tarjeta>
        <div role="tablist" aria-label="Estado" className="mb-4 flex gap-2">
          {(Object.keys(ESTADOS) as EstadoPregunta[]).map((e) => (
            <Boton
              key={e}
              role="tab"
              aria-selected={estado === e}
              tam="chico"
              variante={estado === e ? "primario" : "secundario"}
              onClick={() => {
                setEstado(e);
                setPage(1);
              }}
            >
              {ESTADOS[e]}
            </Boton>
          ))}
        </div>
        <TablaPaginada
          etiqueta="Consultas escaladas"
          columnas={columnas}
          datos={datos.data}
          cargando={datos.isLoading}
          error={datos.error}
          reintentar={() => void datos.refetch()}
          claveFila={(p) => p.id}
          alCambiarPagina={setPage}
          vacio={estado === "PENDIENTE" ? "No hay consultas por responder." : "No hay consultas en este estado."}
          acciones={
            estado === "PENDIENTE"
              ? (p) => (
                  <Boton tam="chico" onClick={() => setAbierta(p)}>
                    Responder
                  </Boton>
                )
              : undefined
          }
        />
      </Tarjeta>
      {abierta && <DialogoResponder pregunta={abierta} alCerrar={() => setAbierta(null)} />}
    </div>
  );
}

function DialogoResponder({ pregunta, alCerrar }: { pregunta: PreguntaPendiente; alCerrar: () => void }) {
  const api = useApi();
  const [respuesta, setRespuesta] = useState("");
  const [categoria, setCategoria] = useState<CategoriaFaq>("OTROS");
  const invalidar = [CLAVE, ["chatbot", "gestion", "faq"]];
  const responder = useMutacion(
    () => api.post("chatbot", `/bandeja/preguntas/${pregunta.id}/respuesta`, { respuesta: respuesta.trim(), categoria }),
    { exito: "Respuesta publicada como pregunta frecuente.", invalidar, alTerminar: alCerrar },
  );
  const descartar = useMutacion(() => api.post("chatbot", `/bandeja/preguntas/${pregunta.id}/descarte`, {}), {
    exito: "Consulta descartada.",
    invalidar,
    alTerminar: alCerrar,
  });
  const ocupado = responder.isPending || descartar.isPending;

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Responder ${pregunta.codigo}`} ancho="amplio">
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (respuesta.trim()) responder.mutate(undefined);
        }}
      >
        <p className="rounded-lg bg-fondo/60 p-3">{pregunta.pregunta}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor="bandeja-respuesta" className="font-medium">Respuesta</label>
          <textarea id="bandeja-respuesta" rows={5} className={campo} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} />
          <p className="text-xs text-tinta/70">Se publicará como pregunta frecuente y el asistente la usará desde ahora.</p>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="bandeja-categoria" className="font-medium">Categoría</label>
          <select id="bandeja-categoria" className={`${campo} w-fit`} value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaFaq)}>
            {OPCIONES_CATEGORIA.map((o) => (
              <option key={o.valor} value={o.valor}>{o.texto}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <Boton variante="fantasma" onClick={() => descartar.mutate(undefined)} disabled={ocupado}>Descartar</Boton>
          <div className="flex gap-2">
            <Boton variante="secundario" onClick={alCerrar} disabled={ocupado}>Cancelar</Boton>
            <Boton type="submit" disabled={!respuesta.trim() || ocupado}>{responder.isPending ? "Publicando…" : "Publicar respuesta"}</Boton>
          </div>
        </div>
      </form>
    </Dialogo>
  );
}
