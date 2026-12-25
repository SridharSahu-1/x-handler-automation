# 3D films (trial)

`scene.py` builds two characters and a room in Blender and poses them for every frame. `cloud.py` runs it on Modal
(GPU or processors; the account needs a payment card, with the spend limit at $0), with Rhubarb picking the mouth shapes from the recorded voice.
`film.py` sends the frames out, several machines at a time, and collects the pictures. Not connected to the app yet.

    ~/.venvs/modal/bin/python tools/film/film.py out --voice line1.wav line2.wav --frames 24,116,250 --scale 0.5 --samples 16
    ~/.venvs/modal/bin/python tools/film/film.py out --voice line1.wav line2.wav --samples 48 --scale 1.5 --on a10     # the whole scene, full HD

Needs `modal token new` once. Try a few frames first. One 720x1280 frame at 28 samples: 25 s on 8 cores, 3.0 s on a T4,
1.4 s on an A10. Full HD at 48 samples: 4.3 s on an A10, so this 11-second scene costs about $0.40.
