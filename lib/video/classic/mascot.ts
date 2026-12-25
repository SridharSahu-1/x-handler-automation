import type { Character } from "../cast";
import { BAD, clamp, f, pop } from "../look";

export type Pose = {
  x: number; y: number; scale: number; t: number;
  /** 0..1, moves the mouth. */ talk: number;
  mood: "good" | "bad" | "neutral";
  /** -1 looks left, 1 looks right. */ look?: number;
  who: Character;
  /** 0..1 while in the air. */ air?: number;
  tilt?: number;
  /** Seconds since it had something to react to: arms go up and a small mark pops out beside it. */ react?: number;
};

type Body = {
  limb: string; svg: string;
  /** Eye and mouth-line colour: light on faces that are screens. */ ink?: string;
  /** Drawn over the face: glasses, moustache, fringe. */ over?: (look: number) => string;
  brows?: boolean; steam?: boolean;
};
const rr = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const edge = (c: string, w = 5) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;
const DARK = "#24120a";

/** A person: a rounded figure, face above and clothes below. Hair and details say who it is. */
function person(o: { skin?: string; hair: string; back?: string; front: string; cloth: string; detail?: string; over?: Body["over"]; brows?: boolean }): Body {
  const skin = o.skin ?? "#e0a070";
  const shape = "M-50 -88C-50 -132 -30 -150 0 -150S50 -132 50 -88V-34Q50 -11 28 -11H-28Q-50 -11 -50 -34Z";
  return {
    limb: skin, brows: o.brows ?? true, over: o.over,
    svg: `${o.back ? `<path d="${o.back}" fill="${o.hair}"/>` : ""}<path d="${shape}" fill="${skin}"/><path d="M-50 -46Q0 -30 50 -46V-34Q50 -11 28 -11H-28Q-50 -11 -50 -34Z" fill="${o.cloth}"/>${o.detail ?? ""}<path d="${shape}" fill="none" ${edge("#4a2616", 4.5)}/><path d="${o.front}" fill="${o.hair}"/>`,
  };
}
const SHORT = "M-52 -96C-54 -138 -32 -158 2 -157S54 -136 52 -96C46 -112 40 -122 24 -124C4 -120 -20 -122 -34 -126C-44 -118 -48 -108 -52 -96Z";
const PARTED = "M-52 -92C-55 -138 -32 -158 0 -158S55 -138 52 -92C48 -112 34 -128 0 -134C-34 -128 -48 -112 -52 -92Z";
const BUN = "M-26 -158a26 24 0 1 1 52 0a26 24 0 1 1 -52 0Z";
const LONG = "M-60 -40C-66 -120 -50 -162 0 -162S66 -120 60 -40Q48 -30 40 -44V-110H-40V-44Q-48 -30 -60 -40Z";
const bindi = (look: number) => `<circle cx="${f(look)}" cy="-107" r="4.5" fill="#d8203f"/>`;
const earrings = [-51, 51].map((x) => `<circle cx="${x}" cy="-66" r="6.5" fill="#ffcf3f" stroke="#a9572a" stroke-width="2.5"/>`).join("");
const glasses = (look: number) => [-1, 1].map((k) => `<circle cx="${f(k * 19 + look)}" cy="-84" r="16" fill="#fff" fill-opacity="0.18" stroke="${DARK}" stroke-width="4.5"/>`).join("") + `<path d="M${f(look - 3)} -84h6" stroke="${DARK}" stroke-width="4.5"/>`;
const moustache = (color: string) => (look: number) => `<path d="M${f(look)} -69c-7 -5 -16 -3 -20 5c7 2 14 1 20 -2c6 3 13 4 20 2c-4 -8 -13 -10 -20 -5Z" fill="${color}"/>`;
const tie = (color: string) => `<path d="M-16 -41L0 -25L16 -41L0 -37Z" fill="#fff"/><path d="M-5 -36H5L7 -17L0 -11L-7 -17Z" fill="${color}"/>`;

const BODIES: Record<Character, Body> = {
  mummy: person({ hair: "#2b1a14", back: BUN, front: PARTED, cloth: "#c2255c", detail: `<path d="M-50 -46Q-10 -36 34 -11H8Q-24 -24 -50 -30Z" fill="#ffc44d"/>`, over: (l) => bindi(l) + earrings }),
  "elder-woman": person({ hair: "#d9d6d2", back: BUN, front: PARTED, cloth: "#6b7fb5", detail: `<path d="M-50 -46Q-10 -36 34 -11H8Q-24 -24 -50 -30Z" fill="#fff"/>`, over: (l) => glasses(l) + bindi(l) + earrings, brows: false }),
  papa: person({ hair: "#2b1a14", front: SHORT, cloth: "#4d7ea8", detail: `<path d="M-16 -41L0 -25L16 -41" fill="none" stroke="#fff" stroke-width="6"/>`, over: moustache("#2b1a14") }),
  "elder-man": person({ hair: "#d9d6d2", front: SHORT, cloth: "#efe7d6", detail: `<path d="M0 -38V-14" stroke="#b9a988" stroke-width="4"/>`, over: (l) => glasses(l) + moustache("#d9d6d2")(l), brows: false }),
  boss: person({ hair: "#1d1a1a", front: SHORT, cloth: "#262b3d", detail: tie("#d8203f") }),
  hr: person({ hair: "#3a2018", back: LONG, front: PARTED, cloth: "#0e8f7e", detail: `<path d="M-20 -41L0 -24L20 -41" fill="none" stroke="#ffd34d" stroke-width="5"/>${rr(-10, -27, 20, 15, 3, "#fff")}` }),
  client: person({ skin: "#d08f60", hair: "#3b2a20", front: SHORT, cloth: "#8a5cf0", detail: `<path d="M-16 -41L0 -25L16 -41" fill="none" stroke="#fff" stroke-width="6"/>`, over: (l) => [-1, 1].map((k) => rr(+(k * 19 + l - 17).toFixed(1), -97, 34, 24, 9, "#17171b", `fill-opacity="0.82"`)).join("") + `<path d="M${f(l - 4)} -88h8" stroke="#17171b" stroke-width="5"/>`, brows: false }),
  woman: person({ hair: "#2b1a14", back: LONG, front: PARTED, cloth: "#f0a020" }),
  man: person({ hair: "#1d1512", front: SHORT, cloth: "#3f8f5f", detail: `<path d="M-9 -38V-22M9 -38V-22" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`, over: glasses, brows: false }),

  chai: {
    limb: "#6d3418", steam: true,
    svg: `<path d="M-57 -146H57L43 -20Q42 -11 33 -11H-33Q-42 -11 -43 -20Z" fill="#fff" fill-opacity="0.92"/><path d="M-54 -122H54L43 -22Q42 -13 33 -13H-33Q-42 -13 -43 -22Z" fill="#c97a41"/><ellipse cx="0" cy="-122" rx="54" ry="7" fill="#ffd9ab"/><path d="M-30 -34L-33 -20M-10 -34L-11 -18M10 -34L11 -18M30 -34L33 -20" stroke="#6d3418" stroke-opacity="0.35" stroke-width="5" stroke-linecap="round"/><path d="M-46 -112L-38 -40" stroke="#fff" stroke-opacity="0.55" stroke-width="7" stroke-linecap="round"/><path d="M-57 -146H57L43 -20Q42 -11 33 -11H-33Q-42 -11 -43 -20Z" fill="none" ${edge("#6d3418")}/>`,
  },
  robot: {
    limb: "#5a6785", ink: "#7df3ff",
    svg: `<path d="M0 -138V-160" stroke="#5a6785" stroke-width="7"/><circle cx="0" cy="-166" r="10" fill="#ff6a1f"/>${rr(-66, -96, 14, 34, 6, "#5a6785")}${rr(52, -96, 14, 34, 6, "#5a6785")}${rr(-56, -138, 112, 127, 30, "#d5deef", edge("#3c4660"))}${rr(-42, -116, 84, 74, 20, "#1b2238")}<circle cx="-14" cy="-25" r="5" fill="#ff6a1f"/><circle cx="2" cy="-25" r="5" fill="#12a866"/>`,
  },
  phone: {
    limb: "#3a3f55", svg: `${rr(-46, -158, 92, 147, 20, "#2a2d3c", edge("#15171f"))}${rr(-37, -146, 74, 123, 11, "#8fd0ff")}${rr(-14, -142, 28, 8, 4, "#2a2d3c")}${[-24, 0, 24].map((x, k) => rr(x - 9, -43, 18, 15, 5, ["#ff6a1f", "#12a866", "#6d4dff"][k])).join("")}`,
  },
  laptop: {
    limb: "#566078", ink: "#ffffff", svg: `${rr(-64, -140, 128, 104, 14, "#c9d1e0", edge("#3c4660"))}${rr(-54, -130, 108, 84, 7, "#23283b")}<path d="M-46 -121h22M-46 -112h13" stroke="#5fd18c" stroke-width="4" stroke-linecap="round"/><path d="M-70 -34H70L80 -16Q80 -11 74 -11H-74Q-80 -11 -80 -16Z" fill="#e3e8f2" ${edge("#3c4660")}/>${rr(-16, -28, 32, 8, 4, "#a9b3c7")}`,
  },
  coin: {
    limb: "#9a6200", svg: `<circle cx="0" cy="-78" r="66" fill="#ffc22e" ${edge("#9a6200")}/><circle cx="0" cy="-78" r="53" fill="#ffd766" stroke="#e09d10" stroke-width="4"/><path d="M-13 -44H13M-13 -36H13M-6 -44C12 -44 12 -28 -8 -28L8 -15" transform="translate(0 -83) scale(0.8)" stroke="#b87a05" stroke-width="6" stroke-linecap="round" fill="none"/>`,
  },
  bag: {
    limb: "#8a4a12", svg: `<path d="M-24 -126C-24 -168 24 -168 24 -126" fill="none" ${edge("#8a4a12", 8)}/><path d="M-52 -126H52L58 -22Q58 -11 47 -11H-47Q-58 -11 -58 -22Z" fill="#ff9d42" ${edge("#8a4a12")}/><path d="M-53 -108H53" stroke="#8a4a12" stroke-opacity="0.35" stroke-width="5"/>`,
  },
  document: {
    limb: "#5d6272", svg: `<path d="M-50 -152H24L52 -124V-20Q52 -11 43 -11H-43Q-52 -11 -52 -20V-143Q-52 -152 -43 -152Z" fill="#ffffff" ${edge("#4b5061")}/><path d="M24 -152V-133Q24 -124 33 -124H52Z" fill="#cfd5e3" ${edge("#4b5061", 4)}/><path d="M-36 -132H8M-36 -118H-4" stroke="#b9c0d0" stroke-width="6" stroke-linecap="round"/><path d="M-36 -32H10" stroke="#b9c0d0" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="-32" r="12" fill="#d8203f"/>`,
  },
  globe: {
    limb: "#15508a", svg: `<circle cx="0" cy="-78" r="66" fill="#6cc3ff" ${edge("#15508a")}/><path d="M-62 -98C-44 -90 -40 -118 -22 -122S-10 -140 -20 -141C-42 -134 -57 -118 -62 -98ZM22 -140C14 -128 34 -122 40 -112S58 -104 62 -98C56 -118 42 -133 22 -140ZM-60 -54C-44 -58 -34 -44 -36 -32S-34 -22 -36 -24C-48 -31 -56 -42 -60 -54ZM20 -28C28 -44 50 -42 59 -50C52 -30 36 -17 18 -14Z" fill="#4cc27a"/>`,
  },
  lock: {
    limb: "#6b4a00", svg: `<path d="M-31 -112V-128C-31 -170 31 -170 31 -128V-112" fill="none" ${edge("#7c8497", 13)}/>${rr(-56, -118, 112, 107, 24, "#ffb92e", edge("#6b4a00"))}<path d="M0 -36V-24" stroke="#6b4a00" stroke-width="8" stroke-linecap="round"/><circle cx="0" cy="-37" r="7" fill="#6b4a00"/>`,
  },
  car: {
    limb: "#7d1a2c", svg: `<path d="M-46 -106L-34 -142Q-31 -150 -22 -150H22Q31 -150 34 -142L46 -106Z" fill="#bfe6ff" ${edge("#7d1a2c")}/>${rr(-66, -110, 132, 84, 24, "#f0445c", edge("#7d1a2c"))}${rr(-58, -32, 26, 22, 8, "#22242c")}${rr(32, -32, 26, 22, 8, "#22242c")}<circle cx="-50" cy="-62" r="9" fill="#fff3b0"/><circle cx="50" cy="-62" r="9" fill="#fff3b0"/>${rr(-17, -44, 34, 11, 4, "#fff")}`,
  },
  chip: {
    limb: "#20443a", ink: "#ffffff", svg: `<path d="${[-32, -11, 11, 32].map((k) => `M${k} -152V-138M${k * 1} -22V-8M-68 ${k - 80}H-54M54 ${k - 80}H68`).join("")}" stroke="#d9a930" stroke-width="8" stroke-linecap="round"/>${rr(-56, -138, 112, 118, 14, "#1f7a5c", edge("#123d30"))}${rr(-42, -122, 84, 88, 9, "#17372e")}`,
  },
  rocket: {
    limb: "#59627a", svg: `<path d="M-14 -14Q0 22 14 -14Z" fill="#ff9d2e"/><path d="M-40 -70L-66 -24L-36 -28ZM40 -70L66 -24L36 -28Z" fill="#f0445c" ${edge("#3c4660")}/><path d="M0 -172C34 -146 46 -110 44 -72L36 -14H-36L-44 -72C-46 -110 -34 -146 0 -172Z" fill="#f4f6fb" ${edge("#3c4660")}/><path d="M0 -172C17 -159 28 -143 35 -124H-35C-28 -143 -17 -159 0 -172Z" fill="#f0445c"/>`,
  },
  ball: {
    limb: "#6d1420", svg: `<circle cx="0" cy="-78" r="66" fill="#d3293f" ${edge("#6d1420")}/><path d="M-52 -116Q0 -138 52 -116M-57 -106Q0 -128 57 -106" stroke="#fff" stroke-width="3.5" fill="none"/><path d="M-55 -111Q0 -133 55 -111" stroke="#fff" stroke-width="13" stroke-dasharray="3 7" fill="none"/>`,
  },
  cloud: {
    limb: "#4a6a94", svg: `<path d="M-44 -14C-84 -14 -86 -72 -52 -78C-56 -124 -8 -146 16 -112C48 -124 66 -94 56 -72C86 -62 80 -14 46 -14Z" fill="#e9f3ff" ${edge("#4a6a94")}/>`,
  },
  gamepad: {
    limb: "#33265e", ink: "#ffffff", svg: `<path d="M-38 -128H38C74 -128 82 -60 78 -30C75 -6 50 -8 40 -32L36 -40H-36L-40 -32C-50 -8 -75 -6 -78 -30C-82 -60 -74 -128 -38 -128Z" fill="#6d4dff" ${edge("#33265e")}/><path d="M-56 -92V-72M-66 -82H-46" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="52" cy="-92" r="6" fill="#ffcf3f"/><circle cx="60" cy="-76" r="6" fill="#ff6a8a"/>`,
  },
};

/** A character: one of the bodies above with the same moving face, arms and legs. The origin is between its feet. */
export function mascot(p: Pose): string {
  const { t, talk, mood } = p;
  const air = p.air ?? 0;
  const look = (p.look ?? 0) * 7;
  const breath = Math.sin(t * 3.2) * 0.018;
  const sy = 1 + breath + air * 0.1 + talk * 0.03;
  const body = BODIES[p.who];
  const ink = body.ink ?? DARK;
  const blink = (t * 0.37) % 1 > 0.96 ? 0.12 : 1;
  const wide = mood === "bad" ? 1.25 : 1;
  const swing = Math.sin(t * 6) * (4 + talk * 16);
  const cheer = p.react === undefined || p.react < 0 ? 0 : Math.max(0, pop(p.react, 0.35)) * clamp((1.3 - p.react) / 0.3);
  const lift = air * 34 + (mood === "bad" ? 0 : cheer * 52);
  const out = [`<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.tilt ?? 0)}) scale(${f(p.scale / Math.sqrt(sy))} ${f(p.scale * sy)})">`];
  // Steam
  if (body.steam) for (const k of [-1, 1]) {
    const u = (t * 0.55 + (k > 0 ? 0.5 : 0)) % 1;
    out.push(`<path d="M${k * 16} ${f(-158 - u * 34)}q9 -10 0 -20t0 -20" stroke="#c9a37e" stroke-width="6" stroke-linecap="round" fill="none" opacity="${f(0.75 * Math.sin(u * Math.PI))}"/>`);
  }
  // Legs, then arms behind the glass
  const kick = air * 8;
  out.push(`<path d="M-20 -46L${f(-20 - kick)} -3M20 -46L${f(20 + kick)} -3" stroke="${body.limb}" stroke-width="12" stroke-linecap="round"/>`);
  out.push(`<path d="M-46 -70L${f(-74)} ${f(-58 - swing - lift)}M46 -70L74 ${f(-58 + swing * (talk > 0.1 ? -1 : 1) - lift)}" stroke="${body.limb}" stroke-width="10" stroke-linecap="round"/>`);
  out.push(body.svg);
  // Face
  for (const k of [-1, 1]) {
    out.push(`<ellipse cx="${f(k * 19 + look)}" cy="-84" rx="${f(6.5 * wide)}" ry="${f(9.5 * wide * blink)}" fill="${ink}"/><circle cx="${f(k * 19 + look + 2)}" cy="-88" r="${blink === 1 ? 2.4 : 0}" fill="#fff"/>`);
    if (body.brows) out.push(`<path d="M${f(k * 19 + look - 9)} -100q9 -6 18 0" stroke="${ink}" stroke-width="4" stroke-linecap="round" fill="none"/>`);
  }
  const open = clamp(talk * 1.5);
  if (open > 0.12) out.push(`<ellipse cx="${f(look)}" cy="-58" rx="${f(9 + open * 3)}" ry="${f(2 + open * 10)}" fill="#5a1717"/><ellipse cx="${f(look)}" cy="${f(-55 + open * 4)}" rx="6" ry="${f(open * 4)}" fill="#f2787c"/>`);
  else out.push(`<path d="${mood === "bad" ? `M${f(look - 10)} -53q10 -9 20 0` : `M${f(look - 11)} -62q11 11 22 0`}" stroke="${ink}" stroke-width="5" stroke-linecap="round" fill="none"/>`);
  if (body.over) out.push(body.over(look));
  if (cheer > 0.01) {
    // "!" for bad news, a burst for everything else.
    if (mood === "bad") out.push(`<g transform="translate(84 -168) rotate(12) scale(${f(cheer)})"><path d="M0 -34V2" stroke="${BAD}" stroke-width="13" stroke-linecap="round"/><circle cx="0" cy="22" r="7.5" fill="${BAD}"/></g>`);
    else for (const a of [-62, -38, -14, 14, 38, 62]) {
      const r = (a * Math.PI) / 180, from = 150 + 26 * cheer, len = 24 * cheer * clamp((0.8 - p.react!) / 0.4);
      if (len > 0.5) out.push(`<path d="M${f(Math.sin(r) * from * 0.75)} ${f(-50 - Math.cos(r) * from)}l${f(Math.sin(r) * len)} ${f(-Math.cos(r) * len)}" stroke="#ffb02e" stroke-width="9" stroke-linecap="round"/>`);
    }
  }
  return `${out.join("")}</g>`;
}
