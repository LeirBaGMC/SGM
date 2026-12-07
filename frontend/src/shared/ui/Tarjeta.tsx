import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export function Tarjeta({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-tarjeta bg-white p-4 shadow-sm sm:p-6", className)} {...props} />;
}

export function EncabezadoPagina({ titulo, acciones }: { titulo: string; acciones?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold sm:text-2xl">{titulo}</h1>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}
