<div align="center">

# BrainWave

**An AI study assistant that already knows your course and focuses on what the exam actually asks.**

![Version](https://img.shields.io/badge/version-0.8.0-a9c7f5)
![Status](https://img.shields.io/badge/status-private_beta-30333e)
![Node](https://img.shields.io/badge/node-22%2B-3c873a)
[![Tests](https://github.com/kushagrajaitly/BrainWave/actions/workflows/test.yml/badge.svg)](https://github.com/kushagrajaitly/BrainWave/actions/workflows/test.yml)

[Features](#features) · [Tech](#tech) · [How it works](#how-it-works) · [Run it](#run-it) · [Changelog](CHANGELOG.md) · [Roadmap](#roadmap)

<img src="docs/images/home.gif" alt="The BrainWave home screen with a wireframe octahedron slowly turning behind the headline Let's start studying" width="820">

</div>

## Why BrainWave

A student with a few hours before an exam rarely has time to read the whole textbook, find the right past papers and write a careful prompt. BrainWave removes all of that. The course material is already inside it, so you name a topic and it teaches it, spending the most time where past exams spend the most marks.

It is being built first for students at BITS Pilani, one course at a time.

## Features

- **Already knows your course.** Handouts, textbooks and past papers are prepared ahead of time. There is nothing to upload and no long prompt to write. BrainWave finds the right passages for your question and names the file and page it used.
- **Knows what the exam asks.** Topic importance comes from past exam papers and is shown as Low, Medium, High or Very High beside each heading. Tap a rating to see the papers and questions behind it. These are estimates from past papers, not predictions.
- **Reads diagrams and graphs.** Add or paste a picture of a question. It is shrunk in the browser, sent with the question and not saved by BrainWave.
- **Clarify.** Select a sentence or tap a formula to ask about it in a side chat, without losing your place in the lesson.
- **Lessons you can read and try.** Formatted equations, tables, graphs, diagrams, sliders and practice questions with hidden hints and solutions.
- **Checked arithmetic.** The AI hands calculations to a built-in calculator, gets the results back, and then writes the explanation.
- **Teaches the way you learn.** A few optional questions, such as which exam you are preparing for and where you usually get stuck, shape the lesson.
- **Keeps going when a free limit runs out.** GLM 5.3 answers first, then Particle-1, Nemotron Super VL and GPT-OSS.

<div align="center">
<img src="docs/images/lesson-clarify.jpg" alt="A lesson with a boxed equation and a process diagram on the left, and the Clarify side chat on the right answering a question about the equation" width="860">
<br><sub>Tap a formula and Clarify opens beside the lesson with a short answer. This screenshot is from version 0.7.5 and uses scripted test replies, not live AI output.</sub>
</div>

## Tech

| Part | Choice |
| --- | --- |
| Interface | Plain JavaScript, HTML and CSS, with MathJax for equations. No framework and no build step |
| Server | One Node.js function on Vercel, streaming its replies |
| Search | Keyword ranking (BM25) written in SQL, with a second ranking step in JavaScript |
| Database | Supabase Postgres, closed to the public with row level security |
| AI | Free models on OpenRouter, with Groq as the backup. Google Gemini reads pictures |
| Tests | Node's built-in test runner, with a real Postgres running in memory |

The app has one runtime dependency, `pdf-parse`, plus bundled copies of MathJax and JSZip.

## How it works

```mermaid
flowchart LR
    F[Course files on the owner's laptop] -->|text only| D[(Private Supabase database)]
    Q[Question and optional picture] --> S[Vercel function]
    D -->|matching passages| S
    S --> G[GLM 5.3]
    G -.busy.-> L[Particle-1, then Nemotron Super VL]
    L -.busy.-> B[GPT-OSS on Groq]
    S <--> C[Calculator]
    S --> A[Lesson with maths and visuals]
```

Choices worth knowing about:

- **Course files cannot be opened or downloaded from the site.** Only their text is stored. The browser gets file names, page numbers and snippets of up to 160 characters.
- **Pictures in books become written descriptions** before upload, so the AI can use a figure without the image being online.
- **Long lessons survive the time limit.** Vercel stops a request at 300 seconds, so BrainWave pauses at 270 and offers a Continue button.
- **Changing AI in the middle of an answer works**, including after a calculation.

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Product decisions are in [docs/DECISIONS.md](docs/DECISIONS.md). The [docs index](docs/README.md) lists every document.

## Run it

You need [Node.js](https://nodejs.org/) 22 or newer, a free [Supabase](https://supabase.com/) project and an [OpenRouter key](https://openrouter.ai/settings/keys). A [Groq key](https://console.groq.com/keys) for the backup and a [Gemini key](https://aistudio.google.com/apikey) for pictures are optional.

1. Clone the repository and run `npm install`.
2. In the Supabase SQL Editor, run all of [`supabase/schema.sql`](supabase/schema.sql).
3. Copy `.env.example` to `.env.local` and fill it in. That file is ignored by Git.
4. Put course files in a folder called `BrainWave Upload` beside this one, with one subfolder per subject, such as `ME F212 - Fluid Mechanics/01 Textbook/`.
5. List the finished subjects in `sync/ready.json`, such as `["ME F212"]`, then run `npm run upload -- --dry-run` to preview and `npm run upload` to send.
6. Run `npm start` and open <http://127.0.0.1:3000>.

On Windows, `Upload.bat` and `Start.bat` do steps 5 and 6.

To host it, import the repository in Vercel and add the same settings there. `BW_INVITE` is optional: without it, anyone with the link can use the site and its shared free AI quota.

> [!IMPORTANT]
> No course material is in this repository. Textbooks, past papers and their text are private, so a fresh clone starts with an empty library.

## Privacy

Questions and matching passages go to a free model through OpenRouter, or to Groq, to write the answer. Some companies that run the free models may keep what is sent and train on it. Pictures go to Google Gemini, which turns them into text. On Gemini's free plan, [Google may use them to improve its products and people may review them](https://ai.google.dev/gemini-api/terms). The site tells students this and asks them to leave out personal details.

## Tests

```powershell
npm test
```

The AI replies in the tests are simulated, so they check the app and not how good live lessons are. Tests that need the private Fluid Mechanics files are skipped on a fresh clone.

## Version history

| Version | What it added |
| --- | --- |
| **0.8.0** | BrainWave moves online. Gemini becomes the main AI, with Groq as the backup, and can read pictures of diagrams and graphs. Course text moves to a private database |
| **0.7.5** | A new dark design. A wireframe octahedron turns behind the home page and spins while the AI thinks |
| **0.7.2** | Clarify becomes one continuous side chat. Priority labels sit next to every heading |
| **0.7.1** | Personalization moves into the chat. Tap any formula to ask about it |
| **0.7.0** | The first fully prepared course, with exam evidence from three years of Compre papers: 23 questions and 260 marks |
| **0.6.0** | Formatted equations, graphs, diagrams, sliders and guided practice |
| **0.5.0** | Exam-first teaching and a built-in calculator |
| **0.3.0** | Renamed from Study Chat to BrainWave. Long answers continue automatically |
| **0.1.0** | The first prototype: a chat with streamed answers |

Versions up to 0.7.5 ran only on a local computer. Each has its own tag, so you can browse the code as it was. See the [changelog](CHANGELOG.md) for details.

## Roadmap

- [ ] Finish preparing all five subjects: Fluid Mechanics, Mechanics of Solids, Mathematics III, Materials Science and Applied Thermodynamics
- [ ] Run a small private beta with students
- [ ] Test live lessons for accuracy, units and teaching quality
- [ ] Stop the model from stating exam percentages that the papers do not support
- [ ] Map past papers by type of numerical question, not only by topic

## Limitations

BrainWave is an early beta. Search can miss material, scanned pages may not be readable, and AI answers can be wrong. Check important results against your textbook.

## License

No open-source license has been chosen yet, so all rights are reserved. Bundled libraries and fonts keep their own licenses, found in `lib/vendor/`, `public/vendor/` and `public/fonts/`.
