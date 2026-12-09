// Sigue el avance del coche sobre la ruta: siguiente maniobra, lo que falta, si se salió.

import { Punto } from '../motor/tipos';
import { proyectar } from './geometria';
import { Paso, Ruta } from './servicios';

const FUERA = 50; // m lejos de la ruta para considerar que se salió
const MUESTRAS_FUERA = 3; // lecturas seguidas fuera antes de recalcular
const LLEGADA = 30; // m antes del destino

export interface Progreso {
  a: number; // m recorridos sobre la ruta
  fueraDeRuta: boolean;
  paso: Paso; // siguiente maniobra
  indicePaso: number;
  distanciaPaso: number; // m hasta la siguiente maniobra
  restante: number; // m hasta el destino
  tiempoRestante: number; // s (sin semáforos ni tráfico)
  hecho: number; // s de lo ya recorrido (sin semáforos ni tráfico)
  desde: number; // ms: cuándo empezó esta ruta
  llego: boolean;
}

export class Navegador {
  private segmento = 0;
  private fuera = 0;

  constructor(
    readonly ruta: Ruta,
    private desde = Date.now(),
  ) {}

  actualizar(p: Punto): Progreso {
    const { linea, pasos } = this.ruta;
    // Busca cerca de la última posición (rápido); si no encaja, en toda la ruta
    let pr = proyectar(linea, p, this.segmento - 3, this.segmento + 80);
    if (pr.offset > FUERA) pr = proyectar(linea, p);
    this.segmento = pr.segmento;
    this.fuera = pr.offset > FUERA ? this.fuera + 1 : 0;

    // La siguiente maniobra real (no cuenta "la calle cambia de nombre" ni "sigue derecho")
    const esManiobra = (s: Paso) =>
      !(s.tipo === 'new name' || (s.tipo === 'continue' && (!s.modificador || s.modificador === 'straight')));
    let indicePaso = pasos.findIndex((s, i) => i > 0 && s.a > pr.a + 3 && esManiobra(s));
    if (indicePaso < 0) indicePaso = pasos.length - 1;
    const paso = pasos[indicePaso];
    const restante = Math.max(0, linea.total - pr.a);
    const tiempoRestante = this.ruta.duracion * (restante / Math.max(1, this.ruta.distancia));
    return {
      a: pr.a,
      fueraDeRuta: this.fuera >= MUESTRAS_FUERA,
      paso,
      indicePaso,
      distanciaPaso: Math.max(0, paso.a - pr.a),
      restante,
      tiempoRestante,
      hecho: Math.max(0, this.ruta.duracion - tiempoRestante),
      desde: this.desde,
      llego: restante < LLEGADA,
    };
  }
}
