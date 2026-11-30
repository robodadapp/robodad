# Social media clips

Face-first 1080x1920 dad reaction clips for TikTok, Reels and Shorts, rendered from the in-app avatar rig. Not part of the app; this branch is never deployed.

## Making more clips

Needs a checkout of `main` (for the app's avatars and styles), Node with Playwright, and ffmpeg.

```
cd renderer
python3 make_stage.py /path/to/robodad          # writes render/stage.html from main's static/index.html
node render.js "$PWD" ./out [dad1,dad2]         # all dads x hello/try/did/trick, or only the listed dads
```

`render.js` expects `ROOT` (top of the file) to point at the main checkout. Captions live in `MOMENTS`, each dad's look in `LOOK`.
Each clip: 1080x1920, 30 fps, about 5 s, rendered frame by frame so the motion is smooth.
