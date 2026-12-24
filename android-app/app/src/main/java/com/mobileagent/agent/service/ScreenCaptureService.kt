package com.mobileagent.agent.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.Base64
import android.util.DisplayMetrics
import android.util.Log
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.io.ByteArrayOutputStream

/**
 * ScreenCaptureService - Foreground service for screen capture using MediaProjection.
 * Supported APIs: 21+ MediaProjection, 30+ AccessibilityService fallback
 */
class ScreenCaptureService : Service() {

    private companion object {
        const val TAG = "ScreenCaptureService"
        const val SERVICE_ID = 1001
        const val CHANNEL_ID = "mobile_agent_screen_capture"
        const val CHANNEL_NAME = "Mobile Agent Screen Capture"
        const val ACTION_CAPTURE_SCREEN = "com.mobileagent.action.CAPTURE_SCREEN"
        const val ACTION_STOP_SERVICE = "com.mobileagent.action.STOP_SERVICE"
        const val EXTRA_RESULT_CALLBACK = "com.mobileagent.extra.RESULT_CALLBACK"
    }

    private var mediaProjectionManager: MediaProjectionManager? = null
    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var captureCallback: ((Bitmap?) -> Unit)? = null
    private var base64Callback: ((String?) -> Unit)? = null

    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null

    private var screenWidth = 0
    private var screenHeight = 0
    private var screenDensity = 1
    private var isCapturing = false
    private var resultReceiver: android.os.Messenger? = null

    override fun onCreate() {
        super.onCreate()
        Log.d(TAG, "ScreenCaptureService onCreate called")

        mediaProjectionManager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager?

        captureThread = HandlerThread("ScreenCaptureThread", android.os.Process.THREAD_PRIORITY_BACKGROUND)
        captureThread?.start()
        captureHandler = Handler(captureThread?.looper)

        val metrics = DisplayMetrics()
        val windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay.getMetrics(metrics)
        screenWidth = metrics.widthPixels
        screenHeight = metrics.heightPixels
        screenDensity = metrics.densityDpi

        startForegroundServiceInternal()
    }

    private fun startForegroundServiceInternal() {
        val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_LOW
            )
            channel.description = "Captures screen for Mobile Agent LLM input"
            notificationManager.createNotificationChannel(channel)
        }

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Mobile Agent - Screen Capture")
            .setContentText("Screen capture service running for LLM vision input")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        ServiceCompat.startForeground(
            this,
            SERVICE_ID,
            notification,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                0
            }
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_CAPTURE_SCREEN -> {
                @Suppress("DEPRECATION")
                resultReceiver = intent.getParcelableExtra(EXTRA_RESULT_CALLBACK)
                captureHandler?.post { performScreenCapture() }
            }
            ACTION_STOP_SERVICE -> stopSelf()
        }
        return START_STICKY
    }

    private fun performScreenCapture() {
        if (isCapturing) {
            sendErrorToReceiver("Already capturing")
            return
        }
        isCapturing = true

        try {
            if (mediaProjection != null) {
                captureViaMediaProjection()
            } else {
                sendErrorToReceiver("MediaProjection consent not granted")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Screen capture failed", e)
            sendErrorToReceiver("Capture failed: ${e.message}")
        } finally {
            isCapturing = false
        }
    }

    private fun captureViaMediaProjection() {
        val projection = mediaProjection
        if (projection == null) {
            sendErrorToReceiver("MediaProjection is null - consent not granted")
            return
        }

        captureHandler?.post {
            try {
                imageReader = ImageReader.newInstance(screenWidth, screenHeight, ImageFormat.RGBA_8888, 2)

                virtualDisplay = projection.createVirtualDisplay(
                    "MobileAgent-ScreenCapture",
                    screenWidth,
                    screenHeight,
                    screenDensity,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                    imageReader?.surface,
                    null,
                    captureHandler
                )

                val image: Image? = imageReader?.acquireLatestImage()
                if (image != null) {
                    val bitmap = imageToBitmap(image)
                    image.close()

                    if (bitmap != null) {
                        sendResultToReceiver(bitmap)
                    } else {
                        sendErrorToReceiver("Failed to convert image to bitmap")
                    }
                } else {
                    sendErrorToReceiver("No image acquired from ImageReader")
                }
            } catch (e: Exception) {
                Log.e(TAG, "MediaProjection capture error", e)
                sendErrorToReceiver("MediaProjection capture error: ${e.message}")
            } finally {
                releaseCaptureResources()
            }
        }
    }

    private fun imageToBitmap(image: Image): Bitmap? {
        return try {
            val width = image.width
            val height = image.height
            val planes = image.planes
            val buffer = planes[0].buffer
            val pixelStride = planes[0].pixelStride
            val rowStride = planes[0].rowStride
            val rowPadding = rowStride - pixelStride * width

            val bitmap = Bitmap.createBitmap(width + rowPadding / pixelStride, height, Bitmap.Config.ARGB_8888)
            bitmap.copyPixelsFromBuffer(buffer)

            if (rowPadding > 0) {
                val cropped = Bitmap.createBitmap(bitmap, 0, 0, width, height)
                bitmap.recycle()
                cropped
            } else {
                bitmap
            }
        } catch (e: Exception) {
            Log.e(TAG, "Image to Bitmap conversion failed", e)
            null
        }
    }

    fun bitmapToBase64(bitmap: Bitmap, quality: Int = 85): String {
        val outputStream = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, quality, outputStream)
        val byteArray = outputStream.toByteArray()
        outputStream.close()
        return Base64.encodeToString(byteArray, Base64.DEFAULT)
    }

    private fun releaseCaptureResources() {
        captureHandler?.post {
            virtualDisplay?.release()
            virtualDisplay = null
            imageReader?.close()
            imageReader = null
        }
    }

    private fun sendResultToReceiver(bitmap: Bitmap) {
        val base64 = bitmapToBase64(bitmap)
        captureCallback?.invoke(bitmap)
        base64Callback?.invoke(base64)

        resultReceiver?.send(
            android.os.Message.obtain().apply {
                arg1 = 1
                obj = base64
            }
        )
        Log.d(TAG, "Capture result sent: ${bitmap.width}x${bitmap.height}, base64 length: ${base64.length}")
    }

    private fun sendErrorToReceiver(error: String) {
        Log.e(TAG, "Capture error: $error")
        base64Callback?.invoke(null)
        resultReceiver?.send(
            android.os.Message.obtain().apply {
                arg1 = 0
                obj = error
            }
        )
    }

    fun requestScreenCapturePermission(
        resultCode: Int,
        data: Intent?,
        callback: (granted: Boolean) -> Unit
    ) {
        if (data == null) {
            callback(false)
            return
        }

        captureHandler?.post {
            try {
                mediaProjection = mediaProjectionManager?.getMediaProjection(resultCode, data)
                if (mediaProjection != null) {
                    mediaProjection?.registerCallback(object : MediaProjection.Callback() {
                        override fun onStop() {
                            mediaProjection = null
                            virtualDisplay?.release()
                            virtualDisplay = null
                            imageReader?.close()
                            imageReader = null
                        }
                    }, captureHandler)
                    callback(true)
                } else {
                    callback(false)
                }
            } catch (e: Exception) {
                Log.e(TAG, "MediaProjection result handling error", e)
                callback(false)
            }
        }
    }

    fun hasMediaProjectionPermission(): Boolean = mediaProjection != null
    fun setCaptureCallback(callback: (Bitmap?) -> Unit) { captureCallback = callback }
    fun setBase64Callback(callback: (String?) -> Unit) { base64Callback = callback }

    override fun onDestroy() {
        releaseCaptureResources()
        captureThread?.quitSafely()
        captureThread = null
        captureHandler = null
        mediaProjection = null
        mediaProjectionManager = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}