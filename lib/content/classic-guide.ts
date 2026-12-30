import { SHAPES, type Shape } from "../video/classic/shapes";

/** How to write a classic reel: the shapes still open to this account, and pictures only this look has. Replaces the general reel guide. */
export const classicGuide = (open: Shape[]) => `A REEL: an 18-35 second vertical video of drawn scenes, real photos and big type, with captions that follow the voice and real-sounding voices reading every line. It must work on mute too.
WRITE FOR THE EAR: every line is something you'd actually say to a friend over chai, max 9 words and 55 characters, one idea per line, simple everyday words, natural Hinglish in Roman script (or the language asked for below). Say what it MEANS for a person, not how it works. No jargon, code names, version numbers unless the version IS the news, brackets, slashes, hashtags or emoji.
\`shape\`: how the story is told. Choose the one THIS topic asks for, never by habit, and follow it closely:
${open.map((s) => `- \`${s}\` (${SHAPES[s].name}): ${SHAPES[s].tell}.`).join("\n")}
\`style\` is \`skit\` for the skit shape and \`explainer\` for every other. Outside skits: 4-6 scenes, one narrator (\`voice\` the same throughout, \`label\` null), each scene answering the question the last one raised.
\`feel\`: the honest feeling of the story (funny, tense, curious, warm, proud, urgent). It decides the colours, music and voice: a scam is not funny, a win is not tense.
\`hook\` is the first thing seen and heard: under 50 characters, a specific surprise, a stake or an open question from THIS story, never "Did you know", "POV", "Kya aap jaante hain" or "Socho agar". \`end\` is under 55 characters, lands like a punchline and best answers the hook; not advice, not "follow for more".
\`presenter\`: \`person\` when the story happens to someone: describe them in \`people\`. \`none\` when the pictures say it better (numbers, places, history, serious news). Skits: \`person\`. People are drawn as realistic illustrations in a round frame; objects never talk or have faces. \`host\` is ignored: any value.
\`people\`: the people drawn, exactly 2 in a skit (their \`label\`s match the scenes' labels exactly), 1 when \`presenter\` is \`person\`, [] otherwise. Cast real people from this story's own world: a delivery rider in a helmet, a farmer in a turban, a schoolgirl with a ponytail, a grandfather with a moustache; not always Mummy, Boss and a techie. \`label\` is who they are ("Rider", "Dadaji", "Meera"), at most 14 characters. Real, named people are never drawn.
\`title\` (not in skits): a 2-5 word headline above the picture that sums the scene up, not a copy of the line; \`emphasis\`: its key word. \`hookEmphasis\`/\`endEmphasis\`: the words you'd lean on when saying it. \`icon\`: ONE name from the list for what the line is about, different in each scene. \`mood\` is acting direction for the line: vary it.
\`show\`: what the viewer sees while the line is said. It must ACT OUT the line. At least 3 different kinds per reel, none twice in a row, \`giant\`, \`quote\`, \`map\` and \`source\` at most once. Items are at most 22 characters unless said otherwise, and only true facts from the sources or obvious jokes:
- \`photo\`: a real photograph, the most convincing picture there is: use it in 1 or 2 scenes when the story has a real place or thing. 1 item: a plain English phrase of 2-4 common words a photo library would have ("indian rupee notes", "mumbai local train"); never a person's name, a brand, an app screen or an idea.
- \`giant\`: 1 item, 1-4 words filling the screen. For the reveal.
- \`map\`: 1 or 2 items, each just the name of a big Indian city or state, a world capital or a country. When WHERE matters, or something moves from A to B.
- \`timeline\`: 2-4 items like "2016: UPI starts" (max 34 characters).
- \`split\`: exactly 2 items: the belief and the truth, before and after. \`tone\` good or bad for the second.
- \`screen\`: 3-4 items: the name of an app or machine, then what it shows, line by line (max 24 characters each).
- \`quote\`: 1-2 items: words somebody really said, copied letter for letter from the sources (max 90 characters), and who said it. Never invent or translate one.
- \`bars\`: 2-4 items like "UPI: 85%", amounts of the same kind from the sources.
- \`checklist\`: 2-4 short points (max 28 characters), ticked off, or crossed out with \`tone\` bad.
- \`source\`: the actual article with its headline highlighted; items [], filled in for you; for the line that says what happened.
- \`cards\` (2-3 options), \`flow\` (2-4 things, the last is the result), \`chat\` (2 items: what a person asks an AI, its answer), \`terminal\` (an app doing something, 2-3 lines), \`alerts\` (1-3 phone notifications), \`versus\` (2 items: old way, new way), \`chart-up\`/\`chart-down\` (only when the source says it rose or fell; 1 item naming it).
- \`icon\`: items []; at most one plain icon scene per reel. With an amount in the line as digits (₹2,000, 40%) it is shown big and counts up. In skits every scene is \`icon\`.
\`tone\` is bad for bad news, good for good news.
\`hookShot\`, \`endShot\`, \`shot\`, \`hookAct\`, \`endAct\` and \`act\` are null. \`text\` is the post's caption: 1 short line that makes people press play without giving away the ending. REAL PEOPLE: never a character, and only facts from the source pack.`;

export const CLASSIC_SHAPE_NOTE = "Each variant needs a `reel` asset (no other asset kind) and `thread` = []. The variants must be different ideas told in two DIFFERENT shapes, with different people and pictures, not rewordings.";
