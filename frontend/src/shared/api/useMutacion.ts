import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

interface Opciones<TRes> {
  exito: string | ((r: TRes) => string);
  invalidar?: QueryKey[];
  alTerminar?: (r: TRes) => void;
}

/** Mutación con aviso de éxito o error (Sonner) y recarga de las consultas afectadas. */
export function useMutacion<TVars, TRes>(fn: (v: TVars) => Promise<TRes>, op: Opciones<TRes>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r) => {
      await Promise.all((op.invalidar ?? []).map((queryKey) => qc.invalidateQueries({ queryKey })));
      toast.success(typeof op.exito === "function" ? op.exito(r) : op.exito);
      op.alTerminar?.(r);
    },
    onError: (e) => toast.error(e.message),
  });
}
