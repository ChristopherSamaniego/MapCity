"""Prepara la app de iPhone para instalarla con Sideloadly.

GitHub compila la parte nativa sin las llaves de Supabase. Aquí, en tu PC, se vuelve a generar el
JavaScript con tu .env y se cambia dentro del .ipa (todavía sin firmar, así que no se rompe nada).
Mientras no cambie la parte nativa, sirve también para probar cambios sin gastar minutos de Mac.

Uso:  python scripts/preparar-ipa.py [MapCity-sin-llaves.ipa]
Sin argumento, descarga la última compilación de GitHub. Resultado: dist/MapCity.ipa
"""

import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, "dist", "MapCity.ipa")
APP = "Payload/MapCity.app/"
MAGIA_HERMES = bytes.fromhex("c61fbc03c103191f")


def correr(args, **kw):
    # En Windows npx es un .cmd: hay que pasarle la ruta completa
    subprocess.run([shutil.which(args[0]) or args[0], *args[1:]], cwd=RAIZ, check=True, **kw)


def leer_env():
    env = {}
    with open(os.path.join(RAIZ, ".env"), encoding="utf-8") as f:
        for linea in f:
            linea = linea.strip()
            if linea and not linea.startswith("#") and "=" in linea:
                k, v = linea.split("=", 1)
                env[k.strip()] = v.strip().strip("\"'")
    return env


def main():
    env = leer_env()
    for k in ("EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_KEY"):
        if not env.get(k):
            sys.exit(f"Falta {k} en .env")

    with tempfile.TemporaryDirectory() as tmp:
        if len(sys.argv) > 1:
            entrada = os.path.abspath(sys.argv[1])
        else:
            correr(["gh", "run", "download", "--name", "MapCity-iphone", "--dir", tmp])
            entrada = os.path.join(tmp, "MapCity-sin-llaves.ipa")

        nuevo = os.path.join(tmp, "app")
        os.makedirs(nuevo)
        bundle = os.path.join(nuevo, "main.jsbundle")
        print("Generando el JavaScript con tu .env...")
        correr(
            ["npx", "expo", "export:embed", "--platform", "ios", "--dev", "false", "--entry-file", "index.ts",
             "--bundle-output", bundle, "--assets-dest", nuevo, "--bytecode",
             "--unstable-transform-profile", "hermes", "--reset-cache"],
            env={**os.environ, "NODE_ENV": "production"},
        )

        with open(bundle, "rb") as f:
            js = f.read()
        with zipfile.ZipFile(entrada) as z:
            viejo = z.read(APP + "main.jsbundle")
        # El motor de la app solo entiende su misma versión de bytecode (magia + versión)
        if js[:8] != MAGIA_HERMES or js[:12] != viejo[:12]:
            sys.exit("El JavaScript no es de la misma versión que la app: vuelve a compilar en GitHub.")
        if env["EXPO_PUBLIC_SUPABASE_URL"].encode() not in js:
            sys.exit("El JavaScript no trae la dirección de Supabase.")
        # Solo las EXPO_PUBLIC_ pueden ir dentro de la app
        for k, v in env.items():
            if not k.startswith("EXPO_PUBLIC_") and len(v) > 8 and v.encode() in js:
                sys.exit(f"{k} quedó dentro de la app y no debería.")

        cambios = {}
        for carpeta, _, archivos in os.walk(nuevo):
            for a in archivos:
                ruta = os.path.join(carpeta, a)
                cambios[APP + os.path.relpath(ruta, nuevo).replace(os.sep, "/")] = ruta

        os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
        with zipfile.ZipFile(entrada) as z, zipfile.ZipFile(SALIDA, "w", zipfile.ZIP_DEFLATED) as s:
            for info in z.infolist():
                # Copiar la ficha conserva los permisos de ejecución
                if info.filename in cambios:
                    with open(cambios.pop(info.filename), "rb") as f:
                        s.writestr(info, f.read())
                else:
                    s.writestr(info, z.read(info.filename))
            for destino, ruta in cambios.items():
                s.write(ruta, destino)

    print(f"Listo: {SALIDA} ({os.path.getsize(SALIDA) / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
