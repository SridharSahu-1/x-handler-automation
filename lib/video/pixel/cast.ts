// Who can be in a pixel story. A person is a set of choices (hair, clothes, colours); people.ts draws them.

export type Hair = "messy" | "bun" | "pony" | "waves" | "spiky" | "side" | "thin" | "bob";
export type Wear = "hoodie" | "saree" | "kurti" | "shirt" | "open" | "scarf" | "leather" | "tee";
export type Person = {
  name: string; sex: "female" | "male"; about: string;
  skin: string; skin2: string; /** Creases. */ line: string; hair: string; hair2: string; cut: Hair;
  wear: Wear; /** Clothes: main colour and its shade. */ c: string; c2: string; /** Second piece: saree's drape, dupatta, tie, inner tee. */ a: string; a2: string;
  legs: string; legs2: string; shoe: string;
  lash?: boolean; bindi?: boolean; nosepin?: boolean; ear?: "stud" | "jhumka" | "hoop"; bangles?: boolean; glasses?: boolean; tache?: boolean; stubble?: boolean; beard?: boolean;
  /** Sleeves pushed up to the elbow, and what is tattooed on the forearms. */ bare?: boolean; tattoo?: "rose" | "sleeve" | "band";
  /** Behind their captions, and the text on it. */ tag: [string, string];
};

const WARM = { skin: "#d98f62", skin2: "#b96f4c", line: "#8f4f3a" }, FAIR = { skin: "#e6a67e", skin2: "#c5805d", line: "#96553f" };
const BLACK = { hair: "#352b3a", hair2: "#54465c" }, BROWN = { hair: "#3f2420", hair2: "#7a4730" }, GREY = { hair: "#a9a3ad", hair2: "#cdc8cf" };
const JEANS = { legs: "#4a5878", legs2: "#3b4560", shoe: "#efe6cf" }, FORMAL = { legs: "#3d3a4a", legs2: "#2f2c3b", shoe: "#4a2f28" };

export const CAST = {
  mummy: { name: "Mummy", sex: "female", about: "the heart of every home story: loving, sharp, always right", ...WARM, ...BLACK, cut: "bun", wear: "saree", c: "#5f7d4f", c2: "#46613b", a: "#a8423c", a2: "#7e2f35", legs: "#a8423c", legs2: "#7e2f35", shoe: "#7a4a35", lash: true, bindi: true, nosepin: true, ear: "stud", bangles: true, tag: ["#a8423c", "#fff6e4"] },
  simran: { name: "Simran", sex: "female", about: "bright, stylish, quick with a comeback", ...FAIR, ...BROWN, cut: "pony", wear: "kurti", c: "#1f8a86", c2: "#166663", a: "#e2557a", a2: "#b13a5c", legs: "#f1e4c3", legs2: "#d3c19a", shoe: "#c98d33", lash: true, bindi: true, ear: "jhumka", bangles: true, tag: ["#d64a70", "#fff6e4"] },
  riya: { name: "Riya", sex: "female", about: "the best friend who finds everything funny", ...WARM, hair: "#2f2438", hair2: "#5d4668", cut: "waves", wear: "open", c: "#5a7fae", c2: "#41608a", a: "#f4d35e", a2: "#d3ae3a", ...JEANS, lash: true, ear: "stud", tag: ["#41608a", "#fff6e4"] },
  naina: { name: "Naina", sex: "female", about: "confident office colleague with a sharp tongue", ...FAIR, hair: "#2b1d24", hair2: "#5a3a44", cut: "waves", wear: "shirt", c: "#8d3f6b", c2: "#6b2c50", a: "#fff3da", a2: "#d9c9a4", ...FORMAL, lash: true, nosepin: true, ear: "stud", tag: ["#8d3f6b", "#fff6e4"] },
  dadi: { name: "Dadi", sex: "female", about: "grandmother: sweet face, savage one-liners", ...WARM, ...GREY, cut: "bun", wear: "saree", c: "#d8c7a0", c2: "#b9a67c", a: "#f1e8d6", a2: "#cbbd9f", legs: "#f1e8d6", legs2: "#cbbd9f", shoe: "#7a4a35", bindi: true, nosepin: true, ear: "stud", glasses: true, tag: ["#f1e8d6", "#2b2226"] },
  aarav: { name: "Aarav", sex: "male", about: "the son or young everyman: easygoing, a bit clueless", ...WARM, ...BLACK, cut: "messy", wear: "hoodie", c: "#d9a13b", c2: "#b57c2c", a: "#efe6cf", a2: "#cfc2a0", ...JEANS, tag: ["#d9a13b", "#2b2226"] },
  kabir: { name: "Kabir", sex: "male", about: "the friend with big talk and big plans", ...WARM, hair: "#2b2330", hair2: "#51435c", cut: "spiky", wear: "open", c: "#a5433a", c2: "#7d2f2c", a: "#e9e2d0", a2: "#c7bda3", ...JEANS, stubble: true, tag: ["#a5433a", "#fff6e4"] },
  dev: { name: "Dev", sex: "male", about: "the smart, over-serious techie", ...FAIR, hair: "#2e2630", hair2: "#574a5e", cut: "side", wear: "shirt", c: "#6f93b8", c2: "#50718f", a: "#f3ecdb", a2: "#d3c8ad", ...FORMAL, glasses: true, tag: ["#50718f", "#fff6e4"] },
  boss: { name: "Boss", sex: "male", about: "the manager: tie, moustache, one more small task for you", ...WARM, hair: "#3a3038", hair2: "#6b5c66", cut: "side", wear: "shirt", c: "#ece4d2", c2: "#c8bda2", a: "#9c3038", a2: "#74222b", ...FORMAL, tache: true, tag: ["#5b4a6b", "#fff6e4"] },
  papa: { name: "Papa", sex: "male", about: "father: few words, AC remote, hidden softness", ...WARM, hair: "#6d6570", hair2: "#9a919c", cut: "thin", wear: "shirt", c: "#8a9a78", c2: "#697859", a: "#eadfc4", a2: "#c9bb97", ...FORMAL, glasses: true, tache: true, tag: ["#697859", "#fff6e4"] },
  bhaiya: { name: "Bhaiya", sex: "male", about: "chaiwala, auto driver or shopkeeper who has seen it all", ...WARM, skin: "#cb8257", skin2: "#a86443", hair: "#2f2730", hair2: "#51445a", cut: "side", wear: "scarf", c: "#c7a56b", c2: "#a18149", a: "#b8463f", a2: "#8a302f", ...FORMAL, tache: true, tag: ["#b8463f", "#fff6e4"] },
  // Midnight Drama: grown-ups with a past. Only a script that names them gets them.
  zoya: { name: "Zoya", sex: "female", about: "28, startup founder in a leather jacket: bold, proud, never loses an argument", ...FAIR, hair: "#2a1c22", hair2: "#8a4f34", cut: "waves", wear: "leather", c: "#34303f", c2: "#211e2a", a: "#b3303f", a2: "#86212f", legs: "#3f4a66", legs2: "#303950", shoe: "#2a2430", lash: true, ear: "hoop", bare: true, tattoo: "rose", tag: ["#b3303f", "#fff6e4"] },
  rhea: { name: "Rhea", sex: "female", about: "27, tattoo artist with a full sleeve: cool, blunt, keeps everyone's secrets", ...WARM, hair: "#241d2c", hair2: "#c2457f", cut: "bob", wear: "tee", c: "#4a4658", c2: "#353142", a: "#e8b23c", a2: "#b98524", legs: "#6d6a50", legs2: "#54513c", shoe: "#2a2430", lash: true, nosepin: true, ear: "hoop", bare: true, tattoo: "sleeve", tag: ["#6b3f7d", "#fff6e4"] },
  vikram: { name: "Vikram", sex: "male", about: "30, the ex who came back: calm voice, black shirt, something to hide", ...FAIR, hair: "#2b2329", hair2: "#57474f", cut: "side", wear: "shirt", c: "#3a3a4a", c2: "#272733", a: "#4a4a5c", a2: "#20202a", ...JEANS, shoe: "#4a2f28", beard: true, bare: true, tattoo: "band", tag: ["#2f3a55", "#fff6e4"] },
} as const satisfies Record<string, Person>;
export type Who = keyof typeof CAST;
export const WHO = Object.keys(CAST) as [Who, ...Who[]];
export const person = (w: Who): Person => CAST[w];

const NAMES: [RegExp, Who][] = [
  [/\b(mummy|mumma|mom|maa|ma|mother|aunt|aunty|saas|bua|chachi)\b/, "mummy"], [/\b(dadi|nani|grandma|grandmother)\b/, "dadi"], [/\b(papa|dad|father|uncle|dada|nana|chacha|sasur)\b/, "papa"],
  [/\b(boss|manager|hr|sir|client|landlord|principal|teacher|interviewer|cto|ceo)\b/, "boss"], [/\b(bhaiya|chaiwala|driver|auto|shopkeeper|dukandar|delivery|waiter|guard|dhobi)\b/, "bhaiya"],
  [/\b(dev|engineer|coder|techie|it guy)\b/, "dev"],
];

/** The person a script's name stands for. The same name is always the same face; the two in a story never share one. */
export function castOne(label: string, voice: "female" | "male", taken?: Who): Who {
  const n = label.trim().toLowerCase();
  const fits = (w: Who | undefined): w is Who => !!w && w !== taken && CAST[w].sex === voice;
  const named = WHO.find((w) => n.split(/\W+/).includes(w));
  if (fits(named)) return named;
  const like = NAMES.find(([re]) => re.test(n))?.[1];
  // A woman called Manager is the office colleague, not the man with the tie.
  const own = like && CAST[like].sex !== voice ? (like === "boss" || like === "dev" ? (voice === "female" ? "naina" : like) : undefined) : like;
  if (fits(own)) return own;
  const pool = (voice === "female" ? ["simran", "riya", "naina", "mummy"] : ["aarav", "kabir", "dev", "boss"]) as Who[];
  const free = pool.slice(0, 3).filter((w) => w !== taken);
  return free[[...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % free.length];
}
