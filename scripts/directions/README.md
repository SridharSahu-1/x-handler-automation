# Five preview cuts

The standalone gallery in [samples/directions](../../samples/directions/index.html) plays the finished local MP4s. These samples use the same developer tip and a shared generated voiceover. They do not change the production renderer.

## Source footage

The two live-action edits use sections of these Pexels clips, cropped and color graded for vertical playback.

- [Programming close-up](https://www.pexels.com/video/close-up-view-of-a-man-doing-computer-programming-6330779/)
- [Laptop keyboard](https://www.pexels.com/video/a-man-typing-on-to-the-laptop-keyboard-4443247/)
- [Typing on a keyboard](https://www.pexels.com/video/person-typing-on-the-keyboard-4523126/)
- [Computer close-up](https://www.pexels.com/video/person-typing-on-a-computer-5793135/)
- [Code and laptop](https://www.pexels.com/video/close-up-shot-of-a-person-typing-on-the-laptop-7989703/)

## Render notes

The scripts use the local working directory /private/tmp/fivecuts for intermediate assets. The original stock media and Sound sessions are outside the repository. Keep copies before clearing temporary storage if you want to rerender. Playback only requires the finished gallery directory.

The working files are the 1920×1080 Pexels originals named by numeric ID, audio/vo.wav and audio/1.wav through audio/5.wav. This run used macOS system fonts, Pillow, NumPy, FFmpeg and clang++.

From the repository root, run the following commands with those assets in place.

```sh
clang++ -O3 -std=c++17 scripts/directions/chrome.cpp -o /private/tmp/fivecuts/chrome
/private/tmp/fivecuts/chrome | ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 720x720 -r 30 -i - -c:v libx264 -crf 12 -preset veryfast -pix_fmt yuv420p /private/tmp/fivecuts/chrome.mp4
python3 scripts/directions/footage.py
for i in 1 2 3 4 5; do python3 scripts/directions/cuts.py "$i"; done
python3 scripts/directions/score.py
```
