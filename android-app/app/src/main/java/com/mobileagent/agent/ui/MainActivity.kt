package com.mobileagent.agent.ui

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.mobileagent.agent.R
import com.mobileagent.agent.service.ScreenCaptureManager
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * MainActivity - Mobile Agent ka main screen.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var screenCaptureManager: ScreenCaptureManager
    private lateinit var btnGrantAccessibility: Button
    private lateinit var btnGrantScreenCapture: Button
    private lateinit var spnModelSelect: Spinner
    private lateinit var etApiKey: EditText
    private lateinit var swAdbMode: Switch
    private lateinit var etTaskInput: EditText
    private lateinit var btnStartAgent: Button
    private lateinit var btnStopAgent: Button
    private lateinit var tvLogs: TextView
    private var isAgentRunning = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        screenCaptureManager = ScreenCaptureManager(this)
        screenCaptureManager.setPermissionCallback { granted ->
            runOnUiThread {
                Toast.makeText(this, if (granted) "Screen capture permission granted" else "Screen capture permission denied", Toast.LENGTH_SHORT).show()
            }
        }
        screenCaptureManager.setCaptureCallback { _, base64, error ->
            runOnUiThread {
                if (error != null) log("Capture error: $error")
                else if (base64 != null) log("Screen captured: ${base64.length} chars base64")
            }
        }

        initViews()
        setupClickListeners()
        checkPermissions()
    }

    private fun initViews() {
        btnGrantAccessibility = findViewById(R.id.btn_grant_accessibility)
        btnGrantScreenCapture = findViewById(R.id.btn_grant_screen_capture)
        spnModelSelect = findViewById(R.id.spn_model_select)
        etApiKey = findViewById(R.id.et_api_key)
        swAdbMode = findViewById(R.id.sw_adb_mode)
        etTaskInput = findViewById(R.id.et_task_input)
        btnStartAgent = findViewById(R.id.btn_start_agent)
        btnStopAgent = findViewById(R.id.btn_stop_agent)
        tvLogs = findViewById(R.id.tv_logs)

        val models = arrayOf("OpenAI GPT-4o", "Claude 3 Sonnet", "Gemini Pro Vision", "Local (Ollama/vLLM)")
        spnModelSelect.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, models)
    }

    private fun setupClickListeners() {
        btnGrantAccessibility.setOnClickListener { openAccessibilitySettings() }
        btnGrantScreenCapture.setOnClickListener { screenCaptureManager.requestScreenCapturePermission(this) }
        btnStartAgent.setOnClickListener { startAgent() }
        btnStopAgent.setOnClickListener { stopAgent() }
    }

    private fun checkPermissions() {
        btnGrantAccessibility.isEnabled = !isAccessibilityServiceEnabled()
        btnGrantScreenCapture.isEnabled = !screenCaptureManager.isPermissionAvailable()
    }

    private fun isAccessibilityServiceEnabled(): Boolean {
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        )
        return enabledServices?.contains("com.mobileagent.agent/.service.AccessibilityActionService") == true
    }

    private fun openAccessibilitySettings() {
        startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        Toast.makeText(this, "Please enable Mobile Agent Accessibility Service", Toast.LENGTH_LONG).show()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        screenCaptureManager.onActivityResult(requestCode, resultCode, data)
    }

    private fun startAgent() {
        val task = etTaskInput.text.toString().trim()
        if (task.isEmpty()) {
            Toast.makeText(this, "Please enter a task", Toast.LENGTH_SHORT).show()
            return
        }

        val apiKey = etApiKey.text.toString().trim()
        if (apiKey.isEmpty()) {
            Toast.makeText(this, "Please enter API key", Toast.LENGTH_SHORT).show()
            return
        }

        if (!isAccessibilityServiceEnabled() && !swAdbMode.isChecked) {
            Toast.makeText(this, "Please grant Accessibility permission or enable ADB mode", Toast.LENGTH_LONG).show()
            return
        }

        isAgentRunning = true
        btnStartAgent.isEnabled = false
        btnStopAgent.isEnabled = true
        etTaskInput.isEnabled = false
        etApiKey.isEnabled = false

        log("Agent started with task: $task")
        log("Model: ${spnModelSelect.selectedItem}")
        log("ADB Mode: ${swAdbMode.isChecked}")
    }

    private fun stopAgent() {
        isAgentRunning = false
        btnStartAgent.isEnabled = true
        btnStopAgent.isEnabled = false
        etTaskInput.isEnabled = true
        etApiKey.isEnabled = true
        log("Agent stopped by user")
    }

    private fun log(message: String) {
        val timestamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        tvLogs.append("[$timestamp] $message\n")
    }

    override fun onDestroy() {
        screenCaptureManager.shutdown()
        super.onDestroy()
    }
}