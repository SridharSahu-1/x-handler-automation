import * as THREE from "three";
import type { PartKind } from "./types";

/** The geometry behind the studio, without any drawing, so it can be tested. */

/** One name for the same bone in different programs: "mixamorig:LeftArm", "LeftArm_012" and "upper_arm.L" all agree. */
export function boneKey(name: string): string {
  // The loader drops dots, so Blender's "thigh.L" arrives as "thighL".
  let n = name.replace(/([a-z\d])([LR])(_\d+)?$/, "$1_$2").toLowerCase().replace(/^.*:/, "").replace(/^mixamorig\d*/, "").replace(/^(def|org|mch|bip0*1|cc_base|j_bip(?:_c)?|valvebiped)[-_. ]+/, "").replace(/_0\d+$/, "");
  const side = /(^|[-_. ])(l|left)([-_. ]|$)|^left|left$/.test(n) ? "l" : /(^|[-_. ])(r|right)([-_. ]|$)|^right|right$/.test(n) ? "r" : "";
  n = n.replace(/left|right/g, "").replace(/(^|[-_. ])[lr](?=[-_. ]|$)/g, "").replace(/[-_. ]/g, "");
  const same: Record<string, string> = {
    pelvis: "hips", hip: "hips", waist: "spine", necktwist01: "neck", spine01: "spine", spine1: "spine1", spine02: "spine1", chest: "spine1", spine03: "spine2", upperchest: "spine2",
    collarbone: "shoulder", clavicle: "shoulder", upperarm: "arm", uparm: "arm", lowerarm: "forearm", wrist: "hand",
    thigh: "upleg", upperleg: "upleg", calf: "leg", shin: "leg", lowerleg: "leg", ankle: "foot", ball: "toebase", toe: "toebase", toes: "toebase",
  };
  const finger = n.match(/^f?(thumb|index|mid|middle|ring|pinky|little)0?(\d)$/);
  if (finger) n = `hand${{ mid: "middle", little: "pinky" }[finger[1]] ?? finger[1]}${finger[2]}`;
  return (same[n] ?? n) + (side && `.${side}`);
}

/** A first guess at what a piece of a character is; the person can correct it. */
export function guessPart(name: string): PartKind {
  const n = name.toLowerCase();
  // A head with its hair in one piece has to stay when new hair goes on.
  if (/hair|bangs|ponytail|wig|scalp/.test(n)) return /head|face|skin|body/.test(n) ? "body" : "hair";
  if (/shoe|boot|heel|sneaker|sandal|footwear/.test(n)) return "shoes";
  if (/dress|cloth|shirt|skirt|top|pant|trouser|jean|short|suit|jacket|coat|saree|sari|kurta|lehenga|sweater|hoodie|outfit|costume|_look|stocking|sock|bra|under|bikini|corset|belt|tie/.test(n)) return "clothes";
  if (/body|skin|head|face|eye|teeth|tongue|lash|brow|mouth|hand|nail|arm|leg/.test(n)) return "body";
  return "other";
}

export type Cloud = {
  /** World positions and normals at rest, xyz after xyz. */
  pos: Float32Array;
  nor: Float32Array;
  /** Four bones and weights per point, into `bones`. Empty when the model has no skeleton. */
  idx: Uint16Array;
  wgt: Float32Array;
  bones: THREE.Bone[];
  inverses: THREE.Matrix4[];
};

/** Points of the character's surface as it stands now, with what moves each of them. */
export function bodyCloud(meshes: THREE.Mesh[], max = 20000): Cloud {
  const bones: THREE.Bone[] = [], inverses: THREE.Matrix4[] = [], known = new Map<string, number>();
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], wgt: number[] = [];
  const p = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix4(), part = new THREE.Matrix4(), sum = new THREE.Matrix4(), w = [0, 0, 0, 0];
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const g = mesh.geometry, P = g.attributes.position, step = Math.max(1, Math.ceil(P.count / max));
    if (!g.attributes.normal) g.computeVertexNormals();
    const N = g.attributes.normal, skin = mesh instanceof THREE.SkinnedMesh ? mesh : null;
    const map = skin?.skeleton.bones.map((b, i) => {
      // The same bone can be tied to two meshes in different ways, so both parts make its identity.
      const key = `${b.uuid}|${skin.skeleton.boneInverses[i].elements.map((e) => e.toFixed(4)).join()}|${skin.bindMatrix.elements.map((e) => e.toFixed(4)).join()}`;
      let at = known.get(key);
      if (at === undefined) {
        at = bones.length;
        known.set(key, at);
        bones.push(b);
        inverses.push(new THREE.Matrix4().multiplyMatrices(skin.skeleton.boneInverses[i], skin.bindMatrix));
      }
      return at;
    });
    for (let i = 0; i < P.count; i += step) {
      if (skin && map) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        sum.elements.fill(0);
        for (let k = 0; k < 4; k++) w[k] = sw.getComponent(i, k);
        const t = w[0] + w[1] + w[2] + w[3] || 1;
        for (let k = 0; k < 4; k++) {
          const b = map[si.getComponent(i, k)] ?? 0;
          idx.push(b);
          wgt.push(w[k] / t);
          if (!w[k]) continue;
          part.multiplyMatrices(bones[b].matrixWorld, inverses[b]);
          for (let e = 0; e < 16; e++) sum.elements[e] += (part.elements[e] * w[k]) / t;
        }
        q.fromBufferAttribute(N, i).transformDirection(sum);
      } else {
        p.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
        q.fromBufferAttribute(N, i).transformDirection(nm.copy(mesh.matrixWorld));
        idx.push(0, 0, 0, 0);
        wgt.push(0, 0, 0, 0);
      }
      pos.push(p.x, p.y, p.z);
      nor.push(q.x, q.y, q.z);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx), wgt: new Float32Array(wgt), bones, inverses };
}

/** The body without what hangs on the head: hair and face mustn't push a collar around. */
export function belowHead(body: Cloud, head: THREE.Object3D | undefined): Cloud {
  const on = new Set(body.bones.flatMap((b, i) => (b === head ? [i] : []))), keep: number[] = [];
  if (!on.size) return body;
  for (let i = 0; i < body.pos.length / 3; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (on.has(body.idx[i * 4 + k])) w += body.wgt[i * 4 + k];
    if (w < 0.5) keep.push(i);
  }
  const take = <T extends Float32Array | Uint16Array>(from: T, to: T, n: number) => (keep.forEach((i, r) => to.set(from.subarray(i * n, i * n + n), r * n)), to), size = keep.length;
  return { ...body, pos: take(body.pos, new Float32Array(size * 3), 3), nor: take(body.nor, new Float32Array(size * 3), 3), idx: take(body.idx, new Uint16Array(size * 4), 4), wgt: take(body.wgt, new Float32Array(size * 4), 4) };
}

/** Finds the closest points quickly: points are sorted into small boxes. */
export class Near {
  private grid = new Map<number, number[]>();
  constructor(private pos: Float32Array, private cell = 0.04) {
    for (let i = 0; i < pos.length / 3; i++) {
      const k = this.key(Math.floor(pos[i * 3] / cell), Math.floor(pos[i * 3 + 1] / cell), Math.floor(pos[i * 3 + 2] / cell)), g = this.grid.get(k);
      if (g) g.push(i);
      else this.grid.set(k, [i]);
    }
  }
  /** One number per box, good for 2,048 boxes each way. */
  private key(a: number, b: number, c: number) {
    return ((a + 1024) * 2048 + b + 1024) * 2048 + c + 1024;
  }
  /** The closest point and how far it is, or null when there's none within `rings` boxes. Much quicker than find. */
  one(x: number, y: number, z: number, rings: number): [number, number] | null {
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell), cz = Math.floor(z / this.cell), P = this.pos;
    let at = -1, low = Infinity;
    for (let r = 0; r < rings && low > ((r - 1) * this.cell) ** 2; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r, face = Math.abs(a) === r || Math.abs(b) === r; d <= r; d += face ? 1 : 2 * r) {
        for (const i of this.grid.get(this.key(cx + a, cy + b, cz + d)) ?? []) {
          const m = (P[i * 3] - x) ** 2 + (P[i * 3 + 1] - y) ** 2 + (P[i * 3 + 2] - z) ** 2;
          if (m < low) [at, low] = [i, m];
        }
      }
    }
    return at < 0 ? null : [at, Math.sqrt(low)];
  }
  /** Up to `n` closest points as [index, distance], nearest first. */
  find(x: number, y: number, z: number, n = 4, rings = 14): [number, number][] {
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell), cz = Math.floor(z / this.cell), out: [number, number][] = [];
    for (let r = 0; r < rings; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r, face = Math.abs(a) === r || Math.abs(b) === r; d <= r; d += face ? 1 : Math.max(1, 2 * r)) {
        for (const i of this.grid.get(this.key(cx + a, cy + b, cz + d)) ?? []) out.push([i, Math.hypot(this.pos[i * 3] - x, this.pos[i * 3 + 1] - y, this.pos[i * 3 + 2] - z)]);
      }
      // One ring further than the first find, because a neighbour box can hold a closer point.
      if (out.length >= n && out.sort((u, v) => u[1] - v[1])[n - 1][1] <= r * this.cell) break;
    }
    return out.sort((u, v) => u[1] - v[1]).slice(0, n);
  }
}

/** Which points of a surface touch, treating points at the same place as one: textures split them along seams. */
function weld(g: THREE.BufferGeometry) {
  const P = g.attributes.position, same = new Map<string, number>(), rep = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`, at = same.get(k);
    if (at === undefined) same.set(k, i);
    rep[i] = at ?? i;
  }
  const next = new Map<number, Set<number>>(), n = g.index ? g.index.count : P.count, at = (i: number) => rep[g.index ? g.index.getX(i) : i];
  for (const i of same.values()) next.set(i, new Set());
  for (let i = 0; i + 2 < n; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    next.get(a)!.add(b).add(c);
    next.get(b)!.add(a).add(c);
    next.get(c)!.add(a).add(b);
  }
  return { rep, next };
}

/** Where the body bulges between two points of the cloth it still cuts through, so every point of the skin pushes back too. */
function pushOut(at: Map<number, THREE.Vector3>, next: Map<number, Set<number>>, body: Cloud, gap: number) {
  const list = [...at.keys()], flat = new Float32Array(list.length * 3), start = list.map((i) => at.get(i)!.clone()), box = new THREE.Box3();
  // How far apart neighbouring points of the cloth are: skin further off than that is in an opening, not under cloth.
  const reach = list.map((i) => Math.max(0, ...[...next.get(i)!].map((j) => at.get(i)!.distanceTo(at.get(j)!))));
  const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    list.forEach((i, r) => at.get(i)!.toArray(flat, r * 3));
    const near = new Near(flat, 0.03), push = new Map<number, THREE.Vector3>();
    box.setFromArray(flat).expandByScalar(0.03);
    for (let i = 0; i < body.pos.length; i += 3) {
      if (!box.containsPoint(v.fromArray(body.pos, i))) continue;
      if (!near.one(v.x, v.y, v.z, 3)) continue;
      const three = near.find(v.x, v.y, v.z, 3, 4);
      if (three.length < 3) continue;
      n.fromArray(body.nor, i);
      c.set(0, 0, 0);
      let t = 0;
      for (const [r, far] of three) {
        const w = 1 / (far + 0.003);
        t += w;
        c.addScaledVector(d.fromArray(flat, r * 3), w);
      }
      const out = c.divideScalar(t).sub(v).dot(n), aside = Math.sqrt(Math.max(0, c.lengthSq() - out * out));
      if (out >= gap || out < -0.07 || aside > Math.max(0.008, reach[three[0][0]] * 0.6)) continue;
      for (const [r] of three) {
        const p = push.get(r);
        if (!p || p.length() < gap - out) push.set(r, n.clone().multiplyScalar(gap - out));
      }
    }
    if (!push.size) break;
    for (const [r, p] of push) {
      const point = at.get(list[r])!, moved = point.clone().addScaledVector(p, 0.8).sub(start[r]).clampLength(0, 0.07);
      point.copy(start[r]).add(moved);
    }
  }
}

/**
 * Dresses the character: lifts the cloth clear of the body and ties every point of it to the same bones as the skin
 * beneath, so any dress follows any skeleton. `geometry` is in world space and is changed in place.
 */
export function tieToBody(geometry: THREE.BufferGeometry, body: Cloud, near: Near, gap: number) {
  const P = geometry.attributes.position, count = P.count;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const N = geometry.attributes.normal, skinned = body.bones.length > 0, { rep, next } = weld(geometry);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), bn = new THREE.Vector3(), bp = new THREE.Vector3(), M = new THREE.Matrix4(), part = new THREE.Matrix4();
  let tied = new Map<number, Map<number, number>>();
  const loose = new Map<number, number>(), at = new Map<number, THREE.Vector3>();
  for (const i of next.keys()) {
    v.fromBufferAttribute(P, i);
    const found = near.find(v.x, v.y, v.z, 6), by = new Map<number, number>();
    tied.set(i, by);
    at.set(i, v.clone());
    if (!found.length) continue;
    bn.set(0, 0, 0);
    bp.set(0, 0, 0);
    let t = 0;
    for (const [j, d] of found) {
      const w = 1 / (d + 0.004);
      t += w;
      bn.x += body.nor[j * 3] * w; bn.y += body.nor[j * 3 + 1] * w; bn.z += body.nor[j * 3 + 2] * w;
      bp.x += body.pos[j * 3] * w; bp.y += body.pos[j * 3 + 1] * w; bp.z += body.pos[j * 3 + 2] * w;
      for (let k = 0; k < 4; k++) if (body.wgt[j * 4 + k]) by.set(body.idx[j * 4 + k], (by.get(body.idx[j * 4 + k]) ?? 0) + body.wgt[j * 4 + k] * w);
    }
    for (const [b, w] of by) by.set(b, w / t);
    bp.divideScalar(t);
    loose.set(i, found[0][1]);
    if (bn.lengthSq() > 1e-8) {
      bn.normalize();
      const out = (v.x - bp.x) * bn.x + (v.y - bp.y) * bn.y + (v.z - bp.z) * bn.z;
      if (out < gap) at.get(i)!.addScaledVector(bn, Math.min(0.06, gap - out));
    }
  }
  pushOut(at, next, body, gap);
  // Loose cloth hangs between the limbs instead of belonging to one, so it takes after its neighbours: a skirt stays whole when the legs part.
  if (skinned) {
    const list = [...tied.keys()], order = new Map(list.map((i, n) => [i, n])), used = [...new Set(list.flatMap((i) => [...tied.get(i)!.keys()]))], col = new Map(used.map((b, n) => [b, n])), W = used.length;
    let from = new Float32Array(list.length * W), to = new Float32Array(list.length * W);
    list.forEach((i, r) => tied.get(i)!.forEach((w, b) => (from[r * W + col.get(b)!] = w)));
    const around = list.map((i) => Array.from(next.get(i)!, (j) => order.get(j)!)), mix = list.map((i) => Math.min(0.9, 0.12 + (loose.get(i) ?? 0) / 0.05));
    for (let pass = 0; pass < 14; pass++) {
      for (let r = 0; r < list.length; r++) {
        const m = around[r].length ? mix[r] : 0, share = m / (around[r].length || 1), row = r * W;
        for (let k = 0; k < W; k++) to[row + k] = from[row + k] * (1 - m);
        for (const j of around[r]) for (let k = 0, o = j * W; k < W; k++) to[row + k] += from[o + k] * share;
      }
      [from, to] = [to, from];
    }
    tied = new Map(list.map((i, r) => [i, new Map(used.map((b, k) => [b, from[r * W + k]] as const).filter(([, w]) => w > 0.002))]));
  }
  const si = new Uint16Array(count * 4), sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const by = tied.get(rep[i])!;
    v.copy(at.get(rep[i])!);
    if (skinned && by.size) {
      const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0);
      M.elements.fill(0);
      top.forEach(([b, w], k) => {
        si[i * 4 + k] = b;
        sw[i * 4 + k] = w / sum;
        part.multiplyMatrices(body.bones[b].matrixWorld, body.inverses[b]);
        for (let e = 0; e < 16; e++) M.elements[e] += (part.elements[e] * w) / sum;
      });
      // Undo what the bones do right now, so it sits exactly here at rest and moves from there.
      M.invert();
      n.fromBufferAttribute(N, i).transformDirection(M);
      v.applyMatrix4(M);
      N.setXYZ(i, n.x, n.y, n.z);
    }
    P.setXYZ(i, v.x, v.y, v.z);
  }
  P.needsUpdate = N.needsUpdate = true;
  if (skinned) {
    geometry.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  }
}

/**
 * Finds how big a garment should be and how high it should sit, by trying it on: cloth inside the body is bad, cloth far
 * from it is a little bad. `place` turns a size and a height into a position; the best pair comes back. `sure` means the
 * start is probably right already, so it only looks close by.
 */
export function tryOn(points: THREE.Vector3[], body: Cloud, place: (size: number, up: number) => THREE.Matrix4, sure = false): { size: number; up: number } {
  const every = Math.max(1, Math.ceil(body.pos.length / 3 / 5000)), pos: number[] = [], nor: number[] = [];
  for (let i = 0; i < body.pos.length / 3; i += every) for (let k = 0; k < 3; k++) {
    pos.push(body.pos[i * 3 + k]);
    nor.push(body.nor[i * 3 + k]);
  }
  const near = new Near(new Float32Array(pos), 0.035), v = new THREE.Vector3();
  const cost = (size: number, up: number) => {
    const m = place(size, up);
    let sum = 0;
    for (const p of points) {
      v.copy(p).applyMatrix4(m);
      const f = near.one(v.x, v.y, v.z, 4);
      if (!f) {
        sum += 0.12;
        continue;
      }
      const j = f[0] * 3, out = (v.x - pos[j]) * nor[j] + (v.y - pos[j + 1]) * nor[j + 1] + (v.z - pos[j + 2]) * nor[j + 2];
      sum += out < 0 ? Math.min(0.15, 0.004 + 2.5 * f[1]) : Math.min(0.12, f[1]);
    }
    return sum;
  };
  let best = { size: 1, up: 0 }, low = Infinity, ds = sure ? 0.05 : 0.1, du = sure ? 0.04 : 0.05;
  const test = (size: number, up: number) => {
    const c = cost(size, up);
    if (c < low) {
      low = c;
      best = { size, up };
    }
  };
  const [small, big, down, top] = sure ? [0.9, 1.16, -0.08, 0.081] : [0.55, 1.36, -0.2, 0.101];
  for (let s = small; s <= big; s += ds) for (let u = down; u <= top; u += du) test(s, u);
  for (let round = 0; round < 3; round++) {
    ds /= 2.2;
    du /= 2.2;
    const { size, up } = best;
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) test(size + a * ds, up + b * du);
  }
  return best;
}

/**
 * The triangles of a body mesh that cloth covers, left out, so skin can't poke through when the character moves. A point is
 * covered when there is cloth outside it on every side; skin beside a neckline or below a hem stays. Null when nothing is.
 */
export function uncovered(mesh: THREE.Mesh, cloth: Near, clothPos: Float32Array, box: THREE.Box3): number[] | null {
  const g = mesh.geometry, count = g.attributes.position.count;
  // A mesh this dense is a sculpted head with its hair, which no dress covers.
  if (count > 80000) return null;
  const cloud = bodyCloud([mesh], Infinity), hidden = new Uint8Array(count);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), d = new THREE.Vector3();
  let any = false;
  for (let i = 0; i < count; i++) {
    v.fromArray(cloud.pos, i * 3);
    if (!box.containsPoint(v)) continue;
    n.fromArray(cloud.nor, i * 3);
    x.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
    y.crossVectors(n, x);
    const angles: number[] = [];
    for (const [j] of cloth.find(v.x, v.y, v.z, 14, 5)) {
      d.fromArray(clothPos, j * 3).sub(v);
      const out = d.dot(n);
      // Skin that pokes out a little counts too: that's the very skin to hide.
      if (out > -0.02 && out < 0.2) angles.push(Math.atan2(d.dot(y), d.dot(x)));
    }
    if (angles.length < 5) continue;
    angles.sort((a, b) => a - b);
    let open = angles[0] + 2 * Math.PI - angles[angles.length - 1];
    for (let k = 1; k < angles.length; k++) open = Math.max(open, angles[k] - angles[k - 1]);
    if (open < 2.4) any = !!(hidden[i] = 1);
  }
  if (!any) return null;
  const total = g.index ? g.index.count : count, keep: number[] = [];
  for (let i = 0; i + 2 < total; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k));
    if (!(hidden[a] && hidden[b] && hidden[c])) keep.push(a, b, c);
  }
  return keep;
}

/** Every mesh of a file as one set of world-space geometries, standing as the file shows it. */
export function bake(root: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[] {
  root.updateWorldMatrix(true, true);
  const out: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[] = [], v = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.geometry as THREE.BufferGeometry, g = new THREE.BufferGeometry(), P = src.attributes.position, at = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(at, i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    for (const k of ["uv", "uv1", "color"]) if (src.attributes[k]) g.setAttribute(k, src.attributes[k].clone());
    if (src.index) g.setIndex(src.index.clone());
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.computeVertexNormals();
    out.push({ geometry: g, material: o.material });
  });
  return out;
}

export function boundsOf(list: { geometry: THREE.BufferGeometry }[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const { geometry } of list) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return box;
}

// MakeHuman splits limbs in two and counts the spine from the top down, which other names would misread.
const MAKEHUMAN: Record<string, string> = {
  root: "hips", spine05: "spine", spine03: "spine1", spine01: "spine2", neck01: "neck", head: "head", clavicle: "shoulder",
  upperarm01: "arm", lowerarm01: "forearm", wrist: "hand", upperleg01: "upleg", lowerleg01: "leg", foot: "foot",
  ...Object.fromEntries(["thumb", "index", "middle", "ring", "pinky"].flatMap((f, i) => [1, 2, 3].map((n) => [`finger${i + 1}${n}`, `hand${f}${n}`]))),
};
function makeHumanKey(name: string) {
  const m = name.replace(/_\d+$/, "").match(/^([a-z]+[\d-]*)[._]?([LR])?$/), k = m && MAKEHUMAN[m[1].replace("-", "")];
  return k ? k + (m[2] ? `.${m[2].toLowerCase()}` : "") : `other:${name}`;
}

/** The bones of a model by shared name; the first one wins when two agree. */
export function bonesOf(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const out = new Map<string, THREE.Object3D>(), all: THREE.Object3D[] = [];
  root.traverse((o) => void (o instanceof THREE.Bone && all.push(o)));
  const key = all.some((o) => /^upperarm02/.test(o.name)) && all.some((o) => /^spine05/.test(o.name)) ? makeHumanKey : boneKey;
  for (const o of all) if (!out.has(key(o.name))) out.set(key(o.name), o);
  return out;
}

const LIMBS: Record<string, string> = { arm: "forearm", forearm: "hand", upleg: "leg", leg: "foot" };
const NEEDED = ["hips", "head", "foot.l", "foot.r", "arm.l", "arm.r", "forearm.l", "forearm.r", "upleg.l", "upleg.r", "leg.l", "leg.r"];

/**
 * Puts a model in the pose its skeleton was built in, usually arms out, which is where clothes fit best. Files often open in
 * another pose, say with an arm across the body. Returns false, changing nothing, when that pose can't be worked out.
 */
export function toBindPose(root: THREE.Object3D): boolean {
  root.updateWorldMatrix(true, true);
  const built = new Map<THREE.Object3D, THREE.Matrix4>();
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) o.skeleton.bones.forEach((b, i) => void (built.has(b) || built.set(b, new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[i], o.bindMatrix).invert())));
  });
  const bones = bonesOf(root), hips = bones.get("hips"), head = bones.get("head");
  if (!hips || !head || !built.has(hips) || !built.has(head)) return false;
  // The file says how the bones were built, but not where. Keep the hips in place and drop the lean they have now.
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4();
  new THREE.Matrix4().multiplyMatrices(hips.matrixWorld, m.copy(built.get(hips)!).invert()).decompose(p, q, s);
  const axis = (v: THREE.Vector3) => CARDINAL.reduce((best, c) => (c.dot(v) > best.dot(v) ? c : best)).clone();
  const x = axis(new THREE.Vector3(1, 0, 0).applyQuaternion(q)), y = axis(new THREE.Vector3(0, 1, 0).applyQuaternion(q));
  if (Math.abs(x.dot(y)) > 0.01) return false;
  const turn = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).scale(s);
  const at = new THREE.Vector3().setFromMatrixPosition(hips.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(turn, built.get(hips)!)));
  turn.setPosition(at);
  const now = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), before = now(head).sub(now(hips));
  const after = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(turn, built.get(head)!)).sub(now(hips));
  if (after.angleTo(before) > 0.6 || Math.abs(after.length() / before.length() - 1) > 0.25) return false;
  root.traverse((o) => {
    const b = built.get(o);
    if (b) m.copy(o.parent!.matrixWorld).invert().multiply(turn).multiply(b).decompose(o.position, o.quaternion, o.scale);
    o.updateWorldMatrix(false, false);
  });
  return true;
}

const CARDINAL = [1, -1].flatMap((s) => [new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, s)]);
/** Which way a skeleton stands and faces, read from its bones: files disagree on which axis is up. */
function stance(bones: Map<string, THREE.Object3D>): THREE.Quaternion {
  const p = (k: string) => new THREE.Vector3().setFromMatrixPosition(bones.get(k)!.matrixWorld);
  // Nobody stands perfectly straight; within 20° of an axis, the axis is what was meant.
  const snap = (v: THREE.Vector3) => CARDINAL.find((c) => c.dot(v) > 0.94)?.clone() ?? v;
  const up = snap(p("head").sub(p("foot.l").add(p("foot.r")).multiplyScalar(0.5)).normalize());
  const side = p("upleg.l").sub(p("upleg.r"));
  const x = snap(side.addScaledVector(up, -side.dot(up)).normalize());
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, new THREE.Vector3().crossVectors(x, up)));
}

/**
 * Plays a clip on `from` and copies how each bone turns in the room onto the bone with the same name in `to`. Working in
 * the room instead of inside each bone means the two skeletons can come from different programs, and arms that rest
 * straight out can drive arms that rest hanging down. `ahead` is how the head of `to` stands when it looks ahead, for models
 * whose built pose tips it. Both must stand in their rest pose. Null when they share too little.
 */
export function retarget(clip: THREE.AnimationClip, from: THREE.Object3D, to: THREE.Object3D, ahead?: THREE.Quaternion, fps = 30): THREE.AnimationClip | null {
  from.updateWorldMatrix(true, true);
  to.updateWorldMatrix(true, true);
  const a = bonesOf(from), b = bonesOf(to);
  if (NEEDED.some((k) => !a.has(k) || !b.has(k))) return null;
  const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();
  const turn = (o: THREE.Object3D) => o.matrixWorld.decompose(V(), q1, V()) && q1.clone(), q1 = Q();
  const place = (o: THREE.Object3D) => V().setFromMatrixPosition(o.matrixWorld);
  const leg = (m: Map<string, THREE.Object3D>) => place(m.get("upleg.l")!).distanceTo(place(m.get("leg.l")!)) + place(m.get("leg.l")!).distanceTo(place(m.get("foot.l")!));
  const into = stance(b).multiply(stance(a).invert()), back = into.clone().invert();
  const shared = [...a.keys()].filter((k) => b.has(k)).map((k) => [a.get(k)!, b.get(k)!]);

  type Row = { bone: THREE.Object3D; parent: number; local: THREE.Quaternion; world: THREE.Quaternion; now: THREE.Quaternion; fix: THREE.Quaternion; src: THREE.Object3D | null; back: THREE.Quaternion; out: number[] };
  const names = new Map([...b].map(([k, o]) => [o, k])), rows: Row[] = [], at = new Map<THREE.Object3D, number>();
  const above = (o: THREE.Object3D) => (o.parent ? turn(o.parent) : Q());
  to.traverse((o) => {
    if (!(o instanceof THREE.Bone)) return;
    const key = names.get(o) ?? "", parent = at.get(o.parent!) ?? -1, src = a.get(key) ?? null;
    const [limb, side] = key.split("."), next = LIMBS[limb] && `${LIMBS[limb]}.${side}`;
    let fix = parent >= 0 ? rows[parent].fix : Q();
    if (src && next && a.has(next) && b.has(next)) fix = Q().setFromUnitVectors(place(b.get(next)!).sub(place(o)).normalize(), place(a.get(next)!).sub(place(src)).applyQuaternion(into).normalize());
    at.set(o, rows.length);
    rows.push({ bone: o, parent, local: parent >= 0 ? turn(o.parent!).invert().multiply(turn(o)) : above(o).invert().multiply(turn(o)), world: turn(o), now: Q(), fix, src, back: src ? turn(src).invert().multiply(back) : Q(), out: [] });
  });

  const hipA = a.get("hips")!, hipB = b.get("hips")!, restB = place(hipB), scale = leg(b) / Math.max(1e-6, leg(a)), hipAt: THREE.Vector3[] = [];
  const floorB = Math.min(...shared.map(([, o]) => place(o).y));
  let floorA = Infinity;
  const headRow = rows.find((r) => r.bone === b.get("head"));
  if (ahead && headRow && ahead.angleTo(headRow.world) < 0.8) headRow.world.copy(ahead);
  const intoParent = hipB.parent!.matrixWorld.clone().invert(), times: number[] = [];
  const saved: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] = [];
  from.traverse((o) => saved.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
  const mixer = new THREE.AnimationMixer(from), action = mixer.clipAction(clip), frames = Math.max(1, Math.round(clip.duration * fps));
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  // Recorded skeletons often hold their head low at rest, so everyone would stare at the floor. Level the usual gaze of anyone upright.
  const headA = a.get("head")!, headBack = turn(headA).invert().multiply(back), gaze = (q: THREE.Quaternion) => V().set(0, 0, 1).applyQuaternion(q);
  const looks = Array.from({ length: 24 }, (_, i) => {
    mixer.setTime((i / 23) * clip.duration * 0.999);
    from.updateWorldMatrix(true, true);
    return { down: -Math.asin(THREE.MathUtils.clamp(gaze(into.clone().multiply(turn(headA)).multiply(headBack)).y, -1, 1)), upright: place(headA).sub(place(hipA)).applyQuaternion(into).normalize().y };
  }).sort((x, y) => x.down - y.down);
  const usual = looks[12].down, lift = looks.every((l) => l.upright > 0.7) && Math.abs(usual) > 0.07 ? THREE.MathUtils.clamp(usual - 0.03, -0.6, 0.6) : 0;
  const headB = b.get("head"), raise = Q();
  for (let f = 0; f <= frames; f++) {
    const t = (f / frames) * clip.duration;
    mixer.setTime(t);
    from.updateWorldMatrix(true, true);
    times.push(t);
    for (const r of rows) {
      const up = r.parent >= 0 ? rows[r.parent].now : null;
      if (r.src) r.now.copy(into).multiply(turn(r.src)).multiply(r.back).multiply(r.fix).multiply(r.world);
      else if (up) r.now.copy(up).multiply(r.local);
      else r.now.copy(r.world);
      if (lift && r.bone === headB) {
        const g = gaze(r.now.clone().multiply(r.world.clone().invert()));
        r.now.premultiply(raise.setFromAxisAngle(V().set(g.z, 0, -g.x).normalize(), -lift));
      }
      if (!r.src) continue;
      const q = (up ? up.clone() : above(r.bone)).invert().multiply(r.now).normalize(), n = r.out.length;
      // The same turn can be written two ways; keep the one nearer to the last frame so it never spins the long way round.
      const flip = n && q.x * r.out[n - 4] + q.y * r.out[n - 3] + q.z * r.out[n - 2] + q.w * r.out[n - 1] < 0 ? -1 : 1;
      r.out.push(q.x * flip, q.y * flip, q.z * flip, q.w * flip);
    }
    hipAt.push(place(hipA).applyQuaternion(into));
    for (const [o] of shared) floorA = Math.min(floorA, place(o).applyQuaternion(into).y);
  }
  // Travels from where the character stands, and touches the floor when the original did.
  const hipOut = hipAt.flatMap((h) => new THREE.Vector3((h.x - hipAt[0].x) * scale + restB.x, (h.y - floorA) * scale + floorB, (h.z - hipAt[0].z) * scale + restB.z).applyMatrix4(intoParent).toArray());
  mixer.stopAllAction();
  mixer.uncacheRoot(from);
  for (const [o, p, q, s] of saved) {
    o.position.copy(p);
    o.quaternion.copy(q);
    o.scale.copy(s);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, [
    ...rows.filter((r) => r.src).map((r) => new THREE.QuaternionKeyframeTrack(`${r.bone.uuid}.quaternion`, times, r.out)),
    new THREE.VectorKeyframeTrack(`${hipB.uuid}.position`, times, hipOut),
  ]);
}

/** Where the head begins, and its size, from the points of the body. */
export function headBox(body: Cloud, from: number): THREE.Box3 {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < body.pos.length; i += 3) if (body.pos[i + 1] > from) box.expandByPoint(v.fromArray(body.pos, i));
  return box;
}

/**
 * Clothes are usually modelled on a standing body, so the file itself says where they go. Returns metres per unit of the
 * file and how high its zero is above the floor, or null when it was made some other way, like lying at zero.
 */
export function modelledOnBody(box: THREE.Box3, height: number): { unit: number; floor: number } | null {
  const tall = box.max.y - box.min.y, wide = box.max.x - box.min.x;
  for (const unit of [1, 0.1, 0.01, 0.0254]) {
    if (tall * unit < 0.25 || tall * unit > height * 0.95 || Math.abs(box.min.x + box.max.x) > wide * 0.3) continue;
    // Zero is either between the feet or, as in MakeHuman, halfway up.
    for (const floor of [0, height / 2]) {
      const top = box.max.y * unit + floor, bottom = box.min.y * unit + floor;
      if (bottom > -0.06 && top > height * 0.52 && top < height * 0.93) return { unit, floor };
    }
  }
  return null;
}

/** The box around the points of some meshes between two heights. */
export function slice(list: { geometry: THREE.BufferGeometry }[], low: number, high: number): THREE.Box3 {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const { geometry } of list) {
    const P = geometry.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getY(i) >= low && P.getY(i) <= high) box.expandByPoint(v.fromBufferAttribute(P, i));
  }
  return box;
}
