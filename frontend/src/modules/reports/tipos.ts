/** GET /dashboard (reports): los 8 indicadores de business-rules §8. */
export interface Dashboard {
  generadoEn: string;
  totalPostulantes: number;
  cursosActivos: number;
  postulantesAprobados: number;
  postulantesEnRiesgo: { alto: number; medio: number };
  porcentajeCumplimiento: number;
  actividadesPendientes: number;
  seguimientosRealizados: number;
  seguimientosSinRespuesta: number;
}

export type Formato = "pdf" | "xlsx";
