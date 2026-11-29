# Trading Dashboard

Full-stack trading dashboard application with Python backend and React frontend.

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

On **Events & news**, ask “What important news and events should I track today?” The assistant uses the dashboard calendar and published headlines, with dates in US Eastern time. “Open NVIDIA stock” opens the stock overview. On a stock page, “Which strategy should I apply?” compares historical return, drawdown and trade counts on the same chart window. “Apply it” applies the identified candidate when the comparison supports one.

Open **Voice settings** in the assistant or its floating control to preview a reply voice and save it to your account. The picker lists voices available on the current device and any voices configured for the speech provider. Voice chat, read-aloud and individual reply playback use the saved choice. A different device can use its available default if the saved voice is missing.

By default, speech recognition and playback use the browser’s speech services. To use a provider with audio support, set `ASSISTANT_TRANSCRIPTION_MODEL` for `/audio/transcriptions` or `ASSISTANT_SPEECH_MODEL` and `ASSISTANT_VOICE` for `/audio/speech`. Set `ASSISTANT_VOICES` to a comma-separated list of additional voice IDs supported by that model. FastAPI forwards recordings in memory. The backend stores voice preferences, conversation text and results per account.

The assistant backend lives in `backend/app/assistant`. React views, voice adapters and the conversation controller live in `frontend/src/components/Assistant`. A workspace can expose a reading or control through `useAssistantSurface`, using the same state and setters as its manual controls. Standard tabs, single-choice toggle groups and select menus in research views publish their enabled choices automatically. On a desktop, the assistant stays open alongside the dashboard. Ctrl+Shift+Space (Cmd+Shift+Space on macOS) opens it from the keyboard.
