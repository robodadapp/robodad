# O.T.T.O — Play Console: Data safety answers (draft, Nov 2026)

You attest to these in Play Console, so check each line against the live app before submitting. When unsure, declare it.

What O.T.T.O sends to the server: only the codes a player types (hunt answers, book codes), checked and thrown away, plus an anonymous "hunt solved" count with no ID. Everything else (chapters, tickets, prizes, scores) is saved only on the phone. No chat, no microphone (removed from the O.T.T.O build), no fonts loaded from Google, no ads.

## Top-level questions
| Question | Answer |
|---|---|
| Does the app collect or share any required user data types? | Yes (only the anonymous app-interaction count below) |
| Is all user data encrypted in transit? | Yes (HTTPS only) |
| Do you provide a way for users to request data deletion? | Yes: email otto@robodad.app. Progress lives only on the phone; clearing app data removes it. |
| Account creation | None |
| Families / under-13 | Not applicable. Audience is 13+. |

## Data types to declare
| Play category / type | Collected | Shared | Purpose | Optional? | Why |
|---|---|---|---|---|---|
| App activity > App interactions | Yes | No | Analytics | No | An anonymous count of how many players solved the hunt (used for "You're solver #N"). No ID attached. |
| App activity > Other user-generated content | No | No | | | Typed codes are checked in memory and not stored. If you want to be extra cautious, declare it as collected and "processed ephemerally". |
| Messages, audio, name, email, location, contacts, photos, files, IDs | No | No | | | Not collected. |

## Security practices
- Data encrypted in transit: Yes
- Users can request deletion: Yes

## Before you submit
1. Server logs on Render and Cloudflare see IP addresses for security, the same as RoboDad (see /privacy).
2. If O.T.T.O ever gets chat, voice, feedback or new event names, update this file and /privacy first.
