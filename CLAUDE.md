# Sameer Kapil portfolio

An altitude journey: the page loads at the sky (`SkyHero`). Scrolling up rises
into space (personal story, black hole, design-engineering corridor);
scrolling down descends through the work to the ground footer.
Read `PRODUCT.md` and `DESIGN.md` before design work.

## Working rules

- Work on `design/shuttle-flight`. Never push to `main`, never force push.
- Do not commit or push unless Sameer asks.
- Never invent achievements, metrics or personal facts. Never replace his
  photos or artwork with placeholders.
- Respect `prefers-reduced-motion` everywhere.

## Commands

```sh
npm run dev                       # localhost:3000
npm run typecheck
node --test scripts/test-flight.mjs
npm run build                     # stop the dev server first (shared .next)
```

## The story section (`components/zones/SpaceZone.tsx`)

- `memories` holds the chapters. Each chapter has an anchor
  `[x %, altitude in steps, width]` for desktop and phone, and its prints,
  book and toys are offsets `[dx, dy, width]` in print units from that
  anchor, so a cluster stays grouped at every viewport.
- Layers, back to front: `.story-stage` (sky, black hole, timeline) →
  `.scrapbook--far` → `.story-flight` (the shuttle) → `.scrapbook--near`
  (notes and prints marked `front`). The shuttle passes over far prints and
  behind near ones. Scale the shuttle down (< .85) where it passes behind a
  near print and up (> 1.1) where it skims a far one.
- The shuttle's lateral route through the story is `wide` / `narrow` in
  `components/zones/flightPath.ts`. Waypoint chapters use the same altitude
  units as the layout. Keep the launch lane (x ≈ 66–80 %) clear below
  altitude ~2.3 on desktop and ~3.3 on phone.
- If you add or move the last chapter, update the rail height coefficients in
  `app/globals.css` (`.story-rail` desktop, phone and tablet-portrait rules)
  and the desktop bank fade in `storyPass`.
- Phone portrait (< 700 px) has its own art direction (`phone` values).
  Tablet portrait reuses the desktop values with a 44vw step.

## The black hole

- `BlackHoleLaser.tsx` runs the passes in `blackHoleShaders.ts` (ray-bent disc and stars,
  frame blending, glow). `detail` is the ray pass resolution; it lowers itself on
  slow GPUs. The canvas fills `.bh-sky`; the empty
  `.bh-stage` only marks where the hole sits.
- The sky bends around a big invisible ring (the Einstein ring): long arcs on it, points farther out, nothing
  inside it or through the disc. `drift` is the idle camera: slow orbit, sway, and a lean after the pointer.
  Sameer asked for each of these.
- The bright side is on the left because the gas there moves towards the viewer. Spin, brightness and
  the camera's orbit (rest and fall) all follow that one direction; flip them together.
- Clicking the tape (`blackHoleWarp.ts`) hands the same canvas a camera path,
  `fallView` in `blackHoleView.ts`. Its first frame must match the page's view.
- The sky turns pure black at the apex (`--void`); the canvas draws its own bent stars over the
  page's. After changing the apex, rebake `public/warp/source*.jpg` with `.bh-sky` and the `.orbit` stars hidden.
- The ray pass is coarser than the screen; RESOLVE rebuilds a full-size picture
  from jittered frames. Anything taken per ray step (a hit
  point or direction) must be solved along the curve, or the disc's bends turn jagged.
- The fall is one curve (`fallView`): dive, then the picture shrinks to 1px,
  1s black, reload. `html.from-hole` opens home out of the same black.
- Everything that falls in shares one path, `components/zones/infall.ts`: the shuttle (bent point by point in its
  vertex shader), toys thrown at the hole (`capture` in `floatMotion.ts`). It starts in the object's own direction,
  curls the way the disc spins, stretches along the path, reddens, then goes dark. The clicked page
  does the same in `blackHoleWarp.ts`. Don't scale or spin things separately from that path.
  Sameer wants things to shrink to nothing on the way in (`infallSize`) and never pause: the shuttle keeps its
  speed when caught (`infallPace`), and glides in by itself if the reader stops scrolling nearby (`creep`).
- It is our own take on a colleague's black hole. Don't copy their code or images.

## Shuttle flight (must be preserved)

`createFlightPath` in `flightPath.ts` owns a state machine: READY →
LAUNCHING → ASCENDING → ORBITING, RETURNING → GROUNDED, then a failed
second launch (FAILED_LAUNCH → FALLING), and CONSUMED by the black hole.
Staging is irreversible and time-based; never turn it into a scroll scrub.
`scripts/test-flight.mjs` covers it.

## Decisions log

- 2026-12: Story redesign. Chapters regrouped into clusters spread left,
  centre and right; copy rewritten as one narrative; NextLeap prints scaled
  down; payment-flows and fair thumbnails removed from the story (still in
  the archive); Fontober (Oct 2025) sits in the Community chapter; new chapter 12
  "Off the clock" (games, football, badminton) with original SVG stickers in
  `public/journey/{controller,football,shuttlecock}.svg` that react on press.
- Chapters are separate moments, not a cause-and-effect chain. Keep dates
  right (BTech ended 2024; CEED taken 2024; Fontober top 21 was October 2025) and don't link
  unrelated events in the copy.
- 2026-12-20: Project highlights, Side projects and Off the clock chapters removed; the
  Off the clock 3D toys are scattered through other chapters. Loose edge photos
  removed. Moon is static and sits on the left. The shuttle eases a short way away from a cursor that touches it and stays there (no chase, no return).
- 2026-12-20: Performance. The hero clouds
  stop their render loop when no cloud is in frame; the warp and black-hole
  code load lazily; the story paints on the GSAP ticker right after Lenis;
  Clarity loads after the page is idle.
- 2026-12-20: VIT chapter got four small selfie prints (vit-*.webp) in their own
  cluster; every chapter above it moved up .35 step (waypoints, orbits, rail
  heights and the flight test ranges moved with it).
- 2026-12-22: Footer. One wide photo per time of day (`public/footer/field-*.webp`, day is
  `field-desk.webp`), all graded from the original day shot with a transparent sky; the page sky
  shows behind. Glows in `.ground-scape` must fade out before the footer's top edge or they leave a band.
- 2026-12-22: Hero portrait is picked at random per visit from `PORTRAITS` in `SkyHero.tsx`, never the last one shown,
  and swapped for another one each time he scrolls fully off screen (`?me=book|macbook|ipad` pins one). All cutouts share one 1800x1012 framing.
- 2026-12-22: `Fireflies.tsx` runs only at night in the footer; they hover and fly away from the cursor. On phones the
  footer photo sits above the text (`--soil` is the ground colour under it) so nothing covers his face.
- 2026-12-30: Night hero uses light type over a soft navy shade (`.sky-hero::after` in `globals.css`), because white clouds drift
  behind the words. "Explore my work" stays dark; it sits on white cloud. `/work` pages have their own night (`app/work/night.css`).
