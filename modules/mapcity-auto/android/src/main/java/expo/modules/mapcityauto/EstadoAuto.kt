package expo.modules.mapcityauto

import android.os.Handler
import android.os.Looper
import java.util.concurrent.CopyOnWriteArraySet

/** Lo que se muestra en la pantalla del auto. Lo llena la app (JS) en cada lectura del GPS. */
data class DatosAuto(
  val fase: String? = null, // "verde" | "amarillo" | "rojo" | null (sin datos)
  val grande: String = "MapCity", // texto principal: VERDE, 23s, ATENTO…
  val titulo: String = "Sin semáforo adelante",
  val detalle: String = "",
  val consejo: String = "",
  val alerta: String = "",
  val maniobra: String = "",
)

object EstadoAuto {
  @Volatile
  var datos = DatosAuto()
    private set

  private val oyentes = CopyOnWriteArraySet<() -> Unit>()
  private val principal = Handler(Looper.getMainLooper())

  fun actualizar(nuevos: DatosAuto) {
    if (nuevos == datos) return
    datos = nuevos
    principal.post { oyentes.forEach { it() } }
  }

  fun escuchar(f: () -> Unit) = oyentes.add(f)

  fun quitar(f: () -> Unit) = oyentes.remove(f)
}
