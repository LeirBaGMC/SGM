export type CategoriaFaq = "ADMISION" | "CURSOS" | "DOCUMENTOS" | "PLAZOS" | "CUENTA_PLATAFORMA" | "OTROS";

export const CATEGORIAS: Record<CategoriaFaq, string> = {
  ADMISION: "Admisión",
  CURSOS: "Cursos",
  DOCUMENTOS: "Documentos",
  PLAZOS: "Plazos",
  CUENTA_PLATAFORMA: "Cuenta y plataforma",
  OTROS: "Otros",
};

export const OPCIONES_CATEGORIA = Object.entries(CATEGORIAS).map(([valor, texto]) => ({ valor, texto }));

export interface Fuente {
  tipo: "FAQ" | "CURSO" | "DOCUMENTO";
  titulo: string;
  fragmento?: string;
  faqId?: string | null;
}

/** Botón que acompaña a una respuesta del asistente. */
export type BotonBot =
  | { tipo: "PREGUNTA"; etiqueta: string; mensaje: string }
  | { tipo: "ENLACE"; etiqueta: string; ruta: string }
  | { tipo: "CONFIRMAR" | "CANCELAR"; etiqueta: string; accionId: string };

export interface ResultadoAccion {
  accionId: string;
  estado: "EJECUTADA" | "FALLIDA" | "CANCELADA";
  mensajeId: string;
  respuesta: string;
}

export interface RespuestaBot {
  conversacionId: string;
  mensajeId: string;
  respuesta: string;
  fuentes: Fuente[];
  acciones?: BotonBot[];
  respondida: boolean;
  preguntaPendienteId?: string | null;
}

export interface Conversacion {
  id: string;
  iniciadaEn: string;
  ultimoMensajeEn?: string;
  resumen?: string | null;
}

export interface Mensaje {
  id: string;
  conversacionId: string;
  emisor: "USUARIO" | "BOT";
  contenido: string;
  fuentes?: Fuente[];
  acciones?: BotonBot[];
  creadoEn: string;
}

export interface Faq {
  id: string;
  categoria: CategoriaFaq;
  programaId?: string | null;
  pregunta: string;
  respuesta: string;
  publicada: boolean;
  origen: "MANUAL" | "BANDEJA";
  actualizadoEn: string;
}

export type EstadoPregunta = "PENDIENTE" | "RESPONDIDA" | "DESCARTADA";

export interface PreguntaPendiente {
  id: string;
  codigo: string;
  pregunta: string;
  vecesPreguntada?: number;
  estado: EstadoPregunta;
  respuesta?: string | null;
  creadaEn: string;
  respondidaEn?: string | null;
}
