import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useApi } from "@/shared/api/useApi";
import type { Pagina } from "@/shared/api/cliente";
import { ROLES, type Rol } from "@/shared/auth/roles";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { TablaPaginada, type Columna } from "@/shared/ui/TablaPaginada";

interface Usuario {
  id: string;
  email: string;
  nombres: string;
  apellidos: string;
  roles: Rol[];
  activo: boolean;
}

const columnas: Columna<Usuario>[] = [
  { clave: "nombre", titulo: "Nombre", celda: (u) => `${u.nombres} ${u.apellidos}`.trim() || "—" },
  { clave: "email", titulo: "Correo", celda: (u) => u.email, prioridad: "secundaria" },
  { clave: "roles", titulo: "Roles", celda: (u) => u.roles.join(", ") },
  {
    clave: "estado",
    titulo: "Estado",
    celda: (u) => (
      <span className={u.activo ? "text-riesgo-bajo" : "text-tinta/60"}>{u.activo ? "Activo" : "Inactivo"}</span>
    ),
  },
];

/** Usuarios y roles (admin). GET /usuarios del academic-service. */
export function Usuarios() {
  const api = useApi();
  const [filtros, setFiltros] = useState({ page: 1, size: 20, q: "", rol: "" });
  const consulta = useQuery({
    queryKey: ["academic", "usuarios", filtros],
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
            <Search aria-hidden className="absolute top-2.5 left-3 size-4 text-tinta/60" />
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
                  {r}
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
          vacio="No hay usuarios con esos filtros."
        />
      </Tarjeta>
    </>
  );
}
