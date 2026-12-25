"""Runs on Modal: Blender on a GPU for the pictures, Rhubarb for the mouth shapes. See README.md."""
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


# GPUs need a payment card on the Modal account; processors don't. The caps keep a mistake cheap.
CORES = 8


@app.function(cpu=CORES, memory=6144, timeout=1200, max_containers=40, scaledown_window=10)
def render(scene: str, data: dict, frames: list, width: int, height: int, samples: int) -> list:
    """Runs `scene` (the text of scene.py) once, then draws each frame. Returns [frame, jpeg, seconds]."""
    import time
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device = "CPU"
    s.render.threads_mode = "FIXED"
    s.render.threads = CORES
    c.samples = samples
    c.use_adaptive_sampling = True
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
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
