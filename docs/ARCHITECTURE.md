# Architecture

BrainWave is a Node.js server and a plain JavaScript web page. It has no build step. The server listens on `127.0.0.1:3000`, so only your own computer can reach it.

## What happens when you ask a question

1. `intent.js` and `rag.js` work out the topics in the question.
2. `rag.js` ranks passages from the selected course. `fluid.js` adds the first prepared course's own rules, such as telling apart look-alike situations that need different treatment.
3. `exam.js` and `fluid.js` collect past-paper evidence for the topic.
4. `budget.js` trims the material to fit the model's limits.
5. `server.js` sends the prompt to Groq and runs `calculator.js` when the model asks for a calculation.
6. `public/render.js` formats the answer, and `public/visuals.js` draws graphs, diagrams, simulations and practice questions.

## Files

| File | Purpose |
| --- | --- |
| `server.js` | Web server, model calls and streaming |
| `resources.js` | Course storage, file import and text extraction |
| `rag.js` | Topic splitting, ranking and optional semantic search |
| `planner.js` | Optional AI query planning, off by default |
| `budget.js` | Approximate token budgeting |
| `calculator.js` | Local arithmetic for the model and the page |
| `exam.js` | General past-paper parsing |
| `fluid.js` | The first prepared course: modules, topics and question map |
| `inventory.json` | File names and hashes that link questions to papers |
| `teaching-prompt.txt` | Instructions for the tutor |
| `public/app.js` | Chat, controls and settings |
| `public/lesson.js` | Personalization, priority labels and Clarify |
| `public/octahedron.js` | Home page shape and BrainWave AI icon |
| `qa/` | Mock server and browser checks |

## What stays off GitHub

| Not uploaded | Why |
| --- | --- |
| `.env.local` | Holds the Groq API key |
| `resources/` | Textbook, course files and extracted text |
| `figures/` | Page images from past papers |
| `node_modules/` | Reinstalled by `Start.bat` |

Google Drive file IDs are removed from the copies of `inventory.json` in this repository. The app does not need them to run.

GitHub is therefore not a backup of the course library. Keep a separate copy of `resources/` and `figures/`.
