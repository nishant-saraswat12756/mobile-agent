# Mobile Agent - OpenAI Operator Jaisa Android System

Ek Android mobile agent jo screen dekh kar apps control kare (OpenAI Operator/CUA jaisa). Bina ADB aur bina Sizuku ke chalega, lekin ADB persistent mode bhi available hoga.

## Architecture

```
Perceive → Think → Act (Loop)
   ↓       ↓       ↓
MediaProjection  LLM (GPT-4o/Claude/Gemini)  AccessibilityService / ADB
(screen capture) (decides next action)       (tap/type/swipe execute karta hai)
```

## Modules

| Module | Path | Tech | Purpose |
|--------|------|------|---------|
| Android AccessibilityService | `android-app/` | Kotlin | UI tree read, ACTION_CLICK, ACTION_SET_TEXT, swipe |
| Android MediaProjection | `android-app/` | Kotlin | Screen capture, screenshot, user consent dialog |
| ADB Bridge | `adb-bridge/` | Node.js | adb connect, tcpip 5555, auto-reconnect, Wi-Fi keepalive |
| Model Adapters | `model-adapters/` | TypeScript | OpenAI, Anthropic, Google, Grok, Local/Llama |
| Agent Core | `agent-core/` | TypeScript | Perceive-Think-Act loop, safety guardrails |
| Safety Supervisor | `safety-supervisor/` | TypeScript | Action verification, blacklist, emergency stop |
| Config & UI | `android-app/` | Kotlin + XML | Model selection, API key, ADB settings, mode toggle |

## Features

- ✅ **No-ADB Mode**: Sirf Android app install karo, AccessibilityService enable karo, kaam shuru
- ✅ **ADB Persistent Mode**: Ek baar connect karo, auto-reconnect ke saath hamesha connected rahe
- ✅ **Multi-Model**: Koi bhi LLM add kar sake (OpenAI, Claude, Gemini, Grok, Local)
- ✅ **Plain Language Tasks**: "WhatsApp kholo aur message bhejo" jaisa command
- ✅ **Safety Layer**: Blacklist, emergency stop, action verification
- ✅ **Cross-App Automation**: Ek app se doosri app mein navigation

## Limitations

- ❌ Banking apps with `FLAG_SECURE` block screen capture
- ❌ Screen must be ON for actions
- ❌ Cannot tap runtime permission dialogs
- ❌ iOS not supported without MDM/jailbreak

## Quick Start

### No-ADB Mode
1. Clone repo
2. Open `android-app/` in Android Studio
3. Build and install APK on phone
4. Go to Settings > Accessibility > Mobile Agent > Enable
5. Grant MediaProjection permission when prompted
6. Add your LLM API key in settings
7. Give task in plain language

### ADB Persistent Mode
1. Connect phone via USB once
2. Run `adb tcpip 5555` then `adb connect <phone-ip>:5555`
3. Start ADB bridge: `cd adb-bridge && npm start`
4. Enable ADB mode in app settings
5. Auto-reconnect will keep connection alive

## Model Adapters

Add new model by creating a new adapter file extending `ModelProvider` interface:

```typescript
class MyModelAdapter implements ModelProvider {
  async generateAction(screenshot: string, task: string): Promise<AgentAction>
}
```

Supported: OpenAI GPT-4o, Claude, Gemini, Grok, Ollama/Llama, OpenRouter

## Safety

- Action verification before execution
- Blacklist for banking/payment apps
- Emergency stop button
- Rate limiting on API calls
- Audit logging of all actions

## License

MIT