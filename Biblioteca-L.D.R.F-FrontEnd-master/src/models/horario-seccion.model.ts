export interface IHorarioSeccion {
  idHorario: number;
  seccion: string;
  diaSemana: 'lunes' | 'martes' | 'miercoles' | 'jueves' | 'viernes' | string;
  horaInicio: string;
  horaFin: string;
  materia?: string | null;
  docente?: string | null;
  aula?: string | null;
  estado: 'clase' | 'libre' | 'receso' | string;
  observaciones?: string | null;
}
