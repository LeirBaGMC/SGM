import { useId, type ReactNode } from "react";
import {
  FormProvider,
  useForm,
  useFormContext,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";
import { Boton } from "./Boton";
import { cn } from "./cn";

interface FormularioProps<T extends FieldValues> {
  esquema: ZodType<T>;
  valoresIniciales: DefaultValues<T>;
  alEnviar: (valores: T) => Promise<unknown> | unknown;
  alCancelar?: () => void;
  textoEnviar?: string;
  children: ReactNode;
  className?: string;
}

/** Formulario con React Hook Form + Zod. Los campos leen el contexto. */
export function Formulario<T extends FieldValues>(p: FormularioProps<T>) {
  const form = useForm<T>({
    resolver: zodResolver(p.esquema as never) as unknown as Resolver<T>,
    defaultValues: p.valoresIniciales,
    mode: "onTouched",
  });
  return (
    <FormProvider {...form}>
      <form noValidate className={cn("space-y-6", p.className)} onSubmit={form.handleSubmit((v) => p.alEnviar(v))}>
        {p.children}
        <div className="flex justify-end gap-2">
          {p.alCancelar && (
            <Boton variante="secundario" onClick={p.alCancelar}>
              Cancelar
            </Boton>
          )}
          <Boton type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Guardando…" : (p.textoEnviar ?? "Guardar")}
          </Boton>
        </div>
      </form>
    </FormProvider>
  );
}

/** Sección plegable de formulario en tarjeta (REF-FORM). */
export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-tarjeta bg-white p-4 shadow-sm sm:p-6">
      <legend className="float-left mb-4 w-full text-base font-semibold">{titulo}</legend>
      <div className="clear-both grid gap-4 lg:grid-cols-2">{children}</div>
    </fieldset>
  );
}

interface CampoBase<T extends FieldValues> {
  nombre: Path<T>;
  etiqueta: string;
  requerido?: boolean;
  ayuda?: string;
}

function Envoltura({ id, etiqueta, requerido, error, ayuda, children }: {
  id: string; etiqueta: string; requerido?: boolean; error?: string; ayuda?: string; children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
        {requerido && <span aria-hidden className="text-accion"> *</span>}
      </label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className="text-xs text-tinta/70">{ayuda}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-riesgo-alto">{error}</p>}
    </div>
  );
}

const claseEntrada = (error?: string) =>
  cn(
    "rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accion",
    error ? "border-riesgo-alto" : "border-tinta/30",
  );

function useCampo<T extends FieldValues>(nombre: Path<T>) {
  const id = useId();
  const { register, formState } = useFormContext<T>();
  const error = formState.errors[nombre]?.message as string | undefined;
  const aria = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : `${id}-ayuda`,
  };
  return { id, register, error, aria };
}

export function CampoTexto<T extends FieldValues>({
  tipo = "text",
  ...p
}: CampoBase<T> & { tipo?: string; min?: number; max?: number; paso?: number | "any"; soloLectura?: boolean }) {
  const { id, register, error, aria } = useCampo<T>(p.nombre);
  return (
    <Envoltura id={id} etiqueta={p.etiqueta} requerido={p.requerido} error={error} ayuda={p.ayuda}>
      <input
        id={id}
        type={tipo}
        min={p.min}
        max={p.max}
        step={p.paso}
        readOnly={p.soloLectura}
        className={cn(claseEntrada(error), p.soloLectura && "bg-tinta/5 text-tinta/70")}
        aria-required={p.requerido}
        {...aria}
        {...register(p.nombre)}
      />
    </Envoltura>
  );
}

export function CampoSelect<T extends FieldValues>(p: CampoBase<T> & { opciones: { valor: string; texto: string }[] }) {
  const { id, register, error, aria } = useCampo<T>(p.nombre);
  return (
    <Envoltura id={id} etiqueta={p.etiqueta} requerido={p.requerido} error={error} ayuda={p.ayuda}>
      <select id={id} className={claseEntrada(error)} aria-required={p.requerido} {...aria} {...register(p.nombre)}>
        <option value="">Selecciona…</option>
        {p.opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </Envoltura>
  );
}

export function CampoArea<T extends FieldValues>(p: CampoBase<T> & { filas?: number }) {
  const { id, register, error, aria } = useCampo<T>(p.nombre);
  return (
    <Envoltura id={id} etiqueta={p.etiqueta} requerido={p.requerido} error={error} ayuda={p.ayuda}>
      <textarea id={id} rows={p.filas ?? 4} className={claseEntrada(error)} aria-required={p.requerido} {...aria} {...register(p.nombre)} />
    </Envoltura>
  );
}

/** Casillas múltiples (por ejemplo, roles de un usuario). */
export function CampoCasillas<T extends FieldValues>(p: CampoBase<T> & { opciones: { valor: string; texto: string }[] }) {
  const { id, register, error } = useCampo<T>(p.nombre);
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium">
        {p.etiqueta}
        {p.requerido && <span aria-hidden className="text-accion"> *</span>}
      </legend>
      <div className="flex flex-wrap gap-4">
        {p.opciones.map((o) => (
          <label key={o.valor} className="flex items-center gap-2 text-sm">
            <input type="checkbox" value={o.valor} className="size-4 accent-accion" {...register(p.nombre)} />
            {o.texto}
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-riesgo-alto">{error}</p>}
    </fieldset>
  );
}
