// Detección de un posible choque (como Car Crash Detection de los Pixel o Life360), con el
// acelerómetro y el GPS que ya se usan al manejar:
//  1. un golpe muy fuerte (≥ G_CHOQUE) mientras ibas a más de 25 km/h, y
//  2. en los segundos siguientes el coche queda detenido.
// Si el teléfono se cae del soporte y sigues manejando, no cuenta. Aun así es una heurística: por eso
// la app primero pregunta "¿Estás bien?" con una cuenta regresiva que se puede cancelar.

export const G_CHOQUE = 4; // g de aceleración total (un frenazo fuerte es ~1 g; un bache, 1.5–2.5 g)
export const V_MIN_CHOQUE = 7; // m/s (~25 km/h) antes del golpe
const V_DETENIDO = 1.5; // m/s
const ESPERA_MS = 8000; // tiempo para ver si el coche quedó detenido

export interface Golpe {
  t: number; // ms
  g: number; // fuerza
  vAntes: number; // m/s
}

export class DetectorChoque {
  private golpe: Golpe | null = null;

  /** Lectura del acelerómetro (g). `vAntes`: velocidad más reciente del GPS. */
  medir(t: number, x: number, y: number, z: number, vAntes: number) {
    const g = Math.sqrt(x * x + y * y + z * z);
    if (g >= G_CHOQUE && vAntes >= V_MIN_CHOQUE && (!this.golpe || g > this.golpe.g)) this.golpe = { t, g, vAntes };
  }

  /**
   * Con cada lectura del GPS. Devuelve el golpe si el coche quedó detenido poco después (posible choque);
   * si sigue en movimiento pasado el tiempo de espera, lo descarta.
   */
  revisar(t: number, v: number): Golpe | null {
    const g = this.golpe;
    if (!g) return null;
    if (t - g.t > ESPERA_MS) {
      this.golpe = null;
      return null;
    }
    if (t - g.t >= 1500 && v <= V_DETENIDO) {
      this.golpe = null;
      return g;
    }
    return null;
  }

  reiniciar() {
    this.golpe = null;
  }
}
