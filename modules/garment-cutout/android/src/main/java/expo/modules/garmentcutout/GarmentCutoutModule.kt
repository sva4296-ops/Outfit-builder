package expo.modules.garmentcutout

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID
import java.util.concurrent.ExecutionException
import kotlin.math.max
import kotlin.math.sqrt

private const val MAX_PIXEL_SIZE = 1024

class GarmentCutoutModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GarmentCutout")

    AsyncFunction("cutOut") Coroutine { uri: Uri, keepBackground: Boolean ->
      withContext(Dispatchers.IO) {
        val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
        val upright = loadUpright(context, uri)
        val image = if (keepBackground) upright else maskSubject(upright)

        val file = File(context.cacheDir, "${UUID.randomUUID()}.png")
        val isSaved = file.outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        if (!isSaved) throw CodedException("ERR_NOT_SAVED", "Could not write the cutout", null)

        mapOf(
          "uri" to Uri.fromFile(file).toString(),
          "width" to image.width,
          "height" to image.height,
          "colors" to if (keepBackground) emptyList() else dominantColors(image)
        )
      }
    }
  }
}

/** Decodes the photo downscaled and with its EXIF orientation applied. */
private fun loadUpright(context: Context, uri: Uri): Bitmap {
  fun open() = context.contentResolver.openInputStream(uri) ?: throw unreadable()

  val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  open().use { BitmapFactory.decodeStream(it, null, options) }
  val longSide = max(options.outWidth, options.outHeight)
  if (longSide <= 0) throw unreadable()

  options.inJustDecodeBounds = false
  options.inSampleSize = Integer.highestOneBit(max(1, longSide / MAX_PIXEL_SIZE))
  val decoded = open().use { BitmapFactory.decodeStream(it, null, options) } ?: throw unreadable()

  val matrix = Matrix()
  val orientation = open().use {
    ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
  }
  when (orientation) {
    ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
    ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
    ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
    ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
    ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
    ExifInterface.ORIENTATION_TRANSPOSE -> matrix.apply { postRotate(90f); postScale(-1f, 1f) }
    ExifInterface.ORIENTATION_TRANSVERSE -> matrix.apply { postRotate(270f); postScale(-1f, 1f) }
  }
  val scale = MAX_PIXEL_SIZE.toFloat() / max(decoded.width, decoded.height)
  if (scale < 1f) matrix.postScale(scale, scale)
  return Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
}

private fun unreadable() = CodedException("ERR_UNREADABLE_IMAGE", "Could not read the photo", null)

private fun noSubject() = CodedException("ERR_NO_SUBJECT", "No subject found in the photo", null)

private fun maskSubject(image: Bitmap): Bitmap {
  val options = SubjectSegmenterOptions.Builder().enableForegroundBitmap().build()
  val foreground = SubjectSegmentation.getClient(options).use { segmenter ->
    try {
      Tasks.await(segmenter.process(InputImage.fromBitmap(image, 0))).foregroundBitmap
    } catch (error: ExecutionException) {
      val cause = error.cause
      if (cause is MlKitException && cause.errorCode == MlKitException.UNAVAILABLE) {
        throw CodedException("ERR_MODEL_DOWNLOADING", "The segmentation model is still downloading", cause)
      }
      throw error
    }
  } ?: throw noSubject()
  return cropToSubject(foreground)
}

private fun cropToSubject(image: Bitmap): Bitmap {
  val pixels = image.readPixels()
  var left = image.width
  var top = image.height
  var right = -1
  var bottom = -1
  pixels.forEachIndexed { index, pixel ->
    if (Color.alpha(pixel) > 0) {
      val x = index % image.width
      val y = index / image.width
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) throw noSubject()
  return Bitmap.createBitmap(image, left, top, right - left + 1, bottom - top + 1)
}

private fun Bitmap.readPixels() = IntArray(width * height).also { getPixels(it, 0, width, 0, 0, width, height) }

private class Bin(var count: Int = 0, var red: Int = 0, var green: Int = 0, var blue: Int = 0)

private class Picked(var count: Int, val red: Int, val green: Int, val blue: Int)

/**
 * Groups opaque pixels into coarse bins, then keeps the largest ones that look different.
 * Same steps and numbers as `dominantColors` in Cutout.swift.
 */
private fun dominantColors(image: Bitmap): List<String> {
  val pixels = image.readPixels()
  val bins = Array(4096) { Bin() }
  var total = 0
  for (index in pixels.indices step 3) {
    val pixel = pixels[index]
    if (Color.alpha(pixel) != 255) continue
    val red = Color.red(pixel)
    val green = Color.green(pixel)
    val blue = Color.blue(pixel)
    bins[(red shr 4 shl 8) or (green shr 4 shl 4) or (blue shr 4)].let {
      it.count += 1
      it.red += red
      it.green += green
      it.blue += blue
    }
    total += 1
  }

  val picked = mutableListOf<Picked>()
  for (bin in bins.filter { it.count > 0 }.sortedByDescending { it.count }) {
    val color = Picked(bin.count, bin.red / bin.count, bin.green / bin.count, bin.blue / bin.count)
    val near = picked.find { distance(it, color) < 60 }
    if (near != null) near.count += color.count else picked.add(color)
  }
  return picked
    .filter { it.count * 20 >= total }
    .sortedByDescending { it.count }
    .take(3)
    .map { String.format("#%02X%02X%02X", it.red, it.green, it.blue) }
}

private fun distance(a: Picked, b: Picked): Double {
  val red = (a.red - b.red).toDouble()
  val green = (a.green - b.green).toDouble()
  val blue = (a.blue - b.blue).toDouble()
  return sqrt(red * red + green * green + blue * blue)
}
