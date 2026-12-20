# Spoon Splashback

Why does rinsing a spoon soak your shirt?

I put the same tablespoon under the same stream of water and changed one thing: the angle of the handle. In **120 paired simulations**, raising the handle **35°** sent **70% less water** toward the person at the sink than holding it flat.

[![Side-by-side replay: a flat spoon sends water both ways, while a raised handle directs most of the flow away from you.](media/comparison.gif)](https://github.com/chrisdeweese/spoon-splashback/raw/refs/heads/main/media/Spoon-Splashback.mp4)

[Try all six angles](https://chrisdeweese.github.io/spoon-splashback/) · [Watch the 30-second film](https://github.com/chrisdeweese/spoon-splashback/raw/refs/heads/main/media/Spoon-Splashback.mp4) · [Browse all 258 runs](data/runs.csv) · [Read the solver](fluid.cpp) · [Open the Blender scene](studio/studio.blend)

## What counts as splashback?

The dashed line in the replay sits **15 cm from the center of the spoon**, on the handle side. I count the fraction of emitted water particles that cross it within 420 ms, excluding water already falling more than 25 mm below the bowl's bottom. Each particle counts at most once.

A flat bowl splits the stream. Raise the handle and more water runs off the low edge. The smaller stream that climbs the handle can still fly high.

| Handle angle | Mean fraction crossing toward you |
| --- | ---: |
| Flat (0°) | 47.22% |
| Raised (35°) | 14.18% |

That's **33.04 percentage points** less water, or a **69.97% relative reduction** using the unrounded means. The replay shows a single centered rinse; the table averages all 120 pairs.

**This is a 2D model, not a kitchen experiment.** The line measures direction, not how wet a real shirt gets. 35° was the best of the six angles I tried, not a universal optimum. A real spoon also lets water escape over the sides.

## Reproduce it

With Node.js 22+ you can check the published results without installing anything:

```sh
git clone https://github.com/chrisdeweese/spoon-splashback.git
cd spoon-splashback
node verify.mjs
```

To run all 258 simulations, use a C++17 compiler and a POSIX shell. The solver needs no external libraries. Allow about 1 GB for temporary particle data.

```sh
npm run simulate
```

This builds `cache/fluid`, writes new results to `cache/`, and checks the particle replays. The original [CSV](data/runs.csv) and [JSON](data/experiment.json) stay untouched. Floating-point differences between CPUs and compilers can change individual trajectories.

To try a single rinse after building:

```sh
# angle (degrees), width (mm), speed (m/s), offset (mm), grid (mm), seed, time (ms), replay file or -
./cache/fluid 35 12 1.8 0 0.8 12 420 -
```

The last four columns are particles emitted, crossings toward you, crossings away from you, and particles still in the simulation. The last column can include particles that already crossed a line.

## How the experiment works

1. **Screen six angles.** Run 0°, 7°, 14°, 21°, 28° and 35° at three grid spacings (1.0, 0.8 and 0.65 mm). The same 12 mm jet hits the center at 1.8 m/s. All three resolutions picked 35°. That's 18 runs.
2. **Change the stream.** Run 120 fresh pairs at 0° and 35°. Within each pair, match the random seed, jet width (9.6, 12 or 14.4 mm), speed (1.25 to 2.35 m/s) and aim (up to 7 mm off center). That's 240 more runs.
3. **Compare like with like.** Give each rinse equal weight. Divide the tilted mean by the flat mean, then subtract that ratio from one. The raised handle had fewer crossings in 120 of 120 pairs. Resampling whole pairs 4,000 times gave a 95% bootstrap interval of 68.5% to 71.4% for the reduction. This describes the sampled streams, not uncertainty in the physics.

The [C++ solver](fluid.cpp) uses a staggered grid, gravity, a free surface, a pressure projection and a 96.8% FLIP / 3.2% PIC velocity update. The spoon is a 64 mm long, 12 mm deep parabolic cross-section with a handle. Water issues from 94 mm above the bowl for 180 ms. The simulation extends above the camera so high arcs still count. It omits out-of-plane flow, surface tension, wetting, explicit viscosity, cloth, and rebounds from the sink or faucet.

## Make the film

After `npm run simulate`:

```sh
npm ci --ignore-scripts
npm run stills
npm run render
```

The rebuilt film lands in `cache/Spoon-Splashback.mp4`. Tested on Apple silicon with Node.js 26 and Apple Clang. Other platforms need FFmpeg with libx264 and AAC on `PATH`, or set `FFMPEG` to its executable.

- [Experiment](experiment.mjs) schedules paired runs. [Verification](verify.mjs) checks the results and replay counts.
- [Surface reconstruction](surface.mjs) draws the water from particle positions and velocities. [Film](film.mjs) composes the panels; [foley](foley.mjs) synthesizes the sound.
- [Blender](studio/) provides the two 3D setup illustrations, not the simulated water. The rendered PNGs are included, so Blender is optional. To regenerate them, run `./studio/render.sh` with Blender 5.3 and Cycles.

Inspired by [@noclipepe's splash experiment](https://x.com/noclipepe/status/2134341360639758490). The code, scenes, sound and footage here were created for this project.

If you found this useful, star the repo to save it for later.

[MIT license](LICENSE). Dependencies and fonts retain their own licenses.
