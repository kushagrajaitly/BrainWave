<div align="center">

# BrainWave

**An AI study assistant that teaches from your own course material and focuses on what the exam actually asks.**

![Version](https://img.shields.io/badge/version-0.7.5-a9c7f5)
![Status](https://img.shields.io/badge/status-local_beta-30333e)
![Node](https://img.shields.io/badge/node-22%2B-3c873a)
![Platform](https://img.shields.io/badge/platform-Windows-30333e)

[Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Changelog](CHANGELOG.md) · [Roadmap](#roadmap)

<img src="docs/images/home.png" alt="BrainWave home screen with the headline Let's start studying" width="820">

</div>

## Why BrainWave

A student with a few hours before an exam rarely has time to read the whole textbook, find the right past papers and write a careful prompt. BrainWave keeps the course material in one place, looks up the relevant pages for each question, and teaches the topic with past exam papers in mind.

It is being built first for students at BITS Pilani, starting with Fluid Mechanics.

## Features

- **Answers from your course.** Import PDF, DOCX, PPTX, TXT, Markdown or CSV files. BrainWave finds relevant passages and shows its sources.
- **Exam evidence.** For Fluid Mechanics, topic importance comes from three past papers (2022 to 2024, 260 marks in total). You can open the evidence behind a rating. Topic shares are estimates, not predictions.
- **Clarify.** Select a sentence or click a formula to ask about it in a side chat, without losing your place in the lesson.
- **Lessons you can read and try.** Formatted equations, tables, graphs, diagrams, sliders and practice questions with hidden hints and solutions.
- **Local calculator.** The model can hand arithmetic to a calculator on your computer.
- **Sources only mode.** Search your course without an API key or an AI call.

<div align="center">
<img src="docs/images/lesson.jpg" alt="A lesson on the Otto cycle with a table and a boxed equation" width="720">
<br><sub>The lesson view. This screenshot uses a scripted test reply, not live AI output.</sub>
</div>

## Quick start

You need Windows and [Node.js](https://nodejs.org/) 22 or newer.

1. Download or clone this repository.
2. Double-click **`Start.bat`**. The first run installs the dependencies.
3. When Notepad opens, paste your own [Groq](https://console.groq.com/) API key after `GROQ_API_KEY=`, then save and close.
4. Open <http://127.0.0.1:3000> if the browser does not open by itself.
5. Choose **Add course resources** and import your files.

To search without a key, run **`Search offline.bat`** instead.

> [!IMPORTANT]
> Course files are not in this repository. Textbooks, past papers and their extracted text stay on your own computer, and so does your API key. A fresh clone starts with an empty library.

## How it works

```mermaid
flowchart LR
    Q[Your question] --> S[Split into topics]
    S --> R[Search course files]
    S --> E[Look up exam evidence]
    R --> P[Build the prompt]
    E --> P
    P --> M[Groq model]
    M <--> C[Local calculator]
    M --> L[Lesson with maths and visuals]
```

The server runs on your computer. When you ask for a lesson, your question, recent chat, preferences and the selected excerpts are sent to Groq. The original files are not.

| Part | Files |
| --- | --- |
| Server and model calls | `server.js`, `planner.js`, `budget.js` |
| Course import and search | `resources.js`, `rag.js`, `intent.js` |
| Exam evidence | `exam.js`, `fluid.js` |
| Teaching instructions | `teaching-prompt.txt` |
| Interface | `public/` |

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Product decisions are recorded in [BrainWave-Decisions.md](BrainWave-Decisions.md). The [docs index](docs/README.md) lists every document in this repository.

## Tests

```powershell
npm test
```

V0.7.5 passes all 102 tests with the private Fluid Mechanics library in place. On a fresh clone, 34 checks pass and `fluid.test.js` fails, because it reads that library. This was confirmed on 20 December 2026.

The tests use simulated AI replies. They do not measure how good live lessons are. For browser checks with scripted replies, see [qa/README.md](qa/README.md).

## Version history

| Version | Highlight |
| --- | --- |
| **0.7.5** | New dark design and octahedron animation |
| **0.7.2** | One continuous Clarify chat, priority labels beside headings |
| **0.7.1** | Questions inside the chat, clickable formulas |
| **0.7.0** | Fluid Mechanics library and exam evidence |
| **0.6.0** | Formatted maths, graphs, diagrams and practice |
| **0.5.0** | Exam-first teaching and a local calculator |
| **0.3.0** | Course files and better handling of API limits |
| **0.1.0** | First chat prototype, then called Study Chat |

See the [changelog](CHANGELOG.md) for details. Each version has its own tag, so you can browse the code as it was.

## Roadmap

- [ ] Stop the model from stating exam percentages that the papers do not support
- [ ] Map past papers by type of numerical question, not only by topic
- [ ] Test live lessons for accuracy, units and teaching quality
- [ ] Add Mathematics III, Mechanics of Solids, Materials Science and Applied Thermodynamics
- [ ] Run a small private beta with students

## Limitations

BrainWave is an early local beta. Search can miss material, scanned pages may not be readable, and AI answers can be wrong. Check important results against your textbook.

## License

No open-source license has been chosen yet, so all rights are reserved. Bundled libraries and fonts keep their own licenses, found in `vendor/` and `public/fonts/`.
