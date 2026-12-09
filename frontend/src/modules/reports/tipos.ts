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
  /** Opcional: un reports-service anterior no lo envía. */
  graficos?: GraficosDashboard;
}

/** GET /dashboard → graficos: series de los gráficos de gestión (mismo alcance y filtros). */
export interface GraficosDashboard {
  porPrograma: {
    programaId: string;
    nombre: string;
    postulantes: number;
    avancePromedio: number;
  }[];
  porTutor: {
    tutorId: string;
    nombre: string;
    seguimientos: number;
    sinRespuesta: number;
  }[];
  actividades: { completadas: number; pendientes: number };
  fechas: {
    aTiempo: number;
    tarde: number;
    vencidas: number;
    porVencer: number;
    enPlazo: number;
  };
}

export type Formato = "pdf" | "xlsx";
