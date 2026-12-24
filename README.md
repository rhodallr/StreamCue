# StreamCue

Pick a few films and series you love, add a mood, and get recommendations across your streaming services.

Built with Next.js (App Router), TypeScript, Tailwind CSS, OpenRouter and TMDB. The API keys are optional: without them the app runs on built-in sample data.

## Run it locally

You need Node.js 22 or newer.

```bash
npm install
cp .env.example .env.local   # optional: add your keys
npm run dev
```

Open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Build and serve the production version |
| `npm run typecheck` | Check types |
| `npm run lint` | Check code style |
| `npm test` | Run the tests |

## Environment variables

| Name | Needed for | Where to get it |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | AI picks and "why you'll like this" lines | [OpenRouter](https://openrouter.ai/settings/keys) (free, 50 requests a day) |
| `OPENAI_API_KEY` | The same, when there is no OpenRouter key | [OpenAI dashboard](https://platform.openai.com/api-keys) (paid) |
| `TMDB_API_KEY` | Posters, ratings and streaming availability | [TMDB settings](https://www.themoviedb.org/settings/api) (API key or read access token) |
| `OMDB_API_KEY` | IMDb and Rotten Tomatoes scores | [OMDb](https://www.omdbapi.com/apikey.aspx) (free, 1,000 lookups a day) |
| `KV_REST_API_URL` and `KV_REST_API_TOKEN` | Swiping with friends | [Upstash for Redis](https://vercel.com/marketplace/upstash/upstash-kv) on Vercel (free plan), which sets both for you |
| `NEXT_PUBLIC_REGION` | Availability and currency, `GB` by default | Two-letter country code, such as `US` |
| `OPENROUTER_MODEL` | Optional, one model to use instead of the free ones in `lib/ai.ts` | [OpenRouter models](https://openrouter.ai/models) |
| `OPENAI_MODEL` | Optional model override, `gpt-6.1-terra` by default | [OpenAI models](https://developers.openai.com/api/docs/models) |

What you get with each combination:

| Keys set | Picks | Posters and availability |
| --- | --- | --- |
| AI and TMDB | TMDB straight away, with AI picks added when they are ready | TMDB |
| TMDB only | Matched to your taste with TMDB's data | TMDB |
| AI only | AI | Sample data where a title is known, otherwise blank |
| Neither | Built-in samples | Sample data |

`OMDB_API_KEY` works alongside any of these. Without it, cards show the TMDB score and link to IMDb and Rotten Tomatoes. OMDb has few Rotten Tomatoes scores for TV series, so missing ones are read from the title's Wikipedia article. A label such as "season average" says what the score covers.

Title search uses TMDB, with a list of its most popular titles to complete unfinished names, and Wikipedia to catch typos. Without a TMDB key it uses Wikipedia alone, so it still finds well-known titles, just without posters.

Swiping with friends needs a small Redis database so that phones can share one group. Running locally with `npm run dev`, groups are kept in memory instead. On a deployed site without the database, the feature stays hidden.

If a service fails, the app drops to the next option instead of showing an error.

## Push to GitHub

1. Create an empty repository at https://github.com/new (no README or .gitignore).
2. From this folder, run:

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR-USERNAME/streamcue.git
git push -u origin main
```

`.env.local` is ignored by git, so your keys stay on your machine.

## Deploy to Vercel

1. Go to https://vercel.com/new and import the repository. Vercel detects Next.js, so leave the build settings alone.
2. Open **Environment Variables** and add `OPENROUTER_API_KEY`, `TMDB_API_KEY`, `OMDB_API_KEY` and `NEXT_PUBLIC_REGION`.
3. Select **Deploy**.

To change a variable later, edit it under the project's **Settings → Environment Variables**, then redeploy. `NEXT_PUBLIC_REGION` is built into the app, so it only changes on a new deployment.

## Before you share it widely

- **AI requests are limited.** `/api/recommend` is public and each batch uses one AI request, shared by everyone on the site. When the daily limit runs out, picks carry on without AI. If you use a paid key, set a spending limit and add a rate-limit rule for that path in Vercel Firewall.
- **Free models come and go.** If AI picks stop, the `x-ai-status` header on `/api/recommend` responses with `"source": "ai"` says why. To switch, choose another at https://openrouter.ai/models and set `OPENROUTER_MODEL`. The free models may keep and train on what they're sent: picked titles, moods, typed vibes and reactions to suggestions, but never names. The page says so under the vibe box. OpenRouter also has to be told to allow this, under free models in its [privacy settings](https://openrouter.ai/settings/privacy). To keep requests private, use a paid model such as `prime-intellect/intellect-4`, set `data_collection` to `"deny"` in `lib/ai.ts` and remove the note in `components/TasteFields.tsx`.
- **Prices are estimates.** TMDB says where a title can be rented or bought, but not for how much. The app uses one typical rental and one typical purchase price per country, set in `lib/region.ts`.
- **Ratings are for non-commercial use.** OMDb licenses its data under CC BY-NC 4.0, so you would need another source for ads or paid plans.
- **Lists live in the browser.** Saved and seen titles are kept in `localStorage`, so they do not follow someone to another device.
- **Groups delete themselves.** A group's names, picks and answers are stored in Redis and expire 24 hours after the last change. Members only ever see each other's matches, not individual answers. Anyone with a group's link can join it until the host starts.
- **Hulu is a US service.** With `NEXT_PUBLIC_REGION=GB` its filter will usually match nothing.
- **Keep the footer credits.** TMDB and JustWatch require them. TMDB's free API is for non-commercial use, so check its terms before you charge for the app or run ads.

## Where things live

```
app/                  Pages, layout and API routes
  api/ratings/        GET: IMDb and Rotten Tomatoes scores for one title
  api/groups/         Swiping with friends: create, join, vote and fetch the deck
  api/recommend/      POST: returns a batch of recommendations
  api/search/         GET: title search for the home page
  together/           Swiping with friends: new group, and one page per group
components/           Interface components
  group/              Invitation, match celebration and results for groups
lib/
  group/service.ts    Rules for a group: joining, rounds, votes and matches
  group/store.ts      Redis storage, or memory in development
  group/bridge.ts     The one pick for a group that matched on nothing
  group/client.ts     Keeps the page in step with the server
  group/image.ts      Draws the picture of the matches
  recommend.ts        Chooses between AI, TMDB and samples
  recommend-tmdb.ts   Taste-based picks without AI
  vibe.ts             Turns a typed vibe into TMDB themes and genres
  recommend-local.ts  Ranking and search for the sample data
  search.ts           Title search across TMDB, Wikipedia and samples
  ai.ts, tmdb.ts, omdb.ts, wikipedia.ts, wikipedia-ratings.ts
                      API clients (server only)
  mock-data.ts        Sample titles
  constants.ts        Platforms, genres, moods and limits
  library.ts          Saved and seen titles, kept in the browser
  region.ts           Countries, currencies and typical prices
  query.ts            Reads and writes picks and filters in the URL
types/                Shared types
tests/                Unit tests, with API responses stubbed
tailwind.config.ts    Colours and font
```
