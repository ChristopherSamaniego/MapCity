// Marcador del mapa con un ícono SVG en una ficha redonda de grafito (cámaras, baches, tianguis...).

import { Text, View } from 'react-native';
import { type Coord, Marcador } from '../mapa';
import { Icono, NombreIcono } from './iconos';
import { LETRA } from './tema';

export function MarcadorIcono({
  coordinate,
  title,
  description,
  onPress,
  icono,
  color,
  borde,
  etiqueta,
  colorEtiqueta,
}: {
  coordinate: Coord;
  title?: string;
  description?: string;
  onPress?: () => void;
  icono: NombreIcono;
  color: string; // color del ícono
  borde?: string; // borde de la ficha (por defecto, el del ícono)
  etiqueta?: string; // texto corto junto al ícono (p. ej. la hora)
  colorEtiqueta?: string;
}) {
  return (
    <Marcador coordinate={coordinate} title={title} description={description} onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          minWidth: 26,
          height: 26,
          paddingHorizontal: etiqueta ? 6 : 0,
          borderRadius: 13,
          backgroundColor: '#2a282c',
          borderWidth: 1.5,
          borderColor: borde ?? color,
          justifyContent: 'center',
        }}
      >
        <Icono nombre={icono} tam={15} color={color} grosor={2.2} />
        {!!etiqueta && (
          <Text style={{ fontSize: 10, fontFamily: LETRA.media, color: colorEtiqueta ?? '#f7f2f5' }}>{etiqueta}</Text>
        )}
      </View>
    </Marcador>
  );
}
