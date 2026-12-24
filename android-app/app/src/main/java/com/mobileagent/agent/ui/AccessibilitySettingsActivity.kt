package com.mobileagent.agent.ui

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.mobileagent.agent.R

/**
 * AccessibilitySettingsActivity - Accessibility permission setup screen.
 */
class AccessibilitySettingsActivity : AppCompatActivity() {

    private lateinit var btnOpenSettings: Button
    private lateinit var tvInstructions: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_accessibility_settings)

        btnOpenSettings = findViewById(R.id.btn_open_accessibility_settings)
        tvInstructions = findViewById(R.id.tv_instructions)

        tvInstructions.text = """
Mobile Agent ko screen par actions karne ke liye Accessibility permission chahiye.

Steps:
1. "Open Accessibility Settings" par click karein
2. "Mobile Agent" service dhoond kar enable karein
3. Wapas aayein aur "Check Permission" click karein
        """.trimIndent()

        btnOpenSettings.setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            Toast.makeText(this, "Please enable Mobile Agent Accessibility Service", Toast.LENGTH_LONG).show()
        }
    }
}