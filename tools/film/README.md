# 3D films (trial)

`scene.py` builds two characters and a room in Blender and poses them for every frame. `cloud.py` runs it on Modal
(processors only: GPUs there need a payment card), with Rhubarb picking the mouth shapes from the recorded voice.
`film.py` sends the frames out, up to 40 machines at a time, and collects the pictures. Not connected to the app yet.

    ~/.venvs/modal/bin/python tools/film/film.py out --voice line1.wav line2.wav --frames 24,116,250 --scale 0.5 --samples 16
    ~/.venvs/modal/bin/python tools/film/film.py out --voice line1.wav line2.wav --samples 28     # the whole scene

Needs `modal token new` once. Try a few small frames first: a full-size one takes about 25 s on 8 cores.
