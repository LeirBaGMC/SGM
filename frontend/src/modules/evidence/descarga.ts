import { useApi } from "@/shared/api/useApi";
import type { UrlDescarga } from "./tipos";

/** Abre el archivo de una evidencia con la URL prefirmada (5 min). La ventana se abre antes de la espera para que el navegador no la bloquee. */
export function useAbrirEvidencia() {
  const api = useApi();
  return async (evidenciaId: string) => {
    const ventana = window.open("", "_blank");
    try {
      const { url } = await api.get<UrlDescarga>("evidence", `/evidencias/${evidenciaId}/descarga`);
      if (ventana) {
        ventana.opener = null;
        ventana.location.href = url;
      }
    } catch {
      ventana?.close();
    }
  };
}
