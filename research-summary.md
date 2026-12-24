# Project Goal
OpenAI Operator (CUA) jaisa mobile agent jo Android par screen dekh kar apps control kare. Bina ADB aur bina Sizuku ke chalega, lekin ADB persistent mode bhi available hoga.

## Architecture

```
Perceive → Think → Act (Loop)
   ↓       ↓       ↓
MediaProjection  LLM (GPT-4o/Claude/Gemini)  AccessibilityService / ADB
(screen capture) (decides next action)       (tap/type/swipe execute karta hai)
```

## Key Findings from Research

### 1. No-ADB Automation (AccessibilityService)
- `AccessibilityService` can read UI tree and perform actions on any app without ADB/root
- `ACTION_CLICK`, `ACTION_SET_TEXT` supported via `performAction()`
- `flagReportViewIds` must be set in XML config for ViewId-based lookup
- Source: [Android Developers](https://developer.android.com/guide/topics/ui/accessibility/service)

### 2. Screen Capture (MediaProjection)
- `MediaProjectionManager.createScreenCaptureIntent()` requires user consent every session
- Cannot silently approve - user must tap "Start now"
- Android 14+ supports app window capture excluding system UI
- Source: [Android MediaProjection docs](https://developer.android.com/media/grow/media-projection?hl=en)

### 3. ADB Wi-Fi Persistent
- `adb tcpip 5555` then `adb connect <ip>:5555` works until reboot
- Auto-reconnect loop needed on host side
- mDNS auto-connect available via `ADB_MDNS_AUTO_CONNECT` env var
- Source: [adb-wireless-manager](https://github.com/ALSRKAL/adb-wireless-manager)

### 4. Multi-Model Adapters
- Unified interface pattern works across OpenAI, Anthropic, Google, Grok, OpenRouter
- Source: [llm-adapter-kit](https://github.com/Synaptic-Labs-AI/llm-adapter-kit)

### 5. Limitations
- Banking apps with `FLAG_SECURE` block screen capture and accessibility nodes
- Screen must be ON for actions to work
- Cannot tap runtime permission dialogs
- iOS not supported without MDM/jailbreak
- Google Play Protect may block accessibility apps in some regions

## Existing Similar Projects (Reference)
- android-agent (adev0x) - No ADB, Accessibility + MediaProjection
- OpenPhoneUse (joungminsung) - Open source AI phone agent
- Droidline - Wi-Fi ADB automation, no root
- Scroller (rogue-socket) - Perception → Reasoning → Action loop
- MobileAgent-Android (GiggleWang) - Standalone Android app
- PhoneDex (mtrx-labs) - "Skydive for Android"