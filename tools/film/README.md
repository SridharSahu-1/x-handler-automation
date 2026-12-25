# 3D story films (trial)

A story file goes in, a finished vertical film comes out. Not connected to the app yet: the story and the voices are made by hand.

- `stories/*.json`: the lines, who says them, what each person does (`do`, `mid`) and which shot it's seen in.
- `kit.py`: the people, the room, light and camera, built in Blender code. `director.py`: the acts (rush, show, read, explain, gimme…), walking and sitting, who holds the phone, the shots.
- `cloud.py`: Blender and Rhubarb (mouth shapes from the voice) on Modal. `film.py`: times the lines and sends the frames out.
- `text.ts`: phone screens, captions, fact card and music. `finish.sh`: joins it all.

With `line0.wav`, `line1.wav`… (one per line, 16-bit) in a folder:

    PY=~/.venvs/modal/bin/python
    $PY tools/film/film.py tools/film/stories/upi.json out --plan
    npx tsx tools/film/text.ts out
    $PY tools/film/film.py tools/film/stories/upi.json out --scale 0.4 --samples 12 --frames 30,120,300 --to try   # look first
    $PY tools/film/film.py tools/film/stories/upi.json out --scale 1.5 --samples 32
    sh tools/film/finish.sh out          # out/film.mp4

Needs `modal token new` once, and a payment card on that account; keep its spend limit at $0.
On an A10, 512 frames in full HD took 4 minutes and about $0.55; at 720p (`--scale 1`) a frame takes about a third as long.
