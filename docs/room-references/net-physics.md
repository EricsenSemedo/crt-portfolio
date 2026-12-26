# The basketball net

How the net should move, and what it costs. Pages found by search on 2026-12-26; not all were read in full.

## Three cheap ways

| | Cords open round the ball | Same swing twice | Work while moving | Download |
| --- | --- | --- | --- | --- |
| **Verlet cords** (chosen) | Yes, wherever it goes in | No | 84 knots and 144 cords, on the processor | None |
| Baked animation | Only for the paths that were baked | Yes | Almost none | Grows with every knot and frame |
| Sway in the vertex shader (the old net) | No: it flares by a formula and ignores the ball | Yes | Almost none | None |

- **Verlet cords.** Each knot remembers where it was, moves on by the same amount, and the cords then pull it back to their length a few times over. Thomas Jakobsen described it for cloth and bodies in games in [Advanced Character Physics](https://www.gamedeveloper.com/programming/advanced-character-physics) (GDC 2001). Knots inside the ball are moved to its surface, which is how the cords bulge. A developer asking about [a tennis net](https://www.physicsforums.com/threads/simulation-of-tennis-net-ball-collision.481481) calls it the standard form of cloth in games.
- **Baked animation.** Positions are stored for every vertex of every frame. Unreal's [vertex animation tool](https://dev.epicgames.com/documentation/en-us/unreal-engine/vertex-animation-tool-in-unreal-engine) uses 8 bytes for a position and 4 for a normal. By our own sum, a net of 1,440 triangles at 30 frames a second for 2 seconds comes to about 1 MB a clip before compression, and a ball from another side needs another clip.
- **Vertex shader sway.** The cheapest, but it cannot answer the ball, which is the point of the request.

Nothing cheaper gave the same effect. The cords also cost nothing while they hang still, which is nearly always.

## What is built

- `netSim.ts`, no drawing: 12 cords by 6 rows of diamonds, the top row fixed to the 12 rim hooks. Fixed steps of 1/120 s, 10 passes a step; the ball pushes in the first 4, so the cords keep their length.
- A cord can go slack but not stretch. That gives the snap: the net bunches up when the ball drops out.
- Instead of plain gravity, each knot is drawn back to the place where it hangs. Near the hanging shape this looks the same, and the net always comes to rest in one shape.
- `netCords.ts` draws the cords as thin rods in one [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html): 144 rods, 1,440 triangles, one draw call, one buffer rewritten in place. It casts no shadow, so the shadow map is not redrawn while it swings.
- The cords push back on the ball too (`guideBall`): inside the net they turn it to the middle, take its sideways speed and grip it harder toward the bottom, so it always leaves through the opening. By calculation it is held for about 4 frames at 60 a second.
- Asleep, `update` returns at once and the room draws no frame for it. It wakes when the ball comes close or hits the rim.
- With reduced motion the net still opens for the ball, with more damping and no snap.

## Cost

A swing lasts about 3 seconds, at 172,800 cord checks a second. Timed in the real room with the browser slowed six times, before the push on the ball was added: about 0.2 ms a frame. Time it again with `benchNet()` in `src/three/basketball/__tests__/benchNet.ts`.
