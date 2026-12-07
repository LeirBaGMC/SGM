import { formatInTimeZone } from "date-fns-tz";

/** Zona horaria del negocio (business-rules §1). Ecuador no tiene horario de verano. */
export const ZONA = "America/Guayaquil";
const DESFASE = "-05:00";

/** "dd/MM/yyyy" en hora de Ecuador, sin importar la zona del navegador. */
export const formatearFechaHora = (iso: string | null | undefined) =>
  iso ? formatInTimeZone(iso, ZONA, "dd/MM/yyyy HH:mm") : "—";

/** "dd/MM/yyyy" en hora de Ecuador. */
export const formatearFecha = (iso: string | null | undefined) =>
  iso ? formatInTimeZone(iso, ZONA, "dd/MM/yyyy") : "—";

/** ISO → valor de <input type="date"> ("yyyy-MM-dd") en hora de Ecuador. */
export const aCampoFecha = (iso: string | null | undefined) =>
  iso ? formatInTimeZone(iso, ZONA, "yyyy-MM-dd") : "";

/**
 * Valor de <input type="date"> → ISO con desfase de Ecuador.
 * Las fechas de inicio empiezan a las 00:00 y las de cierre o límite terminan a las 23:59:59.
 */
export const deCampoFecha = (dia: string, limite: "inicio" | "fin") =>
  `${dia}T${limite === "inicio" ? "00:00:00" : "23:59:59"}${DESFASE}`;

/** Ahora como valor de <input type="datetime-local"> en hora de Ecuador. */
export const ahoraCampoFechaHora = (ahora = new Date()) => formatInTimeZone(ahora, ZONA, "yyyy-MM-dd'T'HH:mm");

/** Valor de <input type="datetime-local"> ("yyyy-MM-ddTHH:mm") → ISO con desfase de Ecuador. */
export const deCampoFechaHora = (valor: string) => `${valor}:00${DESFASE}`;
