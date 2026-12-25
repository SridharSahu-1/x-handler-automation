# The new cast (trial)

Mummy is Blender Studio's Rain v4 and the son is Snow v5, redressed by script. Both are CC-BY 4.0, so **every reel must carry the credit**:

> Rain Rig, Snow Rig (CC) Blender Foundation | studio.blender.org (modified)

The character files are not in git. They sit in `~/.cache/x-handler-film` and in the Modal volume `reel-cast`
(`/rain.blend`, `/snow/`, `/kit.py`, `/chat.png`). They open with embedded scripts disabled; nothing needs them.

    ./run.sh base.py,dress.py,beauty.py,mummy.py mum gpu save    # dress Mummy, save /mummy.blend in the volume
    ./run.sh base.py,dress.py,beauty.py,son.py son gpu save      # the same for the son
    ./run.sh dress.py,duo.py,duo1.py duo               # both in the living room

Scripts named together are joined and run as one. Pictures land in the second argument's folder.

## Movement

Real human movement comes from Anderson Rohr's free packs 03 and 07 (not in git: `~/.cache/x-handler-film/mocap`, `/mocap` in the volume).
`moc.py` reads the FBX files into small `.npz` files (`/moc` in the volume), `sticks.py` draws one as stick figures to pick moments from,
`act.py` puts it on the characters with speech, eyes, blinks and the held phone, and `shot1.py` is the first shot (words in `shot1.json`).
`pack.py` bundles timing, lip cues and loudness into `/shot.json`.

    modal run lab.py::film --script dress.py,duo.py,act.py,shot1.py --out frames --frames 204 --samples 28 --width 1080

Captions, voices and music: `../text.ts` and `../finish.sh`, as before.

## Acting (shot 2)

Recorded gestures did not match the words, so `play.py` acts a planned performance instead: each gesture, look and expression is keyed to a
word, and the recording only adds a little living sway. `face.py` holds the expressions and hand shapes in plain words, `visemes.py` finds
each Hindi sound in the recording for the mouth, `shot2.py` is the shot. `cal.py` draws every expression and hand shape on one sheet.

    ./go.sh pv 14 360 5 "8;40;84" 3x1      # quick look at some frames
    ./go.sh shot/frames 28 1080 8 ""       # the whole shot

## The full cast

Seven adults, fair-skinned and restyled at the user's request: Riya, Naina, Simran, Mummy (`mummy_fair`) on the Rain rig; Aarav (the son),
Kabir, Dev on the Snow rig. Same rigs, so `play.py` and `face.py` drive them all. `fair.py` = skin, lips, hair, cloth; `girl.py`, `boy.py`,
`mama.py` = the characters; `show.py` = portraits and acting tests. Keep them stylish, never sexualised.

    bash all.sh "riya naina simran mummy_fair aarav kabir dev" save     # build and save /<name>.blend in the volume

## The UPI reel (21 s)

`reel.py` is the whole performance: Mummy walks in, twelve shots, two phones, and close-ups where the camera follows the phone. `roll.sh` renders it:
first a small motion pass (`bash roll.sh pv 6 270 8 "0;2;4;…"`), then the real one (`bash roll.sh final 28 1080 8 ""`, about 9 minutes on 8 machines).
Then `text.ts` and `finish.sh` with the plan in `stories/upi-cast/`.

## Emotions

`face.py` has `MOOD`, 12 named emotions (joy laugh warm panic shock confused angry sad plead sly smug ohno), used as `feel("panic", .9, wide=1)`.
Play eyes and brows near full strength: weak ones look blank on a phone. `play.py` keeps the emotion on the face while the mouth talks. The listener needs
a reaction for every line too. `bash moods.sh` renders the sheet for both rigs.

`tame()` in `face.py` keeps the mouth where the lips still follow their corners (beyond that they turn boxy); eyes and brows stay at full strength.
Aarav's lips use the rig's own roll-in as the mouth opens. Check with `python3 mouths.py <frames> out.jpg` before sending a film.

## Nothing passes through anything

`touch.py` measures overlaps: person against person, each hand against its own body and clothes, and anything through a phone. Run
`bash hits.sh h "0;3;6;…"` before every final render; it prints only the frames that fail. Stand two people about 57 cm apart, one a little in front.
`give()` in `reel.py` rests a phone on the hand by measuring how far the fingers would poke through.

## Any script, on its own

`direct.py` does what `reel.py` did by hand: named acts and feelings per line become gestures on the stressed word, looks, reactions, blinks and
cameras, for any woman with any man. `service.py` is the cloud function the app calls: voices in, collision check, gestures that touch swapped
for plain ones, then the film. Try a script without the app (see `look` in `service.py` for the job file):

    modal run service.py --job job.json --out look --only every10     # small, quick pictures
    modal deploy service.py                                           # what the app uses

People gesture with the hand away from the other person; the space between them holds one hand at a time, and a phone comes first.
