import { toast } from "sonner";
import { useApi } from "@/shared/api/useApi";
import type { UrlDescarga } from "./tipos";

/** Descarga el archivo con la URL prefirmada que autoriza evidence. */
function useAbrirDescarga() {
  const api = useApi();
  return async (ruta: string) => {
    try {
      const { url } = await api.get<UrlDescarga>("evidence", ruta);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = "";
      enlace.rel = "noreferrer";
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descargar el archivo. Intenta de nuevo.");
    }
  };
}

export function useAbrirEvidencia() {
  const abrir = useAbrirDescarga();
  return (evidenciaId: string) => abrir(`/evidencias/${evidenciaId}/descarga`);
}

export function useAbrirDocumento() {
  const abrir = useAbrirDescarga();
  return (documentoId: string) => abrir(`/documentos/${documentoId}/descarga`);
}
