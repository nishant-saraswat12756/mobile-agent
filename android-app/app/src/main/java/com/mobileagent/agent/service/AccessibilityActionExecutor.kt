package com.mobileagent.agent.service

import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

class AccessibilityActionExecutor(private val service: AccessibilityActionService) {

    private companion object {
        const val TAG = "AccessibilityActionExecutor"
    }

    fun executeAction(actionJson: String): String {
        val result = JSONObject()
        try {
            val action = JSONObject(actionJson)
            val actionType = action.optString("action", "")

            when (actionType) {
                "tap" -> {
                    val targetText = action.optString("text", "")
                    val targetViewId = action.optString("viewId", "")
                    result.put("success", performTap(targetText, targetViewId))
                    result.put("action", "tap")
                }
                "type" -> {
                    val targetText = action.optString("text", "")
                    val inputText = action.optString("inputText", "")
                    result.put("success", performType(targetText, inputText))
                    result.put("action", "type")
                }
                "swipe" -> {
                    val x1 = action.optInt("x1", 0)
                    val y1 = action.optInt("y1", 0)
                    val x2 = action.optInt("x2", 0)
                    val y2 = action.optInt("y2", 0)
                    result.put("success", service.performSwipe(x1, y1, x2, y2))
                    result.put("action", "swipe")
                }
                "back" -> result.put("success", service.performBack())
                "home" -> result.put("success", service.performHome())
                "openApp" -> {
                    val packageName = action.optString("packageName", "")
                    result.put("success", service.openApp(packageName))
                    result.put("action", "openApp")
                }
                "getScreen" -> {
                    result.put("success", true)
                    result.put("screenTree", service.getScreenTreeOrCache())
                }
                else -> {
                    result.put("success", false)
                    result.put("error", "Unknown action type: $actionType")
                }
            }
            result.put("timestamp", System.currentTimeMillis())
        } catch (e: JSONException) {
            return buildErrorResult("Invalid JSON: ${e.message}")
        } catch (e: Exception) {
            return buildErrorResult(e.message ?: "Unknown error")
        }
        return result.toString()
    }

    private fun performTap(targetText: String, targetViewId: String): Boolean {
        val root = service.rootInActiveWindow ?: return false
        val targetNode = findNodeByTextOrId(root, targetText, targetViewId) ?: return false
        return service.performClick(targetNode)
    }

    private fun performType(targetText: String, inputText: String): Boolean {
        if (inputText.isEmpty()) return false
        val root = service.rootInActiveWindow ?: return false
        val targetNode = findNodeByTextOrId(root, targetText, "") ?: return false
        return service.performType(targetNode, inputText)
    }

    private fun findNodeByTextOrId(
        node: AccessibilityNodeInfo?,
        targetText: String,
        targetViewId: String
    ): AccessibilityNodeInfo? {
        if (node == null) return null
        val nodeText = node.text?.toString() ?: ""
        val nodeViewId = node.viewIdResourceName ?: ""

        if (targetViewId.isNotEmpty() && nodeViewId == targetViewId) return node
        if (targetText.isNotEmpty() && nodeText.contains(targetText, ignoreCase = true)) {
            if (node.isClickable || node.isEditable || node.isFocusable) return node
        }
        for (i in 0 until node.childCount) {
            val found = findNodeByTextOrId(node.getChild(i), targetText, targetViewId)
            if (found != null) return found
        }
        return null
    }

    private fun buildErrorResult(errorMessage: String): String {
        return JSONObject().apply {
            put("success", false)
            put("error", errorMessage)
            put("timestamp", System.currentTimeMillis())
        }.toString()
    }

    fun executeActionSequence(actionsJson: String): String {
        val resultsArray = JSONArray()
        try {
            val actions = JSONArray(actionsJson)
            for (i in 0 until actions.length()) {
                resultsArray.put(executeAction(actions.getJSONObject(i).toString()))
                Thread.sleep(200)
            }
        } catch (e: Exception) {
            return buildErrorResult("Sequence error: ${e.message}")
        }
        return JSONObject().apply {
            put("success", true)
            put("results", resultsArray)
            put("count", resultsArray.length())
            put("timestamp", System.currentTimeMillis())
        }.toString()
    }
}