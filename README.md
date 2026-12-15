# O.T.T.O: Otto's Puzzle Hunt

A puzzle hunt and retro arcade for ages 13 and up. Android app, package `com.ottopuzzlehunt.app`.

**It stands alone.** The whole game is inside the app: no server, no account, no internet permission, no data collected.

| Folder | What's in it |
|---|---|
| `web/` | The game. `index.html` is home (the hunt, Otto's bookshelf, Dev's Notebook, the Mall Arcade); `cartridge.html`, `stack.html`, `remote.html` and `attic.html` are the places it leads to |
| `web/codes.js` | Checks hunt answers and Otto's Log codes on the device (hashes only), and holds the share link |
| `android/` | The Android app that packs `web/` inside it |
| `store/` | Google Play listing and data-safety answers |
| `scripts/` | `check_standalone.py` (nothing may point outside this app) and `test_game.py` (plays the whole game) |

Progress is saved on the phone under `otto.*` keys.

## Try it
`python3 -m http.server -d web 8000`, then open http://localhost:8000. For Android, every push builds `otto.aab` and `otto-test.apk`: open the run under Actions and download `otto-android`.

## Signing
Play needs `otto.aab` signed with O.T.T.O's own upload key. Add `OTTO_KEYSTORE_B64`, `OTTO_KEYSTORE_PASSWORD`, `OTTO_KEY_ALIAS` and `OTTO_KEY_PASSWORD` under Settings > Secrets and variables > Actions.

Copyright (c) 2026 Saikat Sunil Ganguly. All rights reserved.
