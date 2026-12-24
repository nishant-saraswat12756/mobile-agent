# Architecture Document

## System Overview

Mobile Agent ek OpenAI Operator jaisa Android system hai jo screen dekh kar apps control karta hai.

```
┌─────────────────────────────────────────────────────────────┐
│                    User (Plain Language Task)               │
│  "WhatsApp kholo aur message bhejo" / "Order food on Zomato"│
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    Config & Settings                        │
│  Model: OpenAI/Claude/Gemini/Local | Mode: No-ADB / ADB    │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                    Agent Core Loop                          │
│  Perceive → Think → Act → Verify → Repeat                   │
└─────────────────────────────────────────────────────────────┘
```

## Modules

### 1. Android AccessibilityService (`android-app/`)
- UI tree read: `AccessibilityNodeInfo` → JSON
- Actions: `ACTION_CLICK`, `ACTION_SET_TEXT`, `GestureDescription` swipe
- Global actions: BACK, HOME, RECENTS
- FLAG_SECURE detection for banking apps

### 2. Android MediaProjection (`android-app/`)
- Screen capture: `MediaProjection` + `VirtualDisplay` + `ImageReader`
- Fallback: `AccessibilityService.takeScreenshot()` (API 30+)
- Foreground service with notification
- Bitmap → Base64 conversion for LLM

### 3. ADB Bridge (`adb-bridge/`)
- `adbkit` wrapper for Node.js
- Wi-Fi ADB: `tcpip 5555` + `connect <ip>:5555`
- Auto-reconnect loop (5s interval)
- Keepalive: `echo alive` every 30s
- Shell commands: `input tap`, `input text`, `input swipe`, `input keyevent`
- Screen capture: `screencap -p`
- Reverse tunnel: `adb reverse tcp:PORT tcp:PORT`

### 4. Model Adapters (`model-adapters/`)
- Unified `ModelProvider` interface
- Adapters: OpenAI GPT-4o, Claude 3 Sonnet, Gemini Pro Vision, Local (Ollama/vLLM)
- Zod validation on all outputs

### 5. Agent Core (`agent-core/`)
- `AgentLoop` class: Perceive → Think → Act → Verify
- Task state management
- Action history tracking

### 6. Safety Supervisor (`safety-supervisor/`)
- Blacklisted packages (banking, payment, system settings)
- Rate limiting
- Emergency stop
- Audit logging

## Limitations

- Screen must be ON for actions
- Cannot tap runtime permission dialogs
- Banking apps with FLAG_SECURE block screen capture
- iOS not supported without MDM/jailbreak