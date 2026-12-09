package expo.modules.mapcityauto

import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import androidx.car.app.AppManager
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.SurfaceCallback
import androidx.car.app.SurfaceContainer
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.Template
import androidx.car.app.navigation.model.MessageInfo
import androidx.car.app.navigation.model.NavigationTemplate
import androidx.car.app.validation.HostValidator
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner

/**
 * MapCity en Android Auto. La pantalla del auto muestra el semáforo que viene, su estado,
 * el consejo de velocidad, la siguiente vuelta y avisos (fotocívicas, cruces peligrosos).
 * No acepta interacción mientras se maneja: solo informa.
 */
class MapcityCarAppService : CarAppService() {
  override fun createHostValidator(): HostValidator =
    if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
      HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
    } else {
      HostValidator.Builder(applicationContext)
        .addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample)
        .build()
    }

  override fun onCreateSession(): Session = SesionMapcity()
}

class SesionMapcity : Session() {
  override fun onCreateScreen(intent: Intent): Screen = PantallaSemaforo(carContext)
}

class PantallaSemaforo(contexto: CarContext) : Screen(contexto), DefaultLifecycleObserver {
  private val pintor = Pintor()
  private var ultimoTexto: String? = null
  private val alCambiar: () -> Unit = {
    pintor.dibujar()
    // La plantilla solo se renueva si cambió el texto (Android Auto limita las renovaciones)
    val d = EstadoAuto.datos
    val texto = textoPlantilla(d)
    if (texto != ultimoTexto) invalidate()
  }

  init {
    lifecycle.addObserver(this)
  }

  override fun onCreate(owner: LifecycleOwner) {
    carContext.getCarService(AppManager::class.java).setSurfaceCallback(pintor)
    EstadoAuto.escuchar(alCambiar)
  }

  override fun onDestroy(owner: LifecycleOwner) {
    EstadoAuto.quitar(alCambiar)
  }

  private fun textoPlantilla(d: DatosAuto) =
    listOf(d.maniobra, d.consejo, d.alerta).filter { it.isNotBlank() }.joinToString(" · ")

  override fun onGetTemplate(): Template {
    val d = EstadoAuto.datos
    val texto = textoPlantilla(d)
    ultimoTexto = texto
    val info = MessageInfo.Builder(d.titulo)
    if (texto.isNotBlank()) info.setText(texto)
    return NavigationTemplate.Builder()
      .setNavigationInfo(info.build())
      .setActionStrip(
        ActionStrip.Builder()
          .addAction(Action.Builder().setTitle("MapCity").setOnClickListener {}.build())
          .build()
      )
      .build()
  }
}

/** Dibuja en la superficie del auto un semáforo grande con su estado. */
class Pintor : SurfaceCallback {
  private var contenedor: SurfaceContainer? = null
  private var visible: Rect? = null

  private val fondo = Paint().apply { color = Color.rgb(18, 22, 28) }
  private val caja = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(40, 44, 52) }
  private val luz = Paint(Paint.ANTI_ALIAS_FLAG)
  private val textoGrande = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.WHITE
    isFakeBoldText = true
    textAlign = Paint.Align.LEFT
  }
  private val textoChico = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(200, 205, 212) }
  private val textoAlerta = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(255, 120, 110)
    isFakeBoldText = true
  }

  override fun onSurfaceAvailable(c: SurfaceContainer) {
    contenedor = c
    dibujar()
  }

  override fun onSurfaceDestroyed(c: SurfaceContainer) {
    contenedor = null
  }

  override fun onVisibleAreaChanged(area: Rect) {
    visible = area
    dibujar()
  }

  override fun onStableAreaChanged(area: Rect) {
    if (visible == null) visible = area
    dibujar()
  }

  private fun colorDe(fase: String?) = when (fase) {
    "verde" -> Color.rgb(31, 170, 89)
    "amarillo" -> Color.rgb(242, 183, 5)
    "rojo" -> Color.rgb(224, 50, 43)
    else -> Color.rgb(110, 116, 125)
  }

  fun dibujar() {
    val c = contenedor ?: return
    val superficie = c.surface ?: return
    if (!superficie.isValid) return
    val lienzo: Canvas = try {
      superficie.lockCanvas(null)
    } catch (e: Exception) {
      return
    }
    try {
      pintar(lienzo, visible ?: Rect(0, 0, c.width, c.height))
    } finally {
      superficie.unlockCanvasAndPost(lienzo)
    }
  }

  private fun pintar(lienzo: Canvas, area: Rect) {
    val d = EstadoAuto.datos
    lienzo.drawRect(0f, 0f, lienzo.width.toFloat(), lienzo.height.toFloat(), fondo)
    val alto = area.height().toFloat()
    val margen = alto * 0.08f

    // Semáforo: caja con tres luces, la de la fase actual encendida
    val r = alto * 0.11f
    val cajaAncho = r * 2.8f
    val izq = area.left + margen
    val arriba = area.top + margen
    lienzo.drawRoundRect(RectF(izq, arriba, izq + cajaAncho, arriba + r * 7.4f), r * 0.6f, r * 0.6f, caja)
    listOf("rojo", "amarillo", "verde").forEachIndexed { i, f ->
      luz.color = if (d.fase == f) colorDe(f) else Color.rgb(60, 64, 72)
      lienzo.drawCircle(izq + cajaAncho / 2, arriba + r * (1.3f + i * 2.4f), r, luz)
    }

    // Textos a la derecha
    var x = izq + cajaAncho + margen
    var y = arriba + alto * 0.08f
    textoChico.textSize = alto * 0.065f
    lienzo.drawText(d.titulo, x, y, textoChico)
    textoGrande.textSize = alto * 0.22f
    textoGrande.color = if (d.fase != null) colorDe(d.fase) else Color.WHITE
    y += alto * 0.24f
    lienzo.drawText(d.grande, x, y, textoGrande)
    textoChico.textSize = alto * 0.06f
    for (linea in listOf(d.consejo, d.detalle, d.maniobra)) {
      if (linea.isBlank()) continue
      y += alto * 0.09f
      lienzo.drawText(linea, x, y, textoChico)
    }
    if (d.alerta.isNotBlank()) {
      textoAlerta.textSize = alto * 0.065f
      y += alto * 0.11f
      lienzo.drawText(d.alerta, x, y, textoAlerta)
    }
  }
}
