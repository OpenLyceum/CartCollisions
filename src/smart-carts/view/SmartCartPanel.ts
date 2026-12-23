import { SMART_CART_PANEL_SETTINGS } from "../../CartCollisionsConstants.js";
/**
 * SmartCartPanel.ts
 *
 * One real Smart Cart's connection: Connect / Disconnect, the cart's name or
 * connection state, any errorProperty, Change Sign, and a liveProperty position readout that moves
 * when the cart is pushed — the quickest check that the right cart is connected
 * and its sign is the way the student wants.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { HBox, type Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { Checkbox, RectangularPushButton } from "scenerystack/sun";
import CartCollisionsColors from "../../CartCollisionsColors.js";
import { FLAT_PANEL_PUSH_BUTTON_OPTIONS, LIGHT_SURFACE_TEXT_FILL } from "../../common/CartCollisionsButtonOptions.js";
import { CART_COLLISIONS_CHECKBOX_OPTIONS } from "../../common/CartCollisionsControlOptions.js";
import { CartCollisionsPanel } from "../../common/CartCollisionsPanel.js";
import { StringManager } from "../../i18n/StringManager.js";
import cartCollisionsQueryParameters from "../../preferences/cartCollisionsQueryParameters.js";
import { ConnectionState, type SmartCartChannel } from "../model/SmartCartChannel.js";

const FONT = new PhetFont(SMART_CART_PANEL_SETTINGS.FONT_SIZE);

export type SmartCartPanelOptions = {
  readonly title: TReadOnlyProperty<string>;
  readonly titleFill: typeof CartCollisionsColors.redCartColorProperty;
  readonly connectAccessibleName: TReadOnlyProperty<string>;
  readonly changeSignAccessibleName: TReadOnlyProperty<string>;
  readonly bluetoothAvailable: boolean;
  readonly width: number;
};

export class SmartCartPanel extends CartCollisionsPanel {
  public readonly connectButton: RectangularPushButton;
  public readonly changeSignCheckbox: Checkbox;

  /** The connection state and any error, readable as a paragraph. */
  public readonly statusNode: Node;

  public constructor(channel: SmartCartChannel, options: SmartCartPanelOptions) {
    const labels = StringManager.getInstance().getLabelStrings();
    const innerWidth = options.width - 24;

    const statusProperty = new DerivedProperty(
      [
        channel.connectionStateProperty,
        channel.deviceNameProperty,
        labels.notConnectedStringProperty,
        labels.connectingStringProperty,
      ],
      (state, name, notConnected, connecting) =>
        state === ConnectionState.CONNECTED
          ? (name ?? "")
          : state === ConnectionState.CONNECTING
            ? connecting
            : notConnected,
    );
    const errorProperty = new DerivedProperty(
      [channel.errorMessageProperty, labels.connectionLostStringProperty],
      (message, lost) => (message === null ? "" : message === "disconnected" ? lost : message),
    );
    const a11y = StringManager.getInstance().getA11yStrings();
    const statusDescriptionProperty = new DerivedProperty(
      [
        options.title,
        statusProperty,
        errorProperty,
        a11y.cartStatusPatternStringProperty,
        a11y.cartErrorPatternStringProperty,
      ],
      (cart, status, error, statusPattern, errorPattern) =>
        StringUtils.fillIn(error === "" ? statusPattern : errorPattern, { cart, status, error }),
    );
    const statusNode = new Text(statusProperty, {
      font: FONT,
      fill: CartCollisionsColors.textColorProperty,
      maxWidth: innerWidth,
      accessibleParagraph: statusDescriptionProperty,
    });
    const liveProperty = new DerivedProperty(
      [channel.livePositionProperty, channel.connectionStateProperty, labels.livePositionPatternStringProperty],
      (position, state, pattern) =>
        state === ConnectionState.CONNECTED ? StringUtils.fillIn(pattern, { value: toFixed(position, 3) }) : "",
    );

    const buttonLabelProperty = new DerivedProperty(
      [channel.connectionStateProperty, labels.connectStringProperty, labels.disconnectStringProperty],
      (state, connect, disconnect) => (state === ConnectionState.CONNECTED ? disconnect : connect),
    );
    const canPressProperty = new DerivedProperty(
      [channel.connectionStateProperty],
      (state) => options.bluetoothAvailable && state !== ConnectionState.CONNECTING,
    );

    const connectButton = new RectangularPushButton({
      ...FLAT_PANEL_PUSH_BUTTON_OPTIONS,
      content: new Text(buttonLabelProperty, {
        font: new PhetFont({ size: SMART_CART_PANEL_SETTINGS.CONNECT_BUTTON_FONT_SIZE, weight: "bold" }),
        fill: LIGHT_SURFACE_TEXT_FILL,
        maxWidth: SMART_CART_PANEL_SETTINGS.CONNECT_BUTTON_MAX_WIDTH,
      }),
      enabledProperty: canPressProperty,
      accessibleName: options.connectAccessibleName,
      // Synchronous listener so the browser still sees a user gesture; connect() never rejects.
      listener: () => {
        if (channel.connectionStateProperty.value === ConnectionState.CONNECTED) {
          channel.disconnect().catch(() => undefined);
        } else {
          channel.connect().catch(() => undefined);
        }
      },
    });

    const changeSignCheckbox = new Checkbox(
      channel.changeSignProperty,
      new Text(labels.changeSignStringProperty, {
        font: FONT,
        fill: CartCollisionsColors.textColorProperty,
        maxWidth: innerWidth - SMART_CART_PANEL_SETTINGS.CHANGE_SIGN_CHECKBOX_MAX_WIDTH_OFFSET,
      }),
      { ...CART_COLLISIONS_CHECKBOX_OPTIONS, accessibleName: options.changeSignAccessibleName },
    );

    super(
      new VBox({
        align: "left",
        spacing: SMART_CART_PANEL_SETTINGS.SPACING,
        children: [
          new HBox({
            spacing: SMART_CART_PANEL_SETTINGS.ITEM_1_SPACING,
            children: [
              new Text(options.title, {
                font: new PhetFont({ size: SMART_CART_PANEL_SETTINGS.TITLE_FONT_SIZE, weight: "bold" }),
                fill: options.titleFill,
                maxWidth: SMART_CART_PANEL_SETTINGS.TITLE_MAX_WIDTH,
              }),
              connectButton,
            ],
          }),
          statusNode,
          new Text(errorProperty, {
            font: new PhetFont(SMART_CART_PANEL_SETTINGS.STATUS_FONT_SIZE),
            fill: CartCollisionsColors.warningColorProperty,
            maxWidth: innerWidth,
          }),
          changeSignCheckbox,
          new Text(liveProperty, { font: FONT, fill: CartCollisionsColors.textColorProperty, maxWidth: innerWidth }),
          ...(cartCollisionsQueryParameters.showDiagnostics
            ? [
                new Text(channel.diagnosticProperty, {
                  font: new PhetFont(SMART_CART_PANEL_SETTINGS.DIAGNOSTIC_FONT_SIZE),
                  fill: CartCollisionsColors.warningColorProperty,
                  maxWidth: innerWidth,
                }),
              ]
            : []),
        ],
      }),
      { minWidth: options.width, maxWidth: options.width },
    );

    errorProperty.lazyLink((error) => {
      if (error !== "") {
        connectButton.addAccessibleContextResponse(statusDescriptionProperty.value, "queue");
      }
    });

    this.connectButton = connectButton;
    this.statusNode = statusNode;
    this.changeSignCheckbox = changeSignCheckbox;
  }
}
