// Paneles inferiores fuera de la navegación con ruta: inicio, manejo sin destino, resumen del
// viaje y detalle de un semáforo.

import { Pressable, ScrollView, Text, View } from 'react-native';
import { Clima, iconoClima } from '../datos/clima';
import { peligroCerca, textoPeligro } from '../datos/peligro';
import {
  COLOR_MARCA,
  Combustible,
  Estacionamiento,
  Llegada,
  costoRalenti,
  Gasolinera,
  lugarPrecio,
  MEDIANA,
  NOMBRE_COMBUSTIBLE,
  preciosActualizados,
  PRECIO_REGULAR,
} from '../datos/servicios';
import { claveSentido, estadoActual, Medido } from '../motor/estimador';
import type { TarjetaCircula } from '../motor/hoyNoCircula';
import { PosibleFalla } from '../motor/fallas';
import { Estado, Plan, Sector, Semaforo } from '../motor/tipos';
import { esperaPromedio } from '../nav/semaforosEnRuta';
import { APRENDIENDO } from '../principal/constantes';
import { Icono, NombreIcono, avisoPrincipal, iconoDeEmoji } from './iconos';
import { Alerta, Limite, Semaforito, TarjetaSemaforo, estilosPanel } from './navegacion';
import { FASES, LETRA, Tema, useEstilos, useTema } from './tema';

const SECTORES: Sector[] = ['N', 'E', 'S', 'O'];
export const NOMBRE_SECTOR: Record<Sector, string> = {
  N: 'Hacia el norte',
  E: 'Hacia el oriente',
  S: 'Hacia el sur',
  O: 'Hacia el poniente',
};
const NOMBRE_TIPO: Record<Semaforo['tipo'], string> = {
  vehicular: 'Semáforo vehicular',
  peatonal: 'Semáforo de cruce peatonal',
  mapillary: 'Semáforo visto en fotos de calle',
  oficial: 'Cruce semaforizado (SSC)',
  detectado: 'Semáforo descubierto por MapCity',
  agregado: 'Semáforo agregado por usuarios de MapCity',
};
const pct = (x: number) => `${Math.round(x * 100)}%`;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${d.getDate()} ${MESES[d.getMonth()]}`;
};
const saludo = (h: number) =>
  h < 6 ? 'Buenas noches' : h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';

// ---------------- Inicio ----------------

export interface Nota {
  icono: NombreIcono;
  texto: string;
  urgente?: boolean;
  onPress?: () => void;
}

/** Botón de un lugar tuyo en el inicio: "Casa · 18 min". */
export interface Acceso {
  id: string;
  nombre: string;
  icono: NombreIcono;
  color: string;
  texto: string; // "~18 min", "Estás aquí" o "Agregar"
  onPress?: () => void;
}

export function PanelInicio({
  accesos,
  circula,
  clima,
  gas,
  permiso,
  combustible,
  onCircula,
  notas,
  onManejar,
  onAjustes,
  onIrGas,
}: {
  accesos: Acceso[];
  notas: Nota[]; // recordatorios del auto, marchas de hoy...
  circula: TarjetaCircula; // "¿circulo hoy?": Hoy No Circula y contingencia
  clima: Clima | null;
  onCircula: () => void;
  gas: { estacion: Gasolinera; distancia: number } | null;
  combustible: Combustible;
  permiso: boolean;
  onManejar: () => void;
  onAjustes: () => void;
  onIrGas: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const lluvia =
    clima && (clima.lloviendo || clima.probabilidadProxima >= 60)
      ? clima.lloviendo
        ? 'Lloviendo'
        : `Lluvia ${clima.probabilidadProxima}%`
      : null;
  const hoy = new Date();

  const tono = {
    acento: { fondo: t.acentoSuave, color: t.textoAcento },
    neutro: { fondo: t.fondoSuave, color: t.textoSec },
    rojo: { fondo: t.rojoSuave, color: t.rojo },
    ambar: { fondo: t.ambarSuave, color: t.ambar },
    verde: { fondo: t.verdeSuave, color: t.verde },
  }[circula.tono];
  const { titulo, detalle, signo } = circula;

  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <Text style={e.saludo} numberOfLines={1}>
          {saludo(hoy.getHours())}
        </Text>
        <Text style={[e.nota, { flex: 1 }]} numberOfLines={1}>
          {DIAS[hoy.getDay()].slice(0, 3)} {hoy.getDate()} {MESES[hoy.getMonth()]}
        </Text>
        {clima?.temperatura != null && (
          <View style={e.clima}>
            <Icono nombre={iconoDeEmoji(iconoClima(clima)) ?? 'nube'} tam={17} color={t.textoSec} />
            <Text style={e.climaTexto}>
              {Math.round(clima.temperatura)}°{lluvia ? ` · ${lluvia}` : ''}
            </Text>
          </View>
        )}
      </View>

      {accesos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={e.accesos}>
          {accesos.map((a) => (
            <Pressable
              key={a.id}
              disabled={!a.onPress}
              onPress={a.onPress}
              style={({ pressed }) => [e.acceso, pressed && { opacity: 0.7 }]}
              accessibilityLabel={`${a.nombre}, ${a.texto}`}
            >
              <View style={[e.accesoIcono, { backgroundColor: a.color }]}>
                <Icono nombre={a.icono} tam={17} color="#fff" grosor={2.2} />
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text style={e.gasNombre} numberOfLines={1}>
                  {a.nombre}
                </Text>
                {!!a.texto && (
                  <Text style={e.nota} numberOfLines={1}>
                    {a.texto}
                  </Text>
                )}
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Pressable
        style={({ pressed }) => [e.estado, { backgroundColor: tono.fondo }, pressed && { opacity: 0.75 }]}
        onPress={onCircula}
      >
        <View style={[e.signo, { backgroundColor: tono.color }]}>
          {signo ? <Text style={e.signoTexto}>{signo}</Text> : <View style={e.signoBarra} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[e.estadoTitulo, { color: tono.color }]} numberOfLines={2}>
            {titulo}
          </Text>
          {detalle && (
            <Text style={e.nota} numberOfLines={1}>
              {detalle}
            </Text>
          )}
        </View>
        <Text style={[e.flechita, { color: tono.color }]}>›</Text>
      </Pressable>

      {gas && (
        <Pressable style={({ pressed }) => [e.gas, pressed && { opacity: 0.7 }]} onPress={onIrGas}>
          <Icono nombre="gasolina" tam={18} color={t.verde} />
          <Text style={e.gasPrecio}>${gas.estacion[combustible].toFixed(2)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={e.gasNombre} numberOfLines={1}>
              {tituloGasolinera(gas.estacion)}
            </Text>
            <Text style={e.nota} numberOfLines={1}>
              {NOMBRE_COMBUSTIBLE[combustible]} más barata cerca · {(gas.distancia / 1000).toFixed(1)} km
            </Text>
          </View>
          <Text style={e.flechita}>›</Text>
        </Pressable>
      )}

      {notas.map((n) => (
        <Pressable
          key={n.texto}
          disabled={!n.onPress}
          onPress={n.onPress}
          style={({ pressed }) => [e.notaFila, n.urgente && { backgroundColor: t.ambarSuave }, pressed && { opacity: 0.7 }]}
        >
          <Icono nombre={n.icono} tam={16} color={n.urgente ? t.ambar : t.textoSec} />
          <Text style={[e.notaTexto, n.urgente && { color: t.ambar }]} numberOfLines={2}>
            {n.texto}
          </Text>
          {!!n.onPress && <Text style={e.flechita}>›</Text>}
        </Pressable>
      ))}

      <Pressable style={[e.boton, !permiso && e.botonDeshabilitado]} disabled={!permiso} onPress={onManejar}>
        <Text style={e.botonTexto}>{permiso ? 'Manejar sin destino' : 'Se necesita permiso de ubicación'}</Text>
      </Pressable>
    </View>
  );
}

/** "SERVICIO SEVILLA S DE RL DE CV" → "Servicio Sevilla" */
export const nombreGasolinera = (n: string) =>
  n
    .replace(
      /,?\s+(S\.?\s?A\.?(\s?P\.?\s?I\.?)?(\s?B\.?)?|S\.?\s?(DE\s)?R\.?\s?L\.?|S\.?\s?C\.?)(\s+(DE\s+)?C\.?\s?V\.?)?\.?\s*$/i,
      '',
    )
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
/** "Pemex · Servicio Sevilla", o solo la razón social si no se sabe la marca. */
export const tituloGasolinera = (g: Gasolinera) =>
  g.marca ? `${g.marca} · ${nombreGasolinera(g.nombre)}` : nombreGasolinera(g.nombre);

// ---------------- Gasolinera ----------------

export function PanelGasolinera({
  estacion: g,
  distancia,
  combustible,
  onIr,
  onCerrar,
}: {
  estacion: Gasolinera;
  distancia: number | null;
  combustible: Combustible;
  onIr: () => void;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const precio = g[combustible];
  const lugar = precio > 0 ? lugarPrecio(g, combustible) : null;
  const dif = precio > 0 ? precio - MEDIANA[combustible] : 0;
  const color = COLOR_MARCA[g.marca] ?? t.textoTer;
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <View style={[e.marca, { backgroundColor: color }]}>
          {g.marca ? (
            <Text style={e.marcaTexto}>{g.marca.slice(0, g.marca === 'G500' ? 4 : 2)}</Text>
          ) : (
            <Icono nombre="gasolina" tam={20} color="#fff" />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={e.titulo} numberOfLines={1}>
            {g.marca || nombreGasolinera(g.nombre)}
          </Text>
          <Text style={e.nota} numberOfLines={2}>
            {[g.marca ? nombreGasolinera(g.nombre) : '', g.calle].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Pressable onPress={onCerrar} hitSlop={12} style={e.cerrar}>
          <Icono nombre="cerrar" tam={16} color={t.textoSec} />
        </Pressable>
      </View>

      <View style={e.precios}>
        {(['regular', 'premium', 'diesel'] as const).map((c) => (
          <View key={c} style={[e.precio, c === combustible && { backgroundColor: t.acentoSuave }]}>
            <Text style={[e.nota, c === combustible && { color: t.textoAcento, fontWeight: '700' }]}>
              {NOMBRE_COMBUSTIBLE[c]}
            </Text>
            <Text style={[e.precioValor, !g[c] && { color: t.textoTer }]}>{g[c] ? `$${g[c].toFixed(2)}` : '—'}</Text>
          </View>
        ))}
      </View>

      {lugar && (
        <Text style={e.detalle}>
          {lugar.lugar === 1 ? 'La más barata' : `${lugar.lugar}ª más barata`} de {lugar.de} a 3 km ·{' '}
          <Text style={{ color: dif <= 0 ? t.verde : t.rojo, fontWeight: '700' }}>
            {Math.abs(dif) < 0.01
              ? 'precio típico de la zona'
              : `$${Math.abs(dif).toFixed(2)} ${dif < 0 ? 'menos' : 'más'} que el típico`}
          </Text>
        </Text>
      )}
      {!lugar && <Text style={e.detalle}>No reporta precio de {NOMBRE_COMBUSTIBLE[combustible].toLowerCase()}.</Text>}

      <Text style={e.nota}>
        {[
          distancia != null
            ? `A ${distancia < 1000 ? `${Math.round(distancia / 10) * 10} m` : `${(distancia / 1000).toFixed(1)} km`}`
            : '',
          g.horario ? `Horario: ${g.horario}` : '',
          `Precios reportados a la CRE · ${fechaCorta(preciosActualizados())}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {g.permiso ? <Text style={e.nota}>Permiso {g.permiso}</Text> : null}

      <Pressable style={e.boton} onPress={onIr}>
        <Text style={e.botonTexto}>Ir aquí</Text>
      </Pressable>
    </View>
  );
}

// ---------------- Al llegar: dónde dejar el auto ----------------

const metros = (d: number) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`);
const caminando = (d: number) => `${Math.max(1, Math.round(d / 80))} min a pie`; // ~5 km/h

export function PanelLlegada({
  nombre,
  llegada,
  onIr,
  onCerrar,
}: {
  nombre: string;
  llegada: Llegada;
  onIr: (lugar: Estacionamiento) => void;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const { estacionamientos, parquimetros, parquimetroCerca } = llegada;
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <View style={[e.marca, { backgroundColor: t.acento }]}>
          <Icono nombre="parking" tam={22} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={e.titulo}>¿Dónde dejo el auto?</Text>
          <Text style={e.nota} numberOfLines={1}>
            Cerca de {nombre}
          </Text>
        </View>
        <Pressable onPress={onCerrar} hitSlop={12} style={e.cerrar} accessibilityLabel="Cerrar">
          <Icono nombre="cerrar" tam={16} color={t.textoSec} />
        </Pressable>
      </View>

      {estacionamientos.map(({ lugar, distancia }) => (
        <Pressable key={lugar.id} style={[e.tarjeta, e.fila]} onPress={() => onIr(lugar)}>
          <View style={{ flex: 1 }}>
            <Text style={[e.detalle, { color: t.texto, fontFamily: LETRA.media }]} numberOfLines={1}>
              {lugar.nombre}
            </Text>
            <Text style={e.nota} numberOfLines={1}>
              {[lugar.calle, `a ${metros(distancia)} · ${caminando(distancia)}`].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={[e.chip, { backgroundColor: t.acentoSuave }]}>
            <Text style={[e.chipTexto, { color: t.textoAcento }]}>Ir</Text>
          </View>
        </Pressable>
      ))}

      {(parquimetros || parquimetroCerca) && (
        <View style={[e.tarjeta, e.fila]}>
          <Icono nombre="tarjeta" tam={20} color={t.ambar} />
          <Text style={[e.detalle, { flex: 1 }]}>
            {parquimetros
              ? 'La calle de tu destino tiene parquímetros: se paga por hora en el aparato o con la app.'
              : `Hay parquímetros a ${metros(parquimetroCerca!.distancia)}: en esas calles se paga por hora.`}
          </Text>
        </View>
      )}

      {!estacionamientos.length && (
        <Text style={e.nota}>No conocemos estacionamientos públicos a menos de 500 m de tu destino.</Text>
      )}
    </View>
  );
}

// ---------------- Manejo sin destino ----------------

export function PanelManejo({
  alertas,
  distancia,
  plan,
  estado,
  consejo,
  limite,
  bloqueado,
  nota,
  velocidad,
  onTerminar,
}: {
  velocidad?: number;
  alertas: string[];
  distancia: number | null;
  plan?: Plan;
  estado: Estado | null;
  consejo: string | null;
  limite: Limite | null;
  bloqueado: boolean;
  nota: string;
  onTerminar: () => void;
}) {
  const e = useEstilos(estilos);
  const principal = avisoPrincipal(alertas);
  return (
    <View style={e.panel} pointerEvents={bloqueado ? 'none' : 'auto'}>
      {principal && <Alerta texto={principal} mas={alertas.length - 1} />}
      <TarjetaSemaforo
        distancia={distancia}
        plan={plan}
        estado={estado}
        consejo={consejo}
        limite={limite}
        velocidad={velocidad}
      />
      {!bloqueado && (
        <>
          <View style={e.separador} />
          <View style={e.fila}>
            <Text style={[e.nota, { flex: 1 }]}>{nota}</Text>
            <Pressable style={[e.botonChico, e.botonSecundario]} onPress={onTerminar}>
              <Text style={e.botonTextoSec}>Terminar</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

// ---------------- Resumen del viaje ----------------

export interface Resumen {
  km: number;
  minutos: number;
  semaforos: number;
  minSemaforo: number;
  minDetenido: number;
  mediciones: number;
}

export function PanelResumen({
  resumen,
  onCerrar,
  onAgregar,
}: {
  resumen: Resumen;
  onCerrar: () => void;
  onAgregar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const enSemaforos = costoRalenti(resumen.minSemaforo * 60);
  const detenido = costoRalenti(resumen.minDetenido * 60);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <Text style={e.titulo}>Resumen de tu viaje</Text>
      <View style={e.cifras}>
        <Cifra valor={resumen.km.toFixed(1)} unidad="km" />
        <Cifra valor={String(Math.round(resumen.minutos))} unidad="min" />
        <Cifra valor={String(resumen.semaforos)} unidad="semáforos" />
        <Cifra valor={String(Math.round(resumen.minSemaforo))} unidad="min en rojo" />
      </View>
      {resumen.minDetenido >= 1 && (
        <View style={[e.tarjeta, { gap: 2 }]}>
          <View style={e.fila}>
            <Icono nombre="gasolina" tam={18} color={t.ambar} />
            <Text style={[e.etiqueta, { flex: 1 }]}>
              ${(resumen.minSemaforo >= 1 ? enSemaforos : detenido).pesos.toFixed(2)} de gasolina con el motor encendido
              {resumen.minSemaforo >= 1 ? ' en semáforos' : ''}
            </Text>
          </View>
          <Text style={e.nota}>
            ~{(resumen.minSemaforo >= 1 ? enSemaforos : detenido).litros.toFixed(2)} L ·{' '}
            {(resumen.minSemaforo >= 1 ? enSemaforos : detenido).co2.toFixed(2)} kg de CO₂
            {resumen.minSemaforo >= 1 ? ` · en todo el viaje detenido: $${detenido.pesos.toFixed(2)}` : ''}
          </Text>
          <Text style={e.nota}>Estimado con 0.6 L/h en ralentí y regular a ${PRECIO_REGULAR.toFixed(2)} (CRE).</Text>
        </View>
      )}
      <Text style={e.detalle}>
        {resumen.mediciones > 0
          ? `Aportaste ${resumen.mediciones} mediciones: esos semáforos ya salen en azul o con sus tiempos en el mapa.`
          : 'Mientras más manejes con MapCity, más semáforos tendrán tiempos.'}
      </Text>
      <Pressable style={({ pressed }) => [e.fila, e.tarjeta, pressed && { opacity: 0.7 }]} onPress={onAgregar}>
        <Icono nombre="semaforo" tam={24} color={t.acento} />
        <View style={{ flex: 1 }}>
          <Text style={e.etiqueta}>¿Faltó algún semáforo en el mapa?</Text>
          <Text style={e.nota}>Márcalo ahora que estás detenido y todos lo verán</Text>
        </View>
        <Text style={e.flechita}>›</Text>
      </Pressable>
      <Pressable style={[e.boton, e.botonSecundario]} onPress={onCerrar}>
        <Text style={e.botonTextoSec}>Cerrar</Text>
      </Pressable>
    </View>
  );
}

// ---------------- Agregar un semáforo que falta ----------------

export function PanelAgregar({
  guardando,
  onAgregar,
  onCancelar,
}: {
  guardando: boolean;
  onAgregar: () => void;
  onCancelar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <Icono nombre="semaforo" tam={22} color={t.acento} />
        <Text style={[e.titulo, { flex: 1 }]}>Agregar un semáforo que falta</Text>
      </View>
      <Text style={e.detalle}>
        Mueve el mapa hasta que la mira quede sobre el semáforo, en la esquina donde se detienen los coches.
      </Text>
      <Text style={e.nota}>
        Con eso MapCity empieza a medir sus tiempos cuando alguien pase por ahí. Si otra persona marca el mismo punto,
        cuenta como confirmación. Solo se guarda el punto, nada sobre ti.
      </Text>
      <View style={e.fila}>
        <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onCancelar}>
          <Text style={e.botonTextoSec}>Cancelar</Text>
        </Pressable>
        <Pressable
          style={[e.boton, { flex: 1.4 }, guardando && e.botonDeshabilitado]}
          disabled={guardando}
          onPress={onAgregar}
        >
          <Text style={e.botonTexto}>{guardando ? 'Guardando…' : 'Agregar aquí'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Cifra({ valor, unidad }: { valor: string; unidad: string }) {
  const e = useEstilos(estilos);
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={e.cifraValor}>{valor}</Text>
      <Text style={e.nota}>{unidad}</Text>
    </View>
  );
}

// ---------------- Detalle de un semáforo ----------------

export function PanelSemaforo({
  semaforo,
  planes,
  medicion,
  ahora,
  falla,
  onCerrar,
}: {
  semaforo: Semaforo;
  planes: Map<string, Plan>;
  medicion: Map<string, Medido>;
  ahora: number;
  falla?: PosibleFalla;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const sentidos = SECTORES.map((s) => ({
    s,
    plan: planes.get(claveSentido(semaforo.id, s)),
    medido: medicion.get(claveSentido(semaforo.id, s)),
  })).filter((x) => x.plan || x.medido);
  const falta = sentidos.some((x) => !x.plan);
  const pel = peligroCerca(semaforo, 60);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <Text style={[e.titulo, { flex: 1 }]}>{NOMBRE_TIPO[semaforo.tipo]}</Text>
        <Pressable onPress={onCerrar} hitSlop={12} style={e.cerrar}>
          <Icono nombre="cerrar" tam={16} color={t.textoSec} />
        </Pressable>
      </View>
      {falla && (
        <Alerta
          texto={`⚠️ Posiblemente apagado o en intermitente: ${falla.pases} coches cruzaron sin detenerse en 20 min (${NOMBRE_SECTOR[
            falla.sector
          ].toLowerCase()})`}
        />
      )}
      {pel && <Alerta texto={`⚠️ Cruce peligroso: ${textoPeligro(pel)}`} />}
      {!sentidos.length ? (
        <Text style={e.detalle}>Aún no hay mediciones. Se llena solo cuando la gente pasa manejando.</Text>
      ) : (
        sentidos.map(({ s, plan, medido }) => {
          if (!plan)
            return (
              <View key={s} style={[e.fila, e.tarjeta]}>
                <View style={[e.aprendiendo, { backgroundColor: APRENDIENDO }]} />
                <View style={{ flex: 1 }}>
                  <Text style={e.etiqueta}>{NOMBRE_SECTOR[s]} · Aprendiendo</Text>
                  <Text style={e.nota}>{medido && textoMedido(medido)}</Text>
                </View>
              </View>
            );
          const est = estadoActual(plan, ahora);
          return (
            <View key={s} style={[e.fila, e.tarjeta]}>
              <Semaforito fase={est.fase} chico />
              <View style={{ flex: 1 }}>
                <Text style={e.etiqueta}>
                  {NOMBRE_SECTOR[s]} ·{' '}
                  <Text style={{ color: FASES[est.fase] }}>
                    {est.fase.toUpperCase()} {est.restante}s
                  </Text>
                </Text>
                <Text style={e.nota}>
                  Ciclo {plan.ciclo}s (verde {plan.verde} · amarillo {plan.amarillo} · rojo {plan.rojo}) · espera típica{' '}
                  {Math.round(esperaPromedio(plan))}s · {pct(plan.confianza)} de confianza · {plan.muestras} mediciones
                </Text>
              </View>
            </View>
          );
        })
      )}
      {falta && (
        <Text style={e.nota}>
          Aún faltan mediciones a esta hora para saber cuándo cambia. Mientras, lo medido ya se usa para calcular a qué
          hora llegas.
        </Text>
      )}
    </View>
  );
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const textoMedido = (m: Medido) =>
  [
    m.paradas ? cuantos(m.paradas, 'parada en rojo', 'paradas en rojo') : '',
    m.pases ? cuantos(m.pases, 'pase sin detenerse', 'pases sin detenerse') : '',
    m.paradas ? `espera promedio ${Math.round(m.espera)} s` : '',
  ]
    .filter(Boolean)
    .join(' · ');

const estilos = (t: Tema) => ({
  panel: estilosPanel(t),
  agarradera: {
    alignSelf: 'center' as const,
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.borde,
    marginBottom: 2,
  },
  titulo: { fontSize: 20, fontFamily: LETRA.fuerte, color: t.texto },
  saludo: {
    fontSize: 24,
    fontFamily: LETRA.negra,
    color: t.texto,
    letterSpacing: -0.4,
  },
  clima: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    backgroundColor: t.fondoSuave,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  climaTexto: { fontSize: 15, fontWeight: '600' as const, color: t.textoSec },
  estado: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  signo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  aprendiendo: { width: 14, height: 14, borderRadius: 7, marginHorizontal: 6 },
  signoTexto: { color: '#fff', fontFamily: LETRA.negra, fontSize: 15 },
  signoBarra: { width: 12, height: 3, borderRadius: 1.5, backgroundColor: '#fff' },
  estadoTitulo: { fontWeight: '700' as const, fontSize: 15 },
  gas: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 4,
  },
  accesos: { flexGrow: 1, gap: 8 },
  acceso: {
    flexGrow: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    minWidth: 118,
    maxWidth: 190,
    minHeight: 52,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: t.fondoSuave,
  },
  accesoIcono: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  notaFila: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: t.fondoSuave,
  },
  notaTexto: { flex: 1, color: t.textoSec, fontSize: 13, fontWeight: '600' as const },
  gasPrecio: { fontSize: 19, fontFamily: LETRA.negra, color: t.verde },
  gasNombre: { fontWeight: '600' as const, color: t.texto, fontSize: 14 },
  contingencia: {
    flexDirection: 'row' as const,
    gap: 10,
    alignItems: 'flex-start' as const,
    backgroundColor: t.ambarSuave,
    borderRadius: 14,
    padding: 12,
    borderLeftWidth: 4,
    borderLeftColor: t.ambar,
  },
  etiqueta: { fontWeight: '600' as const, color: t.texto, fontSize: 15 },
  detalle: { color: t.textoSec, fontSize: 14 },
  nota: { color: t.textoTer, fontSize: 12 },
  fila: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  chipNeutro: { backgroundColor: t.acentoSuave },
  chipTexto: { fontWeight: '700' as const, fontSize: 13 },
  tarjeta: { backgroundColor: t.fondoSuave, borderRadius: 14, padding: 12 },
  flechita: { fontSize: 26, color: t.textoTer, marginTop: -2 },
  separador: { height: 1, backgroundColor: t.borde },
  boton: {
    backgroundColor: t.acento,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center' as const,
  },
  botonDeshabilitado: { opacity: 0.45 },
  botonSecundario: { backgroundColor: t.fondoSuave },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 16 },
  botonTextoSec: {
    color: t.oscuro ? t.texto : t.acento,
    fontWeight: '700' as const,
    fontSize: 15,
  },
  botonChico: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  cifras: { flexDirection: 'row' as const, paddingVertical: 4 },
  cifraValor: { fontSize: 28, fontFamily: LETRA.negra, color: t.acento, letterSpacing: -0.5 },
  cerrar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: t.fondoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  marca: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  marcaTexto: { color: '#fff', fontFamily: LETRA.negra, fontSize: 14 },
  precios: { flexDirection: 'row' as const, gap: 6 },
  precio: {
    flex: 1,
    backgroundColor: t.fondoSuave,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center' as const,
    gap: 2,
  },
  precioValor: { fontSize: 19, fontFamily: LETRA.negra, color: t.texto },
});
