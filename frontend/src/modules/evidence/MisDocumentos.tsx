import { TONO } from "@/shared/ui/tonos";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Plus, Upload } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { cn } from "@/shared/ui/cn";
import { Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { Tabla, type Columna } from "@/shared/ui/Tabla";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { errorArchivo, REGLAS_ARCHIVO, tamano } from "./archivo";
import { useAbrirDocumento } from "./descarga";
import { CLAVE_DOCUMENTOS, TIPOS_DOCUMENTO, type DocumentoPersonal, type TipoDocumento } from "./tipos";

/** Valor por defecto de MAX_CARTAS_RECOMENDACION en evidence-service; el servidor vuelve a validarlo. */
export const MAX_CARTAS = 3;
/** Los documentos personales siguen la regla de los certificados: PDF de hasta 10 MB. */
const REGLA = REGLAS_ARCHIVO.CERTIFICADO;

interface Fila {
  clave: string;
  tipo: TipoDocumento;
  nombre: string;
  numero: number;
  documento?: DocumentoPersonal;
}

/** Arma una fila por tipo; las cartas de recomendación tienen una fila por número cargado. */
export function filasDocumentos(documentos: DocumentoPersonal[]): Fila[] {
  return TIPOS_DOCUMENTO.flatMap(({ tipo, nombre }): Fila[] => {
    const propios = documentos.filter((d) => d.tipo === tipo).sort((a, b) => a.numero - b.numero);
    if (tipo !== "CARTA_RECOMENDACION" || propios.length === 0) {
      const documento = propios[0];
      return [{ clave: tipo, tipo, nombre, numero: documento?.numero ?? 1, documento }];
    }
    return propios.map((d) => ({ clave: `${tipo}-${d.numero}`, tipo, nombre: `${nombre} ${d.numero}`, numero: d.numero, documento: d }));
  });
}

/** Siguiente número libre para una carta de recomendación, o null si ya se llegó al máximo. */
export function siguienteCarta(documentos: DocumentoPersonal[]): number | null {
  const usados = new Set(documentos.filter((d) => d.tipo === "CARTA_RECOMENDACION").map((d) => d.numero));
  for (let n = 1; n <= MAX_CARTAS; n++) if (!usados.has(n)) return n;
  return null;
}

/** Mis documentos (postulante): documentos personales de la postulación, en PDF. Subir de nuevo reemplaza el anterior. */
export function MisDocumentos() {
  const api = useApi();
  const abrir = useAbrirDocumento();
  const [subiendo, setSubiendo] = useState<Fila | null>(null);

  const consulta = useQuery({
    queryKey: [...CLAVE_DOCUMENTOS, "mios"],
    queryFn: ({ signal }) => api.get<Pagina<DocumentoPersonal>>("evidence", "/documentos", { query: { size: 100 }, signal }),
  });
  const documentos = useMemo(() => consulta.data?.items ?? [], [consulta.data]);
  const filas = useMemo(() => filasDocumentos(documentos), [documentos]);
  const otraCarta = siguienteCarta(documentos);
  const hayCartas = documentos.some((d) => d.tipo === "CARTA_RECOMENDACION");
  const cargados = new Set(documentos.map((d) => d.tipo)).size;

  const columnas: Columna<Fila>[] = [
    { clave: "documento", titulo: "Documento", celda: (f) => <span className="font-medium">{f.nombre}</span> },
    {
      clave: "estado",
      titulo: "Estado",
      celda: (f) =>
        f.documento ? (
          <span>
            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.ok}`}>Cargado</span>
            <span className="mt-1 block max-w-xs truncate text-xs text-tinta/70" title={f.documento.archivo.nombreOriginal}>
              {f.documento.archivo.nombreOriginal}
            </span>
          </span>
        ) : (
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONO.neutro}`}>Sin cargar</span>
        ),
    },
    {
      clave: "fecha",
      titulo: "Cargado el",
      prioridad: "secundaria",
      celda: (f) => (f.documento?.cargadoEn ? formatearFecha(f.documento.cargadoEn) : "—"),
    },
  ];

  if (consulta.isLoading) return <Esqueleto />;
  if (consulta.isError) return <ErrorEstado mensaje={consulta.error.message} reintentar={() => void consulta.refetch()} />;

  return (
    <>
      <EncabezadoPagina titulo="Mis documentos" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-tinta/80">
          Sube cada documento en {REGLA.texto}. Si subes uno de nuevo, reemplaza al anterior.
        </p>
        <p className="font-medium">
          {cargados} de {TIPOS_DOCUMENTO.length} tipos cargados
        </p>
      </div>
      <Tarjeta>
        <Tabla
          etiqueta="Mis documentos"
          columnas={columnas}
          items={filas}
          claveFila={(f) => f.clave}
          acciones={(f) => (
            <>
              {f.documento && (
                <Boton variante="secundario" tam="chico" onClick={() => void abrir(f.documento!.id)} aria-label={`Ver ${f.nombre}`}>
                  <Eye aria-hidden className="size-3.5" />
                  <span className="hidden laptop:inline">Ver</span>
                </Boton>
              )}
              <Boton tam="chico" onClick={() => setSubiendo(f)} aria-label={`${f.documento ? "Reemplazar" : "Subir"} ${f.nombre}`}>
                <Upload aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">{f.documento ? "Reemplazar" : "Subir"}</span>
              </Boton>
            </>
          )}
        />
        {hayCartas && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
            {otraCarta ? (
              <Boton
                variante="secundario"
                onClick={() =>
                  setSubiendo({
                    clave: `CARTA_RECOMENDACION-${otraCarta}`,
                    tipo: "CARTA_RECOMENDACION",
                    nombre: `Carta de recomendación ${otraCarta}`,
                    numero: otraCarta,
                  })
                }
              >
                <Plus aria-hidden className="size-4" />
                Agregar otra carta de recomendación
              </Boton>
            ) : (
              <p className="text-tinta/70">Ya tienes el máximo de {MAX_CARTAS} cartas de recomendación.</p>
            )}
          </div>
        )}
      </Tarjeta>
      {subiendo && <DialogoDocumento fila={subiendo} alCerrar={() => setSubiendo(null)} />}
    </>
  );
}

function DialogoDocumento({ fila, alCerrar }: { fila: Fila; alCerrar: () => void }) {
  const api = useApi();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [intentado, setIntentado] = useState(false);
  const error = errorArchivo(archivo, "CERTIFICADO");

  const subir = useMutacion(
    () => {
      const datos = new FormData();
      datos.append("tipo", fila.tipo);
      datos.append("numero", String(fila.numero));
      datos.append("archivo", archivo!);
      return api.post<DocumentoPersonal>("evidence", "/documentos", datos);
    },
    { exito: "Documento cargado.", invalidar: [CLAVE_DOCUMENTOS], alTerminar: alCerrar },
  );

  const errorVisible = error ?? subir.error?.message;

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`${fila.documento ? "Reemplazar" : "Subir"}: ${fila.nombre}`}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setIntentado(true);
          if (!error) subir.mutate();
        }}
      >
        {fila.documento && (
          <p className="rounded-lg border border-tinta/20 bg-fondo/50 p-3 text-sm">
            El archivo actual ({fila.documento.archivo.nombreOriginal}) se reemplazará por el nuevo.
          </p>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="archivo-documento" className="text-sm font-medium">
            Archivo<span aria-hidden className="text-accion"> *</span>
          </label>
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm hover:bg-fondo/50",
              intentado && errorVisible ? "border-riesgo-alto" : "border-tinta/30",
            )}
          >
            <Upload aria-hidden className="size-6 text-tinta/70" />
            {archivo ? (
              <span>
                <span className="block font-medium">{archivo.name}</span>
                <span className="block text-xs text-tinta/70">{tamano(archivo.size)}</span>
              </span>
            ) : (
              <span>Haz clic para elegir el archivo</span>
            )}
            <span className="text-xs text-tinta/70">{REGLA.texto}</span>
            <input
              id="archivo-documento"
              type="file"
              className="sr-only"
              accept={REGLA.extensiones.join(",")}
              aria-invalid={intentado && !!errorVisible}
              aria-describedby={intentado && errorVisible ? "documento-error" : undefined}
              onChange={(e) => {
                subir.reset();
                setArchivo(e.target.files?.[0] ?? null);
              }}
            />
          </label>
          {intentado && errorVisible && (
            <p id="documento-error" role="alert" className="text-xs text-riesgo-alto">
              {errorVisible}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={subir.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={subir.isPending}>
            {subir.isPending ? "Subiendo…" : "Enviar"}
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
