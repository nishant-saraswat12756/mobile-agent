# Limitations & Known Issues

## What Works ✅

- Screen capture via MediaProjection (Android 5+) / AccessibilityService fallback (Android 11+)
- UI tree reading via AccessibilityService
- Tap, type, swipe, back, home, openApp actions
- Cross-app automation
- Plain language task input
- Multi-model support (OpenAI, Claude, Gemini, Local)
- ADB persistent mode with auto-reconnect
- Safety layer with blacklist and emergency stop
- Audit logging

## What Doesn't Work ❌

- **Banking apps with FLAG_SECURE**: Screen capture blocked, accessibility nodes hidden
- **Screen must be ON**: Actions don't work when screen is off/locked
- **Runtime permission dialogs**: Cannot tap system permission dialogs
- **iOS**: Not supported without MDM/jailbreak/supervised device
- **System settings changes**: Wi-Fi on/off, brightness, etc. need ADB/root
- **App install/uninstall**: Requires ADB

## Known Issues ⚠️

1. **Google Play Protect**: May block accessibility app installation in India, Singapore, Thailand, Brazil
2. **Banking app detection**: Some banking apps detect accessibility service and block payments
3. **MediaProjection consent**: User must tap "Start now" every session
4. **ADB Wi-Fi disconnect**: May disconnect on phone reboot, Wi-Fi toggle, or battery saver
5. **Screen similarity check**: Simple length-based comparison (placeholder)

## Workarounds

| Issue | Workaround |
|-------|------------|
| Banking apps blocked | Turn accessibility off before using bank app, turn back on after |
| ADB disconnects | Auto-reconnect loop will reconnect when device comes back online |
| MediaProjection consent | User taps "Start now" once per session |
| Play Protect blocks install | Install via ADB or disable Play Protect scan temporarily |