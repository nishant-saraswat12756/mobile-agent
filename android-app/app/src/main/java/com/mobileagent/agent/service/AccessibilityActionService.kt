package com.mobileagent.agent.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.accessibilityservice.AccessibilityServiceInfo
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Path
import android.os.Build
import android.os.Bundle
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class AccessibilityActionService : AccessibilityService() {

    private companion object {
        const val TAG = "AccessibilityActionService"
    }

    private var gestureHandlerThread: HandlerThread? = null
    private var lastScreenTree: String? = null
    private var lastTreeTimestamp: Long = 0

    override fun onCreate() {
        super.onCreate()
        Log.i(TAG, "AccessibilityActionService onCreate called")
        gestureHandlerThread = HandlerThread("AccessibilityGestureThread")
        gestureHandlerThread?.start()
    }

    override fun onDestroy() {
        gestureHandlerThread?.quitSafely()
        gestureHandlerThread = null
        super.onDestroy()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        Log.d(TAG, "AccessibilityEvent: type=${event.eventType}, package=${event.packageName}")
    }

    override fun onInterrupt() {
        lastScreenTree = null
        lastTreeTimestamp = 0
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        val info = serviceInfo
        if (info != null) {
            info.flags = info.flags or AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS
            serviceInfo = info
        }
    }

    fun getScreenTree(): String {
        return try {
            val root = rootInActiveWindow ?: return "{}"
            val treeJson = AccessibilityNodeParser().parseToJson(root)
            lastScreenTree = treeJson
            lastTreeTimestamp = SystemClock.elapsedRealtime()
            treeJson
        } catch (e: Exception) {
            Log.e(TAG, "Error getting screen tree", e)
            "{}"
        }
    }

    fun getScreenTreeOrCache(): String {
        val now = SystemClock.elapsedRealtime()
        if (lastScreenTree != null && (now - lastTreeTimestamp) < 5000) return lastScreenTree!!
        return getScreenTree()
    }

    fun performClick(node: AccessibilityNodeInfo?): Boolean {
        if (node == null) return false
        return try {
            if (node.isClickable && node.isEnabled) {
                return node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            var current: AccessibilityNodeInfo? = node
            var attempts = 0
            while (current != null && attempts < 5) {
                val parent = current.parent
                if (parent == null || parent == current) break
                current = parent
                attempts++
                if (current.isClickable && current.isEnabled) {
                    return current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
            }
            false
        } catch (e: Exception) {
            Log.e(TAG, "Error performing click", e)
            false
        }
    }

    fun performType(node: AccessibilityNodeInfo?, text: String): Boolean {
        if (node == null || text.isEmpty()) return false
        return try {
            if (!node.isFocused) {
                node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
                Thread.sleep(100)
            }
            val args = Bundle()
            args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
            node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        } catch (e: Exception) {
            Log.e(TAG, "Error performing type action", e)
            false
        }
    }

    @SuppressLint("NewApi")
    fun performSwipe(x1: Int, y1: Int, x2: Int, y2: Int): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false
        return try {
            val path = Path().apply {
                moveTo(x1.toFloat(), y1.toFloat())
                lineTo(x2.toFloat(), y2.toFloat())
            }
            val stroke = GestureDescription.StrokeDescription(path, 0, 500)
            val gesture = GestureDescription.Builder().addStroke(stroke).build()
            dispatchGesture(gesture, null, null)
        } catch (e: Exception) {
            Log.e(TAG, "Error performing swipe", e)
            false
        }
    }

    fun performBack(): Boolean = performGlobalAction(GLOBAL_ACTION_BACK)
    fun performHome(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)
    fun performRecentApps(): Boolean = performGlobalAction(GLOBAL_ACTION_RECENTS)

    fun openApp(packageName: String): Boolean {
        if (packageName.isEmpty()) return false
        return try {
            val intent = packageManager.getLaunchIntentForPackage(packageName)
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(intent)
                true
            } else false
        } catch (e: Exception) {
            Log.e(TAG, "Error opening app: $packageName", e)
            false
        }
    }
}