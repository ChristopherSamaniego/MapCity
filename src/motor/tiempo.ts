// Los semáforos de tiempo fijo cambian de plan según la hora y el tipo de día
// (pico mañana, valle, pico tarde...). Por eso cada estimación se hace por franja.

export function claveFranja(ms: number): string {
  const d = new Date(ms);
  const dia = d.getDay();
  const tipo = dia === 0 ? 'dom' : dia === 6 ? 'sab' : 'lab';
  const h = d.getHours();
  const franja =
    h < 6 ? 'madrugada' : h < 10 ? 'pico_manana' : h < 17 ? 'valle' : h < 21 ? 'pico_tarde' : 'noche';
  return `${tipo}-${franja}`;
}

export function claveDia(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function inicioDelDia(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Módulo siempre positivo. */
export function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}
