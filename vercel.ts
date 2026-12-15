import type { VercelConfig } from "@vercel/config/v1";

// Hobby cron fires anywhere inside the hour, so the daily job runs early (UTC)
// and the workflow sleeps until the exact posting slot.
export const config: VercelConfig = {
  framework: "nextjs",
  // Production builds apply pending database migrations first (Neon), so new tables exist before the code runs.
  buildCommand: "pnpm vercel-build",
  crons: [
    { path: "/api/cron/daily", schedule: "0 11 * * *" }, // 16:30 IST
    { path: "/api/cron/weekly", schedule: "0 6 * * 1" }, // Monday 11:30 IST
    // Growth coach: the morning plan + reply ideas (and a 13:00 batch), and the night ideas + recap.
    // The reply radar also runs with the daily cron (16:30 IST).
    { path: "/api/cron/coach?part=morning", schedule: "30 3 * * *" }, // 09:00 IST
    { path: "/api/cron/coach?part=evening", schedule: "30 15 * * *" }, // 21:00 IST
  ],
};
