// Lo que se dibuja sobre el mapa en Expo Go (react-native-maps): marcadores, líneas, zonas y puntos.

import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Circle, Marker, Polyline } from 'react-native-maps';
import { useMapa } from '../contexto';
import { CocheVista } from '../disenos';
import type {
  CapaPuntosProps,
  CirculosProps,
  Coche3DProps,
  LineaProps,
  LineasProps,
  MarcadorProps,
  Ranura,
} from '../tipos';

const Z: Record<Ranura, number> = { bajo: 1, ruta: 3, encima: 5, puntos: 6 };

/**
 * En Android el marcador se dibuja como imagen: si se congela (tracksViewChanges = false) antes de
 * que el SVG termine de pintarse, queda en blanco. Se deja redibujar un momento y luego se congela.
 */
function useSeguir() {
  const [seguir, setSeguir] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setSeguir(false), 1200);
    return () => clearTimeout(id);
  }, []);
  return seguir;
}

export function Marcador({ coordinate, title, description, onPress, rumbo, anchor = 'center', children }: MarcadorProps) {
  const mapa = useMapa();
  const seguir = useSeguir();
  return (
    <Marker
      coordinate={coordinate}
      anchor={anchor === 'bottom' ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 }}
      rotation={rumbo}
      flat={rumbo != null}
      tracksViewChanges={seguir}
      zIndex={rumbo != null ? 10 : 4}
      onPress={(ev) => {
        ev.stopPropagation();
        mapa.tocoMarcador();
        if (onPress) onPress();
        else if (title) mapa.mostrarFicha({ titulo: title, detalle: description });
      }}
    >
      {children}
    </Marker>
  );
}

export function Linea({ puntos, color, ancho, borde, punteada, extremos = 'round', ranura = 'bajo', onPress }: LineaProps) {
  const mapa = useMapa();
  if (puntos.length < 2) return null;
  return (
    <>
      {borde && (
        <Polyline
          coordinates={puntos}
          strokeColor={borde.color}
          strokeWidth={borde.ancho}
          lineCap={extremos}
          lineJoin="round"
          zIndex={Z[ranura]}
        />
      )}
      <Polyline
        coordinates={puntos}
        strokeColor={color}
        strokeWidth={ancho}
        lineCap={extremos}
        lineJoin="round"
        lineDashPattern={punteada?.map((x) => x * ancho)}
        zIndex={Z[ranura] + 1}
        tappable={!!onPress}
        onPress={
          onPress
            ? () => {
                mapa.tocoMarcador();
                onPress();
              }
            : undefined
        }
      />
    </>
  );
}

export function Lineas({ id, lineas, punteada, extremos = 'round', ranura = 'bajo' }: LineasProps) {
  return (
    <>
      {lineas
        .filter((l) => l.puntos.length > 1)
        .map((l, i) => (
          <Polyline
            key={`${id}-${i}`}
            coordinates={l.puntos}
            strokeColor={l.color}
            strokeWidth={l.ancho}
            lineCap={extremos}
            lineJoin="round"
            lineDashPattern={punteada?.map((x) => x * l.ancho)}
            zIndex={Z[ranura]}
          />
        ))}
    </>
  );
}

export function Circulos({ id, zonas, relleno, borde }: CirculosProps) {
  return (
    <>
      {zonas.map((z, i) => (
        <Circle
          key={`${id}-${i}`}
          center={z}
          radius={z.radio}
          fillColor={relleno}
          strokeColor={borde}
          strokeWidth={1}
        />
      ))}
    </>
  );
}

export function CapaPuntos({ puntos, onPress }: CapaPuntosProps) {
  const mapa = useMapa();
  return (
    <>
      {puntos.map((p) => (
        <Marker
          key={`${p.id}-${p.color}-${p.radio}-${p.borde ?? ''}-${p.bordeAncho ?? ''}-${p.texto ?? ''}`}
          coordinate={p}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
          zIndex={p.texto ? 2 : 3}
          onPress={
            onPress
              ? (ev) => {
                  ev.stopPropagation();
                  mapa.tocoMarcador();
                  onPress(p.id);
                }
              : undefined
          }
        >
          <View
            style={{
              minWidth: p.radio * 2,
              height: p.radio * 2,
              paddingHorizontal: p.texto ? 4 : 0,
              borderRadius: p.radio,
              backgroundColor: p.color,
              borderWidth: p.bordeAncho ?? 2,
              borderColor: p.borde ?? '#ffffff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {!!p.texto && <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{p.texto}</Text>}
          </View>
        </Marker>
      ))}
    </>
  );
}

/** En Expo Go no hay coche en 3D: se dibuja visto desde arriba, girado hacia su rumbo. */
export function Coche3D({ posicion, rumbo, diseno, color }: Coche3DProps) {
  return (
    <Marcador coordinate={posicion} rumbo={rumbo}>
      <CocheVista diseno={diseno} color={color} tam={46} />
    </Marcador>
  );
}
