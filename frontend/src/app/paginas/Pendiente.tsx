import { Construction } from "lucide-react";
import { Tarjeta } from "@/shared/ui/Tarjeta";

export function Pendiente({ titulo }: { titulo: string }) {
  return (
    <Tarjeta className="flex flex-col items-center gap-3 py-16 text-center">
      <Construction aria-hidden className="size-10 text-bosque" />
      <h1 className="text-lg font-semibold">{titulo}</h1>
      <p className="text-sm text-tinta/80">Esta pantalla se construye en una próxima entrega.</p>
    </Tarjeta>
  );
}

export function NoEncontrada() {
  return <Pendiente titulo="Página no encontrada" />;
}
