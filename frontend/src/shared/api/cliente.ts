export type Servicio =
  | "academic"
  | "evidence"
  | "followup"
  | "notifications"
  | "audit"
  | "reports"
  | "chatbot";

/** Respuesta paginada común (MASTER_PLAN §5). */
export interface Pagina<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

/** Error de la API a partir de application/problem+json (RFC 7807). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly errores?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const MENSAJES: Record<number, string> = {
  400: "Los datos enviados no son válidos.",
  401: "Tu sesión expiró. Vuelve a iniciar sesión.",
  403: "No tienes permiso para realizar esta acción.",
  404: "No se encontró lo que buscas.",
  409: "La acción entra en conflicto con el estado actual.",
  422: "No se pudo procesar la solicitud.",
  429: "Demasiadas solicitudes. Espera un momento.",
};

type Query = Record<string, string | number | boolean | undefined | null>;
interface Opciones {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
}

export interface ClienteOpciones {
  obtenerToken: () => string | undefined;
  alNoAutorizado?: () => void;
  fetch?: typeof fetch;
  base?: string;
}

/** Archivo descargado de la API (PDF o Excel de reports). */
export interface Archivo {
  blob: Blob;
  nombre: string;
}

/** Nombre del archivo desde Content-Disposition ("attachment; filename=..."), con respaldo. */
export function nombreDeArchivo(cabecera: string | null, respaldo: string) {
  if (!cabecera) return respaldo;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
  if (utf8) return decodeURIComponent(utf8[1].trim());
  const simple = /filename="?([^";]+)"?/i.exec(cabecera);
  return simple ? simple[1].trim() : respaldo;
}

export function crearCliente({ obtenerToken, alNoAutorizado, fetch: f = fetch, base = "/api/v1" }: ClienteOpciones) {
  async function solicitud<T>(metodo: string, servicio: Servicio, ruta: string, op: Opciones = {}, crudo = false): Promise<T> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(op.query ?? {}))
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    const url = `${base}/${servicio}${ruta}${params.size ? `?${params}` : ""}`;
    const headers: Record<string, string> = { Accept: crudo ? "*/*" : "application/json" };
    const token = obtenerToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    // Con FormData el navegador pone el Content-Type multipart con su boundary.
    const esFormulario = typeof FormData !== "undefined" && op.body instanceof FormData;
    if (op.body !== undefined && !esFormulario) headers["Content-Type"] = "application/json";

    let res: Response;
    try {
      res = await f(url, {
        method: metodo,
        headers,
        body: op.body === undefined ? undefined : esFormulario ? (op.body as FormData) : JSON.stringify(op.body),
        signal: op.signal,
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      throw new ApiError(0, "No se pudo conectar con el servidor. Revisa tu conexión.");
    }

    if (res.status === 401) alNoAutorizado?.();
    if (!res.ok) {
      let problema: { detail?: string; title?: string; code?: string; errors?: unknown } = {};
      try {
        problema = await res.json();
      } catch {
        /* sin cuerpo */
      }
      throw new ApiError(
        res.status,
        problema.detail ?? MENSAJES[res.status] ?? "Ocurrió un error inesperado. Intenta de nuevo.",
        problema.code,
        problema.errors,
      );
    }
    if (crudo) return res as T;
    if (res.status === 204 || res.headers.get("content-length") === "0") return undefined as T;
    return (await res.json()) as T;
  }

  return {
    get: <T>(s: Servicio, ruta: string, op?: Omit<Opciones, "body">) => solicitud<T>("GET", s, ruta, op),
    post: <T>(s: Servicio, ruta: string, body?: unknown, op?: Opciones) => solicitud<T>("POST", s, ruta, { ...op, body }),
    put: <T>(s: Servicio, ruta: string, body?: unknown, op?: Opciones) => solicitud<T>("PUT", s, ruta, { ...op, body }),
    patch: <T>(s: Servicio, ruta: string, body?: unknown, op?: Opciones) => solicitud<T>("PATCH", s, ruta, { ...op, body }),
    delete: <T = void>(s: Servicio, ruta: string, op?: Opciones) => solicitud<T>("DELETE", s, ruta, op),
    /** GET de un archivo con el token (un enlace normal no lleva el Authorization). */
    descargar: async (s: Servicio, ruta: string, respaldo: string, op?: Omit<Opciones, "body">): Promise<Archivo> => {
      const res = await solicitud<Response>("GET", s, ruta, op, true);
      return { blob: await res.blob(), nombre: nombreDeArchivo(res.headers.get("content-disposition"), respaldo) };
    },
  };
}

export type Cliente = ReturnType<typeof crearCliente>;

/** Hace que el navegador guarde el archivo descargado. */
export function guardarArchivo({ blob, nombre }: Archivo) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
