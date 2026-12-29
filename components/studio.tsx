"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import twitter from "twitter-text";
import { addStudioFile, deleteLook, deleteStudioFile, saveLook, videoToDraft } from "@/app/(dashboard)/studio/actions";
import { MAIN, type AccountView } from "@/lib/brands";
import { drawCaption, HEIGHT, readGlb, Stage, WIDTH, type Loaded } from "@/lib/studio/stage";
import { BACKDROPS, DEFAULT_FIT, DEFAULT_LOOK, KIND_NAMES, MAX_FILE_MB, PART_KINDS, type BackdropName, type Fit, type LookConfig, type PartKind, type SavedLook, type StudioFile, type StudioKind } from "@/lib/studio/types";
import { Button, Card, Empty, inputCls } from "./ui";

const TABS = [["character", "Character"], ["outfit", "Dress"], ["hair", "Hair"], ["motion", "Movement"], ["scene", "Scene"]] as const;
type Tab = (typeof TABS)[number][0];
const PART_NAMES: Record<PartKind, string> = { body: "Body", hair: "Hair", clothes: "Clothes", shoes: "Shoes", other: "Other" };
const SHOT_NAMES = { full: "Full body", half: "Waist up", face: "Face", mine: "My own angle" } as const;
const MOVE_NAMES = { still: "Still", push: "Slowly closer", orbit: "Around" } as const;
const say = (e: unknown) => (e instanceof Error ? e.message : String(e));
const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

/** Sends a file straight to storage, past the server's size limit. */
async function send(file: Blob, folder: string, name: string, type: string, local: boolean, onProgress: (percent: number) => void) {
  const safe = name.normalize("NFKD").replace(/[^\w.-]+/g, "-").slice(-80);
  if (local) {
    const r = await fetch(`/api/studio/upload?name=${encodeURIComponent(safe)}`, { method: "PUT", body: file });
    const j = (await r.json()) as { url?: string; error?: string };
    if (!j.url) throw new Error(j.error ?? "Upload failed.");
    return j.url;
  }
  const { url } = await upload(`studio/${folder}/${safe}`, file, { access: "public", contentType: type, handleUploadUrl: "/api/studio/upload", multipart: file.size > 20 * 1048576, onUploadProgress: (p) => onProgress(p.percentage) });
  return url;
}

export function Studio({ files: initial, looks: initialLooks, local, accounts }: { files: StudioFile[]; looks: SavedLook[]; local: boolean; accounts: AccountView[] }) {
  const [files, setFiles] = useState(initial);
  const [looks, setLooks] = useState(initialLooks);
  const [tab, setTab] = useState<Tab>("character");
  const [character, setCharacter] = useState<number | null>(initialLooks[0]?.characterId ?? initial.find((f) => f.kind === "character")?.id ?? null);
  const [look, setLook] = useState<LookConfig>(initialLooks[0] ? { ...DEFAULT_LOOK, ...initialLooks[0].config } : DEFAULT_LOOK);
  const [lookId, setLookId] = useState<number | null>(initialLooks[0]?.id ?? null);
  const [name, setName] = useState(initialLooks[0]?.name ?? "");
  const [loaded, setLoaded] = useState<(Loaded & { id: number }) | null>(null);
  const [motionClips, setMotionClips] = useState<{ id: number; clips: string[] } | null>(null);
  const [playing, setPlaying] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const filesNow = useRef(initial);

  const change = useCallback((part: Partial<LookConfig>) => setLook((l) => ({ ...l, ...part })), []);

  useEffect(() => {
    try {
      stage.current = new Stage(canvas.current!, (id) => filesNow.current.find((f) => f.id === id)?.url, (camera) => setLook((l) => ({ ...l, camera })));
    } catch {
      queueMicrotask(() => setError("3D doesn't work in this browser. Turn on graphics acceleration in its settings, or use Chrome."));
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  // One place where the picture follows the choices; the stage itself skips what hasn't changed.
  useEffect(() => {
    const s = stage.current;
    if (!s || !character) return;
    let old = false;
    const wait = setTimeout(async () => {
      setBusy("Loading…");
      try {
        const l = await s.setCharacter(character);
        if (old) return;
        setLoaded((p) => (p?.id === character ? p : { ...l, id: character }));
        await s.apply(look);
        if (!old) setError("");
      } catch (e) {
        if (!old && stage.current === s) setError(say(e));
      } finally {
        if (!old) setBusy("");
      }
    }, 120);
    return () => {
      old = true;
      clearTimeout(wait);
    };
  }, [character, look]);

  useEffect(() => {
    if (stage.current) stage.current.playing = playing;
  }, [playing]);

  useEffect(() => {
    const id = look.motion.file;
    if (!id || !stage.current) return;
    let old = false;
    stage.current.clipsIn(id).then((clips) => !old && setMotionClips({ id, clips }), () => {});
    return () => {
      old = true;
    };
  }, [look.motion.file]);

  useEffect(() => {
    const ctx = overlay.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH / 2, HEIGHT / 2);
    drawCaption(ctx, WIDTH / 2, HEIGHT / 2, look.caption);
  }, [look.caption]);

  function pickCharacter(id: number) {
    setCharacter(id);
    setLookId(null);
    setName("");
    // Another character has other parts and movements; the dress, hair and scene can stay.
    setLook((l) => ({ ...l, parts: {}, motion: l.motion.file ? l.motion : { ...l.motion, clip: null } }));
  }

  async function add(kind: StudioKind, file: File) {
    setError("");
    setNote("");
    try {
      if (file.size > MAX_FILE_MB * 1048576) throw new Error(`That file is ${mb(file.size)}. The limit is ${MAX_FILE_MB} MB.`);
      let type = file.type;
      if (kind !== "backdrop") {
        setBusy("Checking the file…");
        const g = await readGlb(await file.arrayBuffer());
        if (kind === "motion" && !g.animations.length) throw new Error("There is no movement in that file. Export it with its animation.");
        type = "model/gltf-binary";
      } else if (!["image/jpeg", "image/png", "image/webp"].includes(type)) throw new Error("Use a JPG, PNG or WebP picture.");
      setBusy("Uploading…");
      const url = await send(file, kind, file.name, type, local, (p) => setBusy(`Uploading… ${Math.round(p)}%`));
      const r = await addStudioFile({ kind, name: file.name.replace(/\.\w+$/, "").slice(0, 80) || KIND_NAMES[kind], url, size: file.size });
      if (!r.ok) throw new Error(r.error);
      filesNow.current = [r.value, ...filesNow.current];
      setFiles(filesNow.current);
      choose(r.value);
    } catch (e) {
      setError(say(e));
    } finally {
      setBusy("");
    }
  }

  function choose(f: StudioFile) {
    if (f.kind === "character") pickCharacter(f.id);
    else if (f.kind === "outfit" || f.kind === "hair") change({ [f.kind]: { id: f.id, fit: DEFAULT_FIT, colour: null } });
    else if (f.kind === "motion") change({ motion: { ...look.motion, file: f.id, clip: null } });
    else change({ backdrop: { ...look.backdrop, file: f.id } });
  }

  async function remove(f: StudioFile) {
    const r = await deleteStudioFile(f.id);
    if (!r.ok) return setError(r.error);
    filesNow.current = filesNow.current.filter((x) => x.id !== f.id);
    setFiles(filesNow.current);
    if (f.id === character) setCharacter(null);
    if (f.id === look.outfit?.id) change({ outfit: null });
    if (f.id === look.hair?.id) change({ hair: null });
    if (f.id === look.motion.file) change({ motion: { ...look.motion, file: null, clip: null } });
    if (f.id === look.backdrop.file) change({ backdrop: { ...look.backdrop, file: null } });
  }

  async function save(asNew: boolean) {
    if (!character) return;
    setNote("");
    const r = await saveLook({ id: asNew ? undefined : lookId ?? undefined, name, characterId: character, config: look });
    if (!r.ok) return setError(r.error);
    setLookId(r.value.id);
    setLooks((l) => [r.value, ...l.filter((x) => x.id !== r.value.id)]);
    setNote("Look saved.");
  }

  const clips = loaded && loaded.id === character ? loaded.clips : [];
  const parts = loaded && loaded.id === character ? loaded.parts : [];
  const fileClips = motionClips?.id === look.motion.file ? motionClips?.clips ?? [] : [];
  const kindOf = (p: (typeof parts)[number]) => look.parts[p.key]?.kind ?? p.guess;
  const setPart = (key: string, part: LookConfig["parts"][string]) => change({ parts: { ...look.parts, [key]: { ...look.parts[key], ...part } } });
  const library = (kind: StudioKind, active: number | null) => (
    <Library kind={kind} files={files.filter((f) => f.kind === kind)} active={active} disabled={!!busy} onAdd={(f) => add(kind, f)} onPick={choose} onRemove={remove} />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="relative mx-auto aspect-[9/16] w-full max-w-80 overflow-hidden rounded-xl border border-line bg-stone-800">
          <canvas ref={canvas} className="h-full w-full touch-none" aria-label="3D preview" />
          <canvas ref={overlay} width={WIDTH / 2} height={HEIGHT / 2} className="pointer-events-none absolute inset-0 h-full w-full" />
          {!character && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-stone-300">Upload a character to begin.</p>}
          {busy && <p role="status" className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-1 text-xs text-white">{busy}</p>}
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button onClick={() => setPlaying(!playing)} disabled={!character}>{playing ? "Pause" : "Play"}</Button>
          {look.shot === "mine" && <span className="text-xs text-muted">Drag to turn, scroll to zoom, right-drag to move</span>}
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>

      <div className="min-w-0 space-y-4">
        {looks.length > 0 && (
          <Card title="Saved looks">
            <div className="flex flex-wrap gap-2">
              {looks.map((l) => (
                <span key={l.id} className={`inline-flex items-center rounded-lg border text-sm ${l.id === lookId ? "border-accent" : "border-line"}`}>
                  <button className="px-3 py-1.5" onClick={() => { setCharacter(l.characterId); setLook({ ...DEFAULT_LOOK, ...l.config }); setLookId(l.id); setName(l.name); setNote(""); }}>{l.name}</button>
                  <Remove label={`Delete look ${l.name}`} onYes={async () => { await deleteLook(l.id); setLooks((x) => x.filter((y) => y.id !== l.id)); if (lookId === l.id) setLookId(null); }} />
                </span>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === id ? "border-accent font-medium" : "border-transparent text-muted hover:text-fg"}`}>{label}</button>
            ))}
          </div>

          {tab === "character" && (
            <div className="space-y-4">
              {library("character", character)}
              {parts.length > 0 && (
                <div>
                  <h3 className="mb-1 text-sm font-medium">Parts</h3>
                  <p className="mb-2 text-xs text-muted">Clothes are hidden when you put on a new dress, and hair when you put on a new hairstyle. Correct any part that is named wrong.</p>
                  <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                    {parts.map((p) => (
                      <li key={p.key} className="flex items-center gap-2 py-1.5 text-sm">
                        <span className="min-w-0 flex-1 truncate" title={p.name}>{p.name}</span>
                        <Colour label={`Colour of ${p.name}`} value={look.parts[p.key]?.colour ?? null} onChange={(colour) => setPart(p.key, { colour })} />
                        <select aria-label={`What ${p.name} is`} value={kindOf(p)} onChange={(e) => setPart(p.key, { kind: e.target.value as PartKind })} className="rounded-md border border-line bg-bg px-2 py-1 text-xs">
                          {PART_KINDS.map((k) => <option key={k} value={k}>{PART_NAMES[k]}</option>)}
                        </select>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {loaded?.id === character && !loaded.bones && <p className="text-sm text-amber-600 dark:text-amber-400">This character has no usable skeleton, so it can stand but not move. Add bones in Blender, or with Mixamo&apos;s auto-rigger, and upload it again.</p>}
            </div>
          )}

          {(tab === "outfit" || tab === "hair") && (
            <div className="space-y-4">
              {library(tab, look[tab]?.id ?? null)}
              {tab === "outfit" && look.outfit && parts.length > 0 && !parts.some((p) => kindOf(p) === "clothes") && (
                <p className="text-sm text-amber-600 dark:text-amber-400">This character&apos;s own clothes aren&apos;t a separate part, so they stay on under the new dress. If one of its parts is clothing, mark it on the Character tab.</p>
              )}
              {tab === "hair" && look.hair && parts.length > 0 && !parts.some((p) => kindOf(p) === "hair") && (
                <p className="text-sm text-amber-600 dark:text-amber-400">This character&apos;s own hair isn&apos;t a separate part, so it stays on under the new hairstyle. If one of its parts is hair, mark it on the Character tab.</p>
              )}
              {look[tab] && (
                <FitPanel key={look[tab].id} slot={tab} worn={look[tab]} onChange={(w) => change({ [tab]: w })} />
              )}
            </div>
          )}

          {tab === "motion" && (
            <div className="space-y-4">
              <Field label="Movement from the character's file">
                <select className={inputCls} value={look.motion.file ? "" : look.motion.clip ?? ""} onChange={(e) => change({ motion: { ...look.motion, file: null, clip: e.target.value || null } })}>
                  <option value="">{clips.length ? "Stand still" : "This file has no movements"}</option>
                  {[...new Set(clips)].map((c) => <option key={c} value={c}>{c || "Unnamed"}</option>)}
                </select>
              </Field>
              <div>
                <h3 className="mb-1 text-sm font-medium">Or from another file</h3>
                <p className="mb-2 text-xs text-muted">Any GLB with an animated person works, if both skeletons use common bone names (Mixamo, Blender).</p>
                {library("motion", look.motion.file)}
              </div>
              {fileClips.length > 1 && (
                <Field label="Which movement in that file">
                  <select className={inputCls} value={look.motion.clip ?? fileClips[0]} onChange={(e) => change({ motion: { ...look.motion, clip: e.target.value } })}>
                    {fileClips.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </Field>
              )}
              <Slider label="Speed" unit="×" min={0.25} max={2} step={0.05} value={look.motion.speed} onChange={(speed) => change({ motion: { ...look.motion, speed } })} />
            </div>
          )}

          {tab === "scene" && (
            <div className="space-y-4">
              <Choice label="Camera" options={SHOT_NAMES} value={look.shot} onChange={(shot) => change({ shot })} />
              <Choice label="Camera movement" options={MOVE_NAMES} value={look.move} onChange={(move) => change({ move })} />
              <Slider label="Turn the character" unit="°" min={-180} max={180} step={5} value={look.facing} onChange={(facing) => change({ facing })} />
              <Choice label="Background" options={Object.fromEntries(Object.entries(BACKDROPS).map(([k, b]) => [k, b.name])) as Record<BackdropName, string>} value={look.backdrop.file ? null : look.backdrop.preset} onChange={(preset) => change({ backdrop: { preset, file: null } })} />
              {library("backdrop", look.backdrop.file)}
              <Field label="Words on the video">
                <textarea className={inputCls} rows={2} maxLength={160} value={look.caption} onChange={(e) => change({ caption: e.target.value })} placeholder="Leave empty for none" />
              </Field>
            </div>
          )}
        </Card>

        <Card title="Save this look">
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} min-w-40 flex-1`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Tara, red party dress" aria-label="Name of the look" />
            <Button variant="primary" disabled={!character || !name.trim() || !!busy} onClick={() => save(false)}>{lookId ? "Save changes" : "Save look"}</Button>
            {lookId && <Button disabled={!character || !name.trim() || !!busy} onClick={() => save(true)}>Save as new</Button>}
          </div>
          {note && <p role="status" className="mt-2 text-sm text-muted">{note}</p>}
        </Card>

        <VideoCard accounts={accounts} stage={stage} ready={!!character && loaded?.id === character && !busy} look={look} local={local} onSeconds={(seconds) => change({ seconds })} />
      </div>
    </div>
  );
}

function VideoCard({ stage, ready, look, local, accounts, onSeconds }: { accounts: AccountView[]; stage: React.RefObject<Stage | null>; ready: boolean; look: LookConfig; local: boolean; onSeconds: (n: number) => void }) {
  const [sound, setSound] = useState<File | null>(null);
  const [share, setShare] = useState<number | null>(null);
  const [made, setMade] = useState<{ video: Blob; poster: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [brand, setBrand] = useState(MAIN);
  const [sending, setSending] = useState("");
  const [draft, setDraft] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const url = made?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => () => stop.current?.abort(), []);
  const count = twitter.parseTweet(text);

  async function make() {
    setError("");
    setDraft(null);
    setShare(0);
    stop.current = new AbortController();
    try {
      const r = await stage.current!.record(sound ? await sound.arrayBuffer() : null, setShare, stop.current.signal);
      setMade({ ...r, url: URL.createObjectURL(r.video) });
    } catch (e) {
      if (!stop.current.signal.aborted) setError(say(e));
    } finally {
      setShare(null);
    }
  }

  async function toDrafts() {
    if (!made) return;
    setError("");
    setSending("Uploading…");
    try {
      const videoUrl = await send(made.video, "video", "studio.mp4", "video/mp4", local, (p) => setSending(`Uploading… ${Math.round(p)}%`));
      const posterUrl = await send(made.poster, "video", "studio.jpg", "image/jpeg", local, () => {});
      const r = await videoToDraft({ text, videoUrl, posterUrl, brand });
      if (!r.ok) throw new Error(r.error);
      setDraft(r.value);
    } catch (e) {
      setError(say(e));
    } finally {
      setSending("");
    }
  }

  return (
    <Card title="Make a video">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Slider label="Length" unit=" s" min={2} max={60} step={1} value={look.seconds} onChange={onSeconds} />
          <Field label="Sound (optional)">
            <input type="file" accept="audio/*" className="w-full text-xs file:mr-2 file:rounded-md file:border file:border-line file:bg-panel file:px-2 file:py-1 file:text-fg" onChange={(e) => setSound(e.target.files?.[0] ?? null)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!ready || share !== null} onClick={make}>{share !== null ? `Making the video… ${Math.round(share * 100)}%` : made ? "Make it again" : "Make video"}</Button>
          {share !== null && <Button onClick={() => stop.current?.abort()}>Stop</Button>}
          {share !== null && <span className="text-xs text-muted">Keep this tab open.</span>}
        </div>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {made && (
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <video src={made.url} controls loop playsInline className="w-40 rounded-lg border border-line" />
            <div className="space-y-3">
              <a href={made.url} download="studio.mp4" className="inline-flex rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:bg-stone-500/10">Download ({mb(made.video.size)})</a>
              <Field label="Text of the post">
                <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
                <span className={`text-xs ${text && !count.valid ? "text-red-500" : "text-muted"}`}>{count.weightedLength}/280</span>
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Account" className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm" value={brand} onChange={(e) => setBrand(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <Button variant="primary" disabled={!count.valid || !!sending || draft !== null} onClick={toDrafts}>{sending || "Send to drafts"}</Button>
              </div>
              {draft !== null && <p role="status" className="text-sm">Draft #{draft} is waiting on the <Link href="/drafts" className="underline">Drafts page</Link>. It&apos;s only posted when you approve it.</p>}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function Library({ kind, files, active, disabled, onAdd, onPick, onRemove }: { kind: StudioKind; files: StudioFile[]; active: number | null; disabled: boolean; onAdd: (f: File) => void; onPick: (f: StudioFile) => void; onRemove: (f: StudioFile) => Promise<void> }) {
  const [over, setOver] = useState(false);
  const picture = kind === "backdrop";
  return (
    <div className="space-y-2">
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !disabled) onAdd(f); }}
        className={`block cursor-pointer rounded-lg border border-dashed px-3 py-4 text-center text-sm focus-within:border-accent ${over ? "border-accent bg-accent/10" : "border-line hover:bg-stone-500/5"} ${disabled ? "pointer-events-none opacity-50" : ""}`}
      >
        <input type="file" accept={picture ? "image/jpeg,image/png,image/webp" : ".glb,model/gltf-binary"} disabled={disabled} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onAdd(f); e.target.value = ""; }} />
        <span className="font-medium">Upload a {KIND_NAMES[kind].toLowerCase()}</span> <span className="text-muted">({picture ? "JPG or PNG" : "GLB"}) or drop it here</span>
      </label>
      {files.length ? (
        <ul className="max-h-56 space-y-1 overflow-y-auto">
          {files.map((f) => (
            <li key={f.id} className={`flex items-center rounded-lg border text-sm ${f.id === active ? "border-accent" : "border-line"}`}>
              <button className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-1.5 text-left" aria-pressed={f.id === active} onClick={() => onPick(f)}>
                <span className="truncate">{f.name}</span>
                <span className="shrink-0 text-xs text-muted">{mb(f.size)}</span>
              </button>
              <Remove label={`Delete ${f.name}`} onYes={() => onRemove(f)} />
            </li>
          ))}
        </ul>
      ) : !picture && <Empty>Nothing uploaded yet.</Empty>}
    </div>
  );
}

const FITS: { key: keyof Fit; label: string; unit: string; min: number; max: number; step: number; scale?: number; only?: "outfit" }[] = [
  { key: "size", label: "Size", unit: "×", min: 0.5, max: 2, step: 0.01 },
  { key: "width", label: "Width", unit: "×", min: 0.6, max: 1.8, step: 0.01 },
  { key: "up", label: "Up or down", unit: " cm", min: -60, max: 60, step: 0.5, scale: 100 },
  { key: "forward", label: "Forward or back", unit: " cm", min: -20, max: 20, step: 0.5, scale: 100 },
  { key: "turn", label: "Turn", unit: "°", min: -180, max: 180, step: 1 },
  { key: "loose", label: "Space from the skin", unit: " mm", min: 0, max: 40, step: 1, only: "outfit" },
];

function FitPanel({ slot, worn, onChange }: { slot: "outfit" | "hair"; worn: NonNullable<LookConfig["outfit"]>; onChange: (w: LookConfig["outfit"]) => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>Colour</span>
        <Colour label={`Colour of the ${KIND_NAMES[slot].toLowerCase()}`} value={worn.colour} onChange={(colour) => onChange({ ...worn, colour })} />
        <span className="ml-auto flex gap-2">
          <Button onClick={() => onChange({ ...worn, fit: DEFAULT_FIT })}>Fit automatically</Button>
          <Button onClick={() => onChange(null)}>Take off</Button>
        </span>
      </div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {FITS.filter((f) => !f.only || f.only === slot).map(({ key, scale = 1, label, unit, min, max, step }) => (
          <Slider key={key} label={label} unit={unit} min={min} max={max} step={step} value={worn.fit[key] * scale} onChange={(v) => onChange({ ...worn, fit: { ...worn.fit, [key]: v / scale } })} />
        ))}
      </div>
    </div>
  );
}

function Slider({ label, unit, value, onChange, ...range }: { label: string; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 flex justify-between"><span>{label}</span><span className="tabular-nums text-muted">{Math.round(value * 100) / 100}{unit}</span></span>
      <input type="range" {...range} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-accent" />
    </label>
  );
}

function Colour({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <span className="inline-flex items-center gap-1">
      {value && <button className="text-xs text-muted hover:underline" onClick={() => onChange(null)}>original</button>}
      <input type="color" aria-label={label} title={label} value={value ?? "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
    </span>
  );
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: Record<T, string>; value: T | null; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {(Object.entries(options) as [T, string][]).map(([k, n]) => (
          <button key={k} aria-pressed={k === value} onClick={() => onChange(k)} className={`rounded-lg border px-3 py-1.5 text-sm ${k === value ? "border-accent font-medium" : "border-line text-muted hover:bg-stone-500/10"}`}>{n}</button>
        ))}
      </div>
    </fieldset>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

/** Asks once more before anything is deleted. */
function Remove({ label, onYes }: { label: string; onYes: () => Promise<void> }) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <span className="flex shrink-0 gap-1 px-2 text-xs">
      <button className="text-red-600 hover:underline dark:text-red-400" onClick={async () => { await onYes(); setAsk(false); }}>Delete</button>
      <button className="text-muted hover:underline" onClick={() => setAsk(false)}>Keep</button>
    </span>
  ) : (
    <button aria-label={label} className="shrink-0 px-2 py-1.5 text-muted hover:text-red-500" onClick={() => setAsk(true)}>×</button>
  );
}
