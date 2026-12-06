import {
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";

export function conflict(code: string, detail: string): never {
  throw new ConflictException({ code, detail });
}

export function invalid(code: string, detail: string): never {
  throw new UnprocessableEntityException({ code, detail });
}

export function validCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false;
  const province = Number(value.slice(0, 2));
  if (
    province < 1 ||
    (province > 24 && province !== 30) ||
    Number(value[2]) > 5
  )
    return false;
  const sum = [...value.slice(0, 9)].reduce((total, digit, index) => {
    const product = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return total + (product > 9 ? product - 9 : product);
  }, 0);
  return (10 - (sum % 10)) % 10 === Number(value[9]);
}

export function validateIdentification(kind: string, value: string): void {
  if (kind === "CEDULA" && !validCedula(value))
    invalid("CEDULA_INVALIDA", "La cédula no es válida.");
  if (kind === "PASAPORTE" && !/^[A-Za-z0-9]{5,20}$/.test(value))
    invalid(
      "PASAPORTE_INVALIDO",
      "El pasaporte debe tener entre 5 y 20 caracteres alfanuméricos.",
    );
}

export function validateWeights(
  items: { id: string; ponderacion: number }[],
  expectedIds?: string[],
): void {
  const ids = new Set(items.map((i) => i.id));
  if (
    !items.length ||
    ids.size !== items.length ||
    items.some(
      (i) =>
        !Number.isFinite(i.ponderacion) ||
        i.ponderacion <= 0 ||
        i.ponderacion > 100,
    ) ||
    Math.abs(items.reduce((sum, i) => sum + i.ponderacion, 0) - 100) > 1e-8 ||
    (expectedIds &&
      (expectedIds.length !== ids.size ||
        expectedIds.some((id) => !ids.has(id))))
  ) {
    invalid(
      "PONDERACIONES_INVALIDAS",
      "Las ponderaciones deben cubrir todas las actividades y sumar 100.",
    );
  }
}

export function validateDates(start: Date, end: Date): void {
  if (end <= start)
    invalid(
      "FECHAS_INVALIDAS",
      "La fecha final debe ser posterior a la inicial.",
    );
}

export function requireEnrollmentProfile(
  complete: boolean,
  consent: boolean,
): void {
  if (!complete)
    conflict("PERFIL_INCOMPLETO", "Completa tu perfil antes de inscribirte.");
  if (!consent)
    conflict(
      "CONSENTIMIENTO_REQUERIDO",
      "Debes aceptar el consentimiento vigente.",
    );
}

export function validateParameter(type: string, value: string): void {
  const numeric = /^-?\d+(\.\d+)?$/;
  const valid =
    type === "TEXT" ||
    (type === "INT" &&
      /^-?\d+$/.test(value) &&
      Number.isSafeInteger(Number(value))) ||
    (type === "DECIMAL" &&
      numeric.test(value) &&
      Number.isFinite(Number(value))) ||
    (type === "BOOL" && ["true", "false"].includes(value)) ||
    (type === "LISTA_INT" && /^-?\d+(,-?\d+)*$/.test(value)) ||
    (type === "LISTA_TEXTO" &&
      value.split(",").every((v) => v.trim().length > 0));
  if (!valid)
    invalid(
      "PARAMETRO_INVALIDO",
      "El valor no corresponde al tipo del parámetro.",
    );
}
