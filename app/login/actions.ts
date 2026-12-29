"use server";

import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { loginLink } from "@/lib/telegram/login";
import { ownerChatId, tg } from "@/lib/telegram/send";

export async function requestLoginLink() {
  let result = "failed";
  try {
    const link = await loginLink();
    if (link && /^\d+$/.test(ownerChatId())) {
      const [claim] = await db().insert(schema.settings)
        .values({ key: "telegramLoginRequest", value: {} })
        .onConflictDoUpdate({
          target: schema.settings.key,
          set: { updatedAt: new Date() },
          setWhere: sql`${schema.settings.updatedAt} < now() - interval '1 minute'`,
        }).returning();
      if (claim) await tg().sendMessage(ownerChatId(), link.text, link.options);
      result = claim ? "sent" : "wait";
    }
  } catch {
    result = "failed";
  }
  redirect("/login?link=" + result);
}
