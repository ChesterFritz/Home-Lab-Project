# Checks: the 3D router

Run against the live panel (needs a session token and Chromium):

```sh
TOK=<rp_session cookie> node reference/check3d.mjs <out-dir> 1280   # and 390 for phones
```

## Last run: 2026-12-04, at 1280 and 390 px wide, 21/21 pass
- Scene loads, with no console errors or warnings.
- Antennas at 0°, 45° and 90°: each hinge stays on its pivot, and the body and cover don't move. Rotation matches the slider.
- Antenna slider clamps at 90. `applyState` refuses out-of-range values and a wrong schemaVersion, and leaves the scene unchanged.
- Look inside: the cover lifts and the antennas stay on the body. Changing the antennas keeps the cover open.
- Views: Ports and Top set the state, and the camera fits the whole router at each width.
- Settings survive a reload. Reset restores the defaults (90°, closed, Angle view). A corrupt saved value falls back to the defaults.

## Not run
- Real-device GPU performance. The checks ran on SwiftShader, which is slower than a phone GPU.
- Touch gestures on a physical phone: a sideways drag turns the router, a vertical swipe scrolls the page, and a pinch zooms.
- The WebGL-missing fallback, a line of text. Its code path exists but wasn't forced.
- Reduced motion: pulses, rings and blinking stop and the LEDs stay steady. Not screenshotted.
