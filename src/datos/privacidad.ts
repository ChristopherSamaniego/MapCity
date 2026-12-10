// Aviso de privacidad. Se ve en Ajustes y de aquí se genera la página que piden las tiendas
// (npm run privacidad). Si cambia qué datos salen del teléfono, hay que cambiarlo aquí.

export const FECHA_AVISO = '9 de diciembre de 2026';
/** Quién responde por los datos y a dónde escribirle. Vacío = todavía no se publica. */
export const RESPONSABLE = '';
export const CONTACTO = '';

export const AVISO: { titulo: string; parrafos: string[] }[] = [
  {
    titulo: 'En pocas palabras',
    parrafos: [
      'MapCity no te pide cuenta, nombre ni correo. No tiene anuncios y no vende ni renta datos.',
      'Lo que mide al manejar sube sin nada que diga quién eres, y nunca se sube tu recorrido completo.',
    ],
  },
  {
    titulo: 'Tu ubicación',
    parrafos: [
      'MapCity usa tu ubicación para mostrarte en el mapa, guiarte y medir semáforos y tráfico. Mientras está activo el modo manejo también la usa en segundo plano: con la pantalla apagada, con otra app abierta o con MapCity cerrada. Al terminar de manejar deja de usarla.',
      'Puedes quitarle el permiso cuando quieras en los ajustes del teléfono.',
    ],
  },
  {
    titulo: 'Lo que se queda en tu teléfono',
    parrafos: [
      'Tus lugares guardados y búsquedas recientes, tus viajes de siempre, dónde dejaste tu auto, el último dígito de tu placa y tu holograma, el mantenimiento de tu auto, tus ajustes y tu contacto de emergencia. Se borran al desinstalar la app.',
    ],
  },
  {
    titulo: 'Lo que sube al servidor de MapCity',
    parrafos: [
      'Semáforos: cuál fue, hacia dónde ibas, a qué hora, cuánto esperaste y a qué distancia o velocidad. También las paradas donde no hay un semáforo en el mapa. Se borran a los 60 días.',
      'Tráfico: qué tan rápido se avanza en cada cuadra y a qué hora. No incluye el primer ni el último medio kilómetro de cada viaje. Se puede apagar en Ajustes.',
      'Baches: el punto y la hora de los golpes que siente el teléfono. Se puede apagar en Ajustes. Los que confirman varios conductores se conservan mientras sigan sirviendo.',
      'Semáforos que tú agregues al mapa: solo el punto.',
      'Compartir mi llegada: solo si lo activas, tu posición, tu destino y tu hora de llegada, para quien tenga el enlace. El enlace deja de funcionar 30 minutos después de llegar o, a lo mucho, a las 6 horas.',
      'Fallas de la app: qué error ocurrió, la versión de la app y la del sistema. Se borran a los 60 días.',
      'Para evitar abusos, la conexión se guarda a lo mucho dos días como una clave que cambia diario y de la que no se puede sacar tu dirección IP.',
    ],
  },
  {
    titulo: 'Servicios de otros',
    parrafos: [
      'Para funcionar, MapCity consulta servicios que reciben solo lo necesario y, como cualquier página, tu dirección IP: rutas (OSRM y FOSSGIS: el punto de salida y el de llegada), búsqueda de lugares (Photon, de komoot: lo que escribes y la zona donde estás), direcciones (el servicio de mapas de tu teléfono, de Apple o Google), clima (Open-Meteo: la zona donde estás) y los dibujos del mapa (OpenFreeMap). Los datos de MapCity se guardan en Supabase. También se consultan páginas públicas del gobierno de la CDMX.',
      'En iPhone, si activas el tráfico de Apple, el mapa lo da Apple.',
    ],
  },
  {
    titulo: 'Emergencias',
    parrafos: [
      'Si la app detecta un posible choque, puede preparar un mensaje con tu ubicación para tu contacto de emergencia o abrir la llamada al 911. No se manda nada sin que alguien lo confirme en el teléfono.',
    ],
  },
  {
    titulo: 'Tus derechos',
    parrafos: [
      'Puedes pedir acceso, corrección o eliminación de tus datos, u oponerte a su uso. Como lo que sube no dice de quién es, normalmente no es posible saber qué datos son tuyos; lo que está en tu teléfono lo borras tú.',
      'MapCity no está dirigida a menores de edad. Si este aviso cambia, la nueva versión aparecerá aquí con su fecha.',
    ],
  },
];
