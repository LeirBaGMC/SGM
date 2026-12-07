import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import type { Pagina } from "@/shared/api/cliente";
import { ROLES, type Rol } from "@/shared/auth/roles";
import { useSesion } from "@/shared/auth/useSesion";
import { Boton } from "@/shared/ui/Boton";
import { Dialogo } from "@/shared/ui/Dialogo";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";
import { nombreCompleto, type Usuario } from "./tipos";

const CLAVE = ["academic", "usuarios"] as const;

const NOMBRE_ROL: Record<Rol, { texto: string; ayuda: string }> = {
  admin: { texto: "Administrador", ayuda: "Programas, usuarios, parámetros y bitácora." },
  coordinador: { texto: "Coordinador", ayuda: "Convocatorias, cursos y asignación de tutores de sus programas." },
  tutor: { texto: "Tutor", ayuda: "Revisa evidencias y hace seguimiento a sus postulantes." },
  postulante: { texto: "Postulante", ayuda: "Se inscribe, sube evidencias y ve su avance." },
};

const columnas: Columna<Usuario>[] = [
  {
    clave: "nombre",
    titulo: "Usuario",
    celda: (u) => (
      <span>
        <span className="block font-medium">{nombreCompleto(u)}</span>
        {`${u.nombres} ${u.apellidos}`.trim() && <span className="block text-xs text-tinta/70">{u.email}</span>}
      </span>
    ),
  },
  { clave: "roles", titulo: "Roles", celda: (u) => u.roles.map((r) => NOMBRE_ROL[r]?.texto ?? r).join(", ") },
  {
    clave: "estado",
    titulo: "Estado",
    celda: (u) => (
      <span className={u.activo ? "text-riesgo-bajo" : "text-tinta/70"}>{u.activo ? "Activo" : "Inactivo"}</span>
    ),
  },
];

/** Usuarios y roles (admin, RF-36). Un usuario puede tener varios roles; se sincronizan con los grupos de Cognito. */
export function Usuarios() {
  const api = useApi();
  const [filtros, setFiltros] = useState({ page: 1, size: 20, q: "", rol: "" });
  const [editando, setEditando] = useState<Usuario | null>(null);
  const consulta = useQuery({
    queryKey: [...CLAVE, filtros],
    queryFn: ({ signal }) => api.get<Pagina<Usuario>>("academic", "/usuarios", { query: filtros, signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <EncabezadoPagina titulo="Usuarios y roles" />
      <Tarjeta>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative sm:w-72">
            <span className="sr-only">Buscar por nombre o correo</span>
            <Search aria-hidden className="absolute top-2.5 left-3 size-4 text-tinta/70" />
            <input
              type="search"
              placeholder="Buscar por nombre o correo"
              className="w-full rounded-lg border border-tinta/30 py-2 pr-3 pl-9 text-sm"
              value={filtros.q}
              onChange={(e) => setFiltros((f) => ({ ...f, q: e.target.value, page: 1 }))}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            Rol
            <select
              className="rounded-lg border border-tinta/30 bg-white px-3 py-2"
              value={filtros.rol}
              onChange={(e) => setFiltros((f) => ({ ...f, rol: e.target.value, page: 1 }))}
            >
              <option value="">Todos</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {NOMBRE_ROL[r].texto}
                </option>
              ))}
            </select>
          </label>
        </div>
        <TablaPaginada
          etiqueta="Usuarios"
          columnas={columnas}
          datos={consulta.data}
          cargando={consulta.isFetching}
          error={consulta.error}
          reintentar={() => void consulta.refetch()}
          claveFila={(u) => u.id}
          alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
          alCambiarTamano={(size) => setFiltros((f) => ({ ...f, size, page: 1 }))}
          vacio="No hay usuarios con esos filtros. Un usuario aparece aquí después de su primer ingreso."
          acciones={(u) => (
            <Boton variante="secundario" tam="chico" onClick={() => setEditando(u)} aria-label={`Cambiar roles de ${nombreCompleto(u)}`}>
              <ShieldCheck aria-hidden className="size-3.5" />
              <span className="hidden laptop:inline">Roles</span>
            </Boton>
          )}
        />
      </Tarjeta>
      {editando && <DialogoRoles usuario={editando} alCerrar={() => setEditando(null)} />}
    </>
  );
}

function DialogoRoles({ usuario, alCerrar }: { usuario: Usuario; alCerrar: () => void }) {
  const api = useApi();
  const sesion = useSesion();
  const [roles, setRoles] = useState<Set<Rol>>(() => new Set(usuario.roles));
  const esYo = usuario.id === sesion.sub;
  const guardar = useMutacion(
    () => api.put<Usuario>("academic", `/usuarios/${usuario.id}/roles`, { roles: ROLES.filter((r) => roles.has(r)) }),
    {
      exito: `Roles de ${nombreCompleto(usuario)} actualizados. Verá el cambio al volver a iniciar sesión.`,
      invalidar: [CLAVE, ["academic", "tutores"]],
      alTerminar: alCerrar,
    },
  );
  const alternar = (r: Rol) =>
    setRoles((s) => {
      const n = new Set(s);
      if (n.has(r)) n.delete(r);
      else n.add(r);
      return n;
    });

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Roles de ${nombreCompleto(usuario)}`}>
      <fieldset>
        <legend className="mb-3 text-sm text-tinta/80">Marca uno o varios. {usuario.email}</legend>
        <ul className="space-y-1">
          {ROLES.map((r) => {
            const bloqueado = esYo && r === "admin";
            return (
              <li key={r}>
                <label className="flex items-start gap-3 rounded-lg p-2 text-sm hover:bg-fondo/60">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-accion"
                    checked={roles.has(r)}
                    disabled={bloqueado}
                    onChange={() => alternar(r)}
                  />
                  <span>
                    <span className="block font-medium">{NOMBRE_ROL[r].texto}</span>
                    <span className="block text-xs text-tinta/70">
                      {bloqueado ? "No puedes quitarte tu propio rol de administrador." : NOMBRE_ROL[r].ayuda}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {roles.size === 0 && (
        <p role="alert" className="mt-2 text-xs text-riesgo-alto">
          Marca al menos un rol.
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Boton variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton onClick={() => guardar.mutate()} disabled={roles.size === 0 || guardar.isPending}>
          {guardar.isPending ? "Guardando…" : "Guardar"}
        </Boton>
      </div>
    </Dialogo>
  );
}
