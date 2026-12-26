import { CAST } from "./cast";
import { box, cl, el, H, HEART, INK, n1, scatter, steam, W, type Kit } from "./art";
import { head } from "./people";

// Where a story happens. The room itself is drawn once per shot type and kept as a picture; only what moves is drawn again.

export type Ambience = "rain" | "home" | "office" | "street" | "night" | "birds";
type Place = {
  about: string; sound: Ambience;
  /** The light on people's hair. */ rim: string;
  /** The room, with a floor from y = 1450 down. */ room(K: Kit, night: boolean): void;
  /** What people stand behind when we only see them from the chest up; its top edge is at y. */ front(K: Kit, y: number, t: number): void;
  /** What moves in the room. */ live?(K: Kit, t: number, night: boolean): void;
  /** Where the warm light comes from. */ lamp: [number, number, number, string, number];
};
const flat = { flat: true };
const WOOD = "#c8925a", WOOD2 = "#a56f43", WOOD3 = "#dba874", DARK = "#4d4438", STEEL = "#8f9a98", STEEL2 = "#66716f", CREAM = "#f1e4c3", RED = "#a8423c", GREEN = "#5f7d4f", GOLD = "#d9a13b", SHIRT = "#efe6cf";
const MARIGOLD = ["#e8792c", "#f2b632"], MARIGOLD2 = ["#c9601e", "#dc9c1e"];

const planks = (K: Kit, y: number, c: string, line: string) => { K.p(box(-60, y, W + 120, H - y + 60), c, flat); K.l(`M-20 ${y + 2}H1100`, INK, 7); for (let i = 0; i < 6; i++) K.l(`M${i * 240 - 100} ${y + 30}L${i * 290 - 260} 1940`, line, 8); };
const skyline = (K: Kit, x: number, y: number, w: number, h: number, far: string, near: string, lit: string, share: number) => {
  const r = scatter(3);
  for (let l = 0; l < 2; l++) for (let q = x - 20; q < x + w; ) {
    const bw = 70 + r() * 70, bh = h * (l ? 0.18 : 0.32) + r() * h * 0.22;
    K.p(box(q, y + h - bh, bw, bh + 20), l ? near : far, flat);
    for (let a = y + h - bh + 22; a < y + h - 14; a += 36) for (let b = q + 14; b < q + bw - 18; b += 28) if (r() < share) K.p(box(b, a, 12, 16), lit, flat);
    q += bw + (l ? 4 : -6);
  }
};
const pane = (K: Kit, x: number, y: number, w: number, h: number, night: boolean, bars = true) => {
  K.p(box(x - 28, y - 28, w + 56, h + 56), WOOD2);
  const d = box(x, y, w, h);
  K.p(d, night ? "#2c3b5e" : "#8fb9c9", flat);
  K.clip(d, () => { K.p(el(x + w * 0.74, y + h * 0.2, 48), night ? "#f6e3a8" : "#fff3c4", flat); skyline(K, x, y, w, h, night ? "#43557c" : "#a9c6cc", night ? "#1f2a48" : "#7fa0a8", night ? "#f7c965" : "#c9dcdc", 0.42); });
  if (bars) { K.p(box(x + w / 2 - 9, y, 18, h), WOOD2); K.p(box(x, y + h * 0.5 - 9, w, 18), WOOD2); }
  K.p(box(x - 50, y + h + 24, w + 100, 34), WOOD);
};
const garland = (K: Kit, y: number, sag: number, t = 0) => { for (let i = 0; i < 7; i++) { const q = Math.sin(t * 1.3 + i) * 5, x = 80 + i * 155 + q, b = y + 54 + Math.sin((i / 6) * 3.14) * sag * 0.6; K.p(el(x, b, 44), MARIGOLD[i % 2], { w: 5 }); K.p(el(x, b, 20), MARIGOLD2[i % 2], flat); } K.l(`M0 ${y}Q540 ${y + sag} 1080 ${y}`, GREEN, 14); };
const jar = (K: Kit, x: number, y: number, w: number, h: number, c: string) => { K.p(box(x, y - h, w, h, 10), c); K.p(box(x + 6, y - h - 20, w - 12, 24, 6), DARK); K.p(box(x + 12, y - h * 0.62, w - 24, 30), SHIRT, flat); K.p(box(x + w - 14, y - h + 12, 7, h - 24), "#2a213033", flat); };
const plant = (K: Kit, x: number, y: number, s: number, pot = RED) => { for (const a of [-60, -34, -10, 14, 38, 62]) K.p(`M${x} ${y}q${n1(a * s * 0.6)} ${n1(-90 * s)} ${n1(a * s * 1.5)} ${n1(-170 * s)}q${n1(-a * s * 0.3 + 18 * s)} ${n1(90 * s)} ${n1(-a * s * 1.3 + 6 * s)} ${n1(172 * s)}Z`, a % 20 ? GREEN : "#76985f", { w: 5 }); K.p(`M${n1(x - 58 * s)} ${y - 6}h${n1(116 * s)}l${n1(-18 * s)} ${n1(120 * s)}h${n1(-80 * s)}Z`, pot); K.p(box(x - 66 * s, y - 18, 132 * s, 26 * s, 6), pot); };
const counter = (K: Kit, y: number) => { K.p(box(-60, y, 1200, 56), WOOD); K.l(`M-40 ${y + 14}H1120`, WOOD3, 8); K.p(box(-60, y + 56, 1200, 900), WOOD2); for (const x of [40, 390, 740]) { K.p(box(x, y + 110, 310, 500, 12), WOOD); K.l(`M${x + 18} ${y + 130}V${y + 560}`, WOOD3, 7); K.p(box(x + 125, y + 140, 60, 20, 8), DARK, { w: 4 }); } };
const glass = (K: Kit, x: number, y: number, s = 1) => { K.p(`M${x - 30 * s} ${y - 84 * s}H${x + 30 * s}L${x + 24 * s} ${y}H${x - 24 * s}Z`, "#d9e4e2", { w: 5 }); K.p(`M${x - 27 * s} ${y - 62 * s}H${x + 27 * s}L${x + 22 * s} ${y - 5}H${x - 22 * s}Z`, "#b8713a", flat); K.l(`M${x - 16 * s} ${y - 74 * s}L${x - 13 * s} ${y - 16 * s}`, "#ffffff", 5 * s, { op: 0.7 }); };
export const mug = (K: Kit, x: number, y: number, c: string) => { K.l(`M${x + 34} ${y - 66}q40 6 0 46`, INK, 20); K.l(`M${x + 34} ${y - 66}q40 6 0 46`, c, 9); K.p(box(x - 38, y - 88, 76, 88, 10), c); K.p(el(x, y - 86, 34, 9), "#7a4a2f", { w: 4 }); };
const awning = (K: Kit, x: number, y: number, w: number, h: number, a: string, b: string) => { const n = Math.round(w / 90); for (let i = 0; i < n; i++) { const q = x + (i * w) / n, z = w / n; K.p(`M${n1(q)} ${y}h${n1(z)}v${h}q0 ${n1(z * 0.5)} ${n1(-z / 2)} ${n1(z * 0.5)}q${n1(-z / 2)} 0 ${n1(-z / 2)} ${n1(-z * 0.5)}Z`, i % 2 ? a : b, { w: 5 }); } K.p(box(x - 10, y - 20, w + 20, 28, 6), WOOD2); };
const bulbs = (K: Kit, t: number, y: number) => { for (let i = 0; i < 9; i++) { const x = 40 + i * 125, b = y + Math.sin((i / 8) * 3.14) * 56, on = 0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.9); K.p(el(x, b + 16, 13, 17), "#ffd98a", { w: 4 }); K.glow(x, b + 16, 70, "#ffcf70", Math.round(50 * on) / 100); } };
const wire = (K: Kit, y: number) => K.l(`M-20 ${y - 16}Q540 ${y + 114} 1100 ${y - 16}`, "#3b3350", 6);
const rain = (K: Kit, x: number, y: number, w: number, h: number, t: number) => K.clip(box(x, y, w, h), () => { const m = scatter(9); for (let i = 0; i < 26; i++) { const a = m() * w, b = ((m() * h + t * (520 + m() * 260)) % (h + 80)) - 40; K.l(`M${n1(x + a)} ${n1(y + b)}l-8 34`, "#a9c0c6", 4, { op: 0.8 }); } });

export const PLACES = {
  kitchen: {
    about: "home kitchen, rain on the window", sound: "rain", rim: "#8fb0cc", lamp: [340, 1080, 620, "#ff9d45", 0.34],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), "#8d8a5e", flat);
      const r = scatter(5);
      for (let y = -60; y < 1400; y += 108) for (let x = -60; x < W + 60; x += 108) { const v = r(); if (v < 0.1) K.p(box(x, y, 108, 108), "#a57a55", flat); else if (v < 0.34) K.p(box(x, y, 108, 108), "#7f7d55", flat); }
      for (let y = -60; y < 1400; y += 108) K.l(`M-60 ${y}h1200`, "#74734c", 4);
      for (let x = -60; x < W + 60; x += 108) K.l(`M${x} -60v1460`, "#74734c", 4);
      pane(K, 600, 250, 360, 470, night, false);
      K.p(box(40, 430, 400, 26), WOOD);
      for (const [x, c, h] of [[65, RED, 110], [155, CREAM, 90], [240, GREEN, 120], [330, GOLD, 96]] as const) jar(K, x, 430, 76, h, c);
      for (const [x, l] of [[80, 90], [160, 120], [250, 96]]) { K.l(`M${x} 456v${l}`, STEEL2, 11); K.p(el(x, 456 + l + 28, 30, 34), STEEL); }
      planks(K, 1450, "#9c7f63", "#84694f");
      K.p(box(-60, 1090, 1200, 44), WOOD); K.p(box(-60, 1134, 1200, 330), WOOD2); for (const x of [30, 300, 570, 840]) { K.p(box(x, 1160, 230, 270, 10), WOOD, { w: 5 }); K.p(box(x + 90, 1184, 50, 16, 6), DARK, { w: 4 }); }
      wire(K, 92);
    },
    live(K, t) { rain(K, 600, 250, 360, 470, t); K.p(box(771, 250, 18, 470), WOOD2); K.p(box(600, 476, 360, 18), WOOD2); bulbs(K, t, 92); },
    front(K, y, t) { counter(K, y); mug(K, 900, y + 26, CREAM); jar(K, 130, y + 24, 84, 120, GREEN); if (K.now) steam(K, 900, y - 70, t, 0.4); },
  },
  home: {
    about: "family living room with a sofa and marigold garland", sound: "home", rim: "#ffdc9a", lamp: [130, 420, 620, "#ffc65c", 0.42],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), night ? "#a47848" : "#b98a52", flat);
      for (let y = 0; y < 1450; y += 96) for (let x = ((y / 96) % 2) * 48; x < W; x += 96) K.p(box(x, y, 10, 10), "#a97b46", flat);
      K.p(box(30, 600, 250, 24), WOOD2);
      for (const [x, h, c] of [[44, 120, "#d9a441"], [126, 90, "#c98d33"], [200, 140, "#d9a441"]] as const) { K.p(`M${x} 600q-14 ${-h * 0.6} 14 ${-h * 0.7}v${-h * 0.3}h36v${h * 0.3}q28 ${h * 0.1} 14 ${h * 0.7}Z`, c); K.l(`M${x + 12} ${600 - h * 0.5}v${h * 0.34}`, "#f3cf7a", 8); }
      K.p(box(820, 470, 210, 270, 8), WOOD2); K.p(box(842, 492, 166, 226), CREAM, { w: 4 }); K.p(box(842, 640, 166, 78), "#8fae7c", flat);
      head(K, CAST.aarav, 898, 640, 0.13, { sm: 1 }); head(K, CAST.mummy, 954, 606, 0.15, { sm: 1 });
      pane(K, 430, 330, 260, 340, night);
      planks(K, 1450, "#9a6a48", "#82573a");
      K.p("M-40 1000Q-40 920 60 920H1020Q1120 920 1120 1000V1440H-40Z", "#7e4a52"); K.p(box(40, 960, 480, 240, 40), "#935a62"); K.p(box(560, 960, 480, 240, 40), "#935a62"); K.p(box(-10, 1190, 1100, 130, 40), "#a46a70"); K.p(box(90, 1010, 170, 170, 24), GOLD); K.p(box(830, 1020, 160, 160, 24), GREEN);
      K.p(el(540, 1720, 620, 150), "#8a3d42"); K.p(el(540, 1720, 540, 118), "#a8534f", { w: 5 }); K.p(el(540, 1720, 420, 84), "#c98d55", { w: 5 });
    },
    live(K, t) { garland(K, 124, 80, t); const g = 0.5 + 0.05 * Math.sin(t * 7) + 0.03 * Math.sin(t * 17); K.glow(130, 420, 300, "#ffc65c", n1(g * 5) / 10); },
    front(K, y) { K.p(box(-60, y, 1200, 60, 0), "#8c5a3a"); K.l(`M-40 ${y + 14}H1120`, "#a87350", 8); K.p(box(-60, y + 60, 1200, 900), "#6f4530"); K.l(`M540 ${y + 90}V1940`, "#5b3726", 9); K.p(el(180, y + 26, 110, 26), CREAM); for (const [a, b] of [[130, 8], [180, -4], [226, 10], [160, -14], [204, -16]]) K.p(el(a, y + b, 28, 14), "#c98d55", { w: 5 }); glass(K, 880, y + 34, 1.15); glass(K, 960, y + 40, 1.15); },
  },
  bedroom: {
    about: "small bedroom at night: lamp, window, posters", sound: "night", rim: "#a7b4e6", lamp: [170, 900, 640, "#ffb35c", 0.42],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), night ? "#55587f" : "#8a93b0", flat);
      for (let x = 0; x < W; x += 90) K.l(`M${x} -40V1450`, night ? "#4b4e74" : "#7d86a4", 8);
      pane(K, 610, 280, 340, 450, night);
      K.p("M560 230H640Q650 520 600 800H556Z", "#8d5a7a"); K.p("M1000 230H920Q910 520 960 800H1004Z", "#8d5a7a"); K.p(box(530, 214, 500, 20, 8), WOOD2);
      K.g("rotate(-4 200 400)", () => { K.p(box(80, 280, 210, 280), "#d8b04e", { w: 5 }); K.p(el(185, 390, 60), "#a8423c", flat); K.p("M150 520L176 420H196L222 520Z", "#3b2f4a", flat); });
      K.g("rotate(5 390 420)", () => { K.p(box(330, 330, 130, 180), "#5f9a94", { w: 5 }); K.g("translate(395 430) scale(.8)", () => K.p(HEART, CREAM, { w: 4 })); });
      planks(K, 1450, "#6b5160", "#594250");
      K.p(box(300, 900, 860, 340, 30), "#5d3c3c"); K.p(box(280, 1160, 880, 290, 30), "#6d82b5"); K.p(box(330, 1070, 260, 130, 40), CREAM); K.p(box(280, 1260, 880, 190, 20), "#5a6da0"); for (let x = 340; x < 1080; x += 130) K.p(el(x, 1350, 18), "#8fa2d0", flat);
      K.p(box(60, 1130, 210, 320, 10), WOOD2); K.p(box(80, 1160, 170, 110, 8), WOOD, { w: 5 }); K.p(box(150, 1000, 24, 130), DARK); K.p("M90 1010L120 880H204L236 1010Z", "#ffdf9a");
    },
    live(K, t) { K.glow(165, 950, 230, "#ffcf70", 0.42 + 0.02 * Math.round(Math.sin(t * 9))); },
    front(K, y) { K.p(`M-60 ${y + 30}Q200 ${y - 26} 540 ${y + 10}T1140 ${y + 10}V1980H-60Z`, "#6d82b5"); K.p(`M-60 ${y + 130}Q300 ${y + 80} 560 ${y + 124}T1140 ${y + 110}V1980H-60Z`, "#5a6da0"); for (let i = 0; i < 8; i++) K.p(el(60 + i * 140, y + 220 + (i % 2) * 70, 17), "#8fa2d0", flat); },
  },
  office: {
    about: "office floor with desks, monitors and a whiteboard", sound: "office", rim: "#cfe3ea", lamp: [760, 380, 620, "#ffe2a8", 0.26],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), "#93a6a3", flat); K.p(box(-60, 860, W + 120, 600), "#839693", flat); K.l("M-60 860H1140", "#73857f", 8);
      for (const x of [140, 620]) { K.p(box(x, 60, 330, 46, 8), "#fff6d8"); K.l(`M${x + 60} 60V-40M${x + 270} 60V-40`, "#5b6a68", 7); }
      pane(K, 610, 280, 400, 480, night, false); K.p(box(740, 280, 16, 480), WOOD2); K.p(box(880, 280, 16, 480), WOOD2);
      K.p(box(60, 270, 440, 330, 8), "#6f7f7c"); K.p(box(78, 288, 404, 294), "#f3efe2", { w: 4 }); K.l("M120 530V330M120 530H440", "#5b6a68", 8); K.l("M130 500L200 450L260 470L330 400L420 340", RED, 12); K.l("M400 336L424 338L418 362", RED, 10);
      for (const [x, y, c] of [[330, 470, "#f4d35e"], [400, 440, "#8fc0a9"], [390, 510, "#e59a8a"]] as const) K.p(box(x, y, 50, 46), c, { w: 4 });
      K.p(el(550, 210, 58), "#f3efe2"); K.l("M550 210V172M550 210L578 224", INK, 8);
      planks(K, 1450, "#6c7f8c", "#5f717e");
      for (const x of [-10, 390, 790]) { K.p(box(x, 1130, 330, 30, 6), WOOD); K.p(box(x + 10, 1160, 24, 290), DARK); K.p(box(x + 296, 1160, 24, 290), DARK); K.p(box(x + 80, 940, 200, 140, 8), "#2e3340"); K.p(box(x + 94, 954, 172, 112), "#79b4c4", flat); K.l(`M${x + 110} 980h90M${x + 110} 1004h130M${x + 110} 1028h60`, "#d9f0f2", 7); K.p(box(x + 164, 1080, 32, 50), "#2e3340", { w: 5 }); }
      plant(K, 540, 1010, 0.9, "#c9774a");
    },
    front(K, y) { K.p(box(-60, y, 1200, 50), "#d2a672"); K.l(`M-40 ${y + 12}H1120`, "#e5c08f", 8); K.p(box(-60, y + 50, 1200, 900), "#b58656"); K.l(`M330 ${y + 80}V1960M750 ${y + 80}V1960`, "#9c6f45", 9); mug(K, 948, y + 24, "#5a7fae"); K.p(`M90 ${y + 34}L130 ${y - 8}H300L280 ${y + 34}Z`, "#f3efe2", { w: 5 }); K.l(`M150 ${y + 6}H262M140 ${y + 20}H254`, "#a9b4b0", 6); K.p(box(1000, y - 70, 50, 90, 8), RED); K.l(`M1012 ${y - 72}l-8 -56M1028 ${y - 72}l6 -66M1040 ${y - 70}l18 -48`, GOLD, 9); },
  },
  street: {
    about: "neighbourhood street at dusk with shops and an auto-rickshaw", sound: "street", rim: "#ffc98a", lamp: [250, 700, 760, "#ffb35c", 0.3],
    room(K, night) {
      const sky = night ? ["#2b2d55", "#3f3d6b", "#5d4d7c"] : ["#e79a66", "#efb47c", "#f6cf98"];
      sky.forEach((c, i) => K.p(box(-60, -60 + i * 260, W + 120, 1600), c, flat));
      K.p(el(820, 300, 74), night ? "#f6e3a8" : "#fff0c8", flat);
      skyline(K, -40, 120, 1180, 900, night ? "#4a4874" : "#cf8a68", night ? "#34335a" : "#a96f5f", night ? "#f7c965" : "#ffe3a0", 0.36);
      K.l("M-20 380Q300 460 560 370T1100 420M-20 420Q360 520 1100 460", "#3b3350", 5);
      for (const [x, w, c, a, b] of [[-30, 400, "#8a6a86", "#e2b04a", CREAM], [370, 340, "#7a8f7a", RED, CREAM], [710, 420, "#b0785a", "#4f8a88", CREAM]] as const) {
        K.p(box(x, 760, w, 700), c); K.p(box(x + 34, 800, w - 68, 70, 8), a); K.l(`M${x + 80} 836H${x + w - 80}`, b, 14); awning(K, x + 20, 900, w - 40, 60, a, b);
        K.p(box(x + 50, 1010, w - 100, 440), x === 370 ? "#6a7f88" : "#ffe0a0"); if (x === 370) for (let y = 1040; y < 1440; y += 34) K.l(`M${x + 56} ${y}h${w - 112}`, "#566a72", 7); else for (let y = 1100; y < 1400; y += 100) { K.p(box(x + 56, y, w - 112, 16), WOOD2, { w: 4 }); for (let q = x + 76; q < x + w - 90; q += 54) K.p(box(q, y - 50, 36, 50, 6), [RED, GREEN, GOLD, "#5a7fae"][Math.round(q / 54) % 4], { w: 4 }); }
      }
      K.p(box(-60, 1450, 1200, 60), "#a99a92"); for (let x = -40; x < 1100; x += 130) K.p(box(x, 1450, 66, 60), "#d8b04e", { w: 4 }); K.p(box(-60, 1510, 1200, 480), "#5c5566"); for (let x = -40; x < 1100; x += 300) K.p(box(x, 1700, 170, 18), "#d9cfae", flat);
    },
    live(K, t) { const y = 1330, x = 1500 - ((t * 190 + 700) % 2100); K.g(`translate(${n1(x)} ${n1(y + Math.sin(t * 22) * 2)})`, () => { K.p("M-150 60Q-160 -110 -60 -130H80Q120 -120 130 60Z", GREEN); K.p("M-130 -30Q-120 -100 -60 -104H-10V-30Z", "#bfe0e6", { w: 5 }); K.p("M10 -104H70Q90 -100 96 -30H10Z", "#bfe0e6", { w: 5 }); K.p(box(-160, -20, 300, 90, 18), "#e9b93c"); K.p(el(-100, 82, 40), "#2a2730"); K.p(el(-100, 82, 16), STEEL, flat); K.p(el(90, 82, 40), "#2a2730"); K.p(el(90, 82, 16), STEEL, flat); K.p(el(-152, 14, 14), "#fff3c4", { w: 4 }); }); },
    front(K, y) { K.p(box(-60, y, 1200, 46), "#b9a79a"); K.p(box(-60, y + 46, 1200, 900), "#9a6a58"); for (let r = 0; r < 6; r++) for (let x = (r % 2) * 90 - 60; x < 1100; x += 180) K.p(box(x, y + 66 + r * 72, 168, 60, 6), r % 3 === x % 3 ? "#a87563" : "#8d5f4e", { w: 4 }); plant(K, 130, y - 60, 0.7); plant(K, 960, y - 60, 0.6, "#c9774a"); },
  },
  stall: {
    about: "roadside chai stall with a kettle and biscuit jars", sound: "street", rim: "#ffc98a", lamp: [540, 420, 760, "#ffb84f", 0.42],
    room(K, night) {
      const sky = night ? ["#2b2d55", "#3f3d6b"] : ["#d99a6b", "#eebd86"];
      sky.forEach((c, i) => K.p(box(-60, -60 + i * 420, W + 120, 1600), c, flat));
      skyline(K, -40, 260, 1180, 800, night ? "#4a4874" : "#cf8a68", night ? "#34335a" : "#a96f5f", night ? "#f7c965" : "#ffe3a0", 0.36);
      K.p(box(60, 260, 960, 1190), "#8a5c40"); for (let x = 60; x < 1020; x += 96) K.l(`M${x} 270V1440`, "#75492f", 8);
      for (const y of [620, 850]) { K.p(box(90, y, 900, 24), WOOD); for (let i = 0; i < 8; i++) { const c = ["#d8b04e", "#c9774a", GREEN, RED][(i + y) % 4]; K.p(box(120 + i * 108, y - 120, 80, 120, 14), "#dfe8e2", { w: 5 }); K.p(box(128 + i * 108, y - 78, 64, 74, 8), c, flat); K.p(box(116 + i * 108, y - 138, 88, 24, 6), RED, { w: 5 }); } }
      K.p(box(300, 330, 480, 130, 14), "#f3e2bd"); K.g("translate(540 400) scale(.9)", () => { glass(K, -120, 44, 1); glass(K, 0, 44, 1); glass(K, 120, 44, 1); });
      for (const x of [40, 1000]) K.p(box(x, 200, 40, 1250), WOOD2);
      awning(K, -20, 170, 1120, 90, RED, CREAM);
      K.p(box(-60, 1450, 1200, 540), "#6a5a5c", flat); K.l("M-20 1452H1100", INK, 7); K.p(box(120, 1100, 840, 46), WOOD); K.p(box(140, 1146, 800, 304), "#4f8a88"); for (let x = 200; x < 920; x += 120) K.p(box(x, 1190, 70, 220, 8), "#5f9d9a", { w: 5 });
    },
    live(K, t) { K.l("M540 200V300", INK, 7); const s = Math.sin(t * 1.4) * 8; K.p(el(540 + s, 320, 26, 32), "#ffe08a"); K.glow(540 + s, 320, 260, "#ffcf70", 0.55); },
    front(K, y, t) {
      K.p(box(-60, y, 1200, 52), WOOD); K.l(`M-40 ${y + 14}H1120`, WOOD3, 8); K.p(box(-60, y + 52, 1200, 900), "#4f8a88"); for (let x = 30; x < 1100; x += 210) K.p(box(x, y + 100, 160, 500, 10), "#5f9d9a", { w: 5 });
      for (const x of [60, 134, 208]) glass(K, x, y + 32, 1.1);
      // The kettle.
      K.l(`M860 ${y - 100}q90 -90 176 0`, INK, 26); K.l(`M860 ${y - 100}q90 -90 176 0`, STEEL2, 13); K.p(`M1040 ${y - 80}q70 -20 90 -74l26 12q-14 90 -110 116Z`, STEEL); K.p(`M850 ${y + 26}q-24 -130 98 -134q122 4 98 134Z`, STEEL); K.p(box(912, y - 126, 72, 24, 8), STEEL2); K.l(`M876 ${y - 10}q0 -60 40 -76`, "#c9d3cf", 12); steam(K, 1090, y - 130, t, 0.5);
    },
  },
  studio: {
    about: "tattoo studio at night: neon sign, framed designs, a black chair", sound: "night", rim: "#ff8fb0", lamp: [250, 330, 760, "#ff5d8f", 0.34],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), night ? "#3f3450" : "#6b5a78", flat); K.p(box(-60, 900, W + 120, 600), night ? "#33293f" : "#594a66", flat); K.l("M-60 900H1140", "#261e31", 10);
      for (let y = 0; y < 900; y += 74) for (let x = ((y / 74) % 2) * 90 - 60; x < W; x += 180) K.l(`M${x} ${y}h120`, night ? "#4b3e5e" : "#7a6888", 6);
      // Framed designs.
      const frame = (x: number, y: number, w: number, h: number, fn: () => void) => { K.p(box(x, y, w, h, 6), WOOD2); K.p(box(x + 16, y + 16, w - 32, h - 32), CREAM, { w: 4 }); K.g(`translate(${x + w / 2} ${y + h / 2})`, fn); };
      frame(470, 250, 170, 220, () => { K.p(el(0, -20, 36, 34), RED, { w: 5 }); K.l("M-16 -24q16 -22 30 0q-10 22 -26 12", "#7e2f35", 6); K.l("M0 14Q8 44 -4 74", GREEN, 9); });
      frame(670, 200, 150, 190, () => K.p("M0 44q-52 -44 -24 -70q20 -12 24 12q4 -24 24 -12q28 26 -24 70Z", RED, { w: 5 }));
      frame(850, 250, 180, 240, () => { K.p("M-10 -70L34 -70L10 -14H42L-28 74L-8 8H-42Z", GOLD, { w: 5 }); });
      frame(670, 430, 150, 170, () => { K.p(el(0, 0, 40), "#5a7fae", { w: 5 }); K.p(el(16, -10, 32), CREAM, flat); });
      // Mirror, shelf of inks.
      K.p(box(856, 540, 180, 330, 80), GOLD); K.p(box(876, 560, 140, 290, 64), "#9fb4c9", { w: 5 }); K.l("M900 640L960 590M900 700L986 620", "#d9e6ee", 9);
      K.p(box(40, 700, 380, 24), WOOD); [RED, "#5a7fae", GOLD, GREEN, "#8d3f6b", "#2a2730", CREAM].forEach((c, i) => { K.p(box(56 + i * 50, 634, 34, 66, 6), c, { w: 5 }); K.p(box(62 + i * 50, 618, 22, 18, 4), "#2a2730", { w: 4 }); });
      planks(K, 1450, "#4a3a48", "#3a2d3a");
      // The chair.
      K.p(box(500, 1290, 60, 150), STEEL2); K.p(box(400, 1424, 260, 34, 12), STEEL2); K.p("M330 1180H720Q750 1180 750 1220V1290H330Q300 1290 300 1236Q300 1180 330 1180Z", "#2c2735"); K.p("M690 880Q720 840 790 856Q830 870 820 920L760 1210H660Z", "#38323f"); K.l("M716 900L690 1170", "#565064", 12); K.p(box(330, 1090, 230, 40, 18), "#38323f");
    },
    live(K, t) {
      const on = Math.sin(t * 23) > -0.96 || t % 5 > 0.5, c = on ? "#ff7fa6" : "#7d4a63"; // the sign flickers now and then
      if (on) K.glow(235, 330, 330, "#ff5d8f", 0.5);
      for (const [w, q] of [[30, INK], [17, c], [6, on ? "#ffe3ec" : c]] as const) { K.l("M70 400H400", q, w * 0.6); K.l("M108 250V356M172 356V250L252 356V250M316 250V356M388 250L320 306L392 356", q, w * 0.72); }
    },
    front(K, y) {
      K.p(box(-60, y, 1200, 50), "#3b3445"); K.l(`M-40 ${y + 12}H1120`, "#6d6380", 8); K.p(box(-60, y + 50, 1200, 900), "#2c2636"); for (const x of [40, 390, 740]) { K.p(box(x, y + 100, 310, 170, 10), "#3b3445", { w: 5 }); K.p(box(x + 120, y + 170, 70, 18, 8), STEEL, { w: 4 }); }
      [RED, "#5a7fae", GOLD].forEach((c, i) => { K.p(box(90 + i * 54, y - 46, 40, 76, 8), c, { w: 5 }); K.p(box(98 + i * 54, y - 64, 24, 20, 5), "#1f1b26", { w: 4 }); });
      K.g(`translate(930 ${y + 10}) rotate(-24)`, () => { K.p(box(-90, -20, 120, 40, 12), STEEL); K.p(box(-56, -52, 60, 34, 8), "#b3303f", { w: 5 }); K.p(box(30, -11, 60, 22, 6), DARK, { w: 5 }); K.l("M90 0H120", STEEL2, 7); });
    },
  },
  door: {
    about: "the front door of the family house in warm morning light", sound: "birds", rim: "#ffe3a6", lamp: [210, 560, 900, "#ffe7a8", 0.3],
    room(K, night) {
      K.p(box(-60, -60, W + 120, 1560), night ? "#4a4470" : "#e8b98a", flat); K.p(box(-60, -60, W + 120, 480), night ? "#37345c" : "#f0c998", flat); K.glow(210, 560, 900, night ? "#8f86c8" : "#ffe39a", night ? 0.4 : 0.9); K.p(el(210, 560, 96), "#fff6d8", flat);
      for (const [x, w, h] of [[-30, 150, 430], [110, 120, 330], [220, 160, 500], [370, 120, 370]]) { K.p(box(x, 1420 - h, w, h + 40), night ? "#3a355c" : "#c98f6e", flat); for (let a = 1420 - h + 30; a < 1390; a += 54) for (let b = x + 18; b < x + w - 20; b += 38) K.p(box(b, a, 16, 22), night ? "#f7c965" : "#e0ab80", flat); }
      K.p(box(590, -40, 560, 1490), "#d8a860"); for (let i = 0; i < 13; i++) for (let j = 0; j < 4; j++) K.l(`M${620 + j * 130 + (i % 2) * 60} ${60 + i * 110}h54`, "#c49450", 8);
      K.p(box(590, -40, 34, 1490), "#b98544", flat); K.p("M520 380L560 300H1140V380Z", "#a84a3c"); for (let i = 0; i < 9; i++) K.l(`M${566 + i * 66} 306l-14 70`, "#7e2f35", 8); K.p(box(530, 378, 620, 24), WOOD2);
      K.p(box(1040, 640, 60, 260, 8), "#5b7488"); K.p(box(690, 560, 330, 870), WOOD2); K.p(box(720, 590, 270, 840), "#ffdf9a", { w: 5 }); K.p(box(760, 690, 120, 150), "#e8b45e", flat); K.p(box(720, 1330, 270, 100), "#d99a4e", flat);
      K.p(box(-60, 1450, 1200, 540), "#a87a58", flat); K.p(box(640, 1426, 460, 40), "#b9b0a0"); K.p(box(600, 1462, 500, 30), "#9d9484"); K.l("M0 1452H600", INK, 7); for (let i = 0; i < 5; i++) K.l(`M${i * 260 - 60} 1500L${i * 300 - 200} 1940`, "#94694a", 8);
      plant(K, 590, 1330, 1);
    },
    live(K, t) {
      for (let i = 0; i < 3; i++) { const x = ((300 + i * 130 + t * 30) % 1300) - 60, y = 640 + i * 46 + Math.sin(t * 2 + i) * 12, f = Math.sin(t * 11 + i) * 14; K.l(`M${n1(x - 24)} ${n1(y - f)}Q${n1(x - 8)} ${n1(y - 10)} ${n1(x)} ${n1(y)}Q${n1(x + 8)} ${n1(y - 10)} ${n1(x + 24)} ${n1(y - f)}`, "#5b4a4a", 7); }
      for (let i = 0; i < 6; i++) K.p(el(706 + i * 60 + Math.sin(t * 2 + i) * 5, 590 + (i % 2) * 18, 30), MARIGOLD[i % 2], { w: 5 }); K.l("M680 572Q855 620 1030 572", GREEN, 10);
    },
    front(K, y) { K.p(box(-60, y, 1200, 50), "#c9a07a"); K.p(box(-60, y + 50, 1200, 900), "#b98a62"); K.l(`M-40 ${y + 14}H1120`, "#dcb892", 8); for (let i = 0; i < 6; i++) K.p(el(90 + i * 180, y + 180, 46), "#a87a54", { w: 5 }); plant(K, 960, y - 60, 0.75); },
  },
} as const satisfies Record<string, Place>;
export type PlaceName = keyof typeof PLACES;
export const PLACE_NAMES = Object.keys(PLACES) as [PlaceName, ...PlaceName[]];
export const placeOf = (n: PlaceName): Place => PLACES[n];

/** The room with its light, ready to stand behind people. `soft` puts it out of focus, for close shots. */
export function backdrop(K: Kit, name: PlaceName, night: boolean, soft: boolean, wide = false) {
  const p = placeOf(name), [x, y, r, c, o] = p.lamp;
  if (soft) { K.blur(8, () => p.room(K, night)); K.blur(38, () => K.p("M300 700Q560 380 820 700L980 1700H200Z", "#1d1a30", { flat: true, op: 0.36 })); }
  else p.room(K, night);
  if (!wide) K.dim(500, soft ? 880 : 1000, 360, 1250, night ? "#141233" : "#2a1a3a", night ? 0.7 : 0.5);
  else K.dim(560, 1150, 560, 1300, night ? "#141233" : "#7a2f3a", 0.42);
  K.glow(x, y, r, c, cl(night ? o * 1.2 : o));
}
