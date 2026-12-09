#!/usr/bin/env sh
# Prepara los datos de OSRM y Photon para México. Se corre una vez (y cuando quieras
# actualizar el mapa, p. ej. cada mes). Necesita docker, wget, bzip2 y ~15 GB libres.
#
#   PHOTON_JAR_URL=<liga al .jar de https://github.com/komoot/photon/releases/latest> ./preparar.sh
set -eu
cd "$(dirname "$0")"
mkdir -p datos/osrm datos/photon

# ---- OSRM (rutas en coche) ----
PBF=https://download.geofabrik.de/north-america/mexico/mexico-latest.osm.pbf
IMG=ghcr.io/project-osrm/osrm-backend
wget -O datos/osrm/mexico-latest.osm.pbf "$PBF"
docker run --rm -t -v "$PWD/datos/osrm:/data" "$IMG" osrm-extract -p /opt/car.lua /data/mexico-latest.osm.pbf
docker run --rm -t -v "$PWD/datos/osrm:/data" "$IMG" osrm-partition /data/mexico-latest.osrm
docker run --rm -t -v "$PWD/datos/osrm:/data" "$IMG" osrm-customize /data/mexico-latest.osrm
rm datos/osrm/mexico-latest.osm.pbf

# ---- Photon (búsqueda de lugares) ----
# La base de datos debe ser de la misma versión mayor que el .jar (aquí, 1.x).
: "${PHOTON_JAR_URL:?Pon en PHOTON_JAR_URL la liga al photon-*.jar 1.x de la página de releases}"
wget -O datos/photon/photon.jar "$PHOTON_JAR_URL"
# Nunca se descomprime encima de una base vieja (se corrompe): se borra antes.
rm -rf datos/photon/photon_data
wget -O - https://download1.graphhopper.com/public/north-america/mexico/photon-db-mexico-1.0-latest.tar.bz2 \
  | bzip2 -cd | tar x -C datos/photon

echo "Listo. Ahora: docker compose up -d"
