import { useApi } from "@/shared/api/useApi";
import type { UrlDescarga } from "./tipos";

/** Abre un archivo de evidence con su URL prefirmada (5 min). La ventana se abre antes de la espera para que el navegador no la bloquee. */
function useAbrirDescarga() {
  const api = useApi();
  return async (ruta: string) => {
    const ventana = window.open("", "_blank");
    try {
      const { url } = await api.get<UrlDescarga>("evidence", ruta);
      if (ventana) {
        ventana.opener = null;
        ventana.location.href = url;
      }
    } catch {
      ventana?.close();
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
