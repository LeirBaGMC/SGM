import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha, formatearFechaHora } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { Dialogo } from "@/shared/ui/Dialogo";
import { Tarjeta } from "@/shared/ui/Tarjeta";
import { TIPO_CONTACTO, type Seguimiento } from "./tipos";

export const CLAVE_MIS_SEGUIMIENTOS = ["followup", "me", "seguimientos"] as const;

/**
 * Seguimientos del tutor que esperan respuesta del postulante (business-rules §4: el postulante responde desde la app).
 * No se muestra nada si no hay pendientes.
 */
export function MensajesTutor() {
  const api = useApi();
  const [respondiendo, setRespondiendo] = useState<Seguimiento | null>(null);
  const pendientes = useQuery({
    queryKey: [...CLAVE_MIS_SEGUIMIENTOS, "pendientes"],
    queryFn: ({ signal }) =>
      api.get<Pagina<Seguimiento>>("followup", "/me/seguimientos", { query: { pendientesDeRespuesta: true, size: 20 }, signal }),
  });

  const items = pendientes.data?.items ?? [];
  if (!items.length) return null;

  return (
    <Tarjeta className="mb-4 border-l-4 border-accion">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <MessageCircle aria-hidden className="size-5" />
        Tu tutor espera tu respuesta
      </h2>
      <ul className="mt-3 space-y-3">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-fondo/50 p-3 text-sm">
            <div className="min-w-0">
              <p className="text-xs text-tinta/70">
                {formatearFechaHora(s.fechaHora)} · {TIPO_CONTACTO[s.tipoContacto] ?? s.tipoContacto}
              </p>
              <p className="mt-0.5 font-medium">{s.accionRealizada}</p>
              {s.recomendaciones && <p className="mt-0.5">Recomendación: {s.recomendaciones}</p>}
              {!!s.compromisos?.length && (
                <ul className="mt-1 list-disc pl-5">
                  {s.compromisos.map((c) => (
                    <li key={c.id}>
                      {c.descripcion}
                      {c.fechaLimite && <span className="text-tinta/70"> (hasta {formatearFecha(c.fechaLimite)})</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Boton tam="chico" onClick={() => setRespondiendo(s)}>
              Responder
            </Boton>
          </li>
        ))}
      </ul>
      {respondiendo && <DialogoResponder seguimiento={respondiendo} alCerrar={() => setRespondiendo(null)} />}
    </Tarjeta>
  );
}

function DialogoResponder({ seguimiento, alCerrar }: { seguimiento: Seguimiento; alCerrar: () => void }) {
  const api = useApi();
  const [texto, setTexto] = useState("");
  const [intentado, setIntentado] = useState(false);
  const responder = useMutacion(
    () => api.post<Seguimiento>("followup", `/seguimientos/${seguimiento.id}/respuesta`, { respuesta: texto.trim() }),
    { exito: "Respuesta enviada a tu tutor.", invalidar: [CLAVE_MIS_SEGUIMIENTOS], alTerminar: alCerrar },
  );
  const vacio = !texto.trim();

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Responder a tu tutor">
      <form
        noValidate
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          setIntentado(true);
          if (!vacio) responder.mutate();
        }}
      >
        <p className="rounded-lg bg-fondo/60 p-3">{seguimiento.accionRealizada}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor="respuesta-seguimiento" className="font-medium">
            Tu respuesta<span aria-hidden className="text-accion"> *</span>
          </label>
          <textarea
            id="respuesta-seguimiento"
            rows={4}
            maxLength={1000}
            aria-invalid={intentado && vacio}
            aria-describedby={intentado && vacio ? "respuesta-error" : undefined}
            className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {intentado && vacio && (
            <p id="respuesta-error" role="alert" className="text-xs text-riesgo-alto">
              Escribe tu respuesta.
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={responder.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={responder.isPending}>
            {responder.isPending ? "Enviando…" : "Enviar"}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
