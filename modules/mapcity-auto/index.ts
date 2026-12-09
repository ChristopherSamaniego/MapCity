// Puente hacia la pantalla de Android Auto (módulo nativo local, ver android/).
// En Expo Go o iOS el módulo no existe y estas funciones no hacen nada.
import { requireOptionalNativeModule } from 'expo';

export interface DatosAuto {
  fase: 'verde' | 'amarillo' | 'rojo' | null;
  grande: string;
  titulo: string;
  detalle?: string;
  consejo?: string;
  alerta?: string;
  maniobra?: string;
}

const Nativo = requireOptionalNativeModule<{ actualizar(d: DatosAuto): void }>('MapcityAuto');

export const autoDisponible = Nativo != null;

let ultimo = '';
export function actualizarAuto(d: DatosAuto) {
  if (!Nativo) return;
  const clave = JSON.stringify(d);
  if (clave === ultimo) return;
  ultimo = clave;
  Nativo.actualizar(d);
}
