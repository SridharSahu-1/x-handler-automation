import { account, metric } from "../api-accounts";
import { trackedFetch } from "../usage";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel, EmbeddingModel } from "ai";
import { optionalEnv } from "../env";

/** In default fallback order. Each is a separate company with its own free quota: a second key at the same one adds nothing. */
export const PROVIDERS = ["gemini", "groq", "mistral", "openrouter", "extra"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

const DEFAULT_MODELS: Record<ProviderName, string> = {
  gemini: "gemini-3.5-flash,gemini-3.5-flash-lite",
  groq: "openai/gpt-oss-120b,openai/gpt-oss-20b",
  mistral: "mistral-large-latest,mistral-medium-latest",
  extra: "",
  openrouter: "nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-31b-it:free",
};
const MODEL_ENV: Record<ProviderName, string> = { gemini: "GEMINI_MODEL", groq: "GROQ_MODEL", mistral: "MISTRAL_MODEL", extra: "EXTRA_LLM_MODEL", openrouter: "OPENROUTER_MODEL" };

/**
 * The provider's models in fallback order. *_MODEL may be a comma-separated list: free tiers
 * meter each model separately, so a second model is extra daily quota, not just a backup.
 */
export function languageModels(name: ProviderName): { id: string; model: LanguageModel; slot: number }[] {
  const ids = (optionalEnv(MODEL_ENV[name]) ?? DEFAULT_MODELS[name]).split(",").map((s) => s.trim()).filter(Boolean);
  const a = account(name);
  if (!a) return [];
  const make = factory(name, a.key, a.slot);
  return make ? ids.map((id) => ({ id, model: make(id), slot: a.slot })) : [];
}

/** The provider's first model, or null when it has no key. */
export function languageModel(name: ProviderName): LanguageModel | null {
  return languageModels(name)[0]?.model ?? null;
}

function factory(name: ProviderName, apiKey: string, slot: number): ((id: string) => LanguageModel) | null {
  switch (name) {
    case "gemini": {
      return apiKey ? createGoogleGenerativeAI({ apiKey, fetch: trackedFetch(metric(name, slot)) }) : null;
    }
    case "groq": {
      return apiKey ? createGroq({ apiKey, fetch: trackedFetch(metric(name, slot)) }) : null;
    }
    case "openrouter": {
      return apiKey
        ? createOpenAICompatible({ fetch: trackedFetch(metric(name, slot)), name: "openrouter", baseURL: "https://openrouter.ai/api/v1", apiKey, supportsStructuredOutputs: true })
        : null;
    }
    case "mistral": {
      return apiKey ? createOpenAICompatible({ fetch: trackedFetch(metric(name, slot)), name: "mistral", baseURL: "https://api.mistral.ai/v1", apiKey, supportsStructuredOutputs: true }) : null;
    }
    case "extra": {
      // Any other service that speaks the OpenAI format.
      const baseURL = optionalEnv("EXTRA_LLM_BASE_URL");
      return apiKey && baseURL ? createOpenAICompatible({ fetch: trackedFetch(metric(name, slot)), name: "extra", baseURL, apiKey, supportsStructuredOutputs: true }) : null;
    }
  }
}

export function embeddingModel(): EmbeddingModel | null {
  const a = account("gemini");
  if (!a) return null;
  return createGoogleGenerativeAI({ apiKey: a.key, fetch: trackedFetch(metric("gemini", a.slot)) }).embedding(
    optionalEnv("GEMINI_EMBED_MODEL") ?? "gemini-embedding-001",
  );
}
