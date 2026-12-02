# O.T.T.O: Otto's Puzzle Hunt — Google Play listing (v1, Nov 2026)

Package: `app.robodad.otto`. It's permanent once the first bundle is uploaded, so change it in `android/app/build.gradle` before then if you want a different one.
Bundle: `otto.aab` on the `android-build` branch, built by the "Android app" workflow, signed with the same upload key as RoboDad.

Character limits are Play's own. Counts below are checked.

## App name (max 30)
**O.T.T.O: Otto's Puzzle Hunt** (27)

## Short description (max 80)
**Solve the hunt, win the arcade, find what's on the cartridge. Teens 13+.** (72)

The secret game's name never appears in public listings, trailers or posts. Players find it.

Alternates:
- `Find Dad's lost cartridge: codes, riddles, a retro arcade and an 8-bit game.` (76)
- `A puzzle hunt and retro arcade from the makers of RoboDad. Ages 13+.` (68)

## Full description (max 4000)

A dad built one cartridge in his garage and left it in Otto's care. Then a power surge scrambled Otto's memory, and the password with it. Otto, a one-of-a-kind robot, needs your help to get it back.

O.T.T.O is a puzzle hunt and retro arcade for teens 13 and up, from the makers of RoboDad.

★ SEASON 1: THE LOST CARTRIDGE
• Five chapters, five puzzles: Professor Dad's chalkboard, a note in French, a strange signal on the radio, Dad's attic and one last label
• Every answer you find restores one of Otto's memories
• Stuck? Hints come one at a time, so you still get the "aha"

★ THE MALL ARCADE
• Garage Stack: stack Dad's boxes without a wobble
• Remote Hunt: where did he leave the remote this time?
• One cabinet in the back row is out of order. Maybe later.
• A secret 8-bit world hidden on the Lost Cartridge. We're not telling you its name
• Win tickets, spend them at the Prize Counter, and check the Cabinet of the Week for double tickets

★ OTTO'S BOOKSHELF
• Otto's story is coming as a book. Codes hidden in the book open extras here, starting with Otto mode

★ COMING IN THE NEW YEAR
• Season 2: The Time Capsule. Finish Season 1 first

★ MADE TO BE SAFE
• No ads, nothing to buy, no chat with strangers, no account
• Your progress stays on your phone
• Answers are checked on our server and never saved
• A short age check on first open. 13+ only

Want to talk, learn or play chess against Dad? That's RoboDad, our other app.

Questions or bugs: otto@robodad.app

## Keyword notes (not shown)
puzzle hunt, escape room, riddles, codes, retro arcade, 8-bit, mystery, brain games, teens. Avoid "best", "#1" and "free" in the title.

## Screenshots (at least 2, up to 8; 1080 x 1920 portrait)
Take these from the app once otto.robodad.app is live. Suggested order and caption:
1. Home screen: "Find Dad's lost cartridge"
2. Chapter 1, the chalkboard: "Five chapters, five puzzles"
2b. Chapter 2, the French note (alternate)
3. Chapter 3, the five-note tune: "Codes, tunes and riddles"
4. The arcade floor with the Cabinet of the Week: "Win tickets in the Mall Arcade"
5. The dark cabinet with LATER on the tape: "Some things are worth coming back for" (never screenshot the game's title screen)
6. Prize Counter: "Spend your tickets"

## Graphics
- App icon 512 x 512: `static/otto-icon-512.png`
- Feature graphic 1024 x 500: use the O.T.T.O banner from the social kit (O.T.T.O over PUZZLE HUNT, "From the makers of RoboDad")

## Also set in Play Console
- Category: Games > Puzzle
- Contact email: otto@robodad.app · Website: https://otto.robodad.app · Privacy policy: https://otto.robodad.app/privacy
- Content rating: a puzzle game with no user-to-user interaction, no user-generated content shared with others, no ads, no purchases
- Target audience: 13–15, 16–17 and 18+ only. Don't tick any under-13 age group, or the Families policy applies
- Ads: No. In-app purchases: No
- Data safety: see `store/otto-data-safety.md`

## After Play creates the app (App signing page)
Play makes a new app-signing key for O.T.T.O. Copy its SHA-256 fingerprint into `/.well-known/assetlinks.json` (in `app/main.py`) as a second entry for `app.robodad.otto`, so otto.robodad.app links open straight in the app.
