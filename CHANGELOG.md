# Changelog

What changed in each version of BrainWave, newest first. Versions 0.2 and 0.4 have no saved copy here, so they are not in this repository.

## Unreleased

### Added
- A private page for testing a new diagram engine, switched off unless `BW_DIAGRAM_LAB` is set. It never opens on the live site, and lessons do not use it.

### Changed
- Answers no longer show the retrieved source excerpts, the calculation results or source marks such as "[S2]". The course search and the calculation checks still run.
- Before each new lesson, BrainWave asks three questions about that topic. It no longer reuses old answers or assumes Compre.
- Answers appear block by block while they are written, and Clarify answers sentence by sentence. Clarify opens with a short slide.
- New AI models. GLM 5.3 answers first, then Particle-1 and Nemotron Super VL, all free through OpenRouter, then GPT-OSS on Groq. A Clarify question goes to GPT-OSS first.
- Gemini Flash-Lite now only turns pictures into text, and the main AI answers from that text. Students can open the text under the answer to check it.
- The privacy note says where questions and pictures go.

### Fixed
- "Chapter 2" now means the textbook chapter and is matched to the module that teaches it, so its weightage and course material show up.
- A calculator request that an AI writes as text is now run instead of shown, and the lesson carries on when no calculations are left.
- Leftover weightage marks such as "[S0 patterns]" no longer show.
- The AI is told not to combine shares or overstate how often a topic was asked, and answer tables wrap to fit a phone.
- Marks, percentages and exam importance now come only from each subject's precomputed weightage file. Gemini gets the whole file. Groq has less room, so it gets complete rankings and the asked topic, and is told what is missing.
- The source mark of the weightage file no longer fills ranking tables. The file is still named under the answer.
- Weightage appears as a ranked table with every module or matching topic, its average share and how many papers asked it.
- BrainWave no longer estimates importance from past papers. Quizzes and subjects without a weightage file show no numbers.
- Clarify no longer stops with an error on numerical questions. If an AI keeps misusing the calculator, the next one takes over.
- A backup AI takes over after 10 seconds without a reply, instead of 30.

## 0.8.0 (28 December 2026)

BrainWave becomes a website. Earlier versions ran only on a local computer.

### Added
- Gemini Flash as the main AI. If it is busy or out of free quota, Gemini Flash-Lite takes over, then Groq, even in the middle of an answer.
- Pictures: add or paste a diagram, graph or question. Pictures go to Gemini only and are not saved by BrainWave.
- Weightage files, which summarise past-paper marks for a subject, are searched first for exam questions.
- Continue button when a long lesson reaches the hosting time limit.
- Optional invite password. Without one, the site is open to anyone with the link.
- Upload tool that keeps the private database in step with a folder. It sends finished subjects only, and skips a scan when its converted text sits beside it.
- Automatic tests on every push.

### Changed
- Runs as one Vercel function with a private Supabase database, instead of a server on your own computer.
- The browser receives file names, page numbers and short snippets. Course files, page images and full passages are no longer reachable.
- A plain notice explains what is sent to Google and Groq.

### Removed
- Importing files in the browser and semantic search. Both remain in the 0.7.5 tag.

## 0.7.5 (19 December 2026)

### Added
- Wireframe octahedron behind the home page. It shrinks into the BrainWave AI icon when a chat starts, and turns while the AI is thinking.
- Hanken Grotesk font, bundled so every device looks the same.
- **Try again** on a failed reply, with the reason shown.

### Changed
- New permanently dark design in charcoal grey with touches of blue.
- Personalization questions appear together in one card. All are optional.
- Diagrams, graphs and simulations sit directly on the page. Only practice questions use a card.
- Settings now start with learning preferences and exam coverage.

Teaching, search and Clarify logic are the same as in 0.7.2.

## 0.7.2 (18 December 2026)

### Added
- Priority labels beside topic headings, with the exam evidence one tap away.
- Raised-hand button in the message box that opens Clarify without selecting text.
- Product decision record in `BrainWave-Decisions.md`.

### Changed
- Clarify is one continuous side chat next to the lesson. Selected text and formulas attach to your next message.
- Redesigned message box.

This folder's `package.json` still says 0.7.0. The code is the 0.7.2 build.

## 0.7.1 (18 December 2026)

### Added
- Personalization questions inside the chat, with a skip option.
- Click a formula to ask about it in Clarify.

### Changed
- Answers appear in animated groups after they are generated.

## 0.7.0 (18 December 2026)

### Added
- Fluid Mechanics as the first prepared course.
- Exam evidence from the 2022, 2023 and 2024 Compre papers: 23 questions and 260 marks.
- Search that tells similar situations apart, such as pipe flow and flow over a flat plate.
- **Sources only** mode and `Search offline.bat`, which need no API key.
- Clarify, saved preferences, usage counter and exam coverage.

## 0.6.0 (13 December 2026)

### Added
- Formatted headings, tables and equations.
- Graphs, diagrams, sliders and guided practice.
- Exam weightage card with Low to Very High ratings.

### Fixed
- Search for comparisons and questions that cover several topics.

## 0.5.0 (13 December 2026)

### Added
- Exam-first teaching based on detected past-paper marks.
- Local calculator that the model can call for worked numericals.

### Changed
- Home page reduced to a headline, message box and resource bar.

Local semantic search, with keyword search as a fallback, is also in this build. It came from 0.4.

## 0.3.0 (13 December 2026)

### Added
- Token budgeting, automatic continuation of long answers and retries when the API limit is reached.

### Changed
- Renamed from Study Chat to BrainWave.

Course libraries, file import and keyword search are also in this build. They came from 0.2.

## 0.1.0 (13 December 2026)

### Added
- First local chat prototype, called Study Chat, with streamed answers from two Groq models.
