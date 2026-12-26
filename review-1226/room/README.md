# TV room prototypes, 2026-12-25

`now` is today's live 3D room, `photo` is A, `photo-first` is B. Branch `proto/room-ways`. No clips were recorded.

The two pictures marked `older-stills` were taken before the desktop furniture was rendered sharper and the shade behind the names was made darker. `photo-phone` pictures are from before the shade change too.

## Numbers

Rough only: one headless run each on a busy PC, desktop size, no slowed network or processor. Not a Lighthouse measurement.

| | Now | Photo (A) |
|---|---|---|
| Loading screen gone, same job | 3.2 s | 2.0 s |
| Loading screen gone, earlier job | 4.4 s | 2.6 s |

- Photo first (B): the live room was ready 1.3 s after the first mouse move (marks at 2579 and 3900 ms), and swapped in 3 ms later.
- Script size before compression: the photo room adds about 14 KB, plus an 11 KB shared piece. The live room needs about 188 KB of scene code and 587 KB of three.js.
- Photos: 228 KB on wide screens, 76 KB on tall ones.

Not measured: Lighthouse score, LCP, TBT, total bytes, idle work, and PR #100 with and without f8beb9f.
