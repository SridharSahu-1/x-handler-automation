"""Runs on Modal: Blender for the pictures, Rhubarb for the mouth shapes. See README.md."""
import modal

RHUBARB = "https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.13.0/Rhubarb-Lip-Sync-1.13.0-Linux.zip"
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("xorg", "libxkbcommon0", "libgl1", "libegl1", "libsm6", "libxi6", "libxxf86vm1", "libxfixes3", "libgomp1", "unzip", "curl")
    .pip_install("bpy==4.5.0", "numpy<2")
    .run_commands(f"curl -sSfL {RHUBARB} -o /tmp/r.zip && unzip -q /tmp/r.zip -d /opt && mv /opt/Rhubarb-Lip-Sync-1.13.0-Linux /opt/rhubarb && chmod +x /opt/rhubarb/rhubarb")
)
app = modal.App("reel-film", image=image)


@app.function(timeout=120)
def lips(wav: bytes) -> list:
    """[start, end, shape] for a voice line. The phonetic mode listens for sounds, so Hindi works."""
    import json, subprocess
    open("/tmp/a.wav", "wb").write(wav)
    out = subprocess.run(["/opt/rhubarb/rhubarb", "-r", "phonetic", "-f", "json", "--extendedShapes", "GHX", "/tmp/a.wav"], capture_output=True, text=True, check=True).stdout
    return [[c["start"], c["end"], c["value"]] for c in json.loads(out)["mouthCues"]]


# The caps on machines keep a mistake cheap.
CORES = 8


def draw(scene, data, frames, width, height, samples, gpu):
    """Runs `scene` (the text of scene.py) once, then draws each frame. Returns [frame, jpeg, seconds]."""
    import time
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device = "GPU" if gpu else "CPU"
    if gpu:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        # Modal's machines offer CUDA only (Dec 2026); OptiX is faster where it exists.
        for kind in ("OPTIX", "CUDA"):
            prefs.compute_device_type = kind
            prefs.refresh_devices()
            for d in prefs.devices:
                d.use = d.type == kind
            if any(d.use for d in prefs.devices):
                break
        else:  # Blender would quietly use the processor at the price of a GPU.
            raise RuntimeError("No GPU: " + str([(d.name, d.type) for d in prefs.devices]))
    c.samples = samples
    c.use_adaptive_sampling = True
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_use_gpu = gpu
    c.max_bounces = 6
    s.render.use_persistent_data = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = width, height, 100
    s.render.image_settings.file_format = "JPEG"
    s.render.image_settings.quality = 95
    env = {"DATA": data, "__name__": "scene"}
    exec(compile(scene, "scene.py", "exec"), env)
    out = []
    for f in frames:
        t = time.time()
        env["pose"](f)
        s.render.filepath = "/tmp/f.jpg"
        bpy.ops.render.render(write_still=True)
        out.append([f, open("/tmp/f.jpg", "rb").read(), round(time.time() - t, 2)])
    return out


@app.function(cpu=CORES, memory=6144, timeout=1200, max_containers=40, scaledown_window=10)
def render(*job) -> list:
    return draw(*job, False)


@app.function(gpu="T4", cpu=2, memory=6144, timeout=1200, max_containers=8, scaledown_window=10)
def render_t4(*job) -> list:
    return draw(*job, True)


@app.function(gpu="L4", cpu=2, memory=6144, timeout=1200, max_containers=8, scaledown_window=10)
def render_l4(*job) -> list:
    return draw(*job, True)


@app.function(gpu="A10G", cpu=2, memory=6144, timeout=1200, max_containers=8, scaledown_window=10)
def render_a10(*job) -> list:
    return draw(*job, True)
