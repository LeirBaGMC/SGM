/** Cédula ecuatoriana: 10 dígitos, provincia 01–24 o 30, tercer dígito < 6 y dígito verificador (módulo 10). */
export function cedulaValida(valor: string): boolean {
  if (!/^\d{10}$/.test(valor)) return false;
  const provincia = Number(valor.slice(0, 2));
  if (provincia < 1 || (provincia > 24 && provincia !== 30) || Number(valor[2]) > 5) return false;
  const suma = [...valor.slice(0, 9)].reduce((total, d, i) => {
    const p = Number(d) * (i % 2 === 0 ? 2 : 1);
    return total + (p > 9 ? p - 9 : p);
  }, 0);
  return (10 - (suma % 10)) % 10 === Number(valor[9]);
}

/** Pasaporte: solo formato (5 a 20 letras o números). */
export const pasaporteValido = (valor: string) => /^[A-Za-z0-9]{5,20}$/.test(valor);
