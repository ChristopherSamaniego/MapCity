# Servidores propios (rutas y búsqueda)

La app calcula rutas con **OSRM** y busca lugares con **Photon**. Sin configurar nada usa los
servidores públicos (`router.project-osrm.org` y `photon.komoot.io`): sirven para pruebas, pero no
garantizan disponibilidad ni aguantan muchos usuarios. Para publicar la app conviene tener los tuyos.

## Qué necesitas

- Un servidor Linux con Docker (un VPS de 4 vCPU / 8 GB de RAM / 40 GB de disco alcanza para México).
- Un dominio con HTTPS (iOS no deja usar `http://` sin más). Lo más simple: [Caddy](https://caddyserver.com) delante.

## Pasos

1. Copia esta carpeta `servidores/` al servidor.
2. Busca el `.jar` de Photon **1.x** en https://github.com/komoot/photon/releases/latest y copia su liga.
3. Prepara los datos (tarda ~30–60 min; OSRM tarda en procesar todo México):

   ```sh
   PHOTON_JAR_URL=https://github.com/komoot/photon/releases/download/.../photon-....jar ./preparar.sh
   ```

4. Levanta los servicios: `docker compose up -d`
5. Prueba:

   ```sh
   curl "http://localhost:5000/route/v1/driving/-99.1332,19.4326;-99.1677,19.4270?steps=true"
   curl "http://localhost:2322/api?q=zocalo&limit=1"
   ```

6. Publícalos con HTTPS, por ejemplo con este `Caddyfile`:

   ```
   rutas.tudominio.mx {
     reverse_proxy localhost:5000
   }
   lugares.tudominio.mx {
     reverse_proxy localhost:2322
   }
   ```

7. En el `.env` de la app:

   ```
   EXPO_PUBLIC_OSRM_URL=https://rutas.tudominio.mx
   EXPO_PUBLIC_PHOTON_URL=https://lugares.tudominio.mx
   ```

   Reinicia `npx expo start` para que tome los valores (en una compilación de EAS, ponlos como
   variables del perfil en `eas.json` o en el panel de EAS).

## Actualizar el mapa

Vuelve a correr `./preparar.sh` (por ejemplo cada mes) y luego `docker compose restart`.
No descomprimas la base de Photon encima de la anterior: el script la borra antes.

## Notas

- Si te sobra poco disco o RAM, puedes recortar a la Zona Metropolitana con `osmium extract`
  antes de `osrm-extract`; la app solo busca y calcula rutas en la ZMVM.
- OSRM no conoce el tráfico; la app le suma el tiempo de los semáforos por su cuenta.
