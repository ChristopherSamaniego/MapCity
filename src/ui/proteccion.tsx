// Si una pantalla truena, la app no se queda en blanco: avisa y se vuelve a abrir sola (el conductor no
// tiene que tocar nada). Si vuelve a fallar enseguida, espera a que la persona decida.

import { Component, type ComponentType, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { anotarFalla } from '../datos/errores';

const ESPERA = 4000; // ms antes de volver a abrir
const MAX_SEGUIDAS = 2; // veces que se reabre sola en un minuto

class Proteccion extends Component<{ children: ReactNode }, { fallo: boolean; sola: boolean }> {
  state = { fallo: false, sola: true };
  private veces: number[] = [];
  private reloj: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(error: unknown) {
    anotarFalla(error, true);
    const ahora = Date.now();
    this.veces = [...this.veces.filter((t) => ahora - t < 60000), ahora];
    const sola = this.veces.length <= MAX_SEGUIDAS;
    this.setState({ sola });
    if (sola) this.reloj = setTimeout(this.abrir, ESPERA);
  }

  componentWillUnmount() {
    if (this.reloj) clearTimeout(this.reloj);
  }

  private abrir = () => {
    if (this.reloj) clearTimeout(this.reloj);
    this.setState({ fallo: false });
  };

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <View style={e.pantalla}>
        <Text style={e.titulo}>Algo falló</Text>
        <Text style={e.texto}>
          {this.state.sola
            ? 'MapCity se vuelve a abrir sola en unos segundos.'
            : 'Volvió a fallar. Intenta de nuevo; si sigue igual, cierra la app y ábrela otra vez.'}
        </Text>
        {!this.state.sola && (
          <Pressable style={e.boton} onPress={this.abrir}>
            <Text style={e.botonTexto}>Intentar de nuevo</Text>
          </Pressable>
        )}
      </View>
    );
  }
}

export const protegida = (App: ComponentType) =>
  function Protegida() {
    return (
      <Proteccion>
        <App />
      </Proteccion>
    );
  };

const e = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#282829', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 },
  titulo: { color: '#f7f2f5', fontSize: 26, fontWeight: '800' },
  texto: { color: '#c9c2c8', fontSize: 16, textAlign: 'center', lineHeight: 22 },
  boton: { backgroundColor: '#d4558c', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, marginTop: 8 },
  botonTexto: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
