import type { ReelPerson } from "../../db/schema";
import type { Role } from "../cast";
import { clamp, f } from "../look";

// People in a classic reel: waist-up, drawn with real proportions in flat colour with one soft shadow, the way an
// explainer channel illustrates them. Always shown inside a frame (a circle or a panel), never as cut-off figures.

export type Pose = {
  /** Where the bottom middle of the figure is. It is about 330 tall at scale 1. */ x: number; y: number; scale: number; t: number;
  /** 0..1, moves the mouth. */ talk: number;
  mood: "good" | "bad" | "neutral"; /** -1 looks left, 1 right. */ look?: number;
  /** 0..1: how far the hand is raised while explaining. */ gesture?: number;
};
export type Person = ReelPerson & { skin: Skin; cloth: string; trim: string; hairColor: string; hat: string };
type Skin = { base: string; shade: string; line: string; lip: string };

const SKINS: Skin[] = [
  { base: "#f2c7a0", shade: "#dba57a", line: "#a8714a", lip: "#c9685a" },
  { base: "#e9b88c", shade: "#d09764", line: "#97623c", lip: "#bd5f4f" },
  { base: "#f6d2b0", shade: "#e2b189", line: "#b07d56", lip: "#d0736a" },
  { base: "#e2ad7e", shade: "#c78b59", line: "#8d5a35", lip: "#b55a48" },
  { base: "#eec09a", shade: "#d69e72", line: "#a06a45", lip: "#c56457" },
];
const CLOTHS = ["#2f5d8c", "#a63d40", "#2f7d6b", "#c9792b", "#5b4b8a", "#3d4a5c", "#8c4a6b", "#5f7a3a", "#b5523b"];
const TRIMS = ["#e9c46a", "#f4ede1", "#e8d3b9"];

/** Adds what the script leaves open. `seed` changes it between reels; `place` keeps two people in one reel apart. */
export function dress(p: ReelPerson, seed: number, place = 0): Person {
  const n = [...p.label.toLowerCase()].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7 + seed * 131);
  return { ...p, skin: SKINS[(seed + place * 2) % SKINS.length], cloth: p.wears === "suit" ? "#27303f" : CLOTHS[(seed * 2 + place * 4) % CLOTHS.length], trim: TRIMS[n % TRIMS.length], hairColor: p.age === "elder" ? "#cfccc8" : ["#1b1614", "#2a1c17", "#231a1c"][n % 3], hat: CLOTHS[(seed * 2 + place * 4 + 3) % CLOTHS.length] };
}

const R = (o: Partial<ReelPerson>): Omit<ReelPerson, "label" | "voice"> => ({ age: "adult", hair: "short", wears: "shirt", extra: "none", ...o });
/** What people look like when a script only says what they are. */
const ROLES: Record<Role, Omit<ReelPerson, "label" | "voice">> = {
  mummy: R({ hair: "bun", wears: "saree", extra: "bindi" }), papa: R({ extra: "moustache" }), "elder-woman": R({ age: "elder", hair: "bun", wears: "saree", extra: "glasses" }), "elder-man": R({ age: "elder", wears: "kurta", extra: "moustache" }),
  boss: R({ wears: "suit" }), hr: R({ hair: "long", wears: "suit" }), client: R({ wears: "suit", extra: "beard" }), woman: R({ age: "young", hair: "long", wears: "kurta" }), man: R({ age: "young", wears: "tshirt" }),
};
export const fromRole = (role: Role, label: string, voice: ReelPerson["voice"], seed: number, place = 0): Person => dress({ label, voice, ...ROLES[role] }, seed, place);

const tint = (hex: string, by: number) => `#${[1, 3, 5].map((k) => Math.round(Math.min(255, Math.max(0, parseInt(hex.slice(k, k + 2), 16) * (1 + by)))).toString(16).padStart(2, "0")).join("")}`;

function hairBack(p: Person): string {
  const c = tint(p.hairColor, -0.18);
  switch (p.hair) {
    case "long": return `<path d="M-50 -262C-58 -318 -30 -336 0 -336S58 -318 50 -262C50 -226 60 -190 58 -140C56 -122 40 -118 28 -124H-28C-40 -118 -56 -122 -58 -140C-60 -190 -50 -226 -50 -262Z" fill="${c}"/>`;
    case "ponytail": return `<path d="M22 -318C62 -330 82 -296 74 -250C70 -222 78 -200 66 -176C54 -186 48 -210 52 -240C54 -270 44 -290 20 -298Z" fill="${c}"/>`;
    case "bun": return `<ellipse cx="0" cy="-337" rx="25" ry="21" fill="${c}"/><path d="M-16 -330Q0 -322 16 -330" stroke="${tint(p.hairColor, 0.5)}" stroke-width="2.5" fill="none" opacity="0.5"/>`;
    case "parted": return `<path d="M-49 -262C-55 -318 -28 -332 0 -332S55 -318 49 -262C49 -238 54 -216 48 -196C36 -190 -36 -190 -48 -196C-54 -216 -49 -238 -49 -262Z" fill="${c}"/>`;
    default: return "";
  }
}

function hairFront(p: Person): string {
  const c = p.hairColor, shine = `stroke="${tint(c, p.age === "elder" ? 0.14 : 0.9)}" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.45"`;
  switch (p.hair) {
    case "bald": return `<path d="M-45 -240C-53 -256 -52 -278 -44 -290C-42 -276 -42 -262 -41 -248ZM45 -240C53 -256 52 -278 44 -290C42 -276 42 -262 41 -248Z" fill="${c}"/><path d="M-20 -300Q-6 -308 10 -304" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.28"/>`;
    case "spiky": return `<path d="M-46 -246C-52 -270 -52 -296 -40 -306L-44 -318L-26 -318L-20 -336L-4 -324L10 -340L20 -325L36 -330L36 -314C52 -300 52 -270 46 -246C44 -262 42 -274 34 -284C14 -278 -14 -280 -32 -288C-40 -276 -44 -262 -46 -246Z" fill="${c}"/><path d="M-22 -314Q-4 -322 14 -318" ${shine}/>`;
    case "curly": return `<path d="M-46 -240C-58 -246 -60 -264 -52 -272C-62 -286 -52 -304 -40 -306C-40 -324 -20 -332 -8 -326C2 -338 24 -336 30 -324C46 -324 54 -308 50 -296C62 -286 60 -268 52 -262C56 -252 52 -244 46 -240C46 -258 42 -270 34 -280C26 -274 16 -282 8 -278C-2 -284 -12 -276 -20 -282C-28 -276 -36 -278 -38 -268C-42 -260 -45 -250 -46 -240Z" fill="${c}"/><path d="M-30 -308q8 -9 18 -5M6 -318q10 -5 18 3" ${shine}/>`;
    case "long": case "parted": case "bun": case "ponytail":
      return `<path d="M-46 -236C-54 -286 -38 -327 2 -327S54 -286 46 -236C44 -262 36 -284 6 -302C-14 -290 -40 -276 -46 -236Z" fill="${c}"/><path d="M14 -314Q34 -304 39 -282" ${shine}/>`;
    default: return `<path d="M-46 -242C-53 -282 -44 -322 -6 -326C34 -332 54 -300 46 -242C44 -256 42 -266 37 -276C30 -288 18 -292 4 -290C-10 -288 -22 -290 -32 -294C-40 -282 -44 -262 -46 -242Z" fill="${c}"/><path d="M-20 -311Q4 -321 26 -310" ${shine}/>`;
  }
}

function clothes(p: Person, w: number): string {
  const c = p.cloth, dark = tint(c, -0.28), light = tint(c, 0.2);
  const body = (fill: string) => `<path d="M-27 -168C-44 -154 -${w - 6} -152 -${w} -112L-${w + 12} 30H${w + 12}L${w} -112C${w - 6} -152 44 -154 27 -168Q0 -140 -27 -168Z" fill="${fill}"/>`;
  // Where the arms meet the body, and the side away from the light.
  const folds = `<path d="M${w} -112L${w + 12} 30H${w - 22}C${w - 20} -20 ${w - 20} -60 ${w - 26} -92C${w - 20} -118 ${w - 12} -134 ${w - 16} -146C${w - 6} -138 ${w - 1} -126 ${w} -112Z" fill="#000" opacity="0.12"/><path d="M-${w - 26} -92C-${w - 20} -60 -${w - 20} -20 -${w - 22} 30M${w - 26} -92C${w - 20} -60 ${w - 20} -20 ${w - 22} 30" stroke="#000" stroke-opacity="0.2" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const collar = (fill: string) => `<path d="M-28 -170L-36 -152L-13 -122L0 -142ZM28 -170L36 -152L13 -122L0 -142Z" fill="${fill}"/>`;
  switch (p.wears) {
    case "suit": return `${body("#f3f1ec")}<path d="M-7 -140H7L11 -30L0 -14L-11 -30Z" fill="${p.voice === "female" ? "#f3f1ec" : p.hat}"/>${p.voice === "female" ? "" : `<path d="M-9 -146H9L6 -130H-6Z" fill="${tint(p.hat, -0.2)}"/>`}${collar("#ffffff")}<path d="M-30 -165C-46 -154 -${w - 6} -152 -${w} -112L-${w + 12} 30H2V-6C-14 -40 -30 -100 -30 -165ZM30 -165C46 -154 ${w - 6} -152 ${w} -112L${w + 12} 30H-2V-6C14 -40 30 -100 30 -165Z" fill="${c}"/><path d="M-32 -164L-52 -132L-38 -122L-46 -110L-6 -12C-18 -60 -30 -110 -32 -164ZM32 -164L52 -132L38 -122L46 -110L6 -12C18 -60 30 -110 32 -164Z" fill="${light}"/>${folds}`;
    case "saree": return `${body(p.trim)}<path d="M-26 -166Q0 -112 26 -166L20 -172H-20Z" fill="${p.skin.base}"/><path d="M-${w - 8} -146C-40 -152 -30 -160 -28 -166L-8 -138C20 -92 56 -50 ${w + 8} -22L${w + 12} 30H-${w + 12}L-${w} -112C-${w - 1} -128 -${w - 3} -138 -${w - 8} -146Z" fill="${c}"/><path d="M-28 -166L-8 -138C20 -92 56 -50 ${w + 8} -22" stroke="${p.trim}" stroke-width="9" fill="none"/><path d="M-52 -146C-40 -90 -8 -30 34 26M-70 -138C-64 -80 -44 -20 -16 28" stroke="${dark}" stroke-width="3" fill="none" opacity="0.6"/>${folds}`;
    case "kurta": return `${body(c)}<path d="M-24 -170Q0 -146 24 -170L28 -158Q0 -132 -28 -158Z" fill="${light}"/><path d="M-8 -142H8V-58H-8Z" fill="${light}"/>${[-126, -102, -78].map((y) => `<circle cx="0" cy="${y}" r="3" fill="${p.trim}"/>`).join("")}${folds}`;
    case "hoodie": return `<path d="M-52 -158C-62 -196 -34 -204 0 -204S62 -196 52 -158Z" fill="${dark}"/>${body(c)}<path d="M-34 -164C-30 -132 -12 -118 0 -116C12 -118 30 -132 34 -164L48 -156C42 -122 18 -98 0 -96C-18 -98 -42 -122 -48 -156Z" fill="${light}"/><path d="M-13 -108V-62M13 -108V-66" stroke="#f3efe8" stroke-width="4" stroke-linecap="round"/><path d="M-46 30L-34 -22H34L46 30Z" fill="${dark}" opacity="0.5"/>${folds}`;
    case "uniform": return `${body(c)}${collar(light)}<path d="M-${w - 28} -148L-${w - 34} 30H-${w - 52}L-${w - 46} -152ZM${w - 28} -148L${w - 34} 30H${w - 52}L${w - 46} -152Z" fill="${p.trim}"/><path d="M0 -140V30" stroke="${dark}" stroke-width="4"/><rect x="${w - 46}" y="-92" width="28" height="18" rx="3" fill="#f7f5f0"/>${folds}`;
    case "tshirt": return `${body(c)}<path d="M-27 -168Q0 -132 27 -168L33 -163Q0 -120 -33 -163Z" fill="${dark}"/>${folds}`;
    default: return `${body(c)}<path d="M0 -140V30" stroke="${dark}" stroke-width="3.5"/>${[-112, -78, -44, -10].map((y) => `<circle cx="7" cy="${y}" r="3" fill="${tint(c, 0.6)}"/>`).join("")}${collar(light)}<path d="M28 -86H58V-56Q43 -46 28 -56Z" fill="${dark}" opacity="0.45"/>${folds}`;
  }
}

function face(p: Person, pose: Pose): string {
  const { skin } = p, { t, mood } = pose, lx = (pose.look ?? 0) * 4;
  const female = p.voice === "female", old = p.age === "elder", child = p.age === "child", big = child ? 1.28 : 1;
  const lids = (t * 0.31) % 1 > 0.965 ? 0.08 : 1;
  const out: string[] = [];
  const raise = mood === "bad" ? 3 : clamp(pose.talk) * 2.5;
  for (const k of [-1, 1]) {
    const x = k * 18 + lx * 0.7;
    out.push(`<ellipse cx="${f(x)}" cy="-244" rx="${8.8 * big}" ry="${f(6.6 * big * lids)}" fill="#fbf7f2"/><circle cx="${f(x + lx * 0.5)}" cy="-244" r="${f(5.1 * big * Math.min(1, lids * 1.2))}" fill="#2a1a14"/>${lids === 1 ? `<circle cx="${f(x + lx * 0.5 + 1.6)}" cy="-246" r="1.4" fill="#fff"/>` : ""}`);
    out.push(`<path d="M${f(x - 9.5)} -243.5Q${f(x)} ${f(-255 - (big - 1) * 14 + (1 - lids) * 11)} ${f(x + 9.5)} -243" stroke="${skin.line}" stroke-width="${female ? 3.4 : 2.6}" fill="none" stroke-linecap="round"/>${female ? `<path d="M${f(x + k * 9)} -244l${k * 4.5} -3.5" stroke="${skin.line}" stroke-width="2.6" stroke-linecap="round"/>` : ""}`);
    // Brows meet and rise in the middle for bad news.
    const inner = mood === "bad" ? -4 : 0;
    out.push(`<path d="M${f(x - k * 9)} ${f(-257 - raise + inner)}Q${f(x + k * 2)} ${f(-263 - raise)} ${f(x + k * 11)} ${f(-256 - raise * 0.6)}" stroke="${old ? "#a9a49e" : p.hairColor}" stroke-width="${child ? 3 : female ? 3.4 : 5}" fill="none" stroke-linecap="round"/>`);
  }
  if (child) out.push(`<ellipse cx="-29" cy="-220" rx="8" ry="5" fill="${skin.lip}" opacity="0.22"/><ellipse cx="29" cy="-220" rx="8" ry="5" fill="${skin.lip}" opacity="0.22"/>`);
  out.push(`<path d="M${f(lx + 1)} -240C${f(lx + 3)} -230 ${f(lx + 8)} -224 ${f(lx + 6)} -220Q${f(lx + 1)} -216 ${f(lx - 5)} -220" stroke="${skin.shade}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  if (old) out.push(`<path d="M-31 -228q-3 9 1 17M31 -228q3 9 -1 17M-15 -272q15 -4 30 0" stroke="${skin.shade}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`);
  const beard = p.extra === "beard", hair = p.hairColor;
  if (beard) out.push(`<path d="M-45 -246C-46 -208 -34 -186 -17 -176Q0 -167 17 -176C34 -186 46 -208 45 -246C40 -226 32 -216 20 -214Q0 -220 -20 -214C-32 -216 -40 -226 -45 -246Z" fill="${hair}"/>`);
  const o = clamp(pose.talk * 1.4), mx = lx * 0.8;
  if (beard) out.push(`<ellipse cx="${f(mx)}" cy="-201" rx="14" ry="${f(5 + o * 6)}" fill="${skin.base}"/>`);
  if (o > 0.12) out.push(`<path d="M${f(mx - 11)} -203Q${f(mx)} ${f(-206)} ${f(mx + 11)} -203Q${f(mx + 8)} ${f(-201 + o * 15)} ${f(mx)} ${f(-201 + o * 15)}T${f(mx - 11)} -203Z" fill="#5b1f1c"/><path d="M${f(mx - 8)} -203.4Q${f(mx)} -205.5 ${f(mx + 8)} -203.4L${f(mx + 6)} -200H${f(mx - 6)}Z" fill="#fff"/>${female ? `<path d="M${f(mx - 11)} -203Q${f(mx)} -208 ${f(mx + 11)} -203" stroke="${skin.lip}" stroke-width="3" fill="none" stroke-linecap="round"/>` : ""}`);
  else out.push(`<path d="${mood === "bad" ? `M${f(mx - 10)} -199Q${f(mx)} -204 ${f(mx + 10)} -199` : `M${f(mx - 12)} -204Q${f(mx)} -195 ${f(mx + 12)} -204`}" stroke="${female ? skin.lip : skin.line}" stroke-width="${female ? 4 : 3}" fill="none" stroke-linecap="round"/>`);
  if (p.extra === "moustache") out.push(`<path d="M${f(mx)} -214C${f(mx - 8)} -218 ${f(mx - 18)} -214 ${f(mx - 22)} -206C${f(mx - 14)} -205 ${f(mx - 6)} -206 ${f(mx)} -209C${f(mx + 6)} -206 ${f(mx + 14)} -205 ${f(mx + 22)} -206C${f(mx + 18)} -214 ${f(mx + 8)} -218 ${f(mx)} -214Z" fill="${hair}"/>`);
  if (p.extra === "glasses" || p.extra === "sunglasses") {
    const dark = p.extra === "sunglasses";
    for (const k of [-1, 1]) out.push(`<rect x="${f(k * 18 + lx * 0.7 - 14.5)}" y="-256" width="29" height="24" rx="${dark ? 8 : 10}" fill="${dark ? "#1b1c22" : "#fff"}" fill-opacity="${dark ? 0.96 : 0.14}" stroke="#23242b" stroke-width="3"/><path d="M${k * 32} -247L${k * 45} -250" stroke="#23242b" stroke-width="3"/>`);
    out.push(`<path d="M${f(lx * 0.7 - 4)} -247q4 -3 8 0" stroke="#23242b" stroke-width="3" fill="none"/>`);
  }
  if (p.extra === "bindi" || (p.wears === "saree" && female)) out.push(`<circle cx="${f(lx * 0.7)}" cy="-262" r="3.4" fill="#b3202c"/>`);
  return out.join("");
}

function hat(p: Person): string {
  const c = p.hat, dark = tint(c, -0.25);
  switch (p.extra) {
    case "cap": return `<path d="M-49 -270C-54 -310 -36 -330 0 -330S54 -310 49 -270Q0 -284 -49 -270Z" fill="${c}"/><path d="M-47 -274Q0 -290 47 -274Q60 -266 61 -255Q4 -276 -51 -260Z" fill="${dark}"/><circle cx="0" cy="-330" r="4" fill="${dark}"/><path d="M0 -329Q-4 -306 0 -283" stroke="${dark}" stroke-width="2.5" fill="none"/>`;
    case "helmet": return `<path d="M-55 -246C-68 -312 -44 -346 0 -346S68 -312 55 -246L45 -250C46 -272 38 -284 0 -286C-38 -284 -46 -272 -45 -250Z" fill="${c}"/><path d="M-9 -345H9L7 -286H-7Z" fill="#fff" opacity="0.85"/><path d="M-36 -322Q-20 -338 -14 -338" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.4"/><path d="M-47 -250C-46 -210 -30 -182 -8 -174M47 -250C46 -210 30 -182 8 -174" stroke="#23242b" stroke-width="3.5" fill="none"/>`;
    case "turban": return `<path d="M-49 -262C-66 -318 -38 -352 0 -352S66 -318 49 -262C38 -282 20 -296 0 -304C-20 -296 -38 -282 -49 -262Z" fill="${c}"/><path d="M-52 -284C-24 -300 8 -322 24 -348M-56 -304C-34 -312 -10 -330 0 -351M52 -284C32 -296 10 -304 0 -304M56 -306C42 -318 28 -326 14 -330" stroke="${dark}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case "headphones": return `<path d="M-49 -250C-58 -352 58 -352 49 -250" fill="none" stroke="#23242b" stroke-width="7"/><rect x="-58" y="-264" width="17" height="34" rx="8" fill="${c}"/><rect x="41" y="-264" width="17" height="34" rx="8" fill="${c}"/>`;
    default: return "";
  }
}

/** Someone from the waist up. They breathe, blink, look about, and use a hand when they make a point. */
export function portrait(p: Person, pose: Pose): string {
  const { t, talk } = pose, female = p.voice === "female", child = p.age === "child";
  const w = child ? 66 : female ? 80 : 96;
  const breath = Math.sin(t * 1.9) * 1.6, nod = Math.sin(t * 4.1) * talk * 1.6 + (pose.look ?? 0) * 2;
  const g = clamp(pose.gesture ?? 0);
  const head = child ? 1.1 : 1;
  const { skin } = p;
  const hidesHair = ["cap", "helmet", "turban"].includes(p.extra);
  const skull = `M-44 -254C-44 -300 -26 -312 0 -312S44 -300 44 -254C44 -216 35 -194 17 -182Q0 -173 -17 -182C-35 -194 -44 -216 -44 -254Z`;
  // The raised hand: forearm up beside the shoulder, open palm.
  const arm = g > 0.01 ? `<g transform="translate(0 ${f((1 - g) * 190)}) rotate(${f(-6 + Math.sin(t * 5) * talk * 6)} ${w + 6} 20)"><path d="M${w - 16} 40L${w + 8} -66L${w + 38} -60L${w + 30} 40Z" fill="${tint(p.cloth, -0.1)}"/><path d="M${w + 10} -64L${w + 12} -84H${w + 34}L${w + 36} -60Z" fill="${skin.base}"/><path d="M${w + 8} -82C${w + 2} -96 ${w - 8} -104 ${w - 10} -112C${w - 4} -120 ${w + 4} -112 ${w + 9} -106L${w + 9} -138Q${w + 13} -145 ${w + 17} -138L${w + 19} -146Q${w + 23} -152 ${w + 27} -145L${w + 29} -140Q${w + 34} -145 ${w + 36} -137L${w + 38} -126Q${w + 43} -130 ${w + 45} -122C${w + 46} -104 ${w + 42} -90 ${w + 34} -80Z" fill="${skin.base}"/><path d="M${w + 18} -136V-116M${w + 28} -138V-116M${w + 37} -128V-112" stroke="${skin.shade}" stroke-width="2.4" stroke-linecap="round"/></g>` : "";
  return `<g transform="translate(${f(pose.x)} ${f(pose.y)}) scale(${f(pose.scale * (child ? 0.86 : 1))})"><g transform="translate(0 ${f(breath)})">`
    + `<g transform="translate(0 -180) scale(${head}) rotate(${f(nod)}) translate(0 180)">${hidesHair && p.hair !== "long" && p.hair !== "ponytail" ? "" : hairBack(p)}</g>`
    + `<path d="M-19 -206V-164Q0 -138 19 -164V-206Z" fill="${skin.shade}"/>`
    + clothes(p, w)
    + `<g transform="translate(0 -180) scale(${head}) rotate(${f(nod)}) translate(0 180)"><ellipse cx="-45" cy="-240" rx="7.5" ry="12" fill="${skin.shade}"/><ellipse cx="45" cy="-240" rx="7.5" ry="12" fill="${skin.shade}"/>${female ? `<circle cx="-46" cy="-226" r="4" fill="#e3b341"/><circle cx="46" cy="-226" r="4" fill="#e3b341"/>` : ""}<path d="${skull}" fill="${skin.base}"/><path d="M44 -254C44 -216 35 -194 17 -182Q8 -177 0 -177C22 -194 32 -222 30 -262C30 -282 26 -300 16 -310C36 -304 44 -288 44 -254Z" fill="${skin.shade}" opacity="0.42"/>${face(p, pose)}${hidesHair ? `<path d="M-46 -240C-49 -256 -48 -270 -45 -280H-38L-41 -252ZM46 -240C49 -256 48 -270 45 -280H38L41 -252Z" fill="${p.hairColor}"/>` : hairFront(p)}${hat(p)}</g>`
    + `${arm}</g></g>`;
}
