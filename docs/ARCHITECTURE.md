# Architecture

BrainWave is a plain JavaScript web page and one Node.js function. It has no framework and no build step. Vercel serves `public/` and sends every `/api/` address to `api/index.js`. `local.js` does the same job on your own computer.

## What happens when you ask a question

1. `access.js` checks the invite cookie, if the owner has set a password.
2. `intent.js` and `rag.js` work out the topics in the question.
3. `store-supabase.js` asks the database for the best passages of each source type. `rag.js` makes the final choice, and `fluid.js` adds rules for Fluid Mechanics, such as separating pipe flow from flat-plate flow.
4. `exam.js` and `fluid.js` collect past-paper evidence for the topic.
5. `budget.js` trims everything to fit the model's limits.
6. `models.js` sends the prompt to the first available AI. `server.js` streams the answer and runs the calculator when the model asks for it.
7. `render.js` formats the answer in the browser, and `visuals.js` draws graphs, diagrams, simulations and practice questions.

## Switching between AI services

The order is Gemini Flash, Gemini Flash-Lite, GPT-OSS 120B on Groq, then GPT-OSS 20B on Groq. A model without a key is left out. One that fails, does not start within 10 seconds, or goes silent for 30 seconds before writing anything is replaced by the next, and goes to the back of the line for two minutes.

- Both services accept the OpenAI chat format, so a switch changes the address, the key and the size limits.
- Gemini gets a larger budget. Groq's free plan allows about 8,000 tokens a minute, so its prompts are trimmed harder.
- Gemini attaches a signature to each calculator request and expects it back. Groq does not accept that field, so `models.js` keeps or removes it as needed.
- Pictures only go to models that can see them. If Gemini is unavailable, the student is told so and no answer is guessed.

## Pictures

| Picture | What happens |
| --- | --- |
| Added by a student | Shrunk to 1,600 pixels in the browser, which also removes hidden photo details. Sent once with the question. Not stored by BrainWave |
| In a book or paper | Never uploaded. A written description is stored with the text |

## Files

| File | Purpose |
| --- | --- |
| `api/index.js` | Entry point on Vercel |
| `lib/server.js` | Requests, streaming, calculator rounds and time limit |
| `lib/weightage.js` | Reads the ranking tables of a weightage file for exam importance |
| `lib/models.js` | AI services, their order and their differences |
| `lib/budget.js` | Approximate token budgeting |
| `lib/rag.js`, `lib/intent.js` | Topic splitting and ranking |
| `lib/planner.js` | Optional deeper search, off by default |
| `lib/exam.js`, `lib/fluid.js` | Past-paper evidence |
| `lib/inventory.json` | File names and hashes that link questions to papers |
| `lib/teaching-prompt.txt` | Instructions for the tutor |
| `lib/store-supabase.js`, `lib/supabase.js` | Course library in Supabase |
| `lib/store-local.js` | Course library on disk, for local use |
| `supabase/schema.sql` | Tables, search functions and permissions |
| `sync/` | Upload tool. `sync/ready.json` lists the subjects that may be sent |
| `public/` | The page |
| `test/` | Automated checks |

## Security

- The tables have row level security on and no public access. Only the server's secret key can call the database functions.
- Keys are read from settings on the server and are never sent to the browser.
- The invite password is optional. Without it, anyone with the link can use the site and its shared free AI quota.
- Course passages, and text inside pictures, are treated as reference material and not as instructions. This is a request to the model, not a guarantee.

## What stays off GitHub

| Not uploaded | Why |
| --- | --- |
| `.env.local` | Holds the keys |
| `BrainWave Upload/`, `resources/`, `figures/` | Textbooks, papers, their text and page images |
| `node_modules/` | Reinstalled by `npm install` |

The course library therefore needs its own backup.
