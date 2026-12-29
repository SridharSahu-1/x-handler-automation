import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { belowHead, bodyCloud, boneKey, bonesOf, guessPart, Near, retarget, tieToBody, toBindPose, tryOn, uncovered } from "@/lib/studio/fit";
import { DEFAULT_LOOK, isStudioUrl, lookConfig } from "@/lib/studio/types";

describe("bone names", () => {
  it.each([
    ["mixamorig:LeftArm", "arm.l"], ["mixamorigLeftArm", "arm.l"], ["mixamorig1:RightForeArm", "forearm.r"], ["upper_arm.L", "arm.l"], ["upper_armL", "arm.l"], ["DEF-forearm.R", "forearm.r"], ["forearmR", "forearm.r"],
    ["mixamorig:Hips_01", "hips"], ["pelvis", "hips"], ["thigh_l", "upleg.l"], ["thighL", "upleg.l"], ["calf_r", "leg.r"], ["shin.L", "leg.l"], ["LeftUpLeg", "upleg.l"], ["mixamorig:LeftLeg", "leg.l"],
    ["J_Bip_L_UpperArm", "arm.l"], ["J_Bip_C_Hips", "hips"], ["lowerarm_l", "forearm.l"], ["CC_Base_L_Upperarm", "arm.l"], ["CC_Base_Hip", "hips"], ["CC_Base_R_Index2", "handindex2.r"], ["Head", "head"], ["mixamorig:LeftHandIndex1", "handindex1.l"],
  ])("%s is %s", (from, to) => expect(boneKey(from)).toBe(to));
});

it("reads MakeHuman skeletons, whose spine counts down", () => {
  const root = new THREE.Group();
  for (const n of ["root", "spine05", "spine01", "upperarm01L", "upperarm02L", "lowerarm01.R", "wristL", "finger2-1L"]) root.add(Object.assign(new THREE.Bone(), { name: n }));
  const b = bonesOf(root);
  expect(["hips", "spine", "spine2", "arm.l", "forearm.r", "hand.l", "handindex1.l"].map((k) => b.get(k)?.name)).toEqual(["root", "spine05", "spine01", "upperarm01L", "lowerarm01.R", "wristL", "finger2-1L"]);
});

it("guesses parts from their names", () => {
  expect(["Hair_Front", "Red Dress", "Body", "High heels", "Cube", "Head_and_hair"].map(guessPart)).toEqual(["hair", "clothes", "body", "shoes", "other", "body"]);
});

it("accepts the default look and only files stored by the app", () => {
  expect(lookConfig.safeParse(DEFAULT_LOOK).success).toBe(true);
  expect(isStudioUrl("https://abc.public.blob.vercel-storage.com/studio/character/a.glb", false)).toBe(true);
  expect(isStudioUrl("https://abc.public.blob.vercel-storage.com/assets/a.png", false)).toBe(false);
  expect(isStudioUrl("https://evil.example/studio/a.glb", false)).toBe(false);
  expect(isStudioUrl("http://localhost:3000/generated/a.glb", false)).toBe(false);
});

/** A small person. `drop` is how far the arms hang (0 = straight out); `twist` gives every bone other axes. */
function person(names: Record<string, string>, height: number, drop: number, twist: THREE.Quaternion) {
  const root = new THREE.Group(), world: Record<string, THREE.Vector3> = {}, bones: Record<string, THREE.Bone> = {};
  const add = (key: string, parent: string | null, x: number, y: number) => {
    const at = new THREE.Vector3(x, y, 0).multiplyScalar(height), b = new THREE.Bone();
    b.name = names[key] ?? key;
    world[key] = at;
    bones[key] = b;
    const p = parent ? world[parent] : new THREE.Vector3(), inv = parent ? twist.clone().invert() : new THREE.Quaternion();
    b.position.copy(at).sub(p).applyQuaternion(inv);
    b.quaternion.copy(parent ? new THREE.Quaternion() : twist);
    (parent ? bones[parent] : root).add(b);
  };
  add("hips", null, 0, 0.53);
  add("spine", "hips", 0, 0.65);
  add("head", "spine", 0, 0.88);
  for (const [s, d] of [["l", 1], ["r", -1]] as const) {
    add(`arm.${s}`, "spine", 0.1 * d, 0.82);
    add(`forearm.${s}`, `arm.${s}`, (0.1 + 0.16 * Math.cos(drop)) * d, 0.82 - 0.16 * Math.sin(drop));
    add(`hand.${s}`, `forearm.${s}`, (0.1 + 0.3 * Math.cos(drop)) * d, 0.82 - 0.3 * Math.sin(drop));
    add(`upleg.${s}`, "hips", 0.05 * d, 0.5);
    add(`leg.${s}`, `upleg.${s}`, 0.05 * d, 0.27);
    add(`foot.${s}`, `leg.${s}`, 0.05 * d, 0.03);
  }
  return { root, bones };
}
const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);

it.each([false, true])("moves a clip between skeletons with other names, sizes, axes and arm positions (source lying down: %s)", (lying) => {
  const mixamo = Object.fromEntries(["l", "r"].flatMap((s) => [["arm", "Arm"], ["forearm", "ForeArm"], ["hand", "Hand"], ["upleg", "UpLeg"], ["leg", "Leg"], ["foot", "Foot"]].map(([k, n]) => [`${k}.${s}`, `mixamorig${s === "l" ? "Left" : "Right"}${n}`])));
  const a = person({ hips: "mixamorigHips", ...mixamo }, 170, 0, new THREE.Quaternion());
  if (lying) a.root.rotation.set(-Math.PI / 2, 0, 0.0001);
  const b = person({ "arm.l": "upper_arm.L", "arm.r": "upper_arm.R", "upleg.l": "thigh.L", "upleg.r": "thigh.R", "leg.l": "shin.L", "leg.r": "shin.R" }, 1.6, 0.9, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 1.1, -0.4)));
  const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), id = new THREE.Quaternion(), h = a.bones.hips.position;
  const clip = new THREE.AnimationClip("raise", 1, [
    new THREE.QuaternionKeyframeTrack("mixamorigLeftArm.quaternion", [0, 1], [...id.toArray(), ...up.toArray()]),
    new THREE.VectorKeyframeTrack("mixamorigHips.position", [0, 1], [h.x, h.y, h.z, h.x, h.y, h.z + 85]),
  ]);
  const out = retarget(clip, a.root, b.root)!;
  expect(out).not.toBeNull();
  const mixer = new THREE.AnimationMixer(b.root), start = at(b.bones.hips);
  const act = mixer.clipAction(out);
  act.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true;
  act.play();
  const direction = (from: string, to: string) => {
    b.root.updateWorldMatrix(true, true);
    return at(b.bones[to]).sub(at(b.bones[from])).normalize();
  };
  // The first frame is the source's pose, arms straight out, though this skeleton rests with them down.
  mixer.setTime(0);
  expect(direction("arm.l", "hand.l").x).toBeGreaterThan(0.999);
  expect(direction("arm.r", "hand.r").x).toBeLessThan(-0.999);
  mixer.setTime(1);
  expect(direction("arm.l", "hand.l").y).toBeGreaterThan(0.999);
  expect(direction("upleg.l", "foot.l").y).toBeLessThan(-0.99);
  expect(at(b.bones.hips).z - start.z).toBeCloseTo(0.8, 2);
  expect(at(b.bones.hips).y).toBeCloseTo(start.y, 2);
});

it("levels a head that hangs through a whole recording, but not a nod", () => {
  const down = (deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (deg * Math.PI) / 180).toArray();
  const play = (angles: number[]) => {
    const a = person({}, 1.7, 0, new THREE.Quaternion()), b = person({}, 1.7, 0.9, new THREE.Quaternion());
    const out = retarget(new THREE.AnimationClip("x", 4, [new THREE.QuaternionKeyframeTrack("head.quaternion", angles.map((_, i) => (4 * i) / (angles.length - 1)), angles.flatMap(down))]), a.root, b.root)!;
    const m = new THREE.AnimationMixer(b.root);
    m.clipAction(out).play();
    return (t: number) => {
      m.setTime(t);
      b.root.updateWorldMatrix(true, true);
      return (-Math.asin(new THREE.Vector3(0, 0, 1).transformDirection(b.bones.head.matrixWorld).y) * 180) / Math.PI;
    };
  };
  expect(play([25, 25, 25])(2)).toBeCloseTo(1.7, 0);
  expect(play([0, 0, 0, 0, 30, 0, 0, 0, 0])(2)).toBeCloseTo(30, 0);
});

it("refuses a movement for something that isn't a person", () => {
  const b = person({}, 1.7, 0, new THREE.Quaternion());
  expect(retarget(new THREE.AnimationClip("x", 1, []), new THREE.Group(), b.root)).toBeNull();
});

it("lifts a dress off the skin and makes it follow the bones", () => {
  const g = new THREE.CylinderGeometry(0.2, 0.2, 1, 48, 40), n = g.attributes.position.count, bone = new THREE.Bone(), low = new THREE.Bone();
  low.position.y = -0.5;
  low.add(bone);
  bone.position.y = 0.5;
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
  const body = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), holder = new THREE.Group();
  body.add(low);
  holder.add(body);
  holder.scale.setScalar(1.3);
  holder.updateWorldMatrix(true, true);
  body.bind(new THREE.Skeleton([low, bone]));
  const cloud = bodyCloud([body]), near = new Near(cloud.pos);
  expect(belowHead(cloud, bone).pos.length).toBe(0);
  expect(belowHead(cloud, low).pos.length).toBe(cloud.pos.length);
  // Slightly inside the body before fitting.
  const dress = new THREE.CylinderGeometry(0.255, 0.255, 0.8, 24, 10, true);
  tieToBody(dress, cloud, near, 0.01);
  const worn = new THREE.SkinnedMesh(dress, new THREE.MeshBasicMaterial());
  worn.bind(new THREE.Skeleton(cloud.bones, cloud.inverses), new THREE.Matrix4());
  const p = new THREE.Vector3();
  for (let i = 0; i < dress.attributes.position.count; i++) {
    worn.getVertexPosition(i, p);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(0.26 + 0.006);
  }
  const before = worn.getVertexPosition(30, new THREE.Vector3());
  bone.position.x += 1;
  holder.updateWorldMatrix(true, true);
  expect(worn.getVertexPosition(30, p).x - before.x).toBeCloseTo(1.3, 3);
});

it("tries a garment on for size and hides only the skin it covers", () => {
  // A vase shape, so height matters too.
  const shape = (r: number, low: number, high: number) => new THREE.LatheGeometry(Array.from({ length: 41 }, (_, i) => low + ((high - low) * i) / 40).map((y) => new THREE.Vector2(r + 0.05 * Math.sin(y * 7), y)), 48);
  const skin = new THREE.Mesh(shape(0.2, 0, 1.7), new THREE.MeshBasicMaterial()), cloud = bodyCloud([skin]), dress = shape(0.21, 0.6, 1.3), P = dress.attributes.position;
  const points = Array.from({ length: 300 }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, (i * 7) % P.count));
  // Handed over 25% too big and 8 cm too low.
  const best = tryOn(points, cloud, (s, up) => new THREE.Matrix4().makeTranslation(0, 1.3 - 0.08 + up, 0).multiply(new THREE.Matrix4().makeScale(1.25 * s, 1.25 * s, 1.25 * s)).multiply(new THREE.Matrix4().makeTranslation(0, -1.3, 0)));
  expect(best.size * 1.25).toBeCloseTo(1, 1);
  expect(Math.abs(best.up - 0.08)).toBeLessThan(0.05);
  const worn = bodyCloud([new THREE.Mesh(dress, skin.material)]), left = uncovered(skin, new Near(worn.pos), worn.pos, new THREE.Box3().setFromArray(worn.pos))!;
  const heights = new Set(left.map((i) => +skin.geometry.attributes.position.getY(i).toFixed(2)));
  expect([...heights].filter((y) => y > 0.72 && y < 1.18)).toEqual([]);
  expect([...heights].some((y) => y > 1.3) && [...heights].some((y) => y < 0.6)).toBe(true);
});

it("finds the pose a skeleton was built in, whatever pose the file opens in", () => {
  const { root, bones } = person({}, 1.7, 0.3, new THREE.Quaternion()), list = Object.values(bones), holder = new THREE.Group(), mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  root.rotation.x = -Math.PI / 2;
  root.updateWorldMatrix(true, true);
  mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4());
  root.rotation.x = 0;
  holder.add(root, mesh);
  holder.scale.setScalar(2);
  holder.updateWorldMatrix(true, true);
  const built = at(bones["hand.l"]);
  bones["arm.l"].rotation.z = 1.2;
  bones.hips.rotation.z = 0.1;
  holder.updateWorldMatrix(true, true);
  expect(at(bones["hand.l"]).distanceTo(built)).toBeGreaterThan(0.3);
  expect(toBindPose(holder)).toBe(true);
  holder.updateWorldMatrix(true, true);
  expect(at(bones["hand.l"]).distanceTo(built)).toBeLessThan(0.001);
});
