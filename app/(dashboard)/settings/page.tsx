import { Suspense } from "react";
import { connection } from "next/server";
import { Card, PageTitle, Skeleton, Button, inputCls } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { EXTRA_FORMATS, LOOKS } from "@/lib/formats";

const MIX_HINTS: Record<(typeof EXTRA_FORMATS)[number], string> = {
  thread: "Researched deep-dives, 4-7 posts. Threads earn bookmarks and follows.",
  trending: "A take or joke on what's trending on X, in India or in tech news today.",
  meme: "General Indian memes with a card (family, cricket, Bollywood, daily life), not dev jokes. Often Hinglish.",
  random: "A short, casual human post: half everyday life, half work. Plain text.",
  build: "Build in public from your /build notes (only when you've sent one recently).",
};
import { saveSettings } from "../actions";

export default function Page() {
  return (
    <>
      <PageTitle sub="Secrets/API keys live in Vercel env vars, not here.">Settings</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Body />
      </Suspense>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

async function Body() {
  await connection();
  const s = await getSettings();
  return (
    <form action={saveSettings} className="space-y-4">
      <Card title="Content">
        <div className="space-y-3">
          <Field label="Pillars" hint="One per line. 3-5 is ideal; staying in a niche helps the ranker match you to the right audience.">
            <textarea name="pillars" rows={5} defaultValue={s.pillars.join("\n")} className={inputCls} />
          </Field>
          <Field label="Extra banned phrases" hint="One per line, on top of the built-in anti-slop rules.">
            <textarea name="bannedPhrases" rows={4} defaultValue={s.bannedPhrases.join("\n")} className={inputCls} />
          </Field>
        </div>
      </Card>
      <Card title="Post mix">
        <p className="mb-3 text-xs text-muted">For the slots that aren&apos;t the day&apos;s top story or a reel: share of each kind. The rest are research posts (tips, takes, news, lists…), where the learner picks the format. Telegram: /thread, /trend, /meme and /random make one on demand.</p>
        <div className="grid gap-3 sm:grid-cols-4">
          {EXTRA_FORMATS.map((f) => (
            <Field key={f} label={`${f[0].toUpperCase()}${f.slice(1)} (%)`} hint={MIX_HINTS[f]}>
              <input name={`mix_${f}`} type="number" min={0} max={100} defaultValue={Math.round((s.mix[f] ?? 0) * 100)} className={inputCls} />
            </Field>
          ))}
        </div>
      </Card>
      <Card title="Schedule & approval">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fixed posting times" hint="Leave empty and the app picks the best times and keeps learning from your numbers. To fix them: up to 3, e.g. 09:30 13:30 20:30 (07:00 or later)."><input name="fixedSlots" placeholder="automatic" defaultValue={s.fixedSlots.join(" ")} className={inputCls} /></Field>
          <Field label="Timezone"><input name="timezone" defaultValue={s.timezone} className={inputCls} /></Field>
          <Field label="Random jitter (± minutes)" hint="So posts don't land at the exact same minute daily."><input name="jitterMinutes" type="number" defaultValue={s.jitterMinutes} className={inputCls} /></Field>
          <Field label="Posts per day" hint="Used with automatic times. Posts are kept at least 3 hours apart, because the ranker shows a second post from the same author less."><input name="postsPerDay" type="number" min={1} max={3} defaultValue={s.postsPerDay} className={inputCls} /></Field>
          <Field label="Reels per day" hint="How many of those posts are short vertical videos. They take the evening slot first."><input name="reelsPerDay" type="number" min={0} max={3} defaultValue={s.reelsPerDay} className={inputCls} /></Field>
          <Field label="Reel style" hint="For the daily reels, and whenever you don't pick one. /reel in Telegram asks each time.">
            <select name="reelLook" defaultValue={s.reelLook} className={inputCls}>
              {Object.entries(LOOKS).map(([k, l]) => <option key={k} value={k}>{l.name}: {l.about}</option>)}
            </select>
          </Field>
          <Field label="Manual draft approval timeout (minutes)"><input name="approvalTimeoutMinutes" type="number" defaultValue={s.approvalTimeoutMinutes} className={inputCls} /></Field>
          <Field label="Source link" hint="Whether research posts carry a link to their source. Posts without links get more reach.">
            <select name="linkPlacement" defaultValue={s.linkPlacement} className={inputCls}>
              <option value="none">No link</option>
              <option value="post">At the end of the post</option>
              <option value="reply">In the first reply</option>
            </select>
          </Field>
          <Field label="Also post to Threads" hint="Copies every post (and thread) to your Threads account through Buffer. Needs Threads connected in Buffer.">
            <span className="flex items-center gap-2 text-sm"><input name="crossPostThreads" type="checkbox" defaultChecked={s.crossPostThreads} /> Cross-post to Threads</span>
          </Field>
          <Field label="Also post reels to Instagram" hint="Sends each reel to your Instagram through Buffer. Needs Instagram connected in Buffer.">
            <span className="flex items-center gap-2 text-sm"><input name="crossPostInstagram" type="checkbox" defaultChecked={s.crossPostInstagram} /> Cross-post reels to Instagram</span>
          </Field>
          <Field label="Personal posts (%)" hint="How often a post may use your own work experience. Your private life is never used."><input name="personalShare" type="number" min={0} max={100} defaultValue={Math.round(s.personalShare * 100)} className={inputCls} /></Field>
          <Field label="Hinglish posts (%)" hint="Share of casual posts (memes, random thoughts, trending takes, opinions, questions) written in Hinglish. Tips, lists, threads and news stay in English. Replies follow the language of the post they answer."><input name="hinglishShare" type="number" min={0} max={100} defaultValue={Math.round(s.hinglishShare * 100)} className={inputCls} /></Field>
          <Field label="Auto-post bar (critic 'human' score 0-10)" hint="If you don't respond by the slot, it posts only if the draft scores at least this and passed every gate."><input name="autoPostThreshold" type="number" min={0} max={10} defaultValue={s.autoPostThreshold} className={inputCls} /></Field>
        </div>
      </Card>
      <Card title="Providers & budget">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="LLM order" hint="Comma separated: gemini, groq, mistral, openrouter, extra"><input name="llmOrder" defaultValue={s.llmOrder.join(", ")} className={inputCls} /></Field>
          <Field label="Search order" hint="Comma separated: tavily, exa, serper"><input name="searchOrder" defaultValue={s.searchOrder.join(", ")} className={inputCls} /></Field>
          <Field label="Daily X read budget (posts)" hint="Paid X API only: reply suggestions read ~5 posts per target account at ~$0.005 each. Free mode finds posts through Exa instead."><input name="dailyXReadBudget" type="number" defaultValue={s.dailyXReadBudget} className={inputCls} /></Field>
          <Field label="Reply suggestions per day"><input name="replySuggestionsPerDay" type="number" defaultValue={s.replySuggestionsPerDay} className={inputCls} /></Field>
        </div>
      </Card>
      <Button variant="primary">Save settings</Button>
    </form>
  );
}
