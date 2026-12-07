import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Save } from "lucide-react";
import { format } from "date-fns-tz";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import { Boton } from "@/shared/ui/Boton";
import { ErrorEstado, Esqueleto, Vacio } from "@/shared/ui/Estados";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { cn } from "@/shared/ui/cn";
import { AYUDA_TIPO, errorParametro } from "./validarParametro";
import type { Parametro } from "./tipos";

const CLAVE = ["academic", "parametros"] as const;
const ZONA = "America/Guayaquil";

/** Parámetros del sistema (admin). Edición en línea y guardado en lote atómico. */
export function Parametros() {
  const api = useApi();
  const [cambios, setCambios] = useState<Record<string, string>>({});
  const consulta = useQuery({
    queryKey: CLAVE,
    queryFn: ({ signal }) => api.get<{ items: Parametro[] }>("academic", "/parametros", { signal }),
  });

  const items = useMemo(() => [...(consulta.data?.items ?? [])].sort((a, b) => a.clave.localeCompare(b.clave)), [consulta.data]);
  const valorDe = (p: Parametro) => cambios[p.clave] ?? p.valor;
  const errores = useMemo(
    () => Object.fromEntries(items.map((p) => [p.clave, errorParametro(p.tipoDato, valorDe(p))])),
    [items, cambios],
  );
  const pendientes = items.filter((p) => cambios[p.clave] !== undefined && cambios[p.clave].trim() !== p.valor);
  const hayErrores = pendientes.some((p) => errores[p.clave]);

  const guardar = useMutacion(
    () =>
      api.put<{ items: Parametro[] }>("academic", "/parametros", {
        items: pendientes.map((p) => ({ clave: p.clave, valor: cambios[p.clave].trim() })),
      }),
    {
      exito: `Parámetros guardados (${pendientes.length}).`,
      invalidar: [CLAVE],
      alTerminar: () => setCambios({}),
    },
  );

  const editar = (clave: string, valor: string) => setCambios((c) => ({ ...c, [clave]: valor }));

  const columnas: Columna<Parametro>[] = [
    {
      clave: "clave",
      titulo: "Parámetro",
      celda: (p) => (
        <span>
          <span className="block font-mono text-xs font-semibold">{p.clave}</span>
          {p.descripcion && <span className="block text-xs text-tinta/70">{p.descripcion}</span>}
        </span>
      ),
    },
    { clave: "tipo", titulo: "Tipo", prioridad: "secundaria", celda: (p) => AYUDA_TIPO[p.tipoDato] },
    {
      clave: "valor",
      titulo: "Valor",
      celda: (p) => <EditorValor parametro={p} valor={valorDe(p)} error={errores[p.clave]} alCambiar={(v) => editar(p.clave, v)} />,
    },
    {
      clave: "actualizado",
      titulo: "Actualizado",
      prioridad: "secundaria",
      celda: (p) => (p.actualizadoEn ? format(new Date(p.actualizadoEn), "dd/MM/yyyy HH:mm", { timeZone: ZONA }) : "—"),
    },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Parámetros"
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setCambios({})} disabled={!pendientes.length || guardar.isPending}>
              <RotateCcw aria-hidden className="size-4" />
              Descartar
            </Boton>
            <Boton onClick={() => guardar.mutate()} disabled={!pendientes.length || hayErrores || guardar.isPending}>
              <Save aria-hidden className="size-4" />
              {guardar.isPending ? "Guardando…" : `Guardar cambios${pendientes.length ? ` (${pendientes.length})` : ""}`}
            </Boton>
          </>
        }
      />
      <Tarjeta>
        <p className="mb-4 text-sm text-tinta/80">
          Los cambios se guardan juntos: si un valor no es válido, no se guarda ninguno.
        </p>
        {consulta.isLoading ? (
          <Esqueleto />
        ) : consulta.isError ? (
          <ErrorEstado mensaje={consulta.error.message} reintentar={() => void consulta.refetch()} />
        ) : items.length ? (
          <Tabla etiqueta="Parámetros" columnas={columnas} items={items} claveFila={(p) => p.clave} />
        ) : (
          <Vacio mensaje="No hay parámetros configurados." />
        )}
      </Tarjeta>
    </>
  );
}

function EditorValor({ parametro: p, valor, error, alCambiar }: {
  parametro: Parametro; valor: string; error: string | null; alCambiar: (v: string) => void;
}) {
  const id = `param-${p.clave}`;
  const modificado = valor.trim() !== p.valor;
  const clase = cn(
    "w-full min-w-28 rounded-lg border bg-white px-3 py-1.5 text-sm",
    error ? "border-riesgo-alto" : modificado ? "border-laca" : "border-tinta/30",
  );
  const aria = { "aria-label": `Valor de ${p.clave}`, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
  return (
    <div className="max-w-64">
      {p.tipoDato === "BOOL" ? (
        <select id={id} className={clase} value={valor} onChange={(e) => alCambiar(e.target.value)} {...aria}>
          <option value="true">Sí</option>
          <option value="false">No</option>
        </select>
      ) : (
        <input
          id={id}
          className={clase}
          inputMode={p.tipoDato === "INT" || p.tipoDato === "DECIMAL" ? "decimal" : undefined}
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          {...aria}
        />
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-riesgo-alto">
          {error}
        </p>
      )}
    </div>
  );
}
