import { BALANCE_PANEL_SETTINGS } from "../../CartCollisionsConstants.js";
/**
 * BalancePanel.ts
 *
 * The lab balance: what each cart weighs as set up now (cart plus any mass bars),
 * to 0.1 g, and a button that copies both into the active table row.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { type Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { RectangularPushButton } from "scenerystack/sun";
import CartCollisionsColors from "../../CartCollisionsColors.js";
import { CONTROL_COLUMN_WIDTH } from "../../CartCollisionsConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../CartCollisionsButtonOptions.js";
import { CartCollisionsPanel } from "../CartCollisionsPanel.js";
import type { CartCollisionsModel } from "../model/CartCollisionsModel.js";

const FONT = new PhetFont(BALANCE_PANEL_SETTINGS.FONT_SIZE);

export class BalancePanel extends CartCollisionsPanel {
  public readonly sendButton: RectangularPushButton;

  /** Each cart's mass, readable as a paragraph. */
  public readonly readouts: readonly Node[];

  public constructor(model: CartCollisionsModel) {
    const labels = StringManager.getInstance().getLabelStrings();

    const reading = (
      cart: TReadOnlyProperty<string>,
      mass: TReadOnlyProperty<number>,
      fill: typeof CartCollisionsColors.redCartColorProperty,
    ) => {
      const textProperty = new DerivedProperty([cart, mass, labels.massPatternStringProperty], (cartName, m, pattern) =>
        StringUtils.fillIn(pattern, { cart: cartName, mass: toFixed(m, 4) }),
      );
      return new Text(textProperty, { font: FONT, fill, accessibleParagraph: textProperty });
    };
    const readouts = [
      reading(labels.redCartStringProperty, model.massRedProperty, CartCollisionsColors.redCartColorProperty),
      reading(labels.blueCartStringProperty, model.massBlueProperty, CartCollisionsColors.blueCartColorProperty),
    ];

    const sendButton = new RectangularPushButton({
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      content: new Text(labels.sendMassesStringProperty, {
        font: FONT,
        fill: LIGHT_SURFACE_TEXT_FILL,
        maxWidth: CONTROL_COLUMN_WIDTH - BALANCE_PANEL_SETTINGS.SEND_BUTTON_MAX_WIDTH_OFFSET,
      }),
      accessibleName: labels.sendMassesStringProperty,
      listener: () => {
        const row = model.notebook.rows[model.activeRowProperty.value];
        row.cells.massRed.value = Number(toFixed(model.massRedProperty.value, 4));
        row.cells.massBlue.value = Number(toFixed(model.massBlueProperty.value, 4));
      },
    });

    super(
      new VBox({
        align: "left",
        spacing: BALANCE_PANEL_SETTINGS.SPACING,
        children: [
          new Text(labels.balanceStringProperty, {
            font: new PhetFont({ size: BALANCE_PANEL_SETTINGS.TITLE_FONT_SIZE, weight: "bold" }),
            fill: CartCollisionsColors.textColorProperty,
          }),
          ...readouts,
          sendButton,
        ],
      }),
      { minWidth: CONTROL_COLUMN_WIDTH, maxWidth: CONTROL_COLUMN_WIDTH },
    );
    this.sendButton = sendButton;
    this.readouts = readouts;
  }
}
