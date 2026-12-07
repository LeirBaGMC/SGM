import type { TipoParametro } from "./tipos";

/**
 * Misma validación que academic (rules.ts). Se revisa antes de enviar para avisar
 * al instante; el backend vuelve a validar y rechaza el lote completo con 422.
 */
export function errorParametro(tipo: TipoParametro, valor: string): string | null {
  const v = valor.trim();
  if (v === "") return "El valor es obligatorio.";
  switch (tipo) {
    case "INT":
      return /^-?\d+$/.test(v) ? null : "Debe ser un número entero.";
    case "DECIMAL":
      return /^-?\d+(\.\d+)?$/.test(v) ? null : "Debe ser un número (usa punto para decimales).";
    case "BOOL":
      return v === "true" || v === "false" ? null : "Debe ser sí o no.";
    case "LISTA_INT":
      return /^-?\d+(,-?\d+)*$/.test(v) ? null : "Números enteros separados por comas, sin espacios. Ej.: 15,10,5";
    case "LISTA_TEXTO":
      return v.split(",").every((x) => x.trim() !== "") ? null : "Textos separados por comas, sin elementos vacíos.";
    default:
      return null;
  }
}

export const AYUDA_TIPO: Record<TipoParametro, string> = {
  INT: "Entero",
  DECIMAL: "Decimal",
  TEXT: "Texto",
  BOOL: "Sí / No",
  LISTA_INT: "Lista de enteros",
  LISTA_TEXTO: "Lista de textos",
};
