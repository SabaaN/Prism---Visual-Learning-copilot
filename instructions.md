# Prism – How to start the project

These steps assume Windows, Python 3.10 and Node.js. Commands are for PowerShell or Command Prompt. The project folder is shown as `prism`; yours is `C:\Users\PC\OneDrive\Desktop\prism`.

You need **two terminals**: one for the API (server) and one for the website.

---

## 1. Prerequisites

| Tool | Version | Check |
| --- | --- | --- |
| Python | 3.10 | `python --version` |
| Node.js | 18 or newer (20 recommended) | `node --version` |
| npm | comes with Node | `npm --version` |
| A model key | Groq (free) or Anthropic (Claude) | see step 2 |

---

## 2. Set up the API (terminal 1)

```powershell
cd C:\Users\PC\OneDrive\Desktop\prism\apps\api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

If PowerShell blocks the activate script, run this once and try again:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### Environment variables

Create a file named `.env` in `apps\api` (or set the variables in your terminal). Use whichever provider you have a key for.

**Groq (development, free tier):**

```
LLM_PROVIDER=groq
GROQ_API_KEY=your-groq-key
```

**Claude (final run):**

```
LLM_PROVIDER=claude
ANTHROPIC_API_KEY=your-anthropic-key
CLAUDE_MODEL=claude-sonnet-5-5
```

Keep the variable names you already use for the key; these are the standard ones. Never commit `.env` to the repository.

Optional settings:

| Variable | Purpose | Default |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | Website addresses allowed to call the API (CORS). For local use, `http://localhost:3000` | local origins |
| `RATE_PER_MINUTE` | Image uploads allowed per minute per address | 12 |
| `RATE_PER_DAY` | Image uploads allowed per day per address | 250 |
| `PRISM_DB` | Path of the SQLite memory file | local file |

### Start the API

```powershell
uvicorn main:app --reload --port 8000
```

Check it works: open <http://localhost:8000/health> in a browser. You should see a status response.

Leave this terminal running.

---

## 3. Set up the website (terminal 2)

```powershell
cd C:\Users\PC\OneDrive\Desktop\prism\apps\web
npm install
```

Create a file named `.env.local` in `apps\web` with the API address:

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the website:

```powershell
npm run dev
```

Open <http://localhost:3000>.

---

## 4. Use it

1. Open the site and click **Upload an image**, **Take a photo** (on a phone), or pick one of the **Try an example** diagrams.
2. Wait for Prism to read the image. The first request can take up to a minute on the free model.
3. Open the views: **Simulation**, **Study pack**, **Accessibility**, **Progress**, **Chatbot**, **Accuracy**.

Tip: click each example once before a demo so the result is cached and later clicks are instant.

---

## 5. Run the checks

**API tests** (in `apps\api`, venv active):

```powershell
python -m pytest -q
```

**Website type check** (in `apps\web`):

```powershell
npx tsc --noEmit
```

**Production build** (in `apps\web`):

```powershell
npm run build
```

---

## 6. Run the accuracy test

This fills in the **Accuracy** tab. Do it after the final model is configured.

1. Make sure the API is running (step 2).
2. In a third terminal, in `apps\api` with the venv active:

   ```powershell
   python eval/make_examples.py
   python eval/run_eval.py --delay 6
   ```

   `make_examples.py` is only needed if the example images are missing. `--delay 6` keeps the run under the upload limit of 12 per minute.
3. The run writes `apps\web\public\eval-results.json`. Commit and push it so the hosted site shows the scores.

To add your own images, put them in `apps\api\eval\images\` and add one entry per image to `apps\api\eval\labels.json` (file name, correct template, the values printed on the image, and any value that is deliberately missing). Use at least 15 images, including a few blurry or hand-drawn ones.

---

## 7. Switch to Claude

On your computer, change `.env` as in step 2 and restart the API.

On the hosted site, change the environment variables on Render only (no code change):

| Variable | Value |
| --- | --- |
| `LLM_PROVIDER` | `claude` |
| `ANTHROPIC_API_KEY` | your key |
| `CLAUDE_MODEL` | `claude-sonnet-5-5` |

Render redeploys automatically after you save.

---

## 8. Deploy

Both services redeploy when you push to the repository.

**Render (API)**

- Root directory: `apps/api`
- Python version: 3.10.13
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Environment: `LLM_PROVIDER`, the matching key, `ALLOWED_ORIGINS` set to your Vercel address (no trailing slash)

**Vercel (website)**

- Root directory: `apps/web`
- Environment: `NEXT_PUBLIC_API_URL` set to your Render address
- After changing `NEXT_PUBLIC_API_URL`, **redeploy** the project, because the value is built into the site.

The Render free tier sleeps when idle, so the first request after a pause is slow. A restart clears the cache and the memory database. Open each example once before a presentation.

---

## 9. Troubleshooting

| Problem | Fix |
| --- | --- |
| "Backend offline" on the site | Check the API is running. Locally, confirm `NEXT_PUBLIC_API_URL`. Hosted, confirm `ALLOWED_ORIGINS` matches your Vercel address exactly and redeploy Vercel after changing the API address. |
| `ModuleNotFoundError` | Activate the venv (`.venv\Scripts\activate`) and run `pip install -r requirements.txt` again. |
| `npm run dev` fails | Run `npm install` again, and check `node --version`. |
| HTTP 429 | The upload limit was reached. Wait a minute, or raise `RATE_PER_MINUTE` locally. |
| HTTP 502 on upload | The model returned something unusable or hit its output limit. Try again; on Groq the limit is 1000 output tokens per minute. |
| Port already in use | Close the other program, or start the API with `--port 8001` and update `NEXT_PUBLIC_API_URL`. |
| Accuracy tab says "not run yet" | Run the accuracy test (step 6), then commit and push `eval-results.json`. |
| Memory and cache vanished on Render | Expected on the free tier after a restart. Attach a disk and set `PRISM_DB` to keep memory. |

---

## Quick start (everything above in short)

```powershell
# Terminal 1 - API
cd apps\api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
# create .env with LLM_PROVIDER and your key
uvicorn main:app --reload --port 8000

# Terminal 2 - website
cd apps\web
npm install
# create .env.local with NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Then open <http://localhost:3000>.
