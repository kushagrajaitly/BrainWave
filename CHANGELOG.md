# Changelog

What changed in each version of BrainWave, newest first. Versions 0.2 and 0.4 have no saved copy here, so they are not in this repository.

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
