# The new cast (trial, stills only)

Mummy is Blender Studio's Rain v4 and the son is Snow v5, redressed by script. Both are CC-BY 4.0, so **every reel must carry the credit**:

> Rain Rig, Snow Rig (CC) Blender Foundation | studio.blender.org (modified)

The character files are not in git. They sit in `~/.cache/x-handler-film` and in the Modal volume `reel-cast`
(`/rain.blend`, `/snow/`, `/kit.py`, `/chat.png`). They open with embedded scripts disabled; nothing needs them.

    ./run.sh base.py,dress.py,beauty.py,mummy.py mum gpu save    # dress Mummy, save /mummy.blend in the volume
    ./run.sh base.py,dress.py,beauty.py,son.py son gpu save      # the same for the son
    ./run.sh dress.py,duo.py,duo1.py duo               # both in the living room

Scripts named together are joined and run as one. Pictures land in the second argument's folder.
