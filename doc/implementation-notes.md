# Cart Collisions — Implementation Notes

See the [model](model.md) for the force laws, ideal comparisons and grading tolerances.

## Architecture

`src/main.ts` creates a shared `LabNotebook` and preferences. The three
virtual screens configure `CartCollisionsModel` and `VirtualLabScreenView`
by experiment. `SmartCartsModel` connects two independent `SmartCartChannel`
instances. The `TLabModel` interface lets `LabScreenView` bind the same
graph, fit panel, recording controls and tables to either kind of bench.

## Key design decisions

- Each bench owns a `Recording` and `GraphState`. Changing experiment or
  mass mode selects a notebook row. On the virtual screens fits go to
  `fitRowProperty`, the row that was set up when the run was recorded. Reset All leaves the shared tables
  intact. The dialog has a separate clear action. `resetCarts()` preserves
  the recording for analysis.
- `src/common/model/labTables.ts` calculates from the row's measurements.
  Keep the virtual model's true momentum and energy out of the grading
  path so a real experiment gets the same check. `labTablesCsv.ts` exports
  both tables together.
- `CartCollisionsModel.step` caps a frame at 50 ms and rounds moving time
  to whole 0.2 ms steps. At rest it advances the recording clock without
  solving forces, preserving the flat baseline before a push. Recording
  stops automatically at 10 s or when a cart moving toward an end stop comes
  within 1 cm of it. `autoStoppedEmitter` lets the view announce that.
  The carts can continue moving after recording stops.

## Graph and accessibility

`Recording.flush()` batches sample notifications. `GraphState.fitResultsProperty`
depends on a recording revision, the selected quantity and both interval
edges. Fit each trace on its own timestamps. `TimeGraphNode` uses a common
time axis and a minimum vertical span so encoder noise cannot fill the graph.
A pointer sweep sets the interval. When a run ends, and on Show all,
`GraphState.bringIntervalIntoView()` slides the interval into the window,
because an edge outside it has no handle. Cart and interval handles support left
and right arrows with Shift for finer steps. Finishing an interval edit
queues `FitPanel.describeFits()` for both carts.

## Smart Carts

The link uses [`pasco-ble`](https://www.npmjs.com/package/pasco-ble)
(OpenPhysics/pascoTS), which knows the Smart Cart's datasheets — Position
(RotaryPos, sensor 2027) and Force (sensor 2025). The adapter preloads
the library when the hardware model is created with Bluetooth available.
`BluetoothSmartCart` subclasses `PASCOBLEDevice`. Before changing the
0.3.70 pin check `_sensorManager.state.getChannels()`, `_protocol.sendAck()`
and `_handleNotification()` against the new release. The
[Backward Acceleration adapter](https://github.com/OpenLyceum/BackwardAcceleration/blob/main/src/smart-cart/model/BluetoothSmartCart.ts)
is a separate copy.

One-shot encoder reads on two ME-1240 carts returned fixed raw values
of 0 and 32 625 even when the carts moved. These are observed failure
signatures from the two devices, with no calibration uncertainty assigned.
Summing them as displacements produces a stationary or drifting trace.

The local stream in `smartCartStream.ts` uses the cart's periodic sampler.

1. Stop any sampler left running, then send each channel's service
   `[0x01, period µs (u32 LE), 0, 0]`.
2. Send the device service `[0x06, period ms (u16 LE) × channel count]`.
3. Each sensor service then pushes `[sequence < 0x20, sample, …]`. Position samples
   are signed 16-bit count *changes*, summed into position; force samples go
   through the factory line (32768 → 0 N, 1000 → 100 N).
4. Every 8 packets per service, acknowledge with `[0, 0, 0, 0, sequence]`. The
   periodic packets are not passed on to pasco-ble, which would also decode them
   and acknowledge with a one-byte packet.

Either connected channel enables Record. The model zeroes both, subtracts
a common host start time and discards samples preceding it. Each decoder
uses its own stream start plus sample index times period. Sequence gaps
increment the missed-packet count and advance the sample index by the samples
those packets held, taken to be as full as the next one. The missing distance
is not reconstructed. A loss of 32 or more packets wraps the sequence unseen,
so Record also calls `realignClock()`, which shifts each decoder's clock until
its promptest recent packet has no delay. This was tested with fake devices only. Position is required, force
optional. `SmartCartChannel.accept` subtracts zero before applying the sign
to position and forwards force unchanged.

## Configuration

`sampleRate` (50, 100 or 250 Hz, default 100), `rollingFriction` (0–0.02,
default 0.002) and `blueCartReversed` (default true) configure the virtual
bench. `smartCartPeriod` sets the hardware period (2–1000 ms, default 20).
`?showDiagnostics` exposes counts, packet loss and sample rate.

## Testing

`tests/collisionPhysics.test.ts` isolates the three interactions with
friction off and checks stopping separately. `tests/CartCollisionsModel.test.ts`
covers sampling, reversed blue position, fitted velocities, dragging and auto-stop.
`tests/GraphState.test.ts` covers the zoom window and fit interval across runs.
`tests/fitMath.test.ts` and `tests/labTables.test.ts` check interval selection,
uncertainty, calculations and export. `tests/smartCartStream.test.ts` exercises
packet decoding and sequence wrap. `tests/SmartCartChannel.test.ts` checks
stream and polling paths with fake devices. `tests/SmartCartsModel.test.ts`
checks that two traces stay in step when packets are lost.
`tests/accessibleText.test.ts` checks names and paragraphs. On real carts, roll each one
separately and check zero, direction and packet loss before comparing peaks.
