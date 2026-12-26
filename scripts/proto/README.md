# Room prototype tools

Scratch tools for looking at, recording and checking the three rooms. Not part of the site.

Set `PLAYWRIGHT_CORE` (path of the playwright-core package, if it is not installed here), `CHROMIUM` (Chrome's path) and, if there is a GPU, `GL_ARGS` (for example `--enable-gpu --ignore-gpu-blocklist`).

```sh
bun run build
bun scripts/proto/serve.ts dist 4391 &
node scripts/proto/look.mjs photo desktop /tmp/out wait:800 shot:rest mouse:1300,300 wait:900 shot:right
node scripts/proto/look.mjs photo phone /tmp/out drag:300,500,80,500 shot:dragged
node scripts/proto/flow.mjs /tmp/out        # A opens and returns, B swaps and opens
```

The any-folder build, with the bottom switch (`anywhere.mjs` has not been run yet):

```sh
bunx vite build --base=./
PREFIX=/some/folder/ bun scripts/proto/serve.ts dist 4392 &
node scripts/proto/anywhere.mjs
```

## Recorder

`record.mjs` is the site's 60 fps frame-by-frame recorder, copied unchanged. It needs `chrome-headless-shell` (`CAPTURE_CHROME`) and ffmpeg (`CAPTURE_FFMPEG`). `node scripts/proto/record.mjs scripts/proto/room-shot.json --out room.mp4` records the example; change `room=` in its url for the other rooms.

- Not run on these rooms yet.
- To click at a point, use `body` with `atX` and `atY` as fractions of the page and `noScroll: true`.
- It steps the page's clock, but a playing video may not follow that clock, so check the Projects screen in the result.
- It does not draw a mouse pointer.
