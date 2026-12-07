/** Suma con dos decimales para evitar errores de coma flotante (33.33 + 33.33 + 33.34 = 100). */
export const sumar = (valores: number[]) => Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100;

export const esPonderacionValida = (v: number) => Number.isFinite(v) && v > 0 && v <= 100;

/** Texto de la barra del validador: cuánto falta o sobra para llegar a 100. */
export function estadoSuma(suma: number): { completo: boolean; texto: string } {
  if (suma === 100) return { completo: true, texto: "Suma completa: 100 de 100." };
  const diferencia = Math.round(Math.abs(100 - suma) * 100) / 100;
  return suma < 100
    ? { completo: false, texto: `Suma ${suma} de 100: faltan ${diferencia}.` }
    : { completo: false, texto: `Suma ${suma} de 100: sobran ${diferencia}.` };
}
