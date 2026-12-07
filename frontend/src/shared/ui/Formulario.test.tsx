import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { z } from "zod";
import { CampoCasillas, CampoSelect, CampoTexto, Formulario, Seccion } from "./Formulario";

const esquema = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio."),
  email: z.string().email("Correo inválido."),
  tipo: z.enum(["A", "B"], { errorMap: () => ({ message: "Elige un tipo." }) }),
  roles: z.array(z.string()).min(1, "Elige al menos un rol."),
});
type Valores = z.infer<typeof esquema>;

function Prueba({ alEnviar }: { alEnviar: (v: Valores) => void }) {
  return (
    <Formulario esquema={esquema} valoresIniciales={{ nombre: "", email: "", roles: [] }} alEnviar={alEnviar}>
      <Seccion titulo="Datos">
        <CampoTexto<Valores> nombre="nombre" etiqueta="Nombre" requerido />
        <CampoTexto<Valores> nombre="email" etiqueta="Correo" tipo="email" requerido />
        <CampoSelect<Valores> nombre="tipo" etiqueta="Tipo" opciones={[{ valor: "A", texto: "Tipo A" }, { valor: "B", texto: "Tipo B" }]} />
        <CampoCasillas<Valores> nombre="roles" etiqueta="Roles" opciones={[{ valor: "tutor", texto: "Tutor" }, { valor: "admin", texto: "Admin" }]} />
      </Seccion>
    </Formulario>
  );
}

describe("Formulario", () => {
  it("muestra los errores de Zod y no envía", async () => {
    const alEnviar = vi.fn();
    render(<Prueba alEnviar={alEnviar} />);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("El nombre es obligatorio.")).toBeInTheDocument();
    expect(screen.getByText("Correo inválido.")).toBeInTheDocument();
    expect(screen.getByText("Elige un tipo.")).toBeInTheDocument();
    expect(screen.getByText("Elige al menos un rol.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre/)).toHaveAttribute("aria-invalid", "true");
    expect(alEnviar).not.toHaveBeenCalled();
  });

  it("envía los valores válidos", async () => {
    const alEnviar = vi.fn();
    render(<Prueba alEnviar={alEnviar} />);
    await userEvent.type(screen.getByLabelText(/Nombre/), "Ana");
    await userEvent.type(screen.getByLabelText(/Correo/), "ana@demo.ec");
    await userEvent.selectOptions(screen.getByLabelText("Tipo"), "B");
    await userEvent.click(screen.getByLabelText("Tutor"));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(alEnviar).toHaveBeenCalledWith({ nombre: "Ana", email: "ana@demo.ec", tipo: "B", roles: ["tutor"] });
  });
});
