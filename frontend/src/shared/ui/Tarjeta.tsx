import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export function Tarjeta({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-tarjeta border border-bosque/10 bg-white p-4 shadow-[0_1px_2px_rgb(45_69_53/0.05),0_8px_24px_-12px_rgb(45_69_53/0.18)] sm:p-6", className)} {...props} />;
}

export function EncabezadoPagina({ titulo, acciones }: { titulo: string; acciones?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold sm:text-2xl">{titulo}</h1>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}
