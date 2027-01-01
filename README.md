# x-handler

An autopilot for a developer's X account, with you in the loop. It researches what's trending in dev,
writes posts in **your** voice, makes code/list/compare images, and sends each draft to **Telegram** and a
**web dashboard** for approval. It posts at your slot, tracks how each post did, and learns which
topics and formats work for you. Free operation depends on provider limits and hosting eligibility.

> Nothing here can guarantee virality. The app raises the odds by building around what X's open-sourced ranker
> (xai-org/x-algorithm) actually rewards, and by learning from your own numbers.

## Review and publish

- In Telegram, open /accounts to see connections, /new to draft for an account, or /add followed by your own copy.
- Open /drafts to filter the review queue by account. On a draft, switch accounts first, then select networks. Moving resets the previous network selection. Confirm the account and networks on the final button. Existing automatic posting rules still apply.
- In the dashboard, choose an account in Drafts to filter content and preselect it in both creation forms. Checked networks show where the post will go. Reset to defaults restores the account rules.
- Open /usage in Telegram or API usage on the dashboard for UTC counters across accounts. Daily language model input and output counts start when this version handles calls. In Telegram, use `/usage 123` for draft #123 across its metered workflow steps and redraws. Tokens come from successful AI SDK generation results. The draft total excludes planning and research before writing, speech synthesis and embeddings. Counts can be incomplete if providers omit usage or a counter write fails.

### Three credentials per service

Use the server variables in [.env.example](.env.example). Slot 1 keeps the original name, for example `GROQ_API_KEY`. Add `GROQ_API_KEY_2` and `GROQ_API_KEY_3` for other authorized credentials. Leave unused values empty. Set the values in the Vercel project environment and redeploy, or use an ignored `.env.local` locally. Never paste keys into Telegram. Check configured slots with `/keys` or Dashboard → API usage. These show configuration only. A successful request verifies access.

- Draft steps distribute work by draft ID across distinct configured keys for each service. Shared requests without a draft choose a key independently. Provider limits can be shared across keys. Model cooldowns apply across slots and the existing provider fallback order remains in effect.
- For Modal, match each ID to its secret with the same suffix, for example `MODAL_TOKEN_ID_2` and `MODAL_TOKEN_SECRET_2`. Each workspace needs the deployed `reel-film` application. Keep Modal and Agnes slots unchanged until their jobs finish. The monthly film budget remains shared across slots. Check actual spend in the provider dashboards.
- For Buffer, choose the channel on Dashboard → Accounts. The app uses its saved connection for publishing. The numbered slots do not change the destination. Named and dashboard connections still work.
- In `/usage`, additional slots appear as #2 and #3. The original slot keeps the existing provider name. Named and dashboard Buffer connections share the base Buffer counter. Monid shares one tool budget across slots.

### Cinematic Desk on paired devices

Choose Cinematic Desk in the reel style menu for an information account. The worker animates a physical laptop and keyboard, a title, action cards and timed captions. It encodes H.264 and AAC at 720×1280 and 60 frames per second. The same code runs in Chrome on a Mac and in a compatible foreground browser. Classic continues to render on Vercel with no paired devices or Modal tokens. Desk uses the existing public Vercel Blob store. Anyone with a file link can view it.

1. Deploy with the database migration `0010_render_devices` and the public store's `BLOB_READ_WRITE_TOKEN`. The production Vercel build already runs migrations. Refresh Telegram commands via the existing setup endpoint. Keep dry run enabled while testing.
2. Send `/devices` to the private bot. Choose **Add device**. Each code lasts ten minutes and works once. A paired device can read unpublished work and produce media for your posting pipeline. Only pair devices you trust. Existing approval and automatic posting rules still apply.
3. For a Mac, download the worker from Dashboard → Render devices, send `/worker` in your private Telegram chat, or tap Download Mac worker under `/devices`. Both paths serve the same verified ZIP from PostgreSQL. To rebuild from source run `pnpm worker:pack`, then `pnpm db:migrate` to install and verify the package locally. Include the archive in `worker-assets` and its generated digest in `lib/render/package-id.ts` in each release. Production builds install it automatically. Unzip it on the destination Mac and keep the folder in a permanent location. With Google Chrome and Node 22+ installed, run `npm install`, then `npm run pair` in that folder. Enter the deployed HTTPS URL, a device name and the code. Use `npm start` for a terminal session or `npm run background` for a macOS login agent. Stop the agent with `npm stop`. Run one worker per Mac. No inbound ports or shared API keys are needed.
4. For an iPhone, sign in to the dashboard in Safari, open **Render devices**, give the browser a name and enter its own code. Tap **Start worker · render next** after the script and narration are ready. Keep the page visible, the screen unlocked and the phone connected. The browser checks for H.264 and AAC encoding before accepting work. It renders one job per tap. Mobile browser support and memory vary. Use a Mac for unattended work.
5. Choose **Auto** in `/devices` to give work to online devices, or choose **Use** beside one device to reserve new work for it. Request a reel with Cinematic Desk from Telegram. Tap **Refresh** for progress. Each Mac checks every 30 seconds when idle. An active browser checks every ten seconds. Each idle Mac generates about 2,880 requests per day. Stop unused workers to limit hosting and database usage.

A device renews its claim every 20 seconds. After two minutes without a renewal another worker may pick up the job. A late result cannot replace a newer one. Pausing a device releases its claim. Pausing the queue prevents new claims and lets active jobs finish. After three failed claims or 45 minutes, use Retry Cinematic Desk on the draft card. In Auto mode with no online device, the draft is saved for retry immediately. Pairing and starting a worker does not publish a post.

The worker uploads the MP4 and PNG with short-lived, job-specific upload credentials. Their URLs come from the configured store. Remove a device in Telegram to revoke its worker token. For a Mac, also stop its login agent. The token is stored in `~/.x-handler-worker/device.json` on a Mac or in the paired browser's local storage. Rebuild and redistribute the worker when you change the Desk scene format.

### Desk animation preview

The original local candle preview uses fixed assets, timing and reference audio. Cinematic Desk reuses its 3D stage and hardware animation with your script, generated backing track and optional narration. Reference audio and product photographs stay out of the deployment.

### Classic video styles

Open [the local comparison gallery](samples/editions/index.html) in a browser to compare 16 music-backed versions of the same developer tip. Run `pnpm tsx scripts/classic.ts` to regenerate the MP4s. The renderer downloads open fonts. No publishing credentials are needed.

New Classic reels rotate through the 16 palette and layout combinations. On an unapproved Classic card in Telegram, choose **Classic · Change style** and a number to redraw the same script. The existing video remains in place until the replacement finishes. The graphics within each scene depend on the script.

## How it works

```
Vercel Cron (daily, ~05:30 IST)
 └─ Workflow dayPlan: picks today's 3 posting times and what each slot is for, then ~2h before each one starts
     Workflow dailyPost (durable, survives restarts)
     1. collect trends   Techmeme · Google News India (tech, IT jobs, entertainment) · HN · GitHub · dev.to · Lobsters
                         · what's trending on X (trends24.in) · Google Trends · meme news
                         → LLM scores fit to your pillars AND importance (would people notice you missed it?)
     2. pick the post    news slot: the most important story of the day · reel slot: a short video
                         · mix slot: thread, trending take, meme, random thought or a research post (bandit)
     3. research         web search (Tavily → Exa → Serper) + Jina Reader full text → source pack
     4. write            3 variants, told today's date and what India is talking about this week
     5. quality gates    anti-slop rules → length → code compiles → fact-check vs sources → critic (Groq), which also
                         judges the text on meme cards and in reels, and rejects stale jokes → rewrite up to 2×
                         → novelty vs last 60 days
     6. assets           code card / list / compare PNG, or the reel (MP4), drawn in code (no AI art)
     7. approval         Telegram card + dashboard: pick variant · edit · approve · post now · regen · skip
     8. post at slot     no reply by the slot → auto-posts ONLY if it passed every gate and scored ≥ the bar
     9. learn            metrics (or your 1-tap rating) → Telegram report → format bandit + posting-time learner
4× a day: reply radar finds fresh posts in your niche and drafts replies for YOU to post (never automated). Weekly: digest.
```

## 3D Studio

`/studio` dresses uploaded 3D characters and films them, all in your browser. Upload a character as GLB (with or without its own animations), then add dresses, hairstyles, movements (any GLB with an animated person) and background pictures. Clothes are fitted to the body and tied to its bones automatically; the sliders correct the rest. Save the result as a look, make a 1080×1920 MP4 (optionally with a sound file) and send it to Drafts. Nothing is posted until you approve it there.

It works best when the character's body, hair and clothes are separate parts, with Mixamo, Blender, Character Creator, VRM or MakeHuman bones. Files go to your Blob store and are up to 150 MB each. Check the licence of what you upload: many free models need a credit in the post.

## The daily plan: 3 posts at the best times

| Slot | Starts as | What goes in it |
|---|---|---|
| Morning | 09:30 | 📰 the day's most important story |
| Midday | 13:30 | 🎲 a post from your mix |
| Evening | 20:30 | 🎬 a reel |

Those times are weak starting guesses for an Indian audience. Each window has 3-4 candidate times; every post's 24h
result (views when known, against the median for its own format) updates them, and each morning the app mostly picks the
best-known time and sometimes tries another. Posts stay at least 3 hours apart. `/plan` and **Analytics → Best posting
times** show what it has learned. `/slot 09:30 13:30 20:30` fixes the times, `/slot auto` hands them back.

## Reels

`/reel [topic]`, or the reel slot. The writer scripts a **skit** (two people talking, with a twist) or an **explainer**
(a story in 4-6 scenes); the best script that passes the gates is rendered to a 9:16 MP4: captions with a marker that
follows the voice, 3D sets, and 3D characters that fit the story: a robot hosts an AI story, a coin a money one, and skits
play between people drawn from their names (Mummy, Boss, HR...), see `lib/video/cast.ts`. Explainers act
each line out (the real article highlighted, an AI chat, a flow, cards, an app window, phone alerts, then-and-now, a
rising or falling line, amounts that count up). It posts to X and Threads, and to
Instagram when you connect it in Buffer and switch it on in Settings.

**Script doctor:** the best script then gets 6 more openings and 4 more endings; a different model picks, may reword two
lines, and the result has to pass the same checks and fact-check again, or the reviewed script stays (`lib/content/reel-doctor.ts`).

**Camera:** scenes alternate between pushing in, pulling back and tracking sideways, and whip to the next one on the beat
with motion blur (`samplesAt` in `lib/video/render.ts`: each fast frame is several drawings averaged).

**Voice:** every line is spoken by Gemini's text-to-speech (one female and one male voice, with acting directions from the
script), using the Gemini key you already have. The lines are first rewritten the way they're said (Hindi words in Hindi
script, amounts in words), because Roman-script Hindi gets mispronounced. Gemini then listens to the take and scores it:
below 7 it records again, and the best take is used. The free tier allows only a few takes a day; when both models are used
up the reel has music only and the Telegram card says so. `GEMINI_TTS_MODEL` changes the models.
The music is synthesised by the app, so there are no copyright claims.

The motion follows [astra-animation](https://github.com/systoai-design/astra-animation) (MIT): one
thing to follow into every scene, landings on the beat. That project is a guide for coding agents plus motion helpers,
not a video generator, so its helpers are vendored in `lib/video/astra-motion.mjs` and the renderer is this app's own.
Icons: [Phosphor](https://phosphoricons.com), MIT. `ffmpeg-static` (GPL) encodes the video.

### What the ranker rewards (production weights from `home-mixer/params/param.rs`)
| Signal | Weight | | Signal | Weight |
|---|---|---|---|---|
| share via copy link | 20 | | like | 0.66 |
| reply / quote / DM share | 5 | | **report** | **−234** |
| follow author | 4 | | mute | −58.8 |
| mutual reply boost | ×15 | | not interested | −52.3 |

So the content aims for saves, shares and replies, and the gates reject anything that reads as rage-bait.

### Accounts

One app, any number of accounts, each with its own content. **Tech & News** is the main one: everything on the Settings page is about it.
**The Why Club** (information and tech news) and **Desi Comedy** (invented skits) are there from the start, and you add or remove others on Dashboard > Accounts.

For each account you choose:

- **Channels**: its X, Threads and Instagram channels in Buffer, and which of them get its posts and which its reels. The Why Club sends posts to all of them and reels only to Instagram.
- **Content**: information (researched posts and reels about your topics, with the kinds of post you tick) or comedy (invented scenes), the language, and your own instructions for the writer.
- **Reels**: the style, and the handle shown at the end of Classic and 3D sets reels. The main account's is your X handle until you change it on its card.
- **Rhythm**: posts and reels per day (up to 3 together) and, if you like, fixed times. It has to be switched on; until then you can only make drafts by hand.

Good to know:

- A channel belongs to one account. To give one of the main account's to another, set it to "Not used" on the main card first.
- A news story is used by one account only, so they never post the same thing.
- Buffer's free plan holds 3 channels. For more, add another Buffer account at the top of Dashboard > Accounts: any number of them, and any account (the main one too) can use channels from several. Keys are stored encrypted with `SESSION_SECRET`; if you change that, paste them again. Keys set in Vercel (`BUFFER_API_KEY`, `BUFFER_API_KEY_<NAME>`) keep working.
- The Posts page shows every network a post went to, with its link, its numbers and **Try again** when one failed.
- In Telegram, `/new`, `/add`, `/reel` and `/story` ask which account. On every draft, 📍 picks the networks and 🔀 gives it to another account; a reel that shows a handle is then made again with the new one before it can be approved. The Drafts page has the same controls.
- Instagram needs an image or a video, so a post without one skips it.
- Unanswered daily drafts publish at their slot when they pass the quality checks. `/accounts` shows what's connected, and `/stats` splits the numbers by account.

### Pick a style

`/reel` asks which style to use before it starts; the dashboard's New draft has the same choice. Settings > Reel style is used for the
daily plan's reels and when nothing is picked. "Regenerate" keeps the style.

| Style | What it looks like | Made on | Takes |
|---|---|---|---|
| 💻 Cinematic Desk | animated laptop, keyboard and action cards | paired Mac or browser | up to 45 min |
| ✨ Classic (default) | flat motion graphics, with real photos in explainers (`lib/video/classic/`) | Vercel | about 5 min |
| 🧸 3D sets | round 3D characters on 3D sets (`lib/video/render.ts`) | Vercel | about 5 min |
| 🎬 3D actors | two of the seven 3D characters act a skit (`tools/film/cast/`) | Modal | about 15 min |
| 👾 Pixel story | a little pixel-art film with eleven characters and seven places (`lib/video/pixel/`) | Vercel | about 5 min |

`/story` asks too: Pixel story or 3D actors, and the next part keeps the look of the one before. If the 3D actors can't be filmed (no token, budget used up, a failure), the reel is made as 3D sets and the
Telegram card says so.

### Pixel stories

Two of Mummy, Dadi, Simran, Riya, Naina, Aarav, Kabir, Dev, Boss, Papa and Bhaiya play a short story in a kitchen, living room, bedroom,
office, street, chai stall or at the front door. A model directs every line (place, act, feeling, the listener's reaction, the ending;
`direct.ts`), `board.ts` turns that into shots, and `render.ts` draws them in code. It is free: no Modal, no AI video, and no credit line.
If no model answers, a simple built-in plan is used. If the story can't be drawn, it is made as 3D sets and the Telegram card says so.

### Story reels (trial)

`/story [topic]` makes part 1 of a story in 3 parts; `/story` on its own makes the next part of the latest one you kept.
With the 3D actors, it is acted by our own cast (Mummy, Riya, Naina, Simran, Aarav, Kabir, Dev), one woman and one man per story. A model
directs every line (gesture, face, the listener's reaction, what's on the phone; `lib/video/direction.ts`), then Modal's
cloud machines film it (`lib/video/studio.ts` → `tools/film/cast/service.py`) while the workflow checks back every 30
seconds. Before drawing, the film is checked for hands and phones going through things, and gestures that touch are
replaced. `lib/video/film.ts` adds captions, music and the characters' CC-BY credit, which has to stay.

- Needs `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`, and the studio deployed once: `modal deploy tools/film/cast/service.py`.
- A film uses roughly $1 of Modal's free monthly credit. `FILM_BUDGET` (dollars a month, default 15) stops new ones before it runs out.
- No Gemini voice left today? The studio's own free voice reads the lines, so the lips always have something to follow.

Without the studio, or if a film fails, the story is told the older way: each scene starts from a still of our own characters (`lib/video/still.ts`), which Agnes Video 2.5 Flash brings to life
(`lib/video/agnes.ts`, needs `AGNES_API_KEY`). Only those stills and the scene descriptions are sent. Its free queue is
often full: the workflow asks once a minute, up to 12 times per story, and any shot that doesn't arrive is told by our own
animation instead. Our voices, captions and music go on top; the clip's own sound isn't used. The daily plan never picks
stories by itself.

## Safety by design
- **The app never automates likes, follows, DMs or replies.** Those are what get accounts suspended. Reply *ideas* open X's composer pre-filled, and you press send.
- **Only you control it.** The Telegram bot ignores every chat except `TELEGRAM_CHAT_ID`. The dashboard uses a private Telegram sign-in link or a password.
- **Kill switch:** `/pause` or the dashboard toggle. Every post step checks it again before posting.
- **`DRY_RUN=1`** runs everything except the actual post (in every posting mode). Start in this mode.
- **Profile edits are limited to once a month per field.** The DP comes from your real photos, never an AI-generated face.
- **Double-post guard:** if a post attempt crashes mid-way, the app refuses to blindly retry it.

## Posting to X (pick one; the first two are free)

X closed its free API tier to new developers in Feb 2026, so posting through the official API now costs money.
The app supports three ways to post, and picks one from the keys you set:

| | **Buffer** (recommended, $0) | **Manual** ($0, zero setup) | **X API** (paid) |
|---|---|---|---|
| How | Buffer's free plan posts for you through its API | Telegram sends the finished post + image; you tap **Open X**, attach the image, press Post, paste the link back | Your own X developer keys |
| Setup | buffer.com → connect X → Settings → API → create key → `BUFFER_API_KEY` | nothing | X dev app + ~$5 credits (≈ $0.015/post) |
| Auto-post on timeout | ✅ | ❌ (it waits for you) | ✅ |
| Image + link self-reply | ✅ (thread) | ✅ (you paste both) | ✅ |
| Metrics | live likes & replies at +1h/+6h/+24h (X's public embed data, no key) + impressions & reposts from Buffer at +24h/+72h | live likes & replies once you paste the link; otherwise a 1-tap 💀😐👍🔥 rating | +1h / +6h / +24h, incl. impressions, bookmarks & profile clicks |
| Profile (bio/DP/banner) | app proposes, you paste/upload (1 min) | same | applied automatically |
| Delete from the app | only before it's sent | no | ✅ |
| Reply ideas | finds fresh posts itself via Exa (free key), or paste any post link | same | also reads your target accounts' timelines |

Buffer free limits (Oct 2026): 3 channels, 10 queued posts per channel, 1 API key, ~1,000 API requests per channel per 30 days.
This app uses roughly 8–10 requests per post, so 3 posts a day (about 90 a month) fits, without much room to spare.
Images and videos are uploaded to Buffer first, which needs a key with `assets:read` and `assets:write` (keys made before December 3, 2026 lack them). With an older key the app sends the file's address instead, which Buffer **stops accepting on April 14, 2027**: make a new key before then.
Buffer can't fetch private or localhost images, so the Blob store must be **public** (and images only attach in production).

Why not log in to X with a headless browser? X's automation rules forbid non-API scripting of the website, and it's the
fastest way to get a new account locked. The app never does it.

## Setup (≈30 min)

1. **Accounts and keys** (all free):
   - **Posting**: a free Buffer account with your X account connected, then an API key (see above). Or skip it and use manual mode.
   - **Telegram**: talk to @BotFather → `/newbot` → token. Message your bot once, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` to read your chat id.
   - **Gemini**: aistudio.google.com → API key. **Groq**: console.groq.com. **OpenRouter** (fallback): openrouter.ai. **Mistral** (optional, more free capacity): console.mistral.ai.
     More providers add capacity; more keys for the same one don't (limits are per project or organisation).
   - **Tavily** (search, 1,000/month free). Optional: Exa, Serper.
2. **Vercel**: import this repo, then add **Neon Postgres** and a **public Blob store** from the Marketplace (they set `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`).
3. Set APP_URL to your dashboard URL, SESSION_SECRET, TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to your private chat ID. Start a private chat with the bot. Choose Send login link to Telegram on the login page and open the link within five minutes. This works directly through the bot API. With the webhook configured, /login also sends a link. TELEGRAM_BOT_USERNAME enables the Open Telegram shortcut.
   Copy every variable from `.env.example` into Vercel → Settings → Environment Variables. Keep `DRY_RUN=1` at first.
4. Run migrations: `vercel env pull .env.local && pnpm db:migrate`.
5. Run a connectivity check with `pnpm smoke`. It shows which posting mode is active and checks Buffer's connection to your X channel. (With X API keys, `pnpm smoke --write` also posts and deletes a test tweet.) `pnpm llm:check` runs every structured LLM call against each provider on its own, which catches a schema one provider rejects.
6. Deploy, then register the webhook once:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-app>.vercel.app/api/setup`
7. In Telegram, send `/start` to your bot and answer the 12-question voice interview (voice notes work).
   Then run `/profile`, `/dp` (send photos), `/banner`, and `/intro` for your pinned post.
8. Watch the drafts for a few days in dry-run. When you like them, set `DRY_RUN=0` and redeploy.
   With Buffer, the first real post is the end-to-end test: `/new`, approve with **Post now**, and check your profile.

### Growing from 0 followers
- Fill in your profile completely before the first post, and verify your email and phone.
- Follow 50–100 developers in your niche **manually**.
- Reply to bigger dev accounts every day. Paste a post's link in Telegram and you get 2–3 reply options in your voice, with a button that opens X's reply box pre-filled. At 0 followers this matters more than your own posts.
- Reply to everyone who comments in the first hour.
- Three posts a day is the app's maximum; if quality drops, lower it in Settings.

## Local development (no keys needed)

```bash
pnpm install
cp .env.example .env.local   # or use the keyless setup below
# Keyless: embedded Postgres + mocked LLMs + dry run
#   DATABASE_URL=pglite:./.pglite  LLM_MOCK=1  DRY_RUN=1  CRON_SECRET=local  SESSION_SECRET=<40 chars>  DASHBOARD_PASSWORD=local
pnpm db:migrate
pnpm dev                      # http://localhost:3000 (password login)
curl -H "Authorization: Bearer local" localhost:3000/api/cron/daily   # trigger the daily workflow
npx workflow web              # inspect workflow runs step by step
pnpm tsx scripts/wake.ts <runId>   # skip a pending sleep (test the timeout path)
```

PGlite allows one process at a time: stop `pnpm dev` before running `pnpm db:migrate` or `pnpm smoke` against it.
`LLM_MOCK` is ignored on Vercel, and `.vercelignore` keeps `.env.local` out of deployments.

Checks: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`. `pnpm render:samples` writes example cards to `./samples`.

## Telegram commands
`/new [topic]` · `/thread [topic]` · `/trend` · `/meme [topic]` · `/random` · `/reel [topic]` · `/story [topic]` · `/plan` · `/status` · `/pause` · `/resume` · `/stats` · `/trends` · `/replies` · `/profile` · `/banner` · `/dp` · `/intro` ·
`/interview` · `/voice <text>` · `/topics a; b; c` · `/slot auto` or `/slot HH:mm …` · `/delete <postId>` · `/cancel`
Paste any X post link → reply ideas. In manual mode, paste your own post's link after posting so it gets tracked.

## Layout
```
app/(dashboard)/   overview, drafts, posts, analytics, calendar, trends, replies, voice, profile, settings, logs
app/api/           telegram webhook, cron (daily/weekly), auth, one-time setup
workflows/         dayPlan (the 3 slots), dailyPost (durable approval + posting + metrics), replySuggestions, weeklyDigest
lib/content/       rules (anti-slop), gates (fact-check, critic), draft, research, bandit, novelty, voice
lib/llm/           Gemini → Groq → Mistral → OpenRouter → extra fallback chain (+ mock)
lib/research/      Tavily → Exa → Serper search chain, Jina Reader
lib/trends/        free trend sources + scoring
lib/publisher/     how posts reach X: Buffer (free) · manual handoff (free) · X API (paid)
lib/x/             X API client (OAuth 1.0a user context), only used when X keys are set
lib/telegram/      bot + approval cards
lib/assets/        code/list/compare cards via next/og
lib/video/         reels: script timing, soundtrack, renderer
lib/growth/        coach, posting-time learner, day plan
```

## Known limits
- **Free-tier limits and model names change often.** Model ids are env vars (`GEMINI_MODEL`, `GROQ_MODEL`, `OPENROUTER_MODEL`), so a retired model is a one-line change. The fallback chain covers temporary outages.
- **Reddit blocks anonymous server requests**, so that trend source is often empty. The other four cover it.
- **Free modes can't change your profile or read timelines.** Only X's paid API does that. The app still writes the bio/banner/DP; you paste them in.
- **Free modes see likes and replies live, but impressions only via Buffer (daily).** Bookmarks and profile clicks need the paid API.
- **Buffer is a third party.** If they change the free plan, switch to manual mode (remove `BUFFER_API_KEY`) and nothing else changes.
- **The X profile endpoints are v1.1.** With X API keys, if X removes them from pay-per-use, `pnpm smoke --write` will tell you.
- **Vercel Hobby cron fires anywhere within its hour.** The workflow sleeps until each exact slot, so this doesn't matter for slots from 07:00 on.

## Post types

| Type | What it is | Default share |
|---|---|---|
| Research post | tip + code, take, story, list, news, question on a fresh dev story; the bandit learns which formats work | ~45% |
| Thread | researched deep-dive: hook post + 3-6 follow-ups, image on the first post, source link on the last | 15% |
| Trending | a dev take on what's trending on X or in tech news right now | 20% |
| Meme | relatable dev humour with a code-drawn meme card (approve/reject, expectation vs reality, dialogue) | 12% |
| Random | a short standalone thought, plain text, no research | 8% |

Change the shares in **Settings → Post mix**. Ask for one any time with `/thread`, `/trend`, `/meme`, `/random`
or the format picker next to **New draft now**. To edit a thread, put a line with just `---` between posts;
sending a single post changes only the first one.

## Cross-posting to Threads (Meta)

Connect Threads in Buffer (Channels → Connect → Threads; the free plan has 3 channels). Every post that goes out on X
is then copied to Threads through Buffer, threads as Threads chains, with the same image. It runs after the X post
is out and never blocks it: if Threads fails, X is unaffected and Telegram tells you why. `/status` shows whether
Threads is connected; switch it off in Settings → Also post to Threads. Optional `BUFFER_THREADS_CHANNEL_ID` pins
the channel. Metrics and the reply radar stay X-only.

## Reply radar

Replies on other people's posts are how a 0-follower account gets seen. Three times a day (09:00, 16:30 and 21:00 IST,
and on `/replies`) the app searches Exa's index of X for posts about your pillars from the last ~20 hours, ranks them
by how fast they're going viral (likes per hour, from X's public embed data), drafts sharp, professional replies, and
sends the best to Telegram with
**Reply on X** (X's reply box, pre-filled) and **Open post**. You press Post. Needs only `EXA_API_KEY`
(free tier), or better, `MONID_API_KEY`: with it the radar uses Monid's free X search (real like and view
counts; searches are in Settings → `radarQueries`). Without either you get a list of accounts to check and can paste
any post link instead.

### Comments on your posts (free, via Monid)
1 hour and 6 hours after each post, and with every radar run, the app reads the replies to your posts from the last
2 days (Monid's free X tools), skips your own, and sends each new comment to Telegram with drafted replies and a
**Reply** button. `/comments` checks right now. `/status` and the weekly digest show your follower count.
Only Monid's free tools are used; they share a daily limit, and the app falls back quietly when it's hit.

Why it never posts the replies itself: X's automation rules ban automated replies based on keyword searches, and
auto-commenting on viral posts is exactly what its spam detection looks for. One tap per reply keeps the account safe.

## Respond to comments without X API fees

Send `/comments` to your Telegram bot (or `/comments <comment-link>`). Open your post, copy the **comment's** link, and paste it in Telegram. The bot drafts responses in your voice. Choose a suggestion, tap **Reply on X**, and press Post yourself. If X's public embed cannot read the comment, paste the comment text instead; the bot retains its link as the reply target.

This flow does not call the paid X API, scrape your account, or post replies automatically. Use a free-tier LLM provider within its limits to avoid generation charges. It uses the existing database and needs no new migration. Automatic monitoring of new comments is not included.
