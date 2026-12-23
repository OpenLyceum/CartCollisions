import { Range } from "scenerystack/dot";
import { describe, expect, it } from "vitest";
import { GraphState } from "../src/common/model/GraphState.js";
import { Recording } from "../src/common/model/Recording.js";

const graphWithRun = (seconds: number) => {
  const recording = new Recording();
  const graph = new GraphState(recording);
  for (let i = 0; i <= seconds * 100; i++) {
    recording.red.addSample(i / 100, i / 100, 0);
  }
  recording.markChanged();
  recording.flush();
  return graph;
};

describe("GraphState", () => {
  it("Show all brings an interval left over from a longer run back into view", () => {
    const graph = graphWithRun(1.9);
    graph.fitStartProperty.value = 2.6;
    graph.fitEndProperty.value = 2.9;
    graph.zoomAll();
    expect(graph.timeRangeProperty.value.max).toBe(2);
    expect(graph.fitStartProperty.value).toBeCloseTo(1.7, 9);
    expect(graph.fitEndProperty.value).toBeCloseTo(2, 9);
  });

  it("keeps the edges' order, and shortens an interval wider than the window", () => {
    const graph = graphWithRun(1);
    graph.timeRangeProperty.value = new Range(1, 2);
    graph.fitStartProperty.value = 5;
    graph.fitEndProperty.value = 0.5;
    graph.bringIntervalIntoView();
    expect(graph.fitStartProperty.value).toBe(2);
    expect(graph.fitEndProperty.value).toBe(1);
  });

  it("leaves a visible interval alone, and any interval while a run is starting", () => {
    const graph = graphWithRun(1.9);
    graph.zoomAll();
    expect([graph.fitStartProperty.value, graph.fitEndProperty.value]).toEqual([0.5, 1]);
    graph.fitEndProperty.value = 2.9;
    graph.prepareForRun();
    expect(graph.fitEndProperty.value).toBe(2.9);
  });

  it("zooms to the interval with a margin on both sides", () => {
    const graph = graphWithRun(3);
    graph.fitStartProperty.value = 1;
    graph.fitEndProperty.value = 2;
    graph.zoomToFit();
    expect(graph.timeRangeProperty.value.min).toBeCloseTo(0.5, 9);
    expect(graph.timeRangeProperty.value.max).toBeCloseTo(2.5, 9);
  });
});
