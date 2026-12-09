package expo.modules.mapcityauto

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Puente JS → pantalla del auto. */
class MapcityAutoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MapcityAuto")

    Function("actualizar") { d: Map<String, Any?> ->
      fun txt(k: String) = (d[k] as? String).orEmpty()
      EstadoAuto.actualizar(
        DatosAuto(
          fase = d["fase"] as? String,
          grande = txt("grande").ifEmpty { "MapCity" },
          titulo = txt("titulo").ifEmpty { "Sin semáforo adelante" },
          detalle = txt("detalle"),
          consejo = txt("consejo"),
          alerta = txt("alerta"),
          maniobra = txt("maniobra"),
        )
      )
    }
  }
}
