// Kilometraje, servicios del auto y fecha del seguro: solo en el teléfono.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { fechaLocal, MANTENIMIENTO_INICIAL, type Mantenimiento } from '../motor/mantenimiento';
import { cancelar, enFecha, permiso } from './avisos';

const K = 'mapcity:mantenimiento:v1';
const K_AVISOS = 'mapcity:avisos-seguro:v1';

export async function cargarMantenimiento(): Promise<Mantenimiento> {
  try {
    const raw = await AsyncStorage.getItem(K);
    return { ...MANTENIMIENTO_INICIAL, ...(raw ? (JSON.parse(raw) as Partial<Mantenimiento>) : {}) };
  } catch {
    return MANTENIMIENTO_INICIAL;
  }
}

// En fila: sumar un viaje y cambiar algo en Ajustes a la vez no deben pisarse
let fila: Promise<unknown> = Promise.resolve();
export function cambiarMantenimiento(cambio: (m: Mantenimiento) => Mantenimiento): Promise<Mantenimiento> {
  const p = fila
    .catch(() => undefined)
    .then(async () => {
      const antes = await cargarMantenimiento();
      const m = cambio(antes);
      await AsyncStorage.setItem(K, JSON.stringify(m));
      if (m.seguro !== antes.seguro) await programarSeguro(m.seguro).catch(() => undefined);
      return m;
    });
  fila = p;
  return p;
}

/** Notificaciones 15 y 3 días antes de que venza el seguro. */
async function programarSeguro(seguro: string | null) {
  await cancelar(JSON.parse((await AsyncStorage.getItem(K_AVISOS)) ?? '[]') as string[]);
  await AsyncStorage.removeItem(K_AVISOS);
  if (!seguro || !(await permiso())) return;
  const ids: string[] = [];
  for (const dias of [15, 3]) {
    const f = fechaLocal(seguro, 10);
    f.setDate(f.getDate() - dias);
    if (f.getTime() > Date.now())
      ids.push(await enFecha(`Tu seguro vence en ${dias} días`, 'Renueva la póliza de tu auto antes de que se venza.', f));
  }
  await AsyncStorage.setItem(K_AVISOS, JSON.stringify(ids));
}
