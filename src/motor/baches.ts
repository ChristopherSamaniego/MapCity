// Detección pasiva de baches con el acelerómetro (sin que el conductor haga nada).
//
// Un bache es un golpe vertical fuerte y CORTO: la aceleración total se aleja de 1 g por más de
// UMBRAL durante unas pocas lecturas. Si el teléfono se agita mucho tiempo (lo tomaste con la mano,
// se cayó del soporte, terracería) no cuenta. Las demás condiciones (velocidad, buena señal de GPS,
// lejos de topes conocidos) las revisa quien lo usa, porque dependen de la posición.
//
// Un solo golpe no es un bache: el servidor junta golpes de varios días y solo muestra los que se
// repiten (ver baches_en en Supabase).

export const UMBRAL = 0.6; // g por encima o por debajo de 1 g
const AGITADO = 0.25; // g: lecturas por encima de esto cuentan como "movimiento"
const VENTANA_MS = 600;
const MAX_AGITADAS = 6; // en la ventana: más que esto es manipular el teléfono, no un bache
const PAUSA_MS = 1500; // tras un golpe, el rebote de la suspensión no cuenta como otro

interface Muestra {
  t: number;
  d: number;
}

export class DetectorBaches {
  private muestras: Muestra[] = [];
  private ultimo = -Infinity;
  private pico: { t: number; d: number } | null = null;

  /**
   * Una lectura del acelerómetro (en g) en el instante `t` (ms). Devuelve la fuerza del golpe (g)
   * cuando se confirma uno: se espera a que pase la ventana para ver que fue corto.
   */
  medir(t: number, x: number, y: number, z: number): number | null {
    const d = Math.abs(Math.sqrt(x * x + y * y + z * z) - 1);
    this.muestras.push({ t, d });
    while (this.muestras.length && this.muestras[0].t < t - 2 * VENTANA_MS) this.muestras.shift();

    if (d >= UMBRAL && t - this.ultimo > PAUSA_MS && (!this.pico || d > this.pico.d)) this.pico = { t, d };
    if (!this.pico || t - this.pico.t < VENTANA_MS / 2) return null;

    // Ya pasó medio segundo desde el pico: ¿fue un golpe aislado?
    const pico = this.pico;
    this.pico = null;
    const agitadas = this.muestras.filter(
      (m) => m.t >= pico.t - VENTANA_MS / 2 && m.t <= pico.t + VENTANA_MS / 2 && m.d > AGITADO,
    ).length;
    if (agitadas > MAX_AGITADAS) return null;
    this.ultimo = pico.t;
    return pico.d;
  }

  reiniciar() {
    this.muestras = [];
    this.pico = null;
    this.ultimo = -Infinity;
  }
}
