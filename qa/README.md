# QA tools

Browser checks that run without a live AI model, an API key or a network connection.

| File | Purpose |
| --- | --- |
| `mock-server.js` | Starts BrainWave with scripted model replies. It uses a placeholder key and a temporary empty library, and removes the library when it stops. `Start.bat` never uses it |
| `sidechat.py` | A [Playwright](https://playwright.dev/python/) script that checks the Clarify side chat: selecting text, attaching it to a question, follow-ups and a phone-width layout |

## Run the mock server

```powershell
node qa/mock-server.js
```

It prints `QA ready` and listens on `127.0.0.1:3217`. Set `QA_PORT` to use another port. Typing `QA-all` in the chat returns a sample lesson with a table, an equation, a diagram, a graph, a simulation and practice questions. `QA-bad` returns unsafe markup to confirm the page ignores it. `QA-calc` exercises the local calculator.

## Run the Clarify check

`sidechat.py` opens `http://127.0.0.1:3000`, so it expects a BrainWave server on port 3000, and it answers model calls itself. It needs Python with Playwright and Chromium:

```powershell
pip install playwright
playwright install chromium
python qa/sidechat.py
```

## What these checks do not cover

Every reply is scripted. They test the page, not the quality of live lessons. Live Groq output, native Windows behaviour and touch screens still need manual checks. See the open checks in [BrainWave-Decisions.md](../BrainWave-Decisions.md).
