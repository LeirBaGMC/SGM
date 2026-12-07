/* Común a las tres fases de datos de demo. Se concatena delante de cada fase y corre dentro del contenedor
 * del servicio (cwd = /repo/services/<servicio>). Usa el código compilado del propio servicio, así los datos
 * y los eventos son los mismos que produce la aplicación; solo el reloj se adelanta o atrasa. */
"use strict";
const DIA = 86_400_000;
const HOY = new Date(process.env.DEMO_HOY || Date.now());
const RealDate = Date;
let desfase = 0;
class RelojDemo extends RealDate {
  constructor(...a) {
    if (a.length === 0) super(RealDate.now() + desfase);
    else super(...a);
  }
  static now() {
    return RealDate.now() + desfase;
  }
}
/** Mueve el reloj del proceso a "hace n días" (n negativo = futuro) a la hora indicada de Ecuador. */
function reloj(n, hora = 10) {
  const d = new RealDate(HOY.getTime() - n * DIA);
  d.setUTCHours(hora + 5, 0, 0, 0);
  desfase = d.getTime() - RealDate.now();
  return new RealDate(d.getTime());
}
const relojReal = () => (desfase = 0);
globalThis.Date = RelojDemo;
const diaISO = (n, fin = false) => {
  const d = new RealDate(HOY.getTime() - n * DIA);
  d.setUTCHours(fin ? 4 : 5, fin ? 59 : 0, fin ? 59 : 0, 0);
  if (fin) d.setTime(d.getTime() + DIA);
  return d.toISOString();
};

/** Cliente Prisma del servicio con los campos @default(now()) llenados con el reloj de la demo. */
function prismaDemo() {
  const { PrismaClient, Prisma } = require("./dist/generated/client");
  const ahora = {};
  for (const m of Prisma.dmmf.datamodel.models)
    ahora[m.name] = m.fields.filter((f) => f.default && f.default.name === "now").map((f) => f.name);
  const llenar = (model, data) => {
    if (!data || Array.isArray(data)) return data;
    const d = { ...data };
    for (const f of ahora[model] || []) if (d[f] === undefined) d[f] = new Date();
    return d;
  };
  return new PrismaClient().$extends({
    query: {
      $allModels: {
        create({ model, args, query }) {
          return query({ ...args, data: llenar(model, args.data) });
        },
        upsert({ model, args, query }) {
          return query({ ...args, create: llenar(model, args.create) });
        },
      },
    },
  });
}

const usuario = (sub, roles) => ({ sub, username: sub, roles, accessToken: "" });
const uuid = (n) => `de300000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Programa de la demo y sus 4 actividades (25 % cada una). Días = hace cuántos días vence. */
const ESCENARIO = {
  programa: "Maestría en Ingeniería de Software",
  convocatoria: "Convocatoria 2026-II",
  curso: "Fundamentos de ingeniería de software",
  actividades: [
    { nombre: "Certificado de inglés B1", tipo: "CERTIFICADO", vence: 30 },
    { nombre: "Ensayo de programación orientada a objetos", tipo: "PROYECTO", vence: 10 },
    { nombre: "Proyecto de bases de datos", tipo: "PROYECTO", vence: -15 },
    { nombre: "Proyecto integrador", tipo: "PROYECTO", vence: -38 },
  ],
};

/**
 * Postulantes de la demo (cuentas sin Cognito: solo existen para mostrar datos).
 * entregas: [actividad (1-4), hace cuántos días se subió, resultado, hace cuántos días se revisó].
 * Riesgo esperado con inscripción hace 50 días y límite en 40: avance esperado ≈ 56 %.
 */
const POSTULANTES = [
  {
    n: 1, nombres: "Valeria", apellidos: "Andrade Mora", riesgo: "BAJO",
    entregas: [[1, 40, "APROBADA", 38], [2, 18, "APROBADA", 16], [3, 3, "APROBADA", 2]],
  },
  {
    n: 2, nombres: "Martín", apellidos: "Cedeño Ríos", riesgo: "MEDIO",
    entregas: [[1, 35, "APROBADA", 33], [2, 12, "APROBADA", 10], [3, 1, "EN_REVISION"]],
  },
  {
    n: 3, nombres: "Lucía", apellidos: "Paredes Silva", riesgo: "MEDIO",
    entregas: [[1, 37, "APROBADA", 36], [2, 14, "RECHAZADA", 12], [2, 4, "APROBADA", 3]],
  },
  {
    n: 4, nombres: "Andrés", apellidos: "Vera Castillo", riesgo: "ALTO",
    entregas: [[1, 42, "APROBADA", 40]],
    seguimientos: true,
  },
  { n: 5, nombres: "Camila", apellidos: "Ruiz Benítez", riesgo: "ALTO", entregas: [] },
  {
    n: 6, nombres: "Diego", apellidos: "Salazar Pino", riesgo: "BAJO (completado)",
    entregas: [[1, 44, "APROBADA", 43], [2, 25, "APROBADA", 24], [3, 9, "APROBADA", 8], [4, 2, "APROBADA", 1]],
  },
].map((p) => ({ ...p, sub: uuid(p.n), email: `${p.nombres.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}.demo${p.n}@example.com` }));

const OBSERVACION_RECHAZO = "El documento está incompleto: falta la sección de diagramas de clases.";

/** PDF mínimo válido (el servicio revisa los bytes mágicos). */
const pdf = (titulo) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n` +
      `3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%${titulo}\n%%EOF\n`,
  );

async function esperar(desc, fn, ms = 60_000) {
  const t0 = RealDate.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (RealDate.now() - t0 > ms) throw new Error(`Tiempo agotado esperando ${desc}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}
const log = (...a) => console.log("  ", ...a);
