package com.mobileagent.agent.service

import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import org.json.JSONObject

class AccessibilityNodeParser {

    private companion object {
        const val TAG = "AccessibilityNodeParser"
    }

    fun parseToJson(root: AccessibilityNodeInfo?): String {
        return try {
            if (root == null) "{}" else buildNodeJson(root).toString()
        } catch (e: Exception) {
            Log.e(TAG, "Error parsing accessibility tree to JSON", e)
            "{}"
        }
    }

    private fun buildNodeJson(node: AccessibilityNodeInfo?): JSONObject {
        val json = JSONObject()
        if (node == null) return json
        try {
            json.put("text", node.text?.toString() ?: "")
            json.put("contentDescription", node.contentDescription?.toString() ?: "")
            json.put("viewId", node.viewIdResourceName ?: "")

            val bounds = IntArray(4)
            node.getBoundsInScreen(bounds)
            val boundsJson = JSONObject()
            boundsJson.put("left", bounds[0])
            boundsJson.put("top", bounds[1])
            boundsJson.put("right", bounds[2])
            boundsJson.put("bottom", bounds[3])
            json.put("bounds", boundsJson)

            json.put("clickable", node.isClickable)
            json.put("focused", node.isFocused)
            json.put("editable", node.isEditable)
            json.put("enabled", node.isEnabled)
            json.put("packageName", node.packageName?.toString() ?: "")
            json.put("className", node.className?.toString() ?: "")

            val childrenArray = JSONArray()
            for (i in 0 until node.childCount) {
                val child = node.getChild(i)
                if (child != null) childrenArray.put(buildNodeJson(child))
            }
            json.put("children", childrenArray)
        } catch (e: Exception) {
            Log.e(TAG, "Error building JSON for node", e)
        }
        return json
    }
}