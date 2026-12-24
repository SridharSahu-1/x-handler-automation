# The reel sets

3D rooms and stages (`set.glsl`), drawn in headless Chrome with their depth and the light their neon throws.
`lib/video/sets.ts` moves a camera through them. Nothing here runs on the server.

    ./shot.sh look.png 0 324 576 1         # a preview: set (0 home, 1 office, 2 stage, 3 night, 4 day), width, height, samples
    ./export.sh ../../lib/video/sets       # the real files
