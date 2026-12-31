# babel-live protocol (v1 and v2)

Connect: `wss://babel-live.<subdomain>.workers.dev/ws` (only from the game's site). The first message must be `hi`.

Room: the lobby of the page (main room and gallery). `x`, `z` = centimetres from the middle of the main room, x -600..1180, z -700..700 (also sent as `bounds` in `w`; a server without `bounds` clamps to -500..500). A `hi` without `x`/`z` gets the arrival place of its seat. `h` = heading, 0..255 = one full turn.
`s` = pose (0 stand, 1 walk, 2 sit, 3 read) + 4 if carrying a book + 8 if away (gone through a door: do not draw).

## Versions

A page that knows version 2 says `v: 2` in `hi`, and a server that knows it says `v: 2` in `w`. What is different: how high somebody's feet are, jumping, crouching, sitting, running and where they look, and a longer `look`.

| | server v2 | older server (no `v` in `w`) |
|---|---|---|
| page v2 | long form both ways | page sends and gets the 7 byte form |
| older page (no `v` in `hi`) | 7 byte form both ways; what others do in the long form reaches it as x, z, h, s | as before |

Extra fields of the long form: `y` = height of the feet in cm, 0..250. `v` = up (+) or down (-) in 0.1 m/s, -60..60, only in the air. `b` = 0 stand, 1 crouch, 2 sit, 3 in the air, and 4 more when running. `p` = where one looks up (+) or down (-), -90..90 degrees. The server checks and limits all of them; `s` stays what it was. From one `y` and `v` in the air a page knows the whole curve of a jump (it falls with 9.81 m/s2), so nothing has to be sent more often. Who sits where is not decided here: a page looks which seat is nearest to the place, and whoever came later moves over.

## Version 3: friends in the library (private lobbies only)

A page says `v: 3` in `hi`; a server that knows it says `v: 3` in `w`. Older pages and servers go on as with version 2. In an open lobby nothing of this happens.

- Page sends 26 bytes: `u8 5, i16 x, i16 z, u8 h, i16 y, i8 vy, u8 b, 8 bytes floor hash, 8 bytes segment hash` (x, z, y in cm inside its own segment; vy in m/s; b: 1 crouch, 2 sit, 3 in the air, 4 running, 8 falling). Same rate limit as movement. The floor and segment numbers themselves are never sent: a page compares the hashes with those of the places around it.
- The other v3 pages of the lobby get 27 bytes: `u8 6, u8 slot` and the same 25. The last one is kept for those who join later. The next lobby movement without the away bit ends it.
- `["ask",id]` reaches that player as `["ask",fromId]`; `["here",fromId,text]` is passed back as `["here",id,text]` (only to one who asked; up to 400 printable characters, empty = cannot say). The page's text is a place recipe, data to be checked, never shown.

## Page sends

Movement: **7 bytes binary**, little-endian: `u8 1, i16 x, i16 z, u8 h, u8 s`. At most 5 a second, only when something changed. Version 2: **11 bytes**: `u8 3, i16 x, i16 z, u8 h, u8 s, u8 y, i8 v, u8 b, i8 p`, the same limit; the beginning and the end of a jump, sitting down and standing up at once.

Everything else is a JSON array as text:

| Message | Meaning |
|---|---|
| `["hi",{v,name,look,code,key,x,z,h}]` | All fields optional. `v`: see Versions. `code`: none = open lobby, `"new"` = new private lobby, 8 characters = join that one. `key`: from the last `w`, to reconnect |
| `["me",{name,look}]` | change name or look |
| `["g",n]` | gesture: 0 wave, 1 point, 2 nod |
| `["f",n]` | phrase 0..15 (the page owns the words) |
| `["pi",id]` / `["pa",id]` / `["pl"]` | invite to my party / accept that player's invite / leave party |
| `["pg",dest]` | same destination for the whole party. 1..200 printable ASCII, no spaces |
| `["go",id]` | where is this player? |
| `["tp",code]` / `["tt",itemId]` | lay a share code on the table (1..120, same characters) / take your own back |
| `["bye"]` | leaving on purpose (no seat is held) |

## Page receives

Movement: binary `u8 2, u8 count`, then `count` x `u8 slot, i16 x, i16 z, u8 h, u8 s`. Only players who moved. Ignore your own slot. Version 2: `u8 4, u8 count`, then `count` x `u8 slot, i16 x, i16 z, u8 h, u8 s, u8 y, i8 v, u8 b, i8 p`.

A player row is `[slot,id,name,look,x,z,h,s]`. `look` = 4 numbers 0..31; version 2: 4 or 6. The first four are a whole look by themselves; a page may always send six (an older server keeps four), and an older page gets only the first four, in rows, `j` and `me`. Anything that is not a whole number 0..31 becomes 0. `slot` = 0..19, used in movement. Version 2: four more at the end, `y,v,b,p`.

| Message | Meaning |
|---|---|
| `["c",{now,start,speed}]` | the world clock, sent just before every `w` (see below) |
| `["w",{v,id,slot,key,code,lobby,resumed,bounds,players,table,party,dest}]` | welcome. `players` = rows of the others. `code` = invite code ("" in an open lobby) |
| `["j",row]` / `["l",slot]` | joined / left (`j` for a slot you already have replaces it) |
| `["me",slot,name,look]` | name or look changed (sent to you too: show the cleaned name) |
| `["g",slot,n]` / `["f",slot,n]` | gesture / phrase |
| `["pi",fromId]` | invited: ask the player before answering `pa` |
| `["pt",[ids]]` | party members now (empty = you have none) |
| `["pg",fromId,dest]` | go there (the sender gets it too) |
| `["go",id,x,z,h,s,dest]` | `dest` is filled only for party members |
| `["t",[[itemId,code,secondsLeft,byId],...]]` | the whole table, after a change |
| `["e",why]` | refused, stay connected: `not_here`, `no_invite`, `no_party`, `table_full`, `on_table`, `not_yours`, `slow` |
| `["x",why,seconds?]` | you are out. **Close the socket yourself on this** |

## World clock

One clock for every player in every lobby, on real time (UTC): a game minute is a real minute, the time of day is the true one, and day 1 is 24 December 2026. It runs all the time, also while nobody is online, and costs nothing: its start is a constant and the server never counts.

`now` = server time, `start` = 06:00 UTC of day 1 (both ms since 1970), `speed` = game minutes per real second (1/60).

Game minute = `360 + (now + delay - start) / 1000 * speed`, where minute 0 is 00:00 of day 1 (that is why `start` is 06:00: the 360 is added to it). `delay` = half the time from sending `hi` to receiving `c`. From then on the page counts by its own clock. A new `c` comes with every rejoin. The page shows this clock in the lobby; in the library it shows the player's own time.

In the page: `BabelTime.joinWorld(c, rttMs)` on every `c`, `BabelTime.leaveWorld()` when it gives up on the server or gets `x`.

## Ending, and what the page does

| why (close code) | Do |
|---|---|
| `idle` (4001): no message for 5 minutes | stay solo; join again when the player next acts |
| `full` (4002): private lobby has 20, or server full | say so; offer an open lobby |
| `bad` (4003), `rate` (4004) | page bug; stay solo |
| `day_limit` (4005), with seconds until reset (00:00 UTC) | say "Multiplayer is used up for today", play on alone, do not retry before then |
| `busy` (4006) | retry once after 30 s |
| `replaced` (4007): same key connected again | do nothing |
| no `x`, connection lost | reconnect at once with `key` and `code`; within 30 s keeps id, seat and party. Then back off; after 3 failures play alone |

If Cloudflare's own Worker limit is used up the connection just fails, with no message: the last row covers it.

## Rules

- Never block the game on the server. Solo play must work with no answer at all.
- A standing player sends nothing and is dropped after 5 minutes. A player in a party who is away reading is too.
- Optional keep-alive: text `p`, answered `q`. Do not send it more than every 50 s. It does not reset the 5 minutes.
- Limits: moves 5/s (burst 10), other messages 2/s (burst 8), gestures and phrases 1/s (burst 3), table 3 then 1 per 5 s. Extra ones are dropped; keep going and you are disconnected.
- Table: 8 items per lobby, 3 per player, 30 minutes each.
- A party lives inside one lobby. To bring friends from elsewhere, use a private invite link first.
- Muting is done in the page only (hide that id). Treat `code` and `dest` strings from others as data: check them, never show them as text.
