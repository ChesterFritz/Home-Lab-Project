# Brief: the 3D router in the Overview hero

When someone opens the panel, they should be able to **turn the router around, see what it is doing right now,
tilt its antennas and look inside to see which part serves which line.**

## Parts (each a named, separately editable object)
- `body`: the shell base, stays fixed.
- `cover`: the vented top shell; lifts for the "Look inside" view.
- `board`: the circuit board with the PON, 2.4 GHz and 5 GHz chips, revealed when the cover lifts.
- `antenna-1..4`: each in a hinge group whose origin is its pivot at the back edge.
- `leds`: PWR, PON, LOS, LAN, 2.4G, 5G on the front, driven by live data.
- `ports`: PON (SC/APC, green), LAN 1–4, power, on the back.
- `fiber`: the cable from the PON port, carrying download and upload pulses.

## Controls
- Orbit (drag) and zoom (wheel or pinch), camera kept above the desk.
- Views: Front, Back (ports), Top.
- Antenna angle: 0° (flat back) to 90° (upright), default 90°.
- Look inside: 0 (closed) to 1 (cover lifted, board labelled).
- Reset: default settings and camera.

All changes go through one `applyState(state)`; the state is
`{ schemaVersion: 1, antennaDeg, inside, view }`, validated and clamped, remembered per browser.

## Fixed rules (these become the checks)
- When antennas tilt, the body, cover and camera don't move; each antenna stays on its pivot at 0, 45 and 90°.
- When the cover lifts, the antennas stay with the body (they're mounted to the base) and the camera stays.
- Live data never moves the camera or changes the settings; it only lights LEDs, ports and pulses.
