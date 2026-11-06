# Hosting Prism: Vercel (website) + Render (API)

## 1. Code changes (about 10 minutes)

### apps/api/main.py
Add near the other imports:

    from ratelimit import limit_uploads

Replace the existing CORS lines (`app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], ...)`) with this.
The order matters: the rate limiter goes FIRST.

    ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
    app.middleware("http")(limit_uploads)
    app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["*"], allow_headers=["*"])

### apps/web/lib/api.ts
Change the first line to:

    export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

### New files (from the zip)
apps/api/ratelimit.py, apps/api/requirements.txt, apps/api/tests/test_ratelimit.py

### Check locally
    cd apps\api  &&  pytest          (should pass)
    cd apps\web  &&  npm run build   (must finish with no errors; Vercel runs the same command)

### .gitignore at the repo root (create or extend)
    .env
    .env.*
    **/.cache/
    **/__pycache__/
    **/.venv/
    node_modules/
    .next/
    *.db

Make sure `git status` does NOT list .env or any key before you commit.

## 2. Put the project on GitHub
Create a private repository, then from the prism folder:
    git add .
    git commit -m "Prepare for deployment"
    git push

## 3. Deploy the API on Render
1. render.com -> New -> Web Service -> connect the GitHub repo.
2. Settings:
   - Root Directory: apps/api
   - Runtime: Python 3
   - Build Command: pip install -r requirements.txt
   - Start Command: uvicorn main:app --host 0.0.0.0 --port $PORT
   - Instance type: Free (it sleeps after 15 minutes idle, first request then takes ~30 s) or Starter (always on).
3. Environment variables (Environment tab):
   - PYTHON_VERSION = 3.10.13
   - LLM_PROVIDER = groq            (change to claude tomorrow)
   - GROQ_API_KEY = ...
   - GROQ_VISION_MODEL = (the same value as in your local .env)
   - ALLOWED_ORIGINS = http://localhost:3000     (you will add the Vercel URL in step 5)
   - ANTHROPIC_API_KEY, CLAUDE_MODEL = claude-sonnet-5-5   (tomorrow)
   - optional: RATE_PER_MINUTE = 12, RATE_PER_DAY = 250
4. Deploy. When it is live, open https://YOUR-API.onrender.com/health. You should see JSON.
   Copy the URL (no trailing slash).

## 4. Deploy the website on Vercel
1. vercel.com -> Add New -> Project -> import the same repo.
2. Root Directory: apps/web. Framework: Next.js (detected automatically).
3. Environment variable: NEXT_PUBLIC_API_URL = https://YOUR-API.onrender.com
4. Deploy. Copy the site URL, e.g. https://prism-xyz.vercel.app

## 5. Connect them
Back on Render -> Environment -> set
    ALLOWED_ORIGINS = https://prism-xyz.vercel.app,http://localhost:3000
Save (Render restarts the service). Open the Vercel URL: the header dot should be green; upload an image.
If the page loads but every request fails, it is almost always ALLOWED_ORIGINS (must match the site URL exactly:
https, no trailing slash) or NEXT_PUBLIC_API_URL (needs a redeploy on Vercel after you change it).

## 6. Tomorrow: switching to Claude
Only environment variables change, no code:
Render -> Environment -> LLM_PROVIDER = claude, ANTHROPIC_API_KEY = ..., CLAUDE_MODEL = claude-sonnet-5-5 -> Save.
Then upload one image on the live site and check that perception, a simulation, a study pack and the chatbot all work.
Before sharing the link: Anthropic Console -> set a monthly spend limit.

## Things to know
- The .cache folder (image results) and the SQLite database (flashcards, memory) are wiped when Render restarts or redeploys.
  That is fine for a demo; to keep them, use a paid Render disk mounted at /var/data and set PRISM_DB = /var/data/prism.db.
- After each restart, open your two or three demo images once so the results are cached and instant for your professor.
- Groq's free limit is shared by all visitors. If two people upload at once you may see the rate-limit message. Claude removes this.
- Images are never stored on the server; only the extracted text results are cached.
