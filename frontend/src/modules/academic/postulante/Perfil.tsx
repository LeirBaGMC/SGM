import { useState } from "react";
import { z } from "zod";
import { useApi } from "@/shared/api/useApi";
import { useMutacion } from "@/shared/api/useMutacion";
import { useMe, type Me } from "@/shared/auth/useMe";
import { useSesion } from "@/shared/auth/useSesion";
import { formatearFecha } from "@/shared/fechas";
import { Boton } from "@/shared/ui/Boton";
import { ConfirmarAccion } from "@/shared/ui/Dialogo";
import { ErrorEstado, Esqueleto } from "@/shared/ui/Estados";
import { CampoSelect, CampoTexto, Formulario, Seccion } from "@/shared/ui/Formulario";
import { EncabezadoPagina, Tarjeta } from "@/shared/ui/Tarjeta";
import { AceptarConsentimiento, CLAVE_ME } from "./Consentimiento";
import { cedulaValida, pasaporteValido } from "./identificacion";

const texto = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`);

const esquemaPerfil = z
  .object({
    nombres: texto(100).min(2, "Escribe tus nombres."),
    apellidos: texto(100).min(2, "Escribe tus apellidos."),
    tipoIdentificacion: z.enum(["CEDULA", "PASAPORTE"], { errorMap: () => ({ message: "Elige el tipo." }) }),
    numeroIdentificacion: z.string().trim().min(1, "Escribe tu número de identificación."),
    fechaNacimiento: z.string(),
    ciudad: texto(100),
    telefono: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\+?\d{7,15}$/.test(v), "Solo números, de 7 a 15 dígitos."),
    tituloTercerNivel: texto(200),
    institucionTitulo: texto(200),
    aniosExperiencia: z
      .string()
      .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 60), "Un número entero entre 0 y 60."),
  })
  .superRefine((v, ctx) => {
    const ok = v.tipoIdentificacion === "CEDULA" ? cedulaValida(v.numeroIdentificacion) : pasaporteValido(v.numeroIdentificacion);
    if (v.numeroIdentificacion && !ok)
      ctx.addIssue({
        code: "custom",
        path: ["numeroIdentificacion"],
        message:
          v.tipoIdentificacion === "CEDULA"
            ? "La cédula no es válida: revisa los 10 dígitos."
            : "El pasaporte debe tener entre 5 y 20 letras o números.",
      });
  });
type ValoresPerfil = z.infer<typeof esquemaPerfil>;

const opcional = (v: string) => (v.trim() === "" ? undefined : v.trim());

/** Cuerpo de PUT /me/perfil: los campos vacíos no se envían. */
export function cuerpoPerfil(v: ValoresPerfil) {
  return {
    nombres: v.nombres.trim(),
    apellidos: v.apellidos.trim(),
    perfil: {
      tipoIdentificacion: v.tipoIdentificacion,
      numeroIdentificacion: v.numeroIdentificacion.trim(),
      fechaNacimiento: opcional(v.fechaNacimiento),
      ciudad: opcional(v.ciudad),
      telefono: opcional(v.telefono),
      tituloTercerNivel: opcional(v.tituloTercerNivel),
      institucionTitulo: opcional(v.institucionTitulo),
      aniosExperiencia: v.aniosExperiencia === "" ? undefined : Number(v.aniosExperiencia),
    },
  };
}

const iniciales = (me: Me): ValoresPerfil => ({
  nombres: me.usuario.nombres ?? "",
  apellidos: me.usuario.apellidos ?? "",
  tipoIdentificacion: me.perfil?.tipoIdentificacion ?? "CEDULA",
  numeroIdentificacion: me.perfil?.numeroIdentificacion ?? "",
  fechaNacimiento: me.perfil?.fechaNacimiento?.slice(0, 10) ?? "",
  ciudad: me.perfil?.ciudad ?? "",
  telefono: me.perfil?.telefono ?? "",
  tituloTercerNivel: me.perfil?.tituloTercerNivel ?? "",
  institucionTitulo: me.perfil?.institucionTitulo ?? "",
  aniosExperiencia: me.perfil?.aniosExperiencia == null ? "" : String(me.perfil.aniosExperiencia),
});

/** Perfil del postulante (RF-10, RNF-08, D-22). */
export function Perfil() {
  const api = useApi();
  const sesion = useSesion();
  const me = useMe(sesion.sub);
  const [revocar, setRevocar] = useState(false);

  const guardar = useMutacion((v: ValoresPerfil) => api.put<Me>("academic", "/me/perfil", cuerpoPerfil(v)), {
    exito: "Perfil guardado.",
    invalidar: [CLAVE_ME],
  });
  const retirar = useMutacion(() => api.post("academic", "/me/consentimiento/revocacion"), {
    exito: "Retiraste tu consentimiento.",
    invalidar: [CLAVE_ME],
    alTerminar: () => setRevocar(false),
  });

  if (me.isLoading) return <Esqueleto />;
  if (me.isError) return <ErrorEstado mensaje={me.error.message} reintentar={() => void me.refetch()} />;
  if (!me.data) return null;
  const { consentimiento } = me.data;

  return (
    <>
      <EncabezadoPagina titulo="Perfil" />
      {!consentimiento.vigente && <AceptarConsentimiento />}

      <fieldset disabled={!consentimiento.vigente} className="disabled:opacity-60">
        <legend className="sr-only">Datos del perfil</legend>
        {!consentimiento.vigente && (
          <p className="mb-4 text-sm text-tinta/80">Acepta el consentimiento para poder guardar tus datos.</p>
        )}
        <Formulario<ValoresPerfil>
          key={me.dataUpdatedAt}
          esquema={esquemaPerfil}
          valoresIniciales={iniciales(me.data)}
          alEnviar={(v) => guardar.mutateAsync(v).catch(() => {})}
        >
          <Seccion titulo="Datos personales">
            <CampoTexto<ValoresPerfil> nombre="nombres" etiqueta="Nombres" requerido />
            <CampoTexto<ValoresPerfil> nombre="apellidos" etiqueta="Apellidos" requerido />
            <CampoSelect<ValoresPerfil>
              nombre="tipoIdentificacion"
              etiqueta="Tipo de identificación"
              requerido
              opciones={[
                { valor: "CEDULA", texto: "Cédula" },
                { valor: "PASAPORTE", texto: "Pasaporte" },
              ]}
            />
            <CampoTexto<ValoresPerfil> nombre="numeroIdentificacion" etiqueta="Número de identificación" requerido />
            <CampoTexto<ValoresPerfil> nombre="fechaNacimiento" etiqueta="Fecha de nacimiento" tipo="date" />
            <CampoTexto<ValoresPerfil> nombre="ciudad" etiqueta="Ciudad" />
            <CampoTexto<ValoresPerfil> nombre="telefono" etiqueta="Teléfono" tipo="tel" ayuda="Ejemplo: 0991234567" />
          </Seccion>
          <Seccion titulo="Formación y experiencia">
            <CampoTexto<ValoresPerfil> nombre="tituloTercerNivel" etiqueta="Título de tercer nivel" />
            <CampoTexto<ValoresPerfil> nombre="institucionTitulo" etiqueta="Institución que lo otorgó" />
            <CampoTexto<ValoresPerfil> nombre="aniosExperiencia" etiqueta="Años de experiencia" tipo="number" min={0} />
          </Seccion>
        </Formulario>
      </fieldset>

      {consentimiento.vigente && (
        <Tarjeta className="mt-6">
          <h2 className="mb-2 text-base font-semibold">Mis datos y consentimiento</h2>
          <p className="text-sm">
            Aceptaste la versión {consentimiento.version} el {formatearFecha(consentimiento.aceptadoEn)}.
          </p>
          <Boton variante="secundario" className="mt-4" onClick={() => setRevocar(true)}>
            Retirar consentimiento
          </Boton>
        </Tarjeta>
      )}

      <ConfirmarAccion
        abierto={revocar}
        titulo="Retirar consentimiento"
        mensaje={
          <>
            <p>Si retiras tu consentimiento:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>No podrás actualizar tu perfil ni inscribirte en cursos.</li>
              <li>Te lo volveremos a pedir antes de usar tus datos.</li>
              <li>Lo que ya registraste se conserva; puedes pedir su anonimización a la institución.</li>
            </ul>
          </>
        }
        textoConfirmar="Retirar"
        ocupado={retirar.isPending}
        alConfirmar={() => retirar.mutate()}
        alCerrar={() => setRevocar(false)}
      />
    </>
  );
}
