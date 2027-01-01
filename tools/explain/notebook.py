"""Packs one reel into a Google Colab notebook that needs nothing but Run: python3 notebook.py FOLDER OUT.ipynb NAME [--report]
--report also downloads what was tried, with the pictures that were wrong."""
import base64, io, json, pathlib, sys, zipfile
folder, out, name = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3]
report = "--report" in sys.argv
pack = io.BytesIO()
with zipfile.ZipFile(pack, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in sorted(folder.rglob("*")):
        if f.is_file() and not f.name.startswith("."): z.write(f, "reel/" + str(f.relative_to(folder)))
    z.write(pathlib.Path(__file__).with_name("draw.py"), "draw.py")
code = f'''#@title Make the reel {{ display-mode: "form" }}
import base64, io, os, shutil, subprocess, sys, zipfile
NAME = {json.dumps(name)}
if not os.path.exists("/dev/nvidia0") or not shutil.which("nvidia-smi"):
    raise SystemExit("No graphics card yet. Choose Runtime > Change runtime type > T4 GPU > Save, then press Run again.")
print(subprocess.run(["nvidia-smi", "--query-gpu=name,driver_version", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip())
if not shutil.which("google-chrome"):
    print("Getting Chrome from Google...")
    subprocess.run("wget -q -O /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb && apt-get update -qq && apt-get install -y -qq /tmp/chrome.deb > /tmp/apt.log 2>&1", shell=True, check=True)
for old in ("reel", "report"): shutil.rmtree("/content/" + old, ignore_errors=True)
zipfile.ZipFile(io.BytesIO(base64.b64decode(PACK))).extractall("/content")
job = subprocess.Popen([sys.executable, "-u", "/content/draw.py", "/content/reel", "/content/" + NAME, *({["--report", "/content/report"] if report else []})], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for line in job.stdout: print(line, end="")
failed = job.wait()
from google.colab import files
if os.path.isdir("/content/report"): files.download(shutil.make_archive("/content/reel-report", "zip", "/content/report"))
if failed: raise SystemExit("No video this time. Send Claude the report, or copy the lines above.")
files.download("/content/" + NAME)
'''
source = f"PACK = '{base64.b64encode(pack.getvalue()).decode()}'\n"
text = f"# 3D explainer reel\n\nPress **Runtime > Run all**. After a few minutes `{name}` downloads by itself.\n\nEverything is drawn on Google's computer. Don't close this page until it's finished."
cell = lambda s, **m: dict(cell_type="code", execution_count=None, metadata=m, outputs=[], source=s.splitlines(True))
out.write_text(json.dumps(dict(nbformat=4, nbformat_minor=0, metadata=dict(accelerator="GPU", colab=dict(name=out.name, gpuType="T4"), kernelspec=dict(name="python3", display_name="Python 3"), language_info=dict(name="python")),
    cells=[dict(cell_type="markdown", metadata={}, source=text.splitlines(True)), cell('#@title The reel\'s files { display-mode: "form" }\n' + source, cellView="form"), cell(code, cellView="form")])))
print(out, f"{out.stat().st_size / 1e6:.1f} MB")
