import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { bake, belowHead, bodyCloud, bonesOf, boundsOf, guessPart, headBox, modelledOnBody, Near, retarget, slice, tieToBody, toBindPose, tryOn, uncovered, type Cloud } from "./fit";
import { BACKDROPS, DEFAULT_FIT, type Fit, type LookConfig, type PartKind } from "./types";

export const WIDTH = 1080, HEIGHT = 1920, FPS = 30;
/** Every character is brought to this height in metres, so the camera, dresses and hair always agree. */
const TALL = 1.7;
const FOV = 28;

export type Part = { key: string; name: string; guess: PartKind };
export type Loaded = { parts: Part[]; clips: string[]; bones: boolean };
type Piece = ReturnType<typeof bake>[number];
type Garment = { pieces: Piece[]; meshes: THREE.Mesh[]; /** What trying it on found, so sliders don't start that over. */ auto: { size: number; up: number } };

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("/draco/")).setMeshoptDecoder(MeshoptDecoder);

/** Reads a GLB, or says in plain words why it can't be used. */
export async function readGlb(bytes: ArrayBuffer): Promise<GLTF> {
  if (new TextDecoder().decode(bytes.slice(0, 4)) !== "glTF") throw new Error("This isn't a GLB file. Export it as .glb (glTF binary).");
  try {
    return await loader.parseAsync(bytes, "");
  } catch (e) {
    throw new Error(`This GLB couldn't be opened: ${e instanceof Error ? e.message.slice(0, 140) : "unknown problem"}`);
  }
}

async function fetchGlb(url: string): Promise<GLTF> {
  const r = await fetch(url);
  if (!r.ok) throw new Error("That file couldn't be downloaded. It may have been deleted.");
  return readGlb(await r.arrayBuffer());
}

export function drawCaption(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  if (!text.trim()) return;
  const size = Math.round(w * 0.062);
  ctx.save();
  ctx.font = `800 ${size}px system-ui, "Noto Sans Devanagari", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.trim().split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > w * 0.84) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  // Clear of the buttons and the account name that apps put over the bottom of a reel.
  const bottom = h * 0.77;
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = "rgba(0,0,0,.8)";
  ctx.fillStyle = "#fff";
  lines.forEach((l, i) => {
    const y = bottom - (lines.length - 1 - i) * size * 1.22;
    ctx.strokeText(l, w / 2, y);
    ctx.fillText(l, w / 2, y);
  });
  ctx.restore();
}

/** The 3D scene of the studio: one character, what it wears, how it moves and how it's filmed. */
export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.05, 60);
  private orbit: OrbitControls;
  private key = new THREE.DirectionalLight("#fff2e2", 2.4);
  private floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.35 }));

  private holder = new THREE.Group();
  private model: GLTF | null = null;
  private modelId = 0;
  private meshes: { key: string; name: string; guess: PartKind; mesh: THREE.Mesh; own: THREE.Material; index: THREE.BufferAttribute | null }[] = [];
  private headFit = TALL * 0.86;
  private rest: [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3][] = [];
  private hips: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  private ahead = new THREE.Quaternion();
  /** How far the head is from where the close-ups expect it, smoothed like a camera operator's hand. */
  private sway = new THREE.Vector3();
  private hipsRest = new THREE.Vector3();
  private headAt = TALL * 0.86;
  private body: { key: string; whole: Cloud; cloud: Cloud; near: Near } | null = null;

  private files = new Map<number, Promise<GLTF>>();
  private worn: Record<"outfit" | "hair", (Garment & { key: string }) | null> = { outfit: null, hair: null };
  private mixer: THREE.AnimationMixer | null = null;
  private motionKey = "";
  private backdropKey = "";
  private picture: THREE.Texture | null = null;

  private look: LookConfig | null = null;
  private wanted: LookConfig | null = null;
  private working: Promise<void> | null = null;
  private time = 0;
  private last = 0;
  private recording = false;
  private gone = false;
  playing = true;

  constructor(canvas: HTMLCanvasElement, private urlOf: (id: number) => string | undefined, private onCamera: (camera: number[]) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.previewSize();
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 5;
    Object.assign(this.key.shadow.camera, { left: -1.6, right: 1.6, top: 2.2, bottom: -1, near: 0.5, far: 9 });
    const rim = new THREE.DirectionalLight("#cfe0ff", 1.3);
    rim.position.set(-2, 2.6, -3);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.holder, this.key, this.key.target, rim, this.floor);
    this.camera.position.set(0, 1, 4.6);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.target.set(0, 0.9, 0);
    this.orbit.minDistance = 0.5;
    this.orbit.maxDistance = 12;
    this.orbit.enabled = false;
    this.orbit.addEventListener("end", () => this.onCamera([...this.camera.position.toArray(), ...this.orbit.target.toArray()].map((v) => Math.round(v * 1000) / 1000)));
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  private previewSize() {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(WIDTH / 2, HEIGHT / 2, false);
  }

  private file(id: number): Promise<GLTF> {
    let f = this.files.get(id);
    if (!f) {
      const url = this.urlOf(id);
      f = url ? fetchGlb(url) : Promise.reject(new Error("That file has been deleted."));
      f.catch(() => this.files.delete(id));
      this.files.set(id, f);
    }
    return f;
  }

  async setCharacter(id: number): Promise<Loaded> {
    const gltf = await this.file(id);
    if (this.gone) throw new Error("closed");
    await this.working?.catch(() => {});
    if (this.modelId !== id) {
      this.clear();
      this.model = gltf;
      this.modelId = id;
      this.stand(gltf);
    }
    return { parts: this.meshes.map(({ key, name, guess }) => ({ key, name, guess })), clips: gltf.animations.map((c) => c.name), bones: !!this.hips };
  }

  /** Puts a model on the floor at the shared height and remembers how it stood. */
  private stand(gltf: GLTF) {
    const root = gltf.scene;
    this.holder.position.set(0, 0, 0);
    this.holder.rotation.set(0, 0, 0);
    this.holder.scale.setScalar(1);
    this.holder.add(root);
    const count = new Map<string, number>();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = o.name || "part", n = count.get(name) ?? 0;
      count.set(name, n + 1);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      this.meshes.push({ key: `${name}#${n}`, name, guess: guessPart(`${name} ${o.material.name}`), mesh: o, own: o.material, index: o.geometry.index });
    });
    if (!this.meshes.length) throw new Error("There is no character in this file, only bones or empty objects.");
    const box = boundsOf(bake(root)), size = box.max.y - box.min.y || 1, s = TALL / size;
    this.holder.scale.setScalar(s);
    this.holder.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, (-(box.min.z + box.max.z) / 2) * s);
    this.holder.updateWorldMatrix(true, true);
    this.rest = [];
    root.traverse((o) => this.rest.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
    const bones = bonesOf(root), head = bones.get("head");
    this.hips = bones.get("hips") ?? null;
    this.head = head ?? null;
    head?.getWorldQuaternion(this.ahead);
    this.hips?.getWorldPosition(this.hipsRest);
    this.headAt = head ? head.getWorldPosition(new THREE.Vector3()).y : TALL * 0.86;
    if (this.headAt < TALL * 0.6 || this.headAt > TALL * 0.97) this.headAt = TALL * 0.86;
    this.mixer = new THREE.AnimationMixer(root);
  }

  /** As the file shows the character: still and unturned. For fitting and new movements, in the pose it was built in. */
  private atRest(build = false) {
    this.mixer?.stopAllAction();
    this.motionKey = "";
    for (const [o, p, q, s] of this.rest) {
      o.position.copy(p);
      o.quaternion.copy(q);
      o.scale.copy(s);
    }
    this.holder.rotation.y = 0;
    this.holder.updateWorldMatrix(true, true);
    if (!build || !this.model) return;
    toBindPose(this.model.scene);
    const y = bonesOf(this.model.scene).get("head")?.getWorldPosition(new THREE.Vector3()).y ?? 0;
    this.headFit = y > TALL * 0.6 && y < TALL * 1.05 ? y : this.headAt;
  }

  private takeOff(slot: "outfit" | "hair") {
    for (const m of this.worn[slot]?.meshes ?? []) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      if (m instanceof THREE.SkinnedMesh) m.skeleton.dispose();
    }
    this.worn[slot] = null;
    if (slot === "outfit") for (const m of this.meshes) m.mesh.geometry.setIndex(m.index);
  }

  /** Leaves out the skin under a new dress. Cloth you can see through needs the skin behind it. */
  private hideCovered(meshes: THREE.Mesh[], look: LookConfig) {
    const solid = meshes.filter((m) => {
      const s = m.material as THREE.MeshStandardMaterial;
      return !s.transparent && !s.alphaTest && s.opacity === 1;
    });
    if (!solid.length) return;
    const cloth = bodyCloud(solid, 40000), near = new Near(cloth.pos, 0.04), box = new THREE.Box3().setFromArray(cloth.pos);
    for (const m of this.meshes) {
      if (this.kindOf(m.key, m.guess, look) !== "body" || m.mesh.geometry.groups.length) continue;
      const left = uncovered(m.mesh, near, cloth.pos, box);
      if (left) m.mesh.geometry.setIndex(left);
    }
  }

  private clear() {
    this.takeOff("outfit");
    this.takeOff("hair");
    this.mixer?.stopAllAction();
    this.atRest();
    for (const m of this.meshes) {
      if (m.mesh.material !== m.own) (m.mesh.material as THREE.Material).dispose();
      m.mesh.material = m.own;
      m.mesh.visible = true;
    }
    this.model?.scene.removeFromParent();
    this.meshes = [];
    this.rest = [];
    this.body = null;
    this.hips = this.head = null;
    this.model = null;
    this.modelId = 0;
    this.look = null;
    this.time = 0;
  }

  /** Shows a look. When called again before it's done, only the newest one counts. */
  apply(look: LookConfig): Promise<void> {
    this.wanted = look;
    this.working ??= (async () => {
      try {
        while (this.wanted && !this.gone) {
          const next = this.wanted;
          this.wanted = null;
          await this.change(next);
        }
      } finally {
        this.working = null;
      }
    })();
    return this.working;
  }

  private kindOf = (key: string, guess: PartKind, look: LookConfig) => look.parts[key]?.kind ?? guess;

  private async change(look: LookConfig) {
    if (!this.model) return;
    for (const { key, guess, mesh, own } of this.meshes) {
      const kind = this.kindOf(key, guess, look), colour = look.parts[key]?.colour ?? null;
      mesh.visible = !((kind === "clothes" && look.outfit) || (kind === "hair" && look.hair));
      if (mesh.material !== own) (mesh.material as THREE.Material).dispose();
      mesh.material = colour ? tinted(own, colour) : own;
    }
    const problems: string[] = [];
    for (const slot of ["outfit", "hair"] as const) {
      await this.wear(slot, look).catch((e) => {
        this.takeOff(slot);
        problems.push(e instanceof Error ? e.message : String(e));
      });
    }
    await this.move(look).catch((e) => problems.push(e instanceof Error ? e.message : String(e)));
    await this.setBackdrop(look).catch(() => problems.push("The background picture couldn't be opened."));
    this.holder.rotation.y = THREE.MathUtils.degToRad(look.facing);
    const mine = look.shot === "mine";
    if (mine && !this.orbit.enabled) {
      if (look.camera) {
        this.camera.position.fromArray(look.camera, 0);
        this.orbit.target.fromArray(look.camera, 3);
      }
      this.orbit.update();
    }
    this.orbit.enabled = mine;
    this.look = look;
    if (problems.length) throw new Error(problems.join(" "));
  }

  private bodyFor(look: LookConfig) {
    const of = (k: PartKind) => this.meshes.filter((m) => this.kindOf(m.key, m.guess, look) === k);
    const list = [of("body"), of("other"), this.meshes].find((l) => l.length)!, key = list.map((m) => m.key).join();
    if (this.body?.key !== key) {
      const whole = bodyCloud(list.map((m) => m.mesh)), cloud = belowHead(whole, bonesOf(this.model!.scene).get("head"));
      this.body = { key, whole, cloud, near: new Near(cloud.pos) };
    }
    return this.body;
  }

  private async wear(slot: "outfit" | "hair", look: LookConfig) {
    const w = look[slot];
    if (!w) return this.takeOff(slot);
    const bodyKey = this.meshes.map((m) => this.kindOf(m.key, m.guess, look)).join(), key = JSON.stringify([w.id, w.fit, bodyKey]);
    if (this.worn[slot]?.key !== key) {
      const gltf = await this.file(w.id);
      const pieces = this.worn[slot]?.key.startsWith(`[${w.id},`) ? this.worn[slot]!.pieces : bake(gltf.scene);
      if (!pieces.length) throw new Error("There is nothing to wear in that file.");
      // Lets the screen say it's busy before the heavy part.
      await new Promise((r) => setTimeout(r, 20));
      const known = pieces === this.worn[slot]?.pieces && this.worn[slot]?.key.endsWith(`"${bodyKey}"]`) ? this.worn[slot]!.auto : null;
      this.takeOff(slot);
      this.atRest(true);
      const { whole, near, cloud: trunk } = this.bodyFor(look), cloud = slot === "hair" ? whole : trunk, place = this.placeFor(slot, pieces, cloud), auto = known ?? this.fitted(slot, pieces, cloud, place), m = place.at(w.fit, auto), meshes: THREE.Mesh[] = [];
      const bone = slot === "hair" ? bonesOf(this.model!.scene).get("head") : null;
      for (const p of pieces) {
        const geometry = p.geometry.clone().applyMatrix4(m), own = Array.isArray(p.material) ? p.material[0] : p.material;
        if (slot === "outfit") tieToBody(geometry, cloud, near, w.fit.loose / 1000);
        let mesh: THREE.Mesh;
        if (slot === "outfit" && cloud.bones.length) {
          mesh = new THREE.SkinnedMesh(geometry, own.clone());
          this.scene.add(mesh);
          (mesh as THREE.SkinnedMesh).bind(new THREE.Skeleton(cloud.bones, cloud.inverses.map((x) => x.clone())), new THREE.Matrix4());
        } else {
          mesh = new THREE.Mesh(geometry, own.clone());
          this.scene.add(mesh);
          (bone ?? this.holder).attach(mesh);
        }
        // Cloth and hair are thin: without this the inside of a skirt is invisible.
        (mesh.material as THREE.Material).side = THREE.DoubleSide;
        mesh.userData.own = own;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        meshes.push(mesh);
      }
      if (slot === "outfit") this.hideCovered(meshes, look);
      this.worn[slot] = { key, pieces, meshes, auto };
    }
    for (const mesh of this.worn[slot]!.meshes) {
      const own = mesh.userData.own as THREE.Material, m = mesh.material as THREE.MeshStandardMaterial;
      if ("color" in own) m.color.copy(w.colour ? new THREE.Color(w.colour) : (own as THREE.MeshStandardMaterial).color);
    }
  }

  private fitted(slot: "outfit" | "hair", pieces: Piece[], body: Cloud, place: ReturnType<Stage["placeFor"]>) {
    if (slot === "hair") return { size: 1, up: 0 };
    const total = pieces.reduce((n, p) => n + p.geometry.attributes.position.count, 0), step = Math.max(1, Math.floor(total / 300)), points: THREE.Vector3[] = [];
    for (const { geometry: { attributes: { position: P } } } of pieces) for (let i = 0; i < P.count; i += step) points.push(new THREE.Vector3().fromBufferAttribute(P, i));
    return tryOn(points, body, (size, up) => place.at(DEFAULT_FIT, { size, up }), place.sure);
  }

  /** Where a dress or hair goes: a guess from its shape and the body's, then the person's own corrections. */
  private placeFor(slot: "outfit" | "hair", pieces: Piece[], body: Cloud) {
    const box = boundsOf(pieces), tall = box.max.y - box.min.y || 1, size = new THREE.Vector3(), mid = new THREE.Vector3(), onto = new THREE.Vector3(), from = new THREE.Vector3();
    let s: number, sure = false;
    if (slot === "hair") {
      const head = headBox(body, this.headFit + 0.02), crown = slice(pieces, box.max.y - tall * 0.35, box.max.y);
      crown.getSize(size);
      s = ((head.max.x - head.min.x) * 1.14) / (size.x || 1);
      // Short hair is nearly as tall as it is wide; a file with a whole wig stand would otherwise come out huge.
      s = Math.min(s, 1.6 / tall);
      crown.getCenter(mid);
      head.getCenter(onto);
      from.set(mid.x, box.max.y, mid.z);
      onto.y = head.max.y + 0.012;
    } else {
      const chest = this.headFit * 0.83, near = new THREE.Box3(), v = new THREE.Vector3(), reach = 0.16;
      // Only the trunk: arms held out would make the chest look twice as wide.
      for (let i = 0; i < body.pos.length; i += 3) if (Math.abs(body.pos[i + 1] - chest) < 0.06 && Math.abs(body.pos[i]) < reach) near.expandByPoint(v.fromArray(body.pos, i));
      const top = slice(pieces, box.max.y - tall * 0.32, box.max.y - tall * 0.08);
      top.getSize(size);
      near.getSize(v);
      s = (v.z * 1.12) / (size.z || 1);
      // Whatever it is, clothes for one body are between a crop top and a floor-length gown.
      s = THREE.MathUtils.clamp(s, 0.28 / tall, (this.headFit * 1.02) / tall);
      top.getCenter(mid);
      near.getCenter(onto);
      from.set(mid.x, box.max.y, mid.z);
      onto.y = this.headFit * 0.945;
      const made = modelledOnBody(box, TALL);
      if (made) {
        s = made.unit;
        onto.y = box.max.y * made.unit + made.floor;
        sure = true;
      }
    }
    const about = new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z);
    const at = (fit: Fit, auto: { size: number; up: number }) => {
      const k = s * auto.size * fit.size;
      return new THREE.Matrix4().compose(
        new THREE.Vector3(onto.x, onto.y + fit.up + auto.up, onto.z + fit.forward),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(fit.turn), 0)),
        new THREE.Vector3(k * fit.width, k, k * fit.width),
      ).multiply(about);
    };
    return { at, sure };
  }

  private async move(look: LookConfig) {
    const { file, clip, speed } = look.motion, key = JSON.stringify([file, clip]);
    if (this.mixer) this.mixer.timeScale = speed;
    if (key === this.motionKey) return;
    const other = file ? await this.file(file) : null;
    this.atRest();
    const list = (other ?? this.model!).animations, found = list.find((c) => c.name === clip) ?? (file ? list[0] : null);
    if (file && !found) throw new Error("There is no movement in that file.");
    this.motionKey = key;
    if (!found) return;
    let play: THREE.AnimationClip | null = found;
    if (other) {
      toBindPose(other.scene);
      this.atRest(true);
      play = retarget(found, other.scene, this.model!.scene, this.ahead);
      if (!play) throw new Error("That movement doesn't fit this character: their bones have different names. Mixamo bones work best.");
      this.atRest();
      this.motionKey = key;
    }
    this.mixer!.clipAction(play).reset().play();
  }

  /** The clips inside a movement file. */
  async clipsIn(id: number) {
    return (await this.file(id)).animations.map((c) => c.name);
  }

  private async setBackdrop(look: LookConfig) {
    const { preset, file } = look.backdrop, key = `${preset}|${file}`;
    if (key === this.backdropKey) return;
    let next: THREE.Texture;
    if (file) {
      const url = this.urlOf(file);
      if (!url) throw new Error("gone");
      next = await new THREE.TextureLoader().loadAsync(url);
      const img = next.image as HTMLImageElement, ratio = img.width / img.height, want = WIDTH / HEIGHT;
      // Fill the frame and cut off what's left over.
      if (ratio > want) next.repeat.set(want / ratio, 1);
      else next.repeat.set(1, ratio / want);
      next.offset.set((1 - next.repeat.x) / 2, (1 - next.repeat.y) / 2);
    } else {
      const c = document.createElement("canvas"), g = c.getContext("2d")!, { wall, floor } = BACKDROPS[preset];
      c.width = 270;
      c.height = 480;
      const fade = g.createLinearGradient(0, 0, 0, 480);
      fade.addColorStop(0, wall);
      fade.addColorStop(0.68, wall);
      fade.addColorStop(0.84, floor);
      fade.addColorStop(1, floor);
      g.fillStyle = fade;
      g.fillRect(0, 0, 270, 480);
      if (preset !== "green") {
        const glow = g.createRadialGradient(135, 190, 20, 135, 190, 260);
        glow.addColorStop(0, "rgba(255,255,255,.22)");
        glow.addColorStop(1, "rgba(0,0,0,.18)");
        g.fillStyle = glow;
        g.fillRect(0, 0, 270, 480);
      }
      next = new THREE.CanvasTexture(c);
    }
    next.colorSpace = THREE.SRGBColorSpace;
    this.picture?.dispose();
    this.picture = this.scene.background = next;
    // A shadow on a green screen can't be keyed out.
    this.floor.visible = file !== null || preset !== "green";
    this.backdropKey = key;
  }

  /** Points the camera for a moment of the video. `at` runs from 0 to 1. */
  private film(camera: THREE.PerspectiveCamera, look: LookConfig, at: number, step: number) {
    const target = new THREE.Vector3(), offset = new THREE.Vector3();
    if (look.shot === "mine") {
      const c = look.camera ?? [...this.camera.position.toArray(), ...this.orbit.target.toArray()];
      target.fromArray(c, 3);
      offset.fromArray(c, 0).sub(target);
    } else {
      const [y, tall] = look.shot === "full" ? [TALL * 0.5, TALL * 1.28] : look.shot === "half" ? [this.headAt * 0.86, TALL * 0.62] : [(this.headAt + TALL) / 2 - 0.01, TALL * 0.3];
      target.set(0, y, 0);
      offset.set(0, 0, tall / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    }
    const ease = at * at * (3 - 2 * at);
    if (look.move === "push") offset.multiplyScalar(1.12 - 0.27 * ease);
    if (look.move === "orbit") offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(-28 + 56 * ease));
    // Walks along with the character.
    const gone = this.travel();
    target.add(gone);
    if (this.head && (look.shot === "face" || look.shot === "half")) {
      const off = this.head.getWorldPosition(new THREE.Vector3()).sub(gone).setY(this.head.getWorldPosition(new THREE.Vector3()).y - this.headAt);
      if (step === 0 || off.distanceTo(this.sway) > 0.5) this.sway.copy(off);
      else this.sway.lerp(off, 1 - Math.exp(-5 * step));
      target.addScaledVector(this.sway, look.shot === "face" ? 1 : 0.6);
    }
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  private travel() {
    const v = new THREE.Vector3();
    if (!this.hips) return v;
    this.holder.updateWorldMatrix(true, true);
    this.hips.getWorldPosition(v);
    const from = this.hipsRest.clone().sub(this.holder.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.holder.rotation.y).add(this.holder.position);
    return v.sub(from).setY(0);
  }

  private light() {
    const g = this.travel();
    this.key.position.set(1.8 + g.x, 3.4, 2.8 + g.z);
    this.key.target.position.set(g.x, 0.8, g.z);
    this.floor.position.set(g.x, 0, g.z);
  }

  private frame(now: number) {
    const step = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.recording || !this.model) {
      if (!this.recording) this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.playing) {
      this.mixer?.update(step);
      this.time += step;
    }
    if (this.look && this.look.shot !== "mine") this.film(this.camera, this.look, (this.time % this.look.seconds) / this.look.seconds, this.playing ? step : 0);
    else this.orbit.update();
    this.light();
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws every frame in turn and packs them into an MP4, so a slow computer only takes longer: nothing is skipped. */
  async record(sound: ArrayBuffer | null, onProgress: (share: number) => void, signal: AbortSignal): Promise<{ video: Blob; poster: Blob }> {
    await this.working;
    const look = this.look;
    if (!look || !this.model) throw new Error("Pick a character first.");
    const { AudioBufferSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
    // Plenty for a phone, and a full minute stays under 80 MB.
    const quality = new Quality({ bitrate: 10_000_000 });
    if (!(await canEncodeVideo("avc", { width: WIDTH, height: HEIGHT, quality }))) throw new Error("This browser can't make MP4 videos. Use Chrome, Edge or Safari on a computer.");
    let audio: AudioBuffer | null = null;
    if (sound) {
      if (!(await canEncodeAudio("aac"))) throw new Error("This browser can't add sound to an MP4. Use Chrome, or make it without sound.");
      audio = await cutSound(sound, look.seconds);
    }
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!, camera = new THREE.PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.05, 60);
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const picture = new CanvasSource(canvas, { codec: "avc", quality }), track = audio ? new AudioBufferSource({ codec: "aac", quality: new Quality("high") }) : null;
    output.addVideoTrack(picture, { frameRate: FPS });
    if (track) output.addAudioTrack(track);
    const frames = Math.round(look.seconds * FPS);
    let poster: Blob | null = null;
    this.recording = true;
    this.renderer.setSize(WIDTH, HEIGHT, false);
    try {
      await output.start();
      if (track && audio) await track.add(audio);
      for (let i = 0; i < frames; i++) {
        if (signal.aborted) throw new Error("Stopped.");
        const speed = this.mixer!.timeScale;
        this.mixer!.timeScale = 1;
        this.mixer!.setTime((i / FPS) * speed);
        this.mixer!.timeScale = speed;
        this.film(camera, look, i / Math.max(1, frames - 1), i ? 1 / FPS : 0);
        this.light();
        this.renderer.render(this.scene, camera);
        ctx.drawImage(this.renderer.domElement, 0, 0, WIDTH, HEIGHT);
        drawCaption(ctx, WIDTH, HEIGHT, look.caption);
        await picture.add(i / FPS, 1 / FPS);
        if (i === Math.floor(frames / 3)) poster = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.9));
        if (i % 5 === 0) {
          onProgress(i / frames);
          await new Promise((r) => setTimeout(r));
        }
      }
      await output.finalize();
      onProgress(1);
      if (!target.buffer || !poster) throw new Error("The video came out empty. Try again.");
      return { video: new Blob([target.buffer], { type: "video/mp4" }), poster };
    } catch (e) {
      if (output.state !== "finalized") await output.cancel().catch(() => {});
      throw e;
    } finally {
      this.previewSize();
      this.recording = false;
    }
  }

  dispose() {
    this.gone = true;
    this.renderer.setAnimationLoop(null);
    this.orbit.dispose();
    this.clear();
    this.picture?.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}

function tinted(own: THREE.Material, colour: string) {
  const m = own.clone();
  if ("color" in m) (m as THREE.MeshStandardMaterial).color.set(colour);
  return m;
}

/** The start of a sound file at the length of the video, fading out at the end. */
async function cutSound(bytes: ArrayBuffer, seconds: number): Promise<AudioBuffer> {
  const rate = 48000, off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const buffer = await off.decodeAudioData(bytes.slice(0)).catch(() => {
    throw new Error("That sound file couldn't be opened. Use MP3, WAV or M4A.");
  });
  const src = off.createBufferSource(), gain = off.createGain(), end = Math.min(seconds, buffer.duration);
  src.buffer = buffer;
  gain.gain.setValueAtTime(1, Math.max(0, end - 0.4));
  gain.gain.linearRampToValueAtTime(0, end);
  src.connect(gain).connect(off.destination);
  src.start();
  return off.startRendering();
}
