import type { VercelConfig } from "@vercel/config/v1";

// Hobby cron fires anywhere inside the hour, so jobs run early and the workflows sleep until the exact time.
export const config: VercelConfig = {
  framework: "nextjs",
  // Production builds apply pending database migrations first (Neon), so new tables exist before the code runs.
  buildCommand: "pnpm vercel-build",
  crons: [
    { path: "/api/cron/daily", schedule: "0 0 * * *" }, // 05:30 IST: plans the day's posts
    { path: "/api/cron/weekly", schedule: "0 6 * * 1" }, // Monday 11:30 IST
    // Growth coach: the morning plan + reply ideas (then 13:00 and 16:30 batches), and the night ideas + recap.
    { path: "/api/cron/coach?part=morning", schedule: "30 3 * * *" }, // 09:00 IST
    { path: "/api/cron/coach?part=evening", schedule: "30 15 * * *" }, // 21:00 IST
  ],
};
