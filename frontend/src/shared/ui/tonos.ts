/**
 * Chips de estado suaves: fondo tenue, borde fino y texto oscuro del mismo tono (contraste ≥4.5:1).
 * El color nunca va solo: el chip siempre lleva texto y, en el semáforo, ícono.
 */
export const TONO = {
  ok: "bg-riesgo-bajo/10 text-texto-bajo ring-1 ring-inset ring-riesgo-bajo/25",
  aviso: "bg-riesgo-medio/10 text-texto-medio ring-1 ring-inset ring-riesgo-medio/30",
  error: "bg-riesgo-alto/10 text-texto-alto ring-1 ring-inset ring-riesgo-alto/25",
  neutro: "bg-tinta/[0.05] text-tinta/80 ring-1 ring-inset ring-tinta/15",
} as const;
