import { describe, expect, it } from "vitest";
import { LabNotebook } from "../src/common/model/LabNotebook.js";
import type { SmartCartStreamSample } from "../src/smart-carts/model/SmartCartDevice.js";
import { SmartCartsModel } from "../src/smart-carts/model/SmartCartsModel.js";
import { PositionStreamDecoder } from "../src/smart-carts/model/smartCartStream.js";
import { FakeSmartCart } from "./helpers/FakeSmartCart.js";

const PERIOD = 20;

/** A cart that streams one sample per packet through the real decoder, and can lose packets. */
class StreamingFake extends FakeSmartCart {
  private decoder: PositionStreamDecoder | null = null;
  private onSample: ((sample: SmartCartStreamSample) => void) | null = null;
  private sequence = 0;
  private dropped: (() => void) | null = null;

  public startStreaming(periodMs: number, onSample: (sample: SmartCartStreamSample) => void): Promise<void> {
    this.decoder = new PositionStreamDecoder(periodMs, 0);
    this.onSample = onSample;
    return Promise.resolve();
  }
  public stopStreaming(): Promise<void> {
    return Promise.resolve();
  }
  public realignClock(): void {
    this.decoder?.realign();
  }
  public send(nowMs: number, lost: boolean): void {
    const sequence = this.sequence;
    this.sequence = (this.sequence + 1) % 32;
    if (!lost) {
      for (const sample of this.decoder?.decode([sequence, 1, 0], nowMs) ?? []) {
        this.onSample?.({ ...sample, force: 0 });
      }
    }
  }
  public override onUnexpectedDisconnect(listener?: () => void): void {
    this.dropped = listener ?? null;
  }
  public drop(): void {
    this.dropped?.();
  }
}

const setUp = async () => {
  const devices: StreamingFake[] = [];
  const time = { now: 0 };
  const model = new SmartCartsModel(new LabNotebook(), {
    createDevice: () => {
      const device = new StreamingFake();
      devices.push(device);
      return device;
    },
    clock: () => time.now,
  });
  await model.red.connect();
  await model.blue.connect();
  const [red, blue] = devices as [StreamingFake, StreamingFake];
  const run = (packets: number, blueLost: (i: number) => boolean = () => false) => {
    for (let i = 0; i < packets; i++) {
      time.now += PERIOD;
      red.send(time.now, false);
      blue.send(time.now, blueLost(i));
    }
    model.step(0);
  };
  return { model, red, blue, run };
};

describe("SmartCartsModel", () => {
  it("keeps both traces in step after a long session that lost packets", async () => {
    const { model, run } = await setUp();
    // Scattered losses, then a gap long enough to wrap the sequence number.
    run(5000, (i) => i % 50 === 0 || (i >= 3000 && i < 3040));
    model.record();
    run(400);
    const { red, blue } = model.recording;
    expect(blue.length).toBe(red.length);
    expect(red.length).toBeGreaterThanOrEqual(399);
    expect(blue.times.at(-1)).toBeCloseTo(red.times.at(-1)!, 6);
  });

  it("keeps time through losses during the run", async () => {
    const { model, run } = await setUp();
    model.record();
    run(300, (i) => i % 10 === 5);
    expect(model.recording.blue.times.at(-1)).toBeCloseTo(model.recording.red.times.at(-1)!, 6);
  });

  it("zeroes both carts at the start and stops by itself at the time limit", async () => {
    const { model, run } = await setUp();
    let stops = 0;
    model.autoStoppedEmitter.addListener(() => stops++);
    run(50);
    model.record();
    run(1);
    expect(model.recording.red.positions[0]).toBeLessThan(0.001);
    run(600);
    expect(model.isRecordingProperty.value).toBe(false);
    expect(stops).toBe(1);
  });

  it("keeps recording when one cart drops out, and stops when both have", async () => {
    const { model, red, blue, run } = await setUp();
    let stops = 0;
    model.autoStoppedEmitter.addListener(() => stops++);
    model.record();
    run(10);
    red.drop();
    expect(model.isRecordingProperty.value).toBe(true);
    blue.drop();
    expect(model.isRecordingProperty.value).toBe(false);
    expect(stops).toBe(1);
  });

  it("reset clears the run and keeps the tables", async () => {
    const { model, run } = await setUp();
    model.notebook.rows.explosionEqual.cells.massRed.value = 0.25;
    model.record();
    run(10);
    model.reset();
    expect(model.recording.isEmpty).toBe(true);
    expect(model.notebook.rows.explosionEqual.cells.massRed.value).toBe(0.25);
  });
});
