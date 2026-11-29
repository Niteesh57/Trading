# Trading Dashboard

Full-stack trading dashboard application with Python backend and React frontend.

## Release 1.81 · November 29, 2026

Voice chat, guided stock reports and chart explanations are now available through the market assistant. Ask about analyst ratings, holdings, financial comparisons or strategy signals; spoken answers highlight the supporting figures on screen. Voice preferences are saved per account, and speech input waits for two seconds of silence before submitting.

## Docker configuration

Set the assistant variables in `backend/.env` using `backend/.env.example` as the template, then run `docker compose up --build -d`. Open `http://localhost:8080`. The Dockerfile includes the assistant defaults mirrored from `backend/.env` for this private repository. Compose passes the current file into the container at runtime, overriding those image defaults. After changing values, run `docker compose up -d --force-recreate`.

| Variable | Purpose |
| --- | --- |
| `ASSISTANT_BASE_URL` | Provider API base URL, including its version prefix. |
| `ASSISTANT_MODEL` | Chat model served by that endpoint. |
| `ASSISTANT_API_KEY` | Server-only provider key; optional for a local provider. |
| `ASSISTANT_REASONING_EFFORT` | Optional reasoning setting supported by the chat model. |
| `ASSISTANT_TRANSCRIPTION_MODEL` | Optional speech-to-text model. Leave blank for browser recognition. |
| `ASSISTANT_SPEECH_MODEL` | Optional text-to-speech model. Leave blank for browser playback. |
| `ASSISTANT_VOICE` | Default provider voice ID; defaults to `alloy`. |
| `ASSISTANT_VOICES` | Additional supported voice IDs, separated by commas. |

For plain Docker, build with `docker build -t advanced-formula:1.81 .` and run with `docker run --rm --env-file backend/.env -e PORT=8080 -e FRONTEND_DIST=/app/frontend/dist -p 127.0.0.1:8080:8080 advanced-formula:1.81`. Set the same assistant variables in the Cloud Run runtime configuration when deploying there. `ASSISTANT_DEV_URL` only controls the local Vite proxy; the production container serves the assistant API itself.

## Market assistant

Set these values in `backend/.env` for local development or in the backend's runtime environment for deployment. Use the provider's API base URL, including its version prefix, and a chat model ID that the endpoint serves.

```dotenv
ASSISTANT_BASE_URL=https://your-provider.example/v1
ASSISTANT_MODEL=your-chat-model
ASSISTANT_API_KEY=your-provider-key
```

Restart FastAPI, sign in and open **Assistant**. A local OpenAI-compatible server can use a loopback HTTP URL and an empty key. The chat model must support Chat Completions and return JSON when instructed. The assistant uses the existing database configuration and startup migration. It keeps a conversation and action outcomes per account. Reopening a conversation reads its saved results without running old actions again.

Try “Backtest EMA 9/21 on AAPL for one year,” followed by “Apply it to the chart.” A backtest uses the dashboard’s existing strategy engine. An investment review shows sourced observations, historical risk and reported analyst counts when available.

**Dictate** puts speech in the composer for editing. **Voice chat** collapses the panel into a movable round control. It animates while listening, shows progress, speaks the reply, then listens again. Tap the circle to finish a question or interrupt a reply. Its transcript and end-session buttons stay available while navigating. **Read aloud** reads replies to typed messages. Microphone access requires a supported browser and a secure context such as HTTPS or localhost.

The microphone holds a question for two seconds of silence. Speaking again during the pause continues the same question, including when the browser returns a phrase early. Ending voice chat discards a pending utterance.

On **Events & news**, ask “What important news and events should I track today?” The assistant uses the dashboard calendar and published headlines, with dates in US Eastern time. “Open NVIDIA stock” opens the stock overview. On a stock page, “Which strategy should I apply?” compares historical return, drawdown and trade counts on the same chart window. “Apply it” applies the identified candidate when the comparison supports one.

Open **Voice settings** in the assistant or its floating control to preview a reply voice and save it to your account. The picker lists voices available on the current device and any voices configured for the speech provider. Voice chat, read-aloud and individual reply playback use the saved choice. A different device can use its available default if the saved voice is missing.

The default is Microsoft Christopher Online (Natural) when offered by the browser or configured as the speech provider’s Christopher voice. A saved choice overrides the default. Try “Show me Google’s analyst ratings,” “What’s the trend?”, or “Walk me through the top two stocks.” The assistant opens the relevant view and marks each row or panel as it speaks. “What indicators are on my chart?” shows the chart legend and its computed values.

Ask “What does this indicator mean?” and then “What’s the math behind it?” The assistant’s read-only `chart_knowledge` tool uses the indicator library formula, the settings of the visible instance and the chart’s computed values. “Why did my strategy show a Sell marker?” looks up the applied strategy’s executable rules and the matching simulated event. You can ask about the crosshair bar, a selected trade or the most recent marker. Each explanation includes its chart and library sources in the transcript.

By default, speech recognition and playback use the browser’s speech services. To use a provider with audio support, set `ASSISTANT_TRANSCRIPTION_MODEL` for `/audio/transcriptions` or `ASSISTANT_SPEECH_MODEL` and `ASSISTANT_VOICE` for `/audio/speech`. Set `ASSISTANT_VOICES` to a comma-separated list of additional voice IDs supported by that model. FastAPI forwards recordings in memory. The backend stores voice preferences, conversation text and results per account.

Stock questions open the corresponding tab and highlight the figures being discussed. For example, ask “Who holds Google shares?”, “Compare fiscal 2025 with 2024”, or “Which strikes traded the most puts?” A follow-up such as “What about profit margin?” keeps the last confirmed stock and fiscal periods. Option volumes refer to the selected expiration.

For local development with a market API already running, `python -m uvicorn backend.app.assistant.dev:app --host 127.0.0.1 --port 8011` runs the assistant against the same backend configuration. Setting `ASSISTANT_DEV_URL=http://127.0.0.1:8011` in `frontend/.env.development.local` lets Vite use it while the primary API lacks stock reports.

The assistant backend lives in `backend/app/assistant`. React views, voice adapters and the conversation controller live in `frontend/src/components/Assistant`. A workspace can expose a reading or control through `useAssistantSurface`, using the same state and setters as its manual controls. Standard tabs, single-choice toggle groups and select menus in research views publish their enabled choices automatically. On desktop, the transcript sits beside the dashboard and moves aside when it covers a highlighted item. Ctrl+Shift+Space (Cmd+Shift+Space on macOS) opens it from the keyboard.
