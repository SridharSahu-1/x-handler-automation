import { and, eq, inArray } from "drizzle-orm";
import { start } from "workflow/api";
import { db, schema } from "../db";
import { getSettings } from "../settings";
import { brandName, handleOf, isBrand } from "../brands";
import { needsRedraw } from "../content/pipeline";
import { canReviewDraft } from "../draft-status";
import { redrawDraft } from "@/workflows/redraw";
import { getDraft } from "./drafts";

/**
 * Gives a draft to another account. A reel that ends with the old account's name loses its video until it
 * has been drawn again, so it can't go out under the wrong one.
 */
export async function moveDraft(id: number, brand: string): Promise<{ message: string; moved: boolean; redrawing: boolean }> {
  const no = (message: string) => ({ message, moved: false, redrawing: false });
  const [d, s] = await Promise.all([getDraft(id), getSettings()]);
  if (!d || !canReviewDraft(d.status)) return no("This draft is closed.");
  if (!isBrand(s, brand)) return no("Unknown account.");
  const v = d.variants[d.chosen];
  const redrawing = needsRedraw(d, v, handleOf(s, brand));
  if (brand === d.brand && !redrawing) return no(`It's already for ${brandName(s, brand)}.`);
  const variants = redrawing ? d.variants.map((x, i) => (i === d.chosen ? { ...x, videoUrl: null } : x)) : d.variants;
  const [saved] = await db().update(schema.drafts)
    // The networks were chosen among the old account's.
    .set({ brand, variants, ...(brand === d.brand ? {} : { destinations: null }), updatedAt: new Date() })
    .where(and(eq(schema.drafts.id, id), inArray(schema.drafts.status, ["pending", "approved", "expired"])))
    .returning({ id: schema.drafts.id });
  if (!saved) return no("This draft is closed.");
  if (redrawing) await start(redrawDraft, [id]);
  return { message: `Draft #${id} is for ${brandName(s, brand)} now.${redrawing ? " I'm making its video again with that account's name; a new card arrives in 1-3 min. Approve it then." : ""}`, moved: true, redrawing };
}
