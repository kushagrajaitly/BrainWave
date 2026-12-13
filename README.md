# Study Chat v0.1

A local, dependency-free Node.js chat prototype for testing Groq text responses. No hosting or npm install needed. Node.js 22 or newer is recommended.

## Windows quick start
1. Install Node.js LTS from https://nodejs.org/ if you don't already have Node.js 22+.
2. Extract the ZIP to a folder on your computer. Double-click `Start.bat` inside the extracted folder.
3. On the first run Notepad opens `.env.local`. Paste your existing Groq API key immediately after `GROQ_API_KEY=`, save, and close Notepad. (If editing later, open this file directly.) Do not share this file or paste the key into chat.
4. The browser opens at http://127.0.0.1:3000. Leave the terminal window running. Ctrl+C stops the server. If the browser does not open automatically, visit the address manually.

Alternatively: copy `.env.example` to `.env.local`, add the key, then run `node server.js` from the project folder and open the address above.

## What works
- Multi-turn text chat and streamed visible answer text.
- GPT-OSS 120B (default) or GPT-OSS 20B, subject to Groq availability.
- Stop generation and reset conversation. Conversation history is held in browser memory and is cleared on reload; incomplete turns are not included in follow-up context.
- Edit `teaching-prompt.txt` to experiment with tutor behavior; changes are loaded on every request.
- API key is read by the local server, never sent to the browser. The server listens on loopback only, not the public internet.

## GitHub
Create a private repository from the extracted folder in GitHub Desktop, then commit the starter files. `.gitignore` excludes `.env.local` and resources. Verify that the key file is not staged before committing. If a key is exposed, revoke and replace it immediately. Do not upload textbooks or private academic resources without permission.

## Limits
This is deliberately text-only: no RAG, PDF uploads, rendered mathematics, illustrations, graphs, account system, or persistent chat history yet. Actual inference runs on Groq and requires internet access. The project does not enable paid billing; check your Groq account's quota and billing settings. Groq may charge for usage on paid accounts. Each new message resends conversation history, so long chats use more tokens. The completion cap is 4096 tokens including reasoning where applicable. The model selector can be used to compare responses and quotas; availability varies by account. The local status indicator only checks whether a key is configured, not whether Groq accepts it.

## Testing
Run `npm test` (or `node --test server.test.js`) for local mocked API tests. The mock verifies request/stream handling, not live model quality or account access. No real key is included. API documentation: https://console.groq.com/docs/text-chat
