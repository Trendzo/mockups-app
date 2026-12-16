package com.trendzomockup

import android.media.MediaRecorder
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

/**
 * Records a short voice note to an AAC (ADTS) file in the app cache. Used by the product chat's
 * mic button: the file is uploaded for transcription and deleted straight after.
 *
 * Deliberately tiny and first-party: no recording library, no extra dependency to audit.
 * JS owns the 60 s cap; [MAX_MS] is only a safety net so a stuck recorder cannot run forever.
 * The RECORD_AUDIO runtime permission is requested from JS before [start].
 */
class VoiceRecorderModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  private var recorder: MediaRecorder? = null
  private var file: File? = null
  private var startedAt = 0L

  override fun getName() = "VoiceRecorder"

  @Synchronized
  @ReactMethod
  fun start(promise: Promise) {
    if (recorder != null) {
      promise.reject("busy", "Already recording")
      return
    }
    val out = File(context.cacheDir, "voice-${System.currentTimeMillis()}.aac")
    try {
      val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else @Suppress("DEPRECATION") MediaRecorder()
      r.setAudioSource(MediaRecorder.AudioSource.MIC)
      r.setOutputFormat(MediaRecorder.OutputFormat.AAC_ADTS)
      r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
      r.setAudioChannels(1)
      r.setAudioSamplingRate(16000)
      r.setAudioEncodingBitRate(48000)
      r.setMaxDuration(MAX_MS)
      r.setOutputFile(out.absolutePath)
      r.prepare()
      r.start()
      recorder = r
      file = out
      startedAt = System.currentTimeMillis()
      promise.resolve(null)
    } catch (e: Exception) {
      releaseQuietly()
      out.delete()
      promise.reject("start_failed", e.message ?: "Could not start the microphone", e)
    }
  }

  /** Resolves `{ path, durationMs }`, or rejects `too_short` when the clip had no audio yet. */
  @Synchronized
  @ReactMethod
  fun stop(promise: Promise) {
    val r = recorder
    val out = file
    if (r == null || out == null) {
      promise.reject("not_recording", "Not recording")
      return
    }
    val durationMs = System.currentTimeMillis() - startedAt
    try {
      r.stop()
    } catch (e: RuntimeException) {
      // MediaRecorder.stop() throws when stopped before any audio was captured.
      releaseQuietly()
      out.delete()
      promise.reject("too_short", "The recording was too short")
      return
    }
    releaseQuietly()
    val result = Arguments.createMap()
    result.putString("path", "file://" + out.absolutePath)
    result.putDouble("durationMs", durationMs.toDouble())
    promise.resolve(result)
  }

  /** Stops and throws the clip away. Safe to call when nothing is recording. */
  @Synchronized
  @ReactMethod
  fun cancel(promise: Promise) {
    val out = file
    releaseQuietly()
    out?.delete()
    promise.resolve(null)
  }

  /** Delete a clip this module produced (only inside the app cache). */
  @ReactMethod
  fun deleteFile(path: String, promise: Promise) {
    try {
      val target = File(path.removePrefix("file://")).canonicalFile
      if (target.parentFile?.canonicalPath == context.cacheDir.canonicalPath && target.name.startsWith("voice-")) {
        target.delete()
      }
    } catch (_: Exception) {
      // Nothing to clean up is not an error.
    }
    promise.resolve(null)
  }

  override fun invalidate() {
    val out = file
    releaseQuietly()
    out?.delete()
    super.invalidate()
  }

  private fun releaseQuietly() {
    try {
      recorder?.release()
    } catch (_: Exception) {
    }
    recorder = null
    file = null
  }

  companion object {
    private const val MAX_MS = 65_000
  }
}
