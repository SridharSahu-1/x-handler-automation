import { afterEach, expect, it, vi } from "vitest";
import { account, accounts, draftContext, inventory, jobOwner, jobRef } from "@/lib/api-accounts";
import { languageModels } from "@/lib/llm/providers";

afterEach(() => vi.unstubAllEnvs());

it("keeps simultaneous drafts on separate credentials and repeats after three", async () => {
  vi.stubEnv("GROQ_API_KEY", "first").stubEnv("GROQ_API_KEY_2", "second").stubEnv("GROQ_API_KEY_3", "third");
  const slots = await Promise.all([1, 2, 3, 4].map(id => draftContext.run(id, async () => {
    await Promise.resolve();
    const models = languageModels("groq");
    expect(models.every(m => m.slot === account("groq")?.slot)).toBe(true);
    return models[0].slot;
  })));
  expect(slots).toEqual([1, 2, 3, 1]);
  expect(inventory()).toContain("groq · #1 #2 #3");
  expect(inventory().join(" ")).not.toContain("second");
});

it("skips blanks and duplicate keys without renumbering", () => {
  vi.stubEnv("EXA_API_KEY", " ").stubEnv("EXA_API_KEY_2", "same").stubEnv("EXA_API_KEY_3", "same");
  expect(account("exa", 2)?.slot).toBe(2);
});

it("keeps Modal pairs together and rejects a missing job owner", () => {
  vi.stubEnv("MODAL_TOKEN_ID", "primary").stubEnv("MODAL_TOKEN_SECRET", "one")
    .stubEnv("MODAL_TOKEN_ID_2", "partial").stubEnv("MODAL_TOKEN_SECRET_2", "")
    .stubEnv("MODAL_TOKEN_ID_3", "third").stubEnv("MODAL_TOKEN_SECRET_3", "secret");
  expect(accounts("modal").map(a => a.slot)).toEqual([1, 3]);
  const ref = jobRef(account("modal", 2)!.slot, "fc-abc");
  expect(ref).toBe("slot3:fc-abc");
  expect(jobOwner("modal", ref).owner?.secret).toBe("secret");
  expect(jobOwner("modal", "fc-legacy").owner?.slot).toBe(1);
  vi.stubEnv("MODAL_TOKEN_SECRET_3", "");
  expect(() => jobOwner("modal", ref)).toThrow("slot 3");
});
