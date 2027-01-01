import { AsyncLocalStorage } from "node:async_hooks";
import { optionalEnv } from "./env";

export const services = {
  gemini: "GOOGLE_GENERATIVE_AI_API_KEY", groq: "GROQ_API_KEY", mistral: "MISTRAL_API_KEY",
  openrouter: "OPENROUTER_API_KEY", extra: "EXTRA_LLM_API_KEY",
  tavily: "TAVILY_API_KEY", exa: "EXA_API_KEY", serper: "SERPER_API_KEY", jina: "JINA_API_KEY",
  monid: "MONID_API_KEY", agnes: "AGNES_API_KEY", modal: "MODAL_TOKEN_ID", buffer: "BUFFER_API_KEY",
} as const;
type Service = keyof typeof services;
export const draftContext = new AsyncLocalStorage<number>();
const slots = [1, 2, 3] as const;
export type Account = { slot: number; key: string; secret?: string };

export function accounts(service: Service): Account[] {
  const result: Account[] = [];
  for (const slot of slots) {
    const suffix = slot === 1 ? "" : "_" + slot;
    const key = optionalEnv(services[service] + suffix)?.trim();
    const secret = service === "modal" ? optionalEnv("MODAL_TOKEN_SECRET" + suffix)?.trim() : undefined;
    if (!key || (service === "modal" && !secret)) continue;
    result.push({ slot, key, secret });
  }
  return result;
}

// Draft IDs survive cold starts. Shared work without a draft is spread independently.
// Publishing always uses the channel's saved connection.
export function account(service: Exclude<Service, "buffer">, draft = draftContext.getStore()): Account | undefined {
  const pool = accounts(service).filter((a, i, all) => all.findIndex(b => b.key === a.key) === i);
  if (!pool.length) return;
  return pool[draft ? (draft - 1) % pool.length : Math.floor(Math.random() * pool.length)];
}

export const metric = (api: string, slot = 1) => slot === 1 ? api : api + " #" + slot;

export function inventory() {
  return (Object.keys(services) as Service[]).flatMap(service => {
    const configured = accounts(service);
    return configured.length ? [service + " · " + configured.map(a => "#" + a.slot).join(" ")] : [];
  });
}

// Persist only the slot and remote job ID. Old jobs belong to the original credential.
export function jobRef(slot: number, id: string) {
  return slot === 1 ? id : "slot" + slot + ":" + id;
}
export function jobOwner(service: "modal" | "agnes", ref: string) {
  const match = /^slot([123]):(.+)$/.exec(ref);
  const slot = Number(match?.[1] ?? 1);
  const owner = accounts(service).find(a => a.slot === slot);
  if (!owner && !(service === "modal" && !match && optionalEnv("MODAL_PROFILE"))) {
    throw new Error("Missing " + service + " credentials for slot " + slot);
  }
  return { owner, id: match?.[2] ?? ref };
}
