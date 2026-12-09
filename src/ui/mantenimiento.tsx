// Mantenimiento por kilómetros (dentro de Ajustes).

import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { conTablero, escribirFecha, faltan, type IdServicio, leerFecha, type Mantenimiento, SERVICIOS } from '../motor/mantenimiento';
import { Icono } from './iconos';
import { Tema, useEstilos, useTema } from './tema';

const num = (n: number) => Math.round(n).toLocaleString('es-MX');

export function SeccionMantenimiento({
  m,
  vehiculo,
  onCambiar,
}: {
  m: Mantenimiento;
  vehiculo: 'auto' | 'moto';
  onCambiar: (cambio: (m: Mantenimiento) => Mantenimiento) => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);

  const poner = (id: IdServicio, x: { cada: number; desde: number } | null) =>
    onCambiar((y) => {
      const servicios = { ...y.servicios };
      if (x) servicios[id] = x;
      else delete servicios[id];
      return { ...y, servicios };
    });
  const elegirCada = (id: IdServicio, nombre: string, deFabrica: number) => {
    const opciones = [...new Set([deFabrica / 2, deFabrica, deFabrica * 1.5, deFabrica * 2])];
    Alert.alert(nombre, '¿Cada cuántos kilómetros? Viene en el manual de tu vehículo.', [
      ...opciones.map((cada) => ({
        text: `Cada ${num(cada)} km`,
        onPress: () => poner(id, { cada, desde: m.servicios[id]?.desde ?? m.km }),
      })),
      { text: 'Cancelar', style: 'cancel' as const },
    ]);
  };
  const tocar = (id: IdServicio, nombre: string, deFabrica: number) => {
    const cada = m.servicios[id]?.cada ?? deFabrica;
    const hace = (km: number) => poner(id, { cada, desde: m.km - km });
    Alert.alert(nombre, `¿Cuándo fue el último? Se avisa cada ${num(cada)} km.`, [
      { text: 'Lo acabo de hacer', onPress: () => hace(0) },
      { text: `Hace unos ${num(cada / 4)} km`, onPress: () => hace(cada / 4) },
      { text: `Hace unos ${num(cada / 2)} km`, onPress: () => hace(cada / 2) },
      { text: `Hace unos ${num(cada * 0.75)} km`, onPress: () => hace(cada * 0.75) },
      { text: 'Cambiar cada cuánto', onPress: () => elegirCada(id, nombre, deFabrica) },
      ...(m.servicios[id] ? [{ text: 'No avisar', style: 'destructive' as const, onPress: () => poner(id, null) }] : []),
      { text: 'Cancelar', style: 'cancel' as const },
    ]);
  };

  return (
    <>
      <Campo
        key={`km-${m.tablero}-${Math.round(m.km)}`}
        titulo="Kilometraje de tu tablero"
        inicial={m.tablero ? String(Math.round(m.km)) : ''}
        ejemplo={m.km >= 1 ? `Medidos por la app: ${num(m.km)} km` : 'Por ejemplo, 45200'}
        limpiar={(x) => x.replace(/\D/g, '').slice(0, 7)}
        valido={(x) => x.length > 0}
        onGuardar={(x) => onCambiar((y) => conTablero(y, Number(x)))}
      />
      <Text style={e.nota}>
        La app le suma lo que manejas mientras mide. Corrígelo de vez en cuando por los viajes que no midió.
      </Text>
      {SERVICIOS.map((s) => {
        const f = faltan(m, s.id);
        return (
          <Pressable
            key={s.id}
            style={({ pressed }) => [e.fila, pressed && { opacity: 0.6 }]}
            onPress={() => tocar(s.id, s.nombre, s[vehiculo])}
          >
            <Icono nombre="llave" tam={18} color={f == null ? t.textoTer : f <= 0 ? t.rojo : f <= 500 ? t.ambar : t.verde} />
            <View style={{ flex: 1 }}>
              <Text style={e.etiqueta}>{s.nombre}</Text>
              <Text style={e.nota}>
                {f == null ? 'Toca para llevar la cuenta' : f <= 0 ? `Ya toca (hace ${num(-f)} km)` : `Faltan ${num(f)} km`}
              </Text>
            </View>
            <Text style={e.flecha}>›</Text>
          </Pressable>
        );
      })}
      <Campo
        key={`seguro-${m.seguro}`}
        titulo="Cuándo vence tu seguro"
        inicial={escribirFecha(m.seguro)}
        ejemplo="Día/mes/año: 15/03/2027"
        limpiar={conDiagonales}
        valido={(x) => x === '' || leerFecha(x) != null}
        onGuardar={(x) => onCambiar((y) => ({ ...y, seguro: leerFecha(x) }))}
      />
      <Text style={e.nota}>Te avisamos 15 y 3 días antes.</Text>
    </>
  );
}

/** "15032027" → "15/03/2027" conforme se escribe. */
function conDiagonales(x: string) {
  const d = x.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

function Campo({
  titulo,
  inicial,
  ejemplo,
  limpiar,
  valido,
  onGuardar,
}: {
  titulo: string;
  inicial: string;
  ejemplo: string;
  limpiar: (x: string) => string;
  valido: (x: string) => boolean;
  onGuardar: (x: string) => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const [texto, setTexto] = useState(inicial);
  const cambio = texto !== inicial;
  return (
    <View style={{ gap: 4 }}>
      <Text style={e.nota}>{titulo}</Text>
      <View style={e.fila}>
        <TextInput
          style={[e.campo, { flex: 1 }]}
          value={texto}
          onChangeText={(x) => setTexto(limpiar(x))}
          placeholder={ejemplo}
          placeholderTextColor={t.textoTer}
          keyboardType="number-pad"
          keyboardAppearance={t.oscuro ? 'dark' : 'light'}
        />
        {cambio && (
          <Pressable
            style={[e.boton, !valido(texto) && { opacity: 0.4 }]}
            disabled={!valido(texto)}
            onPress={() => onGuardar(texto)}
          >
            <Text style={e.botonTexto}>Guardar</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const estilos = (t: Tema) => ({
  fila: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 40 },
  etiqueta: { fontWeight: '600' as const, color: t.texto, fontSize: 15 },
  nota: { color: t.textoTer, fontSize: 12 },
  flecha: { color: t.textoTer, fontSize: 18 },
  campo: {
    backgroundColor: t.fondoSuave,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: t.texto,
  },
  boton: { backgroundColor: t.acento, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 15 },
});
