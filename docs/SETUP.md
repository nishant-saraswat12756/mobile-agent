# Setup Guide

## Prerequisites

- Android Studio (for building Android app)
- Node.js 20+ (for ADB bridge and model adapters)
- Android device (API 26+) with USB debugging or Wi-Fi debugging
- LLM API key (OpenAI, Anthropic, Google, or local model)

## Step 1: Clone Repository

```bash
git clone https://github.com/nishant-saraswat12756/mobile-agent.git
cd mobile-agent
```

## Step 2: Android App Setup

1. Open `android-app/` in Android Studio
2. Sync Gradle dependencies
3. Connect Android device via USB
4. Enable USB debugging on device
5. Run app: `./gradlew installDebug`

## Step 3: Grant Permissions

### Accessibility Permission
1. Open Mobile Agent app
2. Click "Grant Accessibility Permission"
3. In Settings, find "Mobile Agent" and enable it

### Screen Capture Permission
1. Click "Grant Screen Capture Permission"
2. Allow the system dialog "Start capturing?"

## Step 4: Configure Model

1. Select model from dropdown (OpenAI GPT-4o, Claude, Gemini, Local)
2. Enter API key
3. Select mode: No-ADB (default) or ADB Persistent

## Step 5: ADB Persistent Mode (Optional)

```bash
cd mobile-agent/scripts
chmod +x connect-adb.sh
./connect-adb.sh <phone-ip> 5555

cd ../adb-bridge
npm install
npm start
```

## Step 6: Run Agent

1. Enter task in plain language (e.g., "WhatsApp kholo aur message bhejo")
2. Click "Start Agent"
3. Watch logs for progress
4. Click "Stop Agent" to stop anytime

## Step 7: Install Dependencies for Node.js Modules

```bash
cd adb-bridge && npm install
cd ../model-adapters && npm install
cd ../agent-core && npm install
cd ../safety-supervisor && npm install
cd ../config-ui && npm install
```

## Step 8: Run Tests

```bash
cd tests
npm install
npm test
```

## Environment Variables

Create `.env` file in root:

```
OPENAI_API_KEY=your-openai-key
ANTHROPIC_API_KEY=your-anthropic-key
GOOGLE_API_KEY=your-google-key
ADB_HOST=localhost
ADB_PORT=5037
```