// Deterministic stand-in for the LLMs when LLM_MOCK=1, so the whole pipeline
// (workflow, gates, Telegram, dashboard) can be exercised locally without API keys.
// Never active on a Vercel deployment, even if the env var leaks there.
export const isMock = () => process.env.LLM_MOCK === "1" && !process.env.VERCEL;

export function mockObject(system: string | undefined, prompt: string): unknown {
  const sys = system ?? "";
  if (prompt.includes("fit 0-10")) {
    const pillars = [...prompt.matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]);
    const items = [...prompt.matchAll(/^(\d+)\. \[/gm)].map((m, k) => ({ i: Number(m[1]), pillar: pillars[k % Math.max(1, Math.min(4, pillars.length))] ?? "none", fit: 8 - (k % 4), importance: 6 - (k % 4) }));
    return { items };
  }
  if (sys.includes("strict fact checker")) return { unsupported: [] };
  if (sys.includes("senior engineer")) return { human: 8, specificity: 8, value: 7, reportRisk: 1, originality: 8, personal: 0, humor: 7, professional: 8, smug: 1, fresh: 8, notes: "fine" };
  const format = prompt.match(/^FORMAT: (\S+)/m)?.[1];
  if (prompt.includes("Return the rewritten variant")) return { variant: variant(0, format) };
  if (prompt.includes("genuinely different variants")) return { variants: (format === "thread" ? [0, 1] : [0, 1, 2]).map((i) => variant(i, format)) };
  if (prompt.includes("Propose profile fields"))
    return {
      names: ["Sam Dev", "Sam · TypeScript", "sam builds things"],
      bios: ["full-stack dev. mostly TypeScript, Postgres and whatever broke in prod today", "I write code and occasionally things about code. web + AI tooling", "building web apps, breaking them, writing down what I learned"],
      location: "India",
    };
  if (prompt.includes("Draft one reply per post")) return { replies: [] };
  if (prompt.includes("Draft 3 replies")) return { replies: [{ mode: "relate", reply: "the classic lockfile drift, pinning it in CI saves so much pain" }, { mode: "funny", reply: "works on my machine, ship the machine 😭" }, { mode: "pushback", reply: "counterpoint: works fine until you have 40 packages" }] };
  return {};
}

const VARIANTS = [
  { text: "forEach doesn't wait for async callbacks. it fires them all and moves on.\n\nif order matters use for...of. if it doesn't, Promise.all and say so on purpose", asset: { kind: "code", language: "ts", code: "for (const item of items) {\n  await save(item);\n}\n\nawait Promise.all(items.map(save));" } },
  { text: "most \"slow API\" bugs I've seen were an N+1 query hiding behind an ORM. turn on query logging for one request and count. that's the whole tip", asset: null },
  { text: "6 git commands that cover 95% of my day", asset: { kind: "list", title: "git, the useful 5%", items: ["git switch -c <branch>", "git add -p", "git commit --fixup <sha>", "git rebase -i --autosquash", "git log --oneline --graph", "git restore --staged <file>"] } },
];
const THREAD = [
  "await inside forEach is still the most common async bug I see in code review.",
  "forEach ignores the promise each callback returns, so the loop finishes before any save does.",
  "for...of awaits each one in order. Promise.all runs them together and fails fast.",
  "Pick on purpose: order matters → for...of. Throughput matters → Promise.all with a concurrency cap.",
];
const MEMES = [
  { text: "Every sprint planning, somehow", asset: { kind: "meme", layout: "versus", title: null, panels: [{ label: "the estimate", text: "2 points" }, { label: "the PR", text: "+2,341 −1,877" }] } },
  { text: "Code review, a play in three acts", asset: { kind: "meme", layout: "dialogue", title: null, panels: [{ label: "PM", text: "small change?" }, { label: "me", text: "tiny" }, { label: "CI", text: "47 failing tests" }] } },
  { text: "Debugging in 2026", asset: { kind: "meme", layout: "approve", title: null, panels: [{ label: "no", text: "Read the stack trace" }, { label: "yes", text: "Paste it into three AI chats" }] } },
];

function reel(i: number, story: boolean) {
  const line = (label: string, voice: string, text: string, mood: string, icon: string) => ({ label, voice, text, mood, icon, title: null, emphasis: null, shot: story ? `${label} speaks` : null, act: null, show: { type: "icon", items: [], tone: "neutral" } });
  return {
    kind: "reel", style: story ? "story" : "skit", host: "phone", narrator: "female",
    hook: "Beta, yeh AI wala photo banao", hookIcon: "device-mobile", hookEmphasis: "AI wala photo", hookShot: story ? "Mummy holds out a phone" : null, hookAct: null,
    scenes: [line("Aarav", "male", "Mummy, login karna padega", "tired", "key"), line("Mummy", "female", "Password? Sharma aunty ko pata hai", "matter of fact", "lock-key"), line("Aarav", "male", "Aapka password unko kaise pata?!", "shocked", "warning")].slice(0, 2 + (i % 2)),
    end: "Unhone hi toh banaya tha", endIcon: "eye-slash", endVoice: "female", endMood: "proud", endEmphasis: "Unhone hi", endShot: story ? "Mummy shrugs" : null, endAct: null,
  };
}

// Shaped like the writer's raw output (nullable fields), not the stored Variant.
function variant(i: number, format?: string) {
  if (format === "meme") return { selfReply: null, thread: [], ...MEMES[i % MEMES.length] };
  if (format === "reel" || format === "series") return { selfReply: null, thread: [], text: "every family group right now", asset: reel(i, format === "series") };
  if (format === "random") return { selfReply: null, thread: [], asset: null, text: ["The fastest code is the code you deleted in review.", "Every TODO is a promise to a stranger: future you.", "Naming things is hard because it's design wearing a disguise."][i % 3] };
  const v = VARIANTS[i % VARIANTS.length];
  const base = { selfReply: null, ...v, asset: v.asset && v.asset.kind === "code" ? { title: null, ...v.asset } : v.asset };
  return format === "thread" ? { ...base, text: THREAD[0], thread: THREAD.slice(1 + (i % 2)) } : { ...base, thread: [] };
}

export function mockText(prompt: string): string {
  if (prompt.includes("style card")) return "- lowercase mostly\n- short sentences, dry humour\n- no emojis\n- talks about TypeScript and Postgres with confidence";
  return "forEach + async is a trap. use for...of";
}
