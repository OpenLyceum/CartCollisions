import { dotRandom } from "scenerystack/dot";
import { beforeEach, describe, expect, it } from "vitest";
import { CART_LENGTH, MAGNET_CUTOFF, TRACK_LENGTH } from "../src/CartCollisionsConstants.js";
import { CartCollisionsModel } from "../src/common/model/CartCollisionsModel.js";
import { fitLine } from "../src/common/model/fitMath.js";
import { Experiment, type ExperimentValue, MassMode } from "../src/common/model/LabModel.js";
import { LabNotebook } from "../src/common/model/LabNotebook.js";
import { CartCollisionsPreferencesModel } from "../src/preferences/CartCollisionsPreferencesModel.js";

const FRAME = 1 / 60;

function bench(experiment: ExperimentValue, reversed = false) {
  const preferences = new CartCollisionsPreferencesModel();
  preferences.rollingFrictionProperty.value = 0;
  preferences.blueCartReversedProperty.value = reversed;
  return new CartCollisionsModel(experiment, new LabNotebook(), preferences);
}

const advance = (model: CartCollisionsModel, seconds: number) => {
  for (let t = 0; t < seconds; t += FRAME) {
    model.step(FRAME);
  }
};

describe("CartCollisionsModel", () => {
  // Each cart's mass carries ±MASS_TOLERANCE of random lab-to-lab spread, which moves the
  // post-collision velocities by more than the fits' tolerance. A fixed seed keeps the
  // fitted slopes deterministic in any test order.
  beforeEach(() => {
    dotRandom.setSeed(1);
  });

  it("samples at the chosen rate, zeroed at the start of the recording", () => {
    const model = bench(Experiment.ELASTIC);
    model.record();
    advance(model, 0.5);
    const { times, positions } = model.recording.red;
    expect(times[1]).toBeCloseTo(0.01, 9);
    expect(positions[0]).toBe(0);
    expect(times.length).toBeGreaterThanOrEqual(50);
  });

  it("an elastic run recorded and fitted gives the expected velocities", () => {
    const model = bench(Experiment.ELASTIC);
    model.record();
    advance(model, 0.2);
    model.push();
    advance(model, 1.2);
    const red = model.recording.red;
    const blue = model.recording.blue;
    const before = fitLine(red.times, red.positions, 0.25, 0.45);
    const blueAfter = fitLine(blue.times, blue.positions, red.times.at(-1)! - 0.3, red.times.at(-1)!);
    expect(before?.slope).toBeCloseTo(0.4, 2);
    expect(blueAfter?.slope).toBeCloseTo(0.4, 2);
  });

  it("the blue cart reports the opposite sign when it faces backward, until Change Sign", () => {
    const model = bench(Experiment.EXPLOSION, true);
    model.record();
    model.trigger();
    advance(model, 0.5);
    expect(model.recording.blue.positions.at(-1)!).toBeLessThan(0);

    model.clear();
    model.resetCarts();
    model.blueChangeSignProperty.value = true;
    model.record();
    model.trigger();
    advance(model, 0.5);
    expect(model.recording.blue.positions.at(-1)!).toBeGreaterThan(0);
  });

  it("an explosion conserves momentum; unequal masses load the blue cart", () => {
    const model = bench(Experiment.EXPLOSION);
    model.massModeProperty.value = MassMode.UNEQUAL;
    expect(model.massBlueProperty.value).toBeGreaterThan(model.massRedProperty.value * 2.5);
    model.trigger();
    advance(model, 0.3);
    expect(model.momentum).toBeCloseTo(0, 6);
    expect(model.kineticEnergy).toBeGreaterThan(0);
    expect(model.activeRowProperty.value).toBe("explosionUnequal");
  });

  it("stops recording before a cart reaches an end stop", () => {
    const model = bench(Experiment.INELASTIC);
    model.pushSpeedProperty.value = 1;
    model.record();
    model.push();
    advance(model, 4);
    expect(model.isRecordingProperty.value).toBe(false);
  });

  it("announces an automatic stop, but not one the student makes", () => {
    const model = bench(Experiment.INELASTIC);
    let count = 0;
    model.autoStoppedEmitter.addListener(() => count++);
    model.record();
    model.stop();
    expect(count).toBe(0);
    model.pushSpeedProperty.value = 1;
    model.record();
    model.push();
    advance(model, 4);
    expect(count).toBe(1);
  });

  describe("dragging carts", () => {
    const gap = (model: CartCollisionsModel) =>
      model.bluePositionProperty.value - model.redPositionProperty.value - CART_LENGTH;
    const peakEnergy = (model: CartCollisionsModel, seconds: number) => {
      let peak = 0;
      for (let t = 0; t < seconds; t += FRAME) {
        model.step(FRAME);
        peak = Math.max(peak, model.kineticEnergy);
      }
      return peak;
    };

    /** A bench whose Velcro run has coasted to a stop with the carts stuck. */
    const stuckAtRest = () => {
      const preferences = new CartCollisionsPreferencesModel();
      preferences.rollingFrictionProperty.value = 0.01;
      const model = new CartCollisionsModel(Experiment.INELASTIC, new LabNotebook(), preferences);
      model.push();
      advance(model, 8);
      expect(model.isMovingProperty.value).toBe(false);
      expect(model.stuckProperty.value).toBe(true);
      return model;
    };

    it("pulling stuck carts apart peels the Velcro, so a second run is a normal one", () => {
      const model = stuckAtRest();
      model.dragCart("red", 0.2);
      expect(model.stuckProperty.value).toBe(false);
      model.push();
      const pushed = model.kineticEnergy;
      expect(peakEnergy(model, 4)).toBeLessThanOrEqual(pushed);
      expect(model.stuckProperty.value).toBe(true);
    });

    it("stuck carts left together stay stuck, with nothing stored in the joint", () => {
      const model = stuckAtRest();
      model.dragCart("red", model.bluePositionProperty.value);
      expect(model.stuckProperty.value).toBe(true);
      expect(gap(model)).toBeCloseTo(0, 12);
    });

    it("keeps magnetic carts out of each other's range, so a push adds no stored energy", () => {
      for (const cart of ["red", "blue"] as const) {
        const model = bench(Experiment.ELASTIC);
        model.dragCart(cart, cart === "red" ? TRACK_LENGTH : 0);
        expect(gap(model)).toBeCloseTo(MAGNET_CUTOFF, 9);
        model.pushSpeedProperty.value = 0.1;
        model.push();
        const pushed = model.kineticEnergy;
        expect(peakEnergy(model, 2)).toBeLessThanOrEqual(pushed * 1.001);
      }
    });

    it("records a run that starts with a cart parked at an end stop", () => {
      for (const experiment of [Experiment.INELASTIC, Experiment.ELASTIC]) {
        for (const cart of ["red", "blue"] as const) {
          const model = bench(experiment);
          model.dragCart(cart, cart === "red" ? 0 : TRACK_LENGTH);
          model.record();
          model.push();
          advance(model, 0.4);
          expect(model.isRecordingProperty.value).toBe(true);
        }
      }
    });

    it("leaves a loaded explosion pair room to launch at either end", () => {
      for (const position of [0, TRACK_LENGTH]) {
        const model = bench(Experiment.EXPLOSION);
        model.plungerSettingProperty.value = 3;
        model.dragCart("red", position);
        expect(gap(model)).toBeCloseTo(0, 12);
        model.record();
        model.trigger();
        advance(model, 1);
        expect(model.isRecordingProperty.value).toBe(false);
        expect(model.recording.duration).toBeGreaterThan(0.1);
      }
    });
  });

  it("sends fits to the row that was recorded, not the one set up afterwards", () => {
    const model = bench(Experiment.ELASTIC);
    model.record();
    model.massModeProperty.value = MassMode.UNEQUAL;
    expect(model.activeRowProperty.value).toBe("elasticUnequal");
    expect(model.fitRowProperty.value).toBe("elasticEqual");
    model.record();
    expect(model.fitRowProperty.value).toBe("elasticUnequal");
    model.massModeProperty.value = MassMode.EQUAL;
    model.clear();
    expect(model.fitRowProperty.value).toBe("elasticEqual");
  });

  it("Reset All restores the bench but keeps the lab tables", () => {
    const model = bench(Experiment.ELASTIC);
    model.notebook.rows.elasticEqual.cells.massRed.value = 0.25;
    model.massModeProperty.value = MassMode.UNEQUAL;
    model.dragCart("red", 0.3);
    model.record();
    model.push();
    advance(model, 0.5);
    model.reset();
    expect(model.massModeProperty.value).toBe(MassMode.EQUAL);
    expect(model.redPositionProperty.value).toBeCloseTo(0.2, 9);
    expect(model.recording.isEmpty).toBe(true);
    expect(model.isRecordingProperty.value).toBe(false);
    expect(model.notebook.rows.elasticEqual.cells.massRed.value).toBe(0.25);
  });
});
