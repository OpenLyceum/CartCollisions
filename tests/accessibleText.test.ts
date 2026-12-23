import { ChartTransform } from "scenerystack/bamboo";
import { Range } from "scenerystack/dot";
import type { Node, Text } from "scenerystack/scenery";
import type { KeypadDialog } from "scenerystack/sim";
import { describe, expect, it } from "vitest";
import { CartCollisionsModel } from "../src/common/model/CartCollisionsModel.js";
import { Experiment } from "../src/common/model/LabModel.js";
import { LabNotebook } from "../src/common/model/LabNotebook.js";
import { BalancePanel } from "../src/common/view/BalancePanel.js";
import { FitPanel } from "../src/common/view/FitPanel.js";
import { TableCellNode } from "../src/common/view/LabTablesDialog.js";
import { TimeGraphNode } from "../src/common/view/TimeGraphNode.js";
import { createTimeGraphAxes } from "../src/common/view/timeGraphAxes.js";
import { CartCollisionsPreferencesModel } from "../src/preferences/CartCollisionsPreferencesModel.js";

const keypadDialog = { beginEdit: () => undefined } as unknown as KeypadDialog;
const bench = () =>
  new CartCollisionsModel(Experiment.ELASTIC, new LabNotebook(), new CartCollisionsPreferencesModel());

describe("accessible text", () => {
  it("a table cell's name says whether it is right and what was expected", () => {
    const notebook = new LabNotebook();
    const row = notebook.rows.elasticEqual;
    row.cells.massBlue.value = 0.25;
    row.cells.vBlueInitial.value = 0;
    row.cells.vBlueFinal.value = 0.4;
    row.cells.dpBlue.value = 5;
    const cell = new TableCellNode(row, "dpBlue", notebook, keypadDialog);
    const plain = "Elastic: equal mass, change in blue momentum: 5.0000";
    expect(cell.accessibleName).toBe(plain);
    notebook.checkProperty.value = true;
    expect(cell.accessibleName).toBe(`${plain}, incorrect`);
    notebook.showAnswersProperty.value = true;
    expect(cell.accessibleName).toBe(`${plain}, incorrect, expected 0.1000`);
    row.cells.dpBlue.value = 0.1;
    expect(cell.accessibleName).toBe("Elastic: equal mass, change in blue momentum: 0.1000, correct, expected 0.1000");
    cell.dispose();
  });

  it("the fit panel reads out its fits and row, naming each cart once", () => {
    const model = bench();
    const panel = new FitPanel(model, 600);
    expect(panel.describeFits()).toBe("Red: not enough data. Blue: not enough data.");
    expect(panel.readouts.map((node) => node.accessibleParagraph)).toEqual([
      "Red: not enough data",
      "Blue: not enough data",
      "Fills: Elastic: equal mass",
    ]);
    panel.dispose();
  });

  it("the balance reads out both masses", () => {
    const [red] = new BalancePanel(bench()).readouts;
    expect(red?.accessibleParagraph).toMatch(/^Red cart: 0\.2\d+ kg$/);
  });

  it("each fit handle carries its time as a slider value, under a name that never changes", () => {
    const model = bench();
    const node = new TimeGraphNode(model.recording, model.graph, {
      viewWidth: 320,
      viewHeight: 180,
      measuresForce: true,
    });
    const attribute = (handle: Node, name: string) =>
      handle.getPDOMAttributes().find((entry) => entry.attribute === name)?.value;
    expect(node.fitStartHandle.ariaLabel).toBe("Fit interval start");
    expect(attribute(node.fitStartHandle, "aria-valuetext")).toBe("0.50 s");
    model.graph.fitEndProperty.value = 1.25;
    expect(attribute(node.fitEndHandle, "aria-valuetext")).toBe("1.25 s");
    // A changing name would rebuild the DOM element and interrupt a keyboard drag.
    expect(node.fitEndHandle.accessibleName).toBe("Fit interval end");
    node.dispose();
  });

  it("every tick label on an axis has the same number of decimals after a zoom", () => {
    const transform = new ChartTransform({
      viewWidth: 590,
      viewHeight: 235,
      modelXRange: new Range(0, 5),
      modelYRange: new Range(-0.1, 0.1),
    });
    const axes = createTimeGraphAxes(transform, 590, 235);
    const decimals = (set: typeof axes.xTickLabels) =>
      new Set(set.children.map((label) => (label as Text).string.split(".")[1]?.length ?? 0));
    for (const [xMax, yMax] of [
      [5, 0.1],
      [3, 0.35],
      [1, 0.1],
      [5, 2],
    ] as const) {
      axes.updateAxes(new Range(0, xMax), new Range(-yMax, yMax));
      expect(axes.xTickLabels.children.length).toBeGreaterThan(1);
      expect(decimals(axes.xTickLabels).size).toBe(1);
      expect(decimals(axes.yTickLabels).size).toBe(1);
    }
  });
});
