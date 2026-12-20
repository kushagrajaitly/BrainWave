# Documentation

Where to find things in this repository.

| I want to | Read |
| --- | --- |
| Understand what BrainWave is and run it | [README.md](../README.md) |
| See how a question becomes a lesson, and which file does what | [ARCHITECTURE.md](ARCHITECTURE.md) |
| See what changed in each version | [CHANGELOG.md](../CHANGELOG.md) |
| Know why the product works the way it does | [BrainWave-Decisions.md](../BrainWave-Decisions.md) |
| Run the browser checks with scripted replies | [qa/README.md](../qa/README.md) |
| Read the QA report for version 0.7 | [BrainWave-V0.7-QA.pdf](../BrainWave-V0.7-QA.pdf) |

## Screenshots

The images used by the main README live in `images/`.

| File | Shows |
| --- | --- |
| `images/home.gif` | The landing page, with the octahedron turning behind the headline |
| `images/lesson-clarify.jpg` | A lesson with a diagram beside the Clarify side chat. It uses scripted replies, not live AI output |

## Before you edit

[BrainWave-Decisions.md](../BrainWave-Decisions.md) is the product brief and acceptance checklist. Read it first. The product stays at version 0.7.5 unless its owner asks for another release. Record decisions and exceptions there, and run `npm test` after a change.
