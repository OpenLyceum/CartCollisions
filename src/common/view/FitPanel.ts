import { FIT_PANEL_SETTINGS } from "../../CartCollisionsConstants.js";
/**
 * FitPanel.ts
 *
 * Reads out the fit over the shaded interval for each cart, and sends a velocity
 * to the row of Table 1 that the run on the graph belongs to. A velocity is the slope of the position fit, or the
 * mean of the velocity graph over the interval — both are what a student would do
 * with Capstone's tools. A force graph has no velocity to send.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { GridBox, type Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { RectangularPushButton } from "scenerystack/sun";
import CartCollisionsColors from "../../CartCollisionsColors.js";
import { StringManager } from "../../i18n/StringManager.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../CartCollisionsButtonOptions.js";
import { CartCollisionsPanel } from "../CartCollisionsPanel.js";
import type { LineFit } from "../model/fitMath.js";
import { GraphQuantity, type GraphQuantityValue } from "../model/GraphState.js";
import type { TLabModel } from "../model/LabModel.js";
import type { MeasuredColumn } from "../model/labTables.js";

const FONT = new PhetFont(FIT_PANEL_SETTINGS.FONT_SIZE);
const SMALL_FONT = new PhetFont(FIT_PANEL_SETTINGS.SMALL_FONT_SIZE);

/** The velocity a fit gives, or null when it gives none. */
function velocityFromFit(fit: LineFit | null, quantity: GraphQuantityValue): number | null {
  if (fit === null) {
    return null;
  }
  return quantity === GraphQuantity.POSITION ? fit.slope : quantity === GraphQuantity.VELOCITY ? fit.mean : null;
}

export class FitPanel extends CartCollisionsPanel {
  public readonly sendButtons: readonly Node[];

  /** The fits and the row they fill, readable as paragraphs, in reading order. */
  public readonly readouts: readonly Node[];

  /** The current fits as one sentence, for a screen-reader announcement. */
  public readonly describeFits: () => string;
  private readonly disposeFitPanel: () => void;

  public constructor(model: TLabModel, width: number) {
    const labels = StringManager.getInstance().getLabelStrings();
    const a11y = StringManager.getInstance().getA11yStrings();
    const graph = model.graph;

    const title = new Text(labels.fitTitleStringProperty, {
      font: new PhetFont({ size: FIT_PANEL_SETTINGS.TITLE_FONT_SIZE, weight: "bold" }),
      fill: CartCollisionsColors.textColorProperty,
      maxWidth: width,
    });

    const rowName = DerivedProperty.deriveAny(
      [model.fitRowProperty, ...Object.values(labels.rows), labels.rowPatternStringProperty],
      () =>
        StringUtils.fillIn(labels.rowPatternStringProperty.value, {
          row: labels.rows[`${model.fitRowProperty.value}StringProperty` as const].value,
        }),
    );
    const rowText = new Text(rowName, {
      accessibleParagraph: rowName,
      font: SMALL_FONT,
      fill: CartCollisionsColors.textColorProperty,
      maxWidth: width,
    });

    const readout = (
      cartName: TReadOnlyProperty<string>,
      pick: (fits: typeof graph.fitResultsProperty.value) => LineFit | null,
      fill: typeof CartCollisionsColors.redCartColorProperty,
    ) => {
      const textProperty = new DerivedProperty(
        [
          graph.fitResultsProperty,
          graph.quantityProperty,
          cartName,
          labels.slopePatternStringProperty,
          labels.meanPatternStringProperty,
          labels.noFitPatternStringProperty,
        ],
        (fits, quantity, cart, slopePattern, meanPattern, noFitPattern) => {
          const fit = pick(fits);
          if (fit === null) {
            return StringUtils.fillIn(noFitPattern, { cart });
          }
          if (quantity === GraphQuantity.POSITION) {
            return StringUtils.fillIn(slopePattern, {
              cart,
              value: toFixed(fit.slope, 3),
              uncertainty: toFixed(fit.slopeUncertainty, 3),
            });
          }
          return StringUtils.fillIn(meanPattern, {
            cart,
            value: toFixed(fit.mean, quantity === GraphQuantity.VELOCITY ? 3 : 2),
            units: quantity === GraphQuantity.VELOCITY ? "m/s" : "N",
          });
        },
      );
      return {
        property: textProperty,
        node: new Text(textProperty, {
          accessibleParagraph: textProperty,
          font: FONT,
          fill,
          maxWidth: width - FIT_PANEL_SETTINGS.READOUT_MAX_WIDTH_OFFSET,
        }),
      };
    };

    const red = readout(labels.redStringProperty, (fits) => fits.red, CartCollisionsColors.redCartColorProperty);
    const blue = readout(labels.blueStringProperty, (fits) => fits.blue, CartCollisionsColors.blueCartColorProperty);

    const sendEnabled = (pick: (fits: typeof graph.fitResultsProperty.value) => LineFit | null) =>
      new DerivedProperty(
        [graph.fitResultsProperty, graph.quantityProperty],
        (fits, quantity) => velocityFromFit(pick(fits), quantity) !== null,
      );
    const redEnabled = sendEnabled((fits) => fits.red);
    const blueEnabled = sendEnabled((fits) => fits.blue);

    const send = (column: MeasuredColumn, pick: (fits: typeof graph.fitResultsProperty.value) => LineFit | null) => {
      const velocity = velocityFromFit(pick(graph.fitResultsProperty.value), graph.quantityProperty.value);
      if (velocity !== null) {
        model.notebook.rows[model.fitRowProperty.value].cells[column].value = Number(toFixed(velocity, 3));
      }
    };

    const button = (
      label: TReadOnlyProperty<string>,
      accessibleName: TReadOnlyProperty<string>,
      enabledProperty: TReadOnlyProperty<boolean>,
      listener: () => void,
    ) =>
      new RectangularPushButton({
        ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
        content: new Text(label, {
          font: SMALL_FONT,
          fill: LIGHT_SURFACE_TEXT_FILL,
          maxWidth: FIT_PANEL_SETTINGS.BUTTON_MAX_WIDTH,
        }),
        listener,
        enabledProperty,
        accessibleName,
        xMargin: FIT_PANEL_SETTINGS.BUTTON_X_MARGIN,
        yMargin: FIT_PANEL_SETTINGS.BUTTON_Y_MARGIN,
      });

    const redBefore = button(labels.beforeStringProperty, a11y.sendRedBeforeStringProperty, redEnabled, () =>
      send("vRedInitial", (fits) => fits.red),
    );
    const redAfter = button(labels.afterStringProperty, a11y.sendRedAfterStringProperty, redEnabled, () =>
      send("vRedFinal", (fits) => fits.red),
    );
    const blueBefore = button(labels.beforeStringProperty, a11y.sendBlueBeforeStringProperty, blueEnabled, () =>
      send("vBlueInitial", (fits) => fits.blue),
    );
    const blueAfter = button(labels.afterStringProperty, a11y.sendBlueAfterStringProperty, blueEnabled, () =>
      send("vBlueFinal", (fits) => fits.blue),
    );

    const grid = new GridBox({
      xSpacing: FIT_PANEL_SETTINGS.GRID_X_SPACING,
      ySpacing: FIT_PANEL_SETTINGS.GRID_Y_SPACING,
      xAlign: "left",
      rows: [
        [red.node, redBefore, redAfter],
        [blue.node, blueBefore, blueAfter],
      ],
    });

    const content = new VBox({
      align: "left",
      spacing: FIT_PANEL_SETTINGS.CONTENT_SPACING,
      children: [title, grid, rowText],
    });
    super(content, {
      minWidth: width,
      maxWidth: width,
    });

    this.sendButtons = [redBefore, redAfter, blueBefore, blueAfter];
    this.readouts = [red.node, blue.node, rowText];

    this.describeFits = () =>
      StringUtils.fillIn(a11y.fitAnnouncementPatternStringProperty.value, {
        red: red.property.value,
        blue: blue.property.value,
      });

    this.disposeFitPanel = () => {
      content.disposeSubtree();
      rowName.dispose();
      red.property.dispose();
      blue.property.dispose();
      redEnabled.dispose();
      blueEnabled.dispose();
    };
  }

  public override dispose(): void {
    super.dispose();
    this.disposeFitPanel();
  }
}
