# Prism – Visual Learning Copilot

Photograph a page. Learn it three ways.

Prism turns a photo of a diagram, a board or a page of notes into:

- **Simulate** – an interactive physics simulation you can play with and predict against.
- **Listen** – a layered, fact-checked description that can be read aloud.
- **Revise** – notes, flashcards and a quiz, scheduled with spaced repetition.

A vision model reads the image, but it never gets the last word. Every result is checked by something that is not a model.

> To run the project, see [instructions.md](instructions.md).

---

## Features

| Feature | What it does |
| --- | --- |
| Simulations | Block on an incline, simple pendulum, projectile, spring and mass, Atwood machine |
| Verification | Each simulation is compared with the textbook equation solved separately in SymPy; shown as **Verified** only when they agree |
| Study pack | Clear notes, flashcards, a short quiz, SM-2 spaced repetition |
| Accessibility | Layer-by-layer description, read aloud, spoken maths from fixed rules, claims checked against the image |
| Study chatbot | Answers only from your uploaded image and your memory, with citations and refusals for anything else |
| Progress | What you reviewed, what you find hard, how Prism adapted |
| Try an example | Six built-in sample diagrams so you can test without a photo |
| Camera | "Take a photo" button on phones; large photos are shrunk before upload |
| Accuracy page | A labelled test set and the scores, including the misses |

## How it works

```
Photo -> Perceive -> Route -> Learn (simulate / listen / revise) -> Check -> Remember
```

1. The **perception agent** reads the image into a structured scene.
2. The **router** suggests the most useful view.
3. The **modules** work from the same image.
4. **Verifiers** check the output: SymPy for physics, rules for spoken maths, a second pass for descriptions.
5. **Adaptive memory** (SQLite) records wrong predictions and missed cards, and feeds the Progress tab.

If a value is not in the image, Prism asks you for it. It never invents one.

## Tech stack

| Part | Technology |
| --- | --- |
| Website | Next.js (App Router), React 19, TypeScript, Tailwind CSS v4 |
| Server | FastAPI, Pydantic v2, Python 3.10 |
| Verification | SymPy |
| Memory | SQLite |
| Model | Groq (development) or Claude (final), switched by one environment variable |
| Hosting | Vercel (website), Render (API) |

## Project layout

```
prism/
  apps/
    web/                 Next.js website
      app/               pages and layout
      components/        UI panels (simulations, study, chat, progress, accuracy)
      lib/               templates, physics, image helper, API client
      public/examples/   built-in example diagrams
      public/eval-results.json   accuracy results shown on the Accuracy tab
    api/                 FastAPI server
      main.py            endpoints
      agents/            perception, pipeline, chat
      providers/         Groq and Claude model access
      tools/             SM-2, physics, memory store, topics
      schemas/           typed scene models
      ratelimit.py       per-IP upload limiter
      eval/              labelled test set and eval scripts
      tests/             automated tests
```

## Accuracy

Prism is tested on images with known answers. The test measures how well it **reads images** (diagram type, numbers, and whether it asks instead of inventing). The physics is verified separately by SymPy. Results appear in the app's **Accuracy** tab. See `instructions.md` for how to run the test.

## Limitations

- Five simulation types so far. Other diagrams still get a description and a study pack.
- Clean printed diagrams are read more reliably than blurry or hand-drawn ones.
- The free model tier is slow on the first request.
- On Render's free tier a restart clears the cache and the memory database.

## Privacy

Images are processed in memory and are not stored by Prism. They are sent to the configured model provider (Groq or Anthropic) to be read, so do not upload images containing personal information. There are no user accounts.

## Author

[Your name] · [Course or competition] · November 2026
