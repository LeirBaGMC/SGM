import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Power, Search, Users } from "lucide-react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion, Dialogo } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { CampoArea, CampoTexto, Formulario } from "@/shared/ui/Formulario";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { nombreCompleto, type Programa, type Usuario } from "./tipos";

const CLAVE = ["academic", "programas"] as const;

export const esquemaPrograma = z.object({
  nombre: z.string().trim().min(3, "Mínimo 3 caracteres.").max(150, "Máximo 150 caracteres."),
  descripcion: z.string().trim().max(2000, "Máximo 2000 caracteres."),
});
export type ValoresPrograma = z.infer<typeof esquemaPrograma>;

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
    clave: "coordinadores",
    titulo: "Coordinadores",
    celda: (p) => (p.coordinadores?.length ? p.coordinadores.map(nombreCompleto).join(", ") : <span className="text-tinta/70">Sin asignar</span>),
  },
  {
    clave: "estado",
    titulo: "Estado",
    celda: (p) => <span className={p.activo ? "text-riesgo-bajo" : "text-tinta/70"}>{p.activo ? "Activo" : "Inactivo"}</span>,
  },
];

type Modal = { tipo: "crear" } | { tipo: "editar" | "coordinadores" | "estado"; programa: Programa } | null;

/** Programas y coordinadores (admin). REF-LIST + REF-FORM. */
export function Programas() {
  const api = useApi();
  const [filtros, setFiltros] = useState({ page: 1, size: 20, q: "", activo: "" });
  const [modal, setModal] = useState<Modal>(null);
  const cerrar = () => setModal(null);

  const consulta = useQuery({
    queryKey: [...CLAVE, filtros],
    queryFn: ({ signal }) => api.get<Pagina<Programa>>("academic", "/programas", { query: filtros, signal }),
    placeholderData: keepPreviousData,
  });

  const guardar = useMutacion(
    ({ id, ...body }: ValoresPrograma & { id?: string }) =>
      id ? api.patch<Programa>("academic", `/programas/${id}`, body) : api.post<Programa>("academic", "/programas", body),
    { exito: (p) => `Programa "${p.nombre}" guardado.`, invalidar: [CLAVE], alTerminar: cerrar },
  );
  const cambiarEstado = useMutacion(
    (p: Programa) => api.patch<Programa>("academic", `/programas/${p.id}`, { activo: !p.activo }),
    { exito: (p) => (p.activo ? "Programa activado." : "Programa desactivado."), invalidar: [CLAVE], alTerminar: cerrar },
  );

  return (
    <>
      <EncabezadoPagina
        titulo="Programas y coordinadores"
        acciones={
          <Boton onClick={() => setModal({ tipo: "crear" })}>
            <Plus aria-hidden className="size-4" />
            Agregar programa
          </Boton>
        }
      />
      <Tarjeta>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative sm:w-72">
            <span className="sr-only">Buscar programa</span>
            <Search aria-hidden className="absolute top-2.5 left-3 size-4 text-tinta/70" />
            <input
              type="search"
              placeholder="Buscar programa"
              className="w-full rounded-lg border border-tinta/30 py-2 pr-3 pl-9 text-sm"
              value={filtros.q}
              onChange={(e) => setFiltros((f) => ({ ...f, q: e.target.value, page: 1 }))}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            Estado
            <select
              className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
              value={filtros.activo}
              onChange={(e) => setFiltros((f) => ({ ...f, activo: e.target.value, page: 1 }))}
            >
              <option value="">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
          </label>
        </div>
        <TablaPaginada
          etiqueta="Programas"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(p) => p.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio="Todavía no hay programas. Crea el primero con «Agregar programa»."
          acciones={(p) => (
            <>
              <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "editar", programa: p })} aria-label={`Editar ${p.nombre}`}>
                <Pencil aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Editar</span>
              </Boton>
              <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "coordinadores", programa: p })} aria-label={`Coordinadores de ${p.nombre}`}>
                <Users aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">Coordinadores</span>
              </Boton>
              <Boton variante="secundario" tam="chico" onClick={() => setModal({ tipo: "estado", programa: p })} aria-label={`${p.activo ? "Desactivar" : "Activar"} ${p.nombre}`}>
                <Power aria-hidden className="size-3.5" />
                <span className="hidden laptop:inline">{p.activo ? "Desactivar" : "Activar"}</span>
              </Boton>
            </>
          )}
        />
      </Tarjeta>

      <Dialogo
        abierto={modal?.tipo === "crear" || modal?.tipo === "editar"}
        alCerrar={cerrar}
        titulo={modal?.tipo === "editar" ? "Editar programa" : "Nuevo programa"}
      >
        <Formulario
          esquema={esquemaPrograma}
          valoresIniciales={
            modal?.tipo === "editar"
              ? { nombre: modal.programa.nombre, descripcion: modal.programa.descripcion ?? "" }
              : { nombre: "", descripcion: "" }
          }
          alEnviar={(v) => guardar.mutateAsync({ ...v, id: modal?.tipo === "editar" ? modal.programa.id : undefined }).catch(() => {})}
          alCancelar={cerrar}
        >
          <div className="grid gap-4">
            <CampoTexto<ValoresPrograma> nombre="nombre" etiqueta="Nombre" requerido />
            <CampoArea<ValoresPrograma> nombre="descripcion" etiqueta="Descripción" />
          </div>
        </Formulario>
      </Dialogo>

      {modal?.tipo === "coordinadores" && <DialogoCoordinadores programa={modal.programa} alCerrar={cerrar} />}

      <ConfirmarAccion
        abierto={modal?.tipo === "estado"}
        titulo={modal?.tipo === "estado" && modal.programa.activo ? "Desactivar programa" : "Activar programa"}
        mensaje={
          modal?.tipo === "estado" &&
          (modal.programa.activo
            ? `«${modal.programa.nombre}» dejará de aparecer para nuevas convocatorias. Los datos se conservan y puedes activarlo de nuevo.`
            : `«${modal.programa.nombre}» volverá a estar disponible.`)
        }
        textoConfirmar={modal?.tipo === "estado" && modal.programa.activo ? "Desactivar" : "Activar"}
        ocupado={cambiarEstado.isPending}
        alConfirmar={() => modal?.tipo === "estado" && cambiarEstado.mutate(modal.programa)}
        alCerrar={cerrar}
      />
    </>
  );
}

function DialogoCoordinadores({ programa, alCerrar }: { programa: Programa; alCerrar: () => void }) {
  const api = useApi();
  const [seleccion, setSeleccion] = useState<Set<string>>(() => new Set(programa.coordinadores?.map((c) => c.id)));
  const candidatos = useQuery({
    queryKey: ["academic", "usuarios", { rol: "coordinador", activo: true, size: 100 }],
    queryFn: ({ signal }) =>
      api.get<Pagina<Usuario>>("academic", "/usuarios", { query: { rol: "coordinador", activo: true, size: 100 }, signal }),
  });
  const guardar = useMutacion(
    () => api.put<Programa>("academic", `/programas/${programa.id}/coordinadores`, { coordinadorIds: [...seleccion] }),
    { exito: "Coordinadores actualizados.", invalidar: [CLAVE], alTerminar: alCerrar },
  );
  const alternar = (id: string) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Coordinadores de ${programa.nombre}`}>
      {candidatos.isLoading ? (
        <Esqueleto filas={3} />
      ) : candidatos.isError ? (
        <ErrorEstado mensaje={candidatos.error.message} reintentar={() => void candidatos.refetch()} />
      ) : candidatos.data?.items.length ? (
        <fieldset>
          <legend className="mb-2 text-sm text-tinta/80">Solo aparecen usuarios activos con rol coordinador.</legend>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {candidatos.data.items.map((u) => (
              <li key={u.id}>
                <label className="flex items-center gap-3 rounded-lg p-2 text-sm hover:bg-fondo/60">
                  <input type="checkbox" className="size-4 accent-accion" checked={seleccion.has(u.id)} onChange={() => alternar(u.id)} />
                  <span>
                    <span className="block font-medium">{nombreCompleto(u)}</span>
                    <span className="block text-xs text-tinta/70">{u.email}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : (
        <p className="text-sm">No hay usuarios con rol coordinador. Asigna el rol en «Usuarios y roles».</p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Boton variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => guardar.mutate()} disabled={guardar.isPending || !candidatos.isSuccess}>
          {guardar.isPending ? "Guardando…" : "Guardar"}
        </Boton>
      </div>
    </Dialogo>
  );
}
