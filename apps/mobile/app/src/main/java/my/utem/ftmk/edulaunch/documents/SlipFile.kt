package my.utem.ftmk.edulaunch.documents

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayOutputStream
import my.utem.ftmk.edulaunch.data.MAX_SLIP_BYTES
import my.utem.ftmk.edulaunch.data.SlipException
import my.utem.ftmk.edulaunch.data.SlipFailure

private const val LONGEST_SIDE = 2000

/**
 * The chosen file as it is sent: a PDF as it is, a photo made smaller and turned upright, like the website does in the
 * browser (faster to send and to read). Returns the type and the bytes. Reads the file, so not on the main thread.
 */
fun Context.prepareSlip(uri: Uri): Pair<String, ByteArray> {
    try {
        if (contentResolver.getType(uri) != "application/pdf") return "image/jpeg" to shrinkPhoto(uri)
        val out = ByteArrayOutputStream()
        contentResolver.openInputStream(uri)!!.use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                out.write(buffer, 0, n)
                if (out.size() > MAX_SLIP_BYTES) throw SlipException(SlipFailure.SIZE)
            }
        }
        return "application/pdf" to out.toByteArray()
    } catch (e: SlipException) {
        throw e
    } catch (e: Exception) { // moved, deleted, or not an image after all
        throw SlipException(SlipFailure.UNREADABLE, e)
    }
}

private fun Context.shrinkPhoto(uri: Uri): ByteArray {
    fun open() = contentResolver.openInputStream(uri)!!
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, bounds) }
    val longest = maxOf(bounds.outWidth, bounds.outHeight)
    if (longest <= 0) throw SlipException(SlipFailure.UNREADABLE)
    var sample = 1
    while (longest / (sample * 2) >= LONGEST_SIDE) sample *= 2
    val photo = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
        ?: throw SlipException(SlipFailure.UNREADABLE)
    val scale = minOf(1f, LONGEST_SIDE.toFloat() / maxOf(photo.width, photo.height))
    val exif = open().use { ExifInterface(it) }
    val matrix = Matrix().apply {
        postScale(if (exif.isFlipped) -scale else scale, scale)
        postRotate(exif.rotationDegrees.toFloat())
    }
    val upright = Bitmap.createBitmap(photo, 0, 0, photo.width, photo.height, matrix, true)
    return ByteArrayOutputStream().also { upright.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
}
