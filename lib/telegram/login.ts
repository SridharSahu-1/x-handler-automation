import { InlineKeyboard } from "grammy";
import { createTelegramLoginToken } from "../auth";
import { optionalEnv } from "../env";

export async function loginLink() {
  const base = optionalEnv("APP_URL");
  if (!base || !optionalEnv("SESSION_SECRET")) return null;
  const url = new URL("/api/auth/telegram", base);
  url.searchParams.set("token", await createTelegramLoginToken());
  return {
    text: "Use this private link to sign in to your dashboard. It expires in 5 minutes.",
    options: {
      reply_markup: new InlineKeyboard().url("Log in to dashboard", url.toString()),
      link_preview_options: { is_disabled: true },
      protect_content: true,
    },
  };
}
