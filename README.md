<div align="center">

# BrainWave

**An AI study assistant that already knows your course and focuses on what the exam actually asks.**

![Version](https://img.shields.io/badge/version-0.7.5-a9c7f5)
![Status](https://img.shields.io/badge/status-local_beta-30333e)
![Node](https://img.shields.io/badge/node-22%2B-3c873a)
![Platform](https://img.shields.io/badge/platform-Windows-30333e)

[Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Version history](#version-history) · [Roadmap](#roadmap)

<img src="docs/images/home.gif" alt="The BrainWave home screen with a wireframe octahedron slowly turning behind the headline Let's start studying" width="820">

</div>

## Why BrainWave

A student with a few hours before an exam rarely has time to read the whole textbook, find the right past papers and write a careful prompt. BrainWave removes all of that. The course material is already inside it, so you name a topic and it teaches it, spending the most time where past exams spend the most marks.

It is being built first for students at BITS Pilani, one course at a time.

## Features

- **Already knows your course.** Handouts, textbooks and past papers are built in ahead of time. There is nothing to upload and no long prompt to write. BrainWave finds the right passages for your question and shows the sources behind its answer.
- **Knows what the exam asks.** Topic importance comes from past exam papers and is shown as Low, Medium, High or Very High beside each heading. Tap a rating to see the papers and questions behind it. These are estimates from past papers, not predictions.
- **Clarify.** Select a sentence or tap a formula to ask about it in a side chat, without losing your place in the lesson.
- **Lessons you can read and try.** Formatted equations, tables, graphs, diagrams, sliders and practice questions with hidden hints and solutions.
- **Numbers you can trust.** Calculations are done by a calculator built into BrainWave, not guessed by the AI. The model hands the arithmetic over, gets exact results back, and then writes the explanation.
- **Teaches the way you learn.** A few optional questions, such as which exam you are preparing for and where you usually get stuck, shape the lesson. Skip them and teaching starts at once.

<div align="center">
<img src="docs/images/lesson-clarify.jpg" alt="A lesson with a boxed equation and a process diagram on the left, and the Clarify side chat on the right answering a question about the equation" width="860">
<br><sub>Tap a formula and Clarify opens beside the lesson with a short answer. This screenshot uses scripted test replies, not live AI output.</sub>
</div>

## Quick start

You need Windows and [Node.js](https://nodejs.org/) 22 or newer.

1. Download or clone this repository.
2. Double-click **`Start.bat`**. The first run installs the dependencies.
3. When Notepad opens, paste your own [Groq](https://console.groq.com/) API key after `GROQ_API_KEY=`, then save and close.
4. Open <http://127.0.0.1:3000> if the browser does not open by itself.
5. This repository has the app only, so the library starts empty. Choose **Add course resources** and import your own files to try it.

To search without a key, run **`Search offline.bat`** instead.

> [!IMPORTANT]
> BrainWave is designed to arrive with its course material already inside. That material is not in this repository. Textbooks, past papers and their extracted text stay private and on your own computer, and so does your API key.

## How it works

```mermaid
flowchart LR
    Q[Your question] --> S[Split into topics]
    S --> R[Search course material]
    S --> E[Look up exam evidence]
    R --> P[Build the prompt]
    E --> P
    P --> M[Groq model]
    M <--> C[Built-in calculator]
    M --> L[Lesson with maths and visuals]
```

The server runs on your computer. When you ask for a lesson, your question, recent chat, preferences and the selected excerpts are sent to Groq. The original files are not.

| Part | Files |
| --- | --- |
| Server and model calls | `server.js`, `planner.js`, `budget.js` |
| Course search | `resources.js`, `rag.js`, `intent.js` |
| Exam evidence | `exam.js`, `fluid.js` |
| Teaching instructions | `teaching-prompt.txt` |
| Interface | `public/` |

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Product decisions are recorded in [BrainWave-Decisions.md](BrainWave-Decisions.md). The [docs index](docs/README.md) lists every document in this repository.

## Version history

BrainWave went from a first chat prototype to the version below in seven days, 13 to 19 December 2026.

| Version | What it added |
| --- | --- |
| **0.7.5** | A new dark design. A wireframe octahedron turns behind the home page, shrinks into the BrainWave AI icon when you start a chat, and spins while the AI thinks. Personalization questions arrive together in one card, and a failed reply can be retried in one tap |
| **0.7.2** | Clarify becomes one continuous side chat beside the lesson. Priority labels sit next to every heading, with the exam evidence one tap away |
| **0.7.1** | Personalization moves into the chat. Tap any formula to ask about it |
| **0.7.0** | The first fully prepared course, with exam evidence from three years of Compre papers: 23 questions and 260 marks. Search learns to tell look-alike situations apart. Clarify, saved preferences and exam coverage arrive |
| **0.6.0** | Lessons come alive: formatted equations, graphs, diagrams, sliders and guided practice, plus an exam weightage card |
| **0.5.0** | Exam-first teaching based on marks found in past papers, and a built-in calculator for worked numericals |
| **0.3.0** | Renamed from Study Chat to BrainWave. Long answers continue automatically and API limits are handled gracefully |
| **0.1.0** | The first prototype: a chat with streamed answers |

See the [changelog](CHANGELOG.md) for details. Each version has its own tag, so you can browse the code as it was.

## Roadmap

- [ ] Stop the model from stating exam percentages that the papers do not support
- [ ] Map past papers by type of numerical question, not only by topic
- [ ] Test live lessons for accuracy, units and teaching quality
- [ ] Add more courses, starting with Mathematics III, Mechanics of Solids, Materials Science and Applied Thermodynamics
- [ ] Run a small private beta with students

## Limitations

BrainWave is an early local beta. Search can miss material, scanned pages may not be readable, and AI answers can be wrong. Check important results against your textbook.

## License

No open-source license has been chosen yet, so all rights are reserved. Bundled libraries and fonts keep their own licenses, found in `vendor/` and `public/fonts/`.
