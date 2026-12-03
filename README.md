# Study BOT

A spaced-repetition study app that runs entirely in the browser, for any subject. Drop in a study guide (PDF, Word, PowerPoint, Excel or text) and it turns the guide into quizzes, filed by topic. No account, no server, no AI service: everything happens on your own computer.

## What it does

- **Turns study guides into questions on your device.** Definitions become flashcards and multiple choice, tables become fact cards, formulas become fill-ins, and the guide's own practice questions are kept. Every topic in the guide gets at least one question, and a coverage panel shows any gaps before you save.
- **Schedules reviews** with spaced repetition (FSRS), so each card comes back right before you'd forget it, within a daily budget you set.
- **Works offline** once loaded, and installs as an app (Chrome/Edge install button, Safari › Add to Dock, or Add to Home Screen on iPhone/iPad).
- **Language-friendly:** word lists and conjugation tables become recall cards.
- **Voice answers** through the browser's speech recognition where it's available (Chrome, Edge, Safari).

## Your data

Progress is saved in your browser (`localStorage`). It doesn't sync between devices. Use **Settings › Backup** to download a backup file and load it on another computer or browser. Clearing your browser's site data erases progress, so keep a backup.

## Run it

It's a static site: one `index.html`, with no build step needed to use it.

- **GitHub Pages:** push this folder to a repository, then go to *Settings › Pages* and choose *Deploy from a branch*, `main`, `/ (root)`.
- **Locally:** `python3 -m http.server` in this folder, then open http://localhost:8000. (Opening `index.html` straight from disk works too, but offline/install support needs a web server.)

PDF reading loads pdf.js from cdnjs the first time a PDF is added. After that it's cached for offline use.

## Editing

`index.html` is the app. The file reader, the question generator and their styles live in `src/` and are inlined into `index.html` by:

```
python3 tools/build.py
```

Run it after editing anything in `src/`. It also bumps the offline cache version so visitors get the update.

| File | What it is |
| --- | --- |
| `src/sbfile.js` | Reads PDF, Word, PowerPoint, Excel and text files in the browser |
| `src/sbgen.js` | Writes questions from a study guide (no AI) |
| `src/fz.css` | Styles for the file drop zone and coverage panel |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icons/` | Install-as-app metadata |

## Optional: Claude

The same page also runs as a Claude artifact. There, a "Use Claude instead" switch can hand question writing and open-answer grading to Claude, and progress syncs through the Claude account. None of that is needed or shown when the page runs on its own.

## License

MIT. See `LICENSE`.
