# The reel characters

3D models written as distance fields (`kinds.js`), lit and drawn by a shader (`toy.glsl`) in headless Chrome, then cut into
the pieces in `lib/video/cast`: a head at seven turns with nine expressions, both arms in nine positions, and a body.
`lib/video/mascot.ts` poses them. Nothing here runs on the server. Needs macOS, Chrome, and Python with Pillow.

    # a preview; each state is: mouth, blink, smile, brows, mouth width, head turn, left arm, right arm, layer (0 = all)
    ./shot.sh look.png mummy,coin "0,0,.8,0,1,0,.1,.5,0;.9,0,.6,0,1,.4,1,1,0" 360 430 2
    ./export.sh ../../lib/video/cast mummy coin      # the real files; without names, everyone (about 25 s each)
