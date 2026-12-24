package com.mobileagent.agent.service

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.util.Base64
import android.util.Log
import java.util.concurrent.atomic.AtomicBoolean

/**
 * ScreenCaptureManager - Manages screen capture permission, on-demand capture,
 * bitmap-to-base64 conversion, and caching.
 */
class ScreenCaptureManager(private val context: Context) {

    private companion object {
        const val TAG = "ScreenCaptureManager"
        const val REQUEST_CODE_MEDIA_PROJECTION = 1001
        const val DEFAULT_JPEG_QUALITY = 85
        const val CACHE_EXPIRY_MS = 5000L
    }

    private val managerThread = HandlerThread("ScreenCaptureManagerThread", android.os.Process.THREAD_PRIORITY_BACKGROUND)
    private val managerHandler: Handler
    private val mainHandler = Handler(Looper.getMainLooper())
    private val isPermissionGranted = AtomicBoolean(false)

    private var lastBitmap: Bitmap? = null
    private var lastBase64: String? = null
    private var lastCaptureTime: Long = 0
    private var replyMessenger: Messenger? = null

    var onPermissionResult: ((granted: Boolean) -> Unit)? = null
    var onCaptureResult: ((bitmap: Bitmap?, base64: String?, error: String?) -> Unit)? = null

    init {
        managerThread.start()
        managerHandler = Handler(managerThread.looper)
    }

    fun requestScreenCapturePermission(activity: Activity) {
        val projectionManager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE)
            as android.media.projection.MediaProjectionManager
        val intent = projectionManager.createScreenCaptureIntent()
        activity.startActivityForResult(intent, REQUEST_CODE_MEDIA_PROJECTION)
    }

    fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQUEST_CODE_MEDIA_PROJECTION) return

        managerHandler.post {
            if (resultCode == Activity.RESULT_OK && data != null) {
                startScreenCaptureServiceWithResult(resultCode, data)
                isPermissionGranted.set(true)
                mainHandler.post { onPermissionResult?.invoke(true) }
            } else {
                isPermissionGranted.set(false)
                mainHandler.post { onPermissionResult?.invoke(false) }
            }
        }
    }

    private fun startScreenCaptureServiceWithResult(resultCode: Int, data: Intent?) {
        val serviceIntent = Intent(context, ScreenCaptureService::class.java).apply {
            action = ScreenCaptureService.ACTION_CAPTURE_SCREEN
            putExtra("mediaProjectionResultCode", resultCode)
            putExtra("mediaProjectionData", data)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }
    }

    fun captureScreenshot(forceRefresh: Boolean = false) {
        managerHandler.post {
            if (!forceRefresh && isCacheValid()) {
                mainHandler.post { onCaptureResult?.invoke(lastBitmap, lastBase64, null) }
                return@post
            }

            if (!isPermissionGranted.get()) {
                mainHandler.post { onCaptureResult?.invoke(null, null, "Screen capture permission not granted") }
                return@post
            }

            replyMessenger = Messenger(object : Handler() {
                override fun handleMessage(msg: Message) {
                    when (msg.arg1) {
                        1 -> {
                            val base64 = msg.obj as? String
                            lastBase64 = base64
                            lastCaptureTime = System.currentTimeMillis()
                            mainHandler.post { onCaptureResult?.invoke(lastBitmap, base64, null) }
                        }
                        0 -> {
                            val error = msg.obj as? String ?: "Unknown error"
                            mainHandler.post { onCaptureResult?.invoke(null, null, error) }
                        }
                    }
                }
            })

            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                action = ScreenCaptureService.ACTION_CAPTURE_SCREEN
                putExtra("replyMessenger", replyMessenger)
            }
            context.startService(intent)
        }
    }

    fun bitmapToBase64(bitmap: Bitmap, quality: Int = DEFAULT_JPEG_QUALITY): String {
        val outputStream = java.io.ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, quality, outputStream)
        val byteArray = outputStream.toByteArray()
        outputStream.close()
        return Base64.encodeToString(byteArray, Base64.DEFAULT)
    }

    private fun isCacheValid(): Boolean {
        if (lastBitmap == null || lastBase64 == null) return false
        val age = System.currentTimeMillis() - lastCaptureTime
        return age < CACHE_EXPIRY_MS
    }

    fun clearCache() {
        lastBitmap?.recycle()
        lastBitmap = null
        lastBase64 = null
        lastCaptureTime = 0
    }

    fun isPermissionAvailable(): Boolean = isPermissionGranted.get()
    fun getLastBitmap(): Bitmap? = lastBitmap
    fun getLastBase64(): String? = lastBase64
    fun setPermissionCallback(callback: (granted: Boolean) -> Unit) { onPermissionResult = callback }
    fun setCaptureCallback(callback: (bitmap: Bitmap?, base64: String?, error: String?) -> Unit) { onCaptureResult = callback }

    fun shutdown() {
        managerHandler.post {
            clearCache()
            val stopIntent = Intent(context, ScreenCaptureService::class.java).apply {
                action = ScreenCaptureService.ACTION_STOP_SERVICE
            }
            context.stopService(stopIntent)
            isPermissionGranted.set(false)
            replyMessenger = null
            managerThread.quitSafely()
        }
    }
}