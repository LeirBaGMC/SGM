import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { CATEGORIAS, OPCIONES_CATEGORIA, type CategoriaFaq, type Faq } from "./tipos";

const CLAVE = ["chatbot", "gestion", "faq"] as const;
const campo = "rounded-lg border border-tinta/30 bg-white px-3 py-2 text-sm";

/** Preguntas frecuentes que usa el asistente (coordinador). */
export function GestionFaq() {
  const api = useApi();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [editando, setEditando] = useState<Faq | "nueva" | null>(null);
  const [borrando, setBorrando] = useState<Faq | null>(null);

  const datos = useQuery({
    queryKey: [...CLAVE, page, q],
    queryFn: ({ signal }) =>
      api.get<Pagina<Faq>>("chatbot", "/gestion/faq", { query: { page, size: 20, q }, signal }),
    placeholderData: keepPreviousData,
  });

  const borrar = useMutacion(() => api.delete("chatbot", `/gestion/faq/${borrando!.id}`), {
    exito: "Pregunta eliminada.",
    invalidar: [CLAVE],
    alTerminar: () => setBorrando(null),
  });

  const columnas: Columna<Faq>[] = [
    { clave: "pregunta", titulo: "Pregunta", celda: (f) => <span className="font-medium">{f.pregunta}</span> },
    { clave: "categoria", titulo: "Categoría", celda: (f) => CATEGORIAS[f.categoria] ?? f.categoria },
    {
      clave: "estado",
      titulo: "Estado",
      celda: (f) => (
        <span className={f.publicada ? "text-texto-bajo" : "text-tinta/60"}>
          {f.publicada ? "Publicada" : "Borrador"}
        </span>
      ),
    },
    {
      clave: "origen",
      titulo: "Origen",
      prioridad: "secundaria",
      celda: (f) => (f.origen === "BANDEJA" ? "Consulta respondida" : "Manual"),
    },
    { clave: "fecha", titulo: "Actualizada", prioridad: "secundaria", celda: (f) => formatearFecha(f.actualizadoEn) },
  ];

  return (
    <div>
      <EncabezadoPagina
        titulo="Preguntas frecuentes"
        acciones={
          <Boton onClick={() => setEditando("nueva")}>
            <Plus aria-hidden className="size-4" />
            Nueva pregunta
          </Boton>
        }
      />
      <Tarjeta>
        <div className="mb-4">
          <label htmlFor="buscar-faq" className="sr-only">
            Buscar
          </label>
          <input
            id="buscar-faq"
            type="search"
            placeholder="Buscar en preguntas y respuestas…"
            className={`${campo} w-full sm:w-80`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <TablaPaginada
          etiqueta="Preguntas frecuentes"
          columnas={columnas}
          datos={datos.data}
          cargando={datos.isLoading}
          error={datos.error}
          reintentar={() => void datos.refetch()}
          claveFila={(f) => f.id}
          alCambiarPagina={setPage}
          vacio="No hay preguntas frecuentes."
          acciones={(f) => (
            <div className="flex gap-1">
              <Boton variante="fantasma" tam="icono" aria-label="Editar" onClick={() => setEditando(f)}>
                <Pencil aria-hidden className="size-4" />
              </Boton>
              <Boton variante="fantasma" tam="icono" aria-label="Eliminar" onClick={() => setBorrando(f)}>
                <Trash2 aria-hidden className="size-4" />
              </Boton>
            </div>
          )}
        />
      </Tarjeta>
      {editando && <DialogoFaq faq={editando === "nueva" ? null : editando} alCerrar={() => setEditando(null)} />}
      <ConfirmarAccion
        abierto={!!borrando}
        titulo="Eliminar pregunta"
        mensaje={<>¿Eliminar «{borrando?.pregunta}»? El asistente dejará de usarla.</>}
        textoConfirmar="Eliminar"
        ocupado={borrar.isPending}
        alConfirmar={() => borrar.mutate(undefined)}
        alCerrar={() => setBorrando(null)}
      />
    </div>
  );
}

function DialogoFaq({ faq, alCerrar }: { faq: Faq | null; alCerrar: () => void }) {
  const api = useApi();
  const [pregunta, setPregunta] = useState(faq?.pregunta ?? "");
  const [respuesta, setRespuesta] = useState(faq?.respuesta ?? "");
  const [categoria, setCategoria] = useState<CategoriaFaq>(faq?.categoria ?? "OTROS");
  const [publicada, setPublicada] = useState(faq?.publicada ?? true);
  const guardar = useMutacion(
    () => {
      const body = { pregunta: pregunta.trim(), respuesta: respuesta.trim(), categoria, publicada };
      return faq ? api.put<Faq>("chatbot", `/gestion/faq/${faq.id}`, body) : api.post<Faq>("chatbot", "/gestion/faq", body);
    },
    { exito: faq ? "Pregunta actualizada." : "Pregunta creada.", invalidar: [CLAVE], alTerminar: alCerrar },
  );
  const valido = pregunta.trim() && respuesta.trim();

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={faq ? "Editar pregunta" : "Nueva pregunta"} ancho="amplio">
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (valido) guardar.mutate(undefined);
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="faq-pregunta" className="font-medium">Pregunta</label>
          <input id="faq-pregunta" className={campo} value={pregunta} onChange={(e) => setPregunta(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="faq-respuesta" className="font-medium">Respuesta</label>
          <textarea id="faq-respuesta" rows={5} className={campo} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} required />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="faq-categoria" className="font-medium">Categoría</label>
            <select id="faq-categoria" className={campo} value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaFaq)}>
              {OPCIONES_CATEGORIA.map((o) => (
                <option key={o.valor} value={o.valor}>{o.texto}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 pb-2">
            <input type="checkbox" checked={publicada} onChange={(e) => setPublicada(e.target.checked)} />
            Publicada (el asistente la usa)
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={guardar.isPending}>Cancelar</Boton>
          <Boton type="submit" disabled={!valido || guardar.isPending}>{guardar.isPending ? "Guardando…" : "Guardar"}</Boton>
        </div>
      </form>
    </Dialogo>
  );
}
