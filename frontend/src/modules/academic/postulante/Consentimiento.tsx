import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import { Boton } from "@/shared/ui/Boton";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { Tarjeta } from "@/shared/ui/Tarjeta";

export interface ConsentimientoVersion {
  version: string;
  texto: string;
  vigenteDesde: string;
}

export const CLAVE_ME = ["academic", "me"] as const;

/** Aceptación del consentimiento LOPDP: hace falta antes de guardar datos personales e inscribirse. */
export function AceptarConsentimiento() {
  const api = useApi();
  const [leido, setLeido] = useState(false);
  const texto = useQuery({
    queryKey: ["academic", "consentimiento", "vigente"],
    queryFn: ({ signal }) => api.get<ConsentimientoVersion>("academic", "/consentimiento/vigente", { signal }),
  });
  const aceptar = useMutacion(
    (version: string) => api.post("academic", "/me/consentimiento", { version }),
    { exito: "Consentimiento aceptado.", invalidar: [CLAVE_ME] },
  );

  return (
    <Tarjeta className="mb-6 border-l-4 border-bosque">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
        <ShieldCheck aria-hidden className="size-5 text-bosque" />
        Tratamiento de tus datos personales
      </h2>
      {texto.isLoading ? (
        <Esqueleto filas={2} />
      ) : texto.isError ? (
        <ErrorEstado mensaje={texto.error.message} reintentar={() => void texto.refetch()} />
      ) : (
        texto.data && (
          <>
            <p className="text-sm whitespace-pre-line">{texto.data.texto}</p>
            <p className="mt-2 text-xs text-tinta/70">Versión {texto.data.version}</p>
            <label className="mt-4 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-monet" checked={leido} onChange={(e) => setLeido(e.target.checked)} />
              Leí el texto y autorizo el tratamiento de mis datos.
            </label>
            <div className="mt-4">
              <Boton onClick={() => aceptar.mutate(texto.data.version)} disabled={!leido || aceptar.isPending}>
                {aceptar.isPending ? "Guardando…" : "Aceptar"}
              </Boton>
            </div>
          </>
        )
      )}
    </Tarjeta>
  );
}
