# BrainWave V0.6 — local visual learning prototype

BrainWave uses a free-tier Groq API, local course retrieval and a browser-based rendering engine. The homepage is deliberately minimal: a large headline, chat bar and resource bar. Start a conversation to reveal the chat controls. This is a **local beta**, not a certified error-free or internet-hosted release.

## Start on Windows
1. Close the old BrainWave command window (Ctrl+C). Extract this ZIP to a **new** folder.
2. If you want your existing key and course files, copy `.env.local` and `resources/` from V0.5 into the new folder. Do not copy `node_modules`. Otherwise, leave the new folder as-is. Never share the key or private resources with friends.
3. Double-click `Start.bat`. Node.js 22+ is required. If the key file does not exist, Notepad opens it; put your own key after `GROQ_API_KEY=`. The first launch uses npm to install PDF parsing and, where supported, local semantic search. Internet access is needed for initial setup and live Groq responses. Visit http://127.0.0.1:3000 if the browser does not open.
4. Drop your course folder into the resource bar, or click the bar to create/select a course and add files. Wait for indexing. Start asking questions.

If the page says the API key is missing, open `.env.local`, enter the key, save it, and refresh. If port 3000 is occupied, stop the earlier version. The application does not change your Groq billing settings.

## Try these prompts
- Teach Module 4 for my compre from scratch in 20 minutes. Use the relevant PYQs, graphs and a guided numerical.
- What's the difference between Ericsson cycle and Diesel cycle? Use a short comparison table and a diagram.
- Plot the cold-air-standard Otto efficiency against compression ratio; let me adjust the ratio with a slider and mark the selected point.
- Calculate the mass of air in a 500 cm³ cylinder at 100 kPa and 300 K with R = 0.287 kJ/(kg K). Show the formula and units.
- Teach Laplace transforms with one example and a practice question.

These are test suggestions, not guaranteed model outputs. When the model emits a supported visual specification it is rendered in the chat. It can also respond with ordinary formatted notes. Interactive sliders and pre-generated practice use local calculations; asking the tutor a new question uses Groq.

## V0.6 changes
- **Formatted study material:** headings, lists, bold, inline code, quotes, Markdown tables with horizontal scrolling, and LaTeX equations rendered by bundled MathJax SVG. Display equations have a subtle blue formula card. Raw HTML is displayed as text. No CDN is required for the visual renderer.
- **Visual engine:** the model emits a bounded JSON object in a `brainwave` code fence; `public/visuals.js` draws SVG graphs and diagrams, expression-based graphs, points, labels, graph markers, and reusable sliders. Guided practice supports numeric tolerance, choices, hints, solutions and restart. Visuals may be schematic; the model supplies their scientific content. Malformed blocks fall back to a readable message. The renderer does not execute generated code.
- **Exam weightage:** the first compact card in a study request shows reconciled historical marks share when available, subtopics, Low/Medium/High/Very High ratings and coverage. Ratings use matched-paper frequency (under 25%, 25–<50%, 50–<75%, 75–100%); fewer than two parsed papers, unmatched topics or mixed exams are labeled Unknown. Shared question marks count only once toward a module total. Expand Evidence & limitations for details. No fabricated percentage when totals do not reconcile. Ratings are heuristic historical evidence, not predictions. A simple comparison/doubt does not receive an unnecessary exam card; a continuation does not repeat the card.
- **RAG fixes:** separate comparison/multi-topic searches, allocate context across named topics, prioritize distinctive terms, recognize `tb` filenames and topic-wise lecture filenames, preserve page references, exclude irrelevant exam papers for ordinary comparisons, include course scope, and retain keyword fallback. Query decomposition and exam classification remain heuristic. Local semantic retrieval uses MiniLM when available. Selected passages, not the original PDFs, are sent to Groq.
- **Numerical accuracy:** retained local bounded calculator and native tool calling. It can evaluate arithmetic and dependent steps, but does not automatically select or verify equations, physical assumptions, units or every model answer. Guided practice uses model-specified answer keys. Verify important numerical answers independently.
- **Reliability:** retained token budgeting, limited automatic continuation and temporary quota retries. The browser renders text during streaming and finalizes math and visual cards when the response ends. Sources and calculation details are collapsed below the answer.

## Resource support and privacy
PDF/DOCX/PPTX/TXT/MD/CSV, up to 100 MB each. Originals and indexes stay in `resources/`. Text extraction does not interpret scanned PDF images, handwritten notes or original embedded diagrams; no OCR is bundled. Some equations and paper formats may parse poorly. `pdf-parse` is the normal PDF parser; Poppler `pdftotext` is a fallback if installed. JSZip is bundled for Office import. MiniLM weights may download on first use; if unavailable, keyword search still works. Your API key is read by the local backend and is never included in browser responses. The free tier has quotas and provider terms; only upload materials you are allowed to process. Do not share your `.env.local`, resource folder or real test logs with others.

## Tests and release status
`npm test` runs 34 backend tests. The authoring environment passed all 34, including actual Office XML imports and PDF extraction via Poppler fallback. `qa/run_qa.py` runs 133 browser scenarios using production rendering and UI code with a local test transport and deterministic mock model; 133/133 passed. QA creates synthetic course handouts, textbook pages, PYQs and mixed-file fixtures in temporary folders. It does not need a live API key. To repeat it, install Python playwright, reportlab, python-docx, python-pptx and a Chromium browser, set `CHROMIUM` to its executable path if different, and run `python qa/run_qa.py` (optional QA only, not necessary for normal use). Test results are in `qa/evidence/`.

The development environment could not download npm dependencies (DNS blocked) or call live Groq, and direct browser navigation was blocked by policy. Browser DOM and interaction tests ran in a local offline harness connected to the actual Node HTTP server through a test transport; direct browser network streaming and Windows-specific PDF/MiniLM installation still need live validation. No real BITS exam papers were used in the automated suite. The release is intended for a controlled friend trial, not public hosting. For deployment add authentication, per-user course storage/access control, request and upload limits, secret management, quota controls, and production hosting configuration. The current server intentionally listens on loopback and does not expose itself publicly.

## Files
`server.js` = local HTTP/API gateway; `resources.js`, `rag.js`, `exam.js`, `budget.js` = knowledge and context pipeline; `teaching-prompt.txt` = teaching/visual protocol; `calculator.js` = bounded math evaluator shared by backend and browser; `public/render.js` = safe DOM study formatter; `public/visuals.js` = visual/interactivity engine; `public/style.css` = theme; `public/vendor/mathjax.js` and `vendor/jszip.js` = third-party libraries. Third-party licenses are in `vendor/`. The repository excludes API keys, resources and dependency folders.
