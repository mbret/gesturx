import { expect, it } from "vitest";
import { createContainer, mouse } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

/**
 * While another button stays pressed, the browser sends a `pointermove`, not a
 * `pointerup`, for the release of the primary button.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 * @see https://github.com/mbret/gesturx/issues/244
 */
it("a drag ends at the release of the left button while the middle button stays pressed", async () => {
	const recognizer = new PanRecognizer({ container: createContainer() });

	const events = await eventsFor(recognizer.events$, () =>
		mouse([
			{ at: 0, type: "move", x: 100, y: 100 },
			{ at: 0, type: "down" },
			{ at: 20, type: "move", x: 140, y: 100 },
			{ at: 40, type: "down", button: "middle" },
			{ at: 60, type: "up" },
			{ at: 80, type: "move", x: 180, y: 100 },
			{ at: 100, type: "move", x: 220, y: 100 },
			{ at: 120, type: "move", x: 260, y: 100 },
			{ at: 140, type: "move", x: 300, y: 100 },
			{ at: 160, type: "up", button: "middle" },
		]),
	);

	expect(
		events.map(({ type, event }) => ({
			type,
			event: event.type,
			buttons: event.buttons,
			x: event.clientX,
		})),
	).toEqual([
		{ type: "panStart", event: "pointermove", buttons: 1, x: 140 },
		// the press of the middle button
		{ type: "panMove", event: "pointermove", buttons: 5, x: 140 },
		// the release of the left button
		{ type: "panEnd", event: "pointermove", buttons: 4, x: 140 },
	]);
});

/**
 * While another button stays pressed, the browser sends a `pointermove`, not a
 * `pointerdown`, for the press of the primary button.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
it("a drag starts at the press of the left button while the middle button stays pressed", async () => {
	const recognizer = new PanRecognizer({ container: createContainer() });

	const events = await eventsFor(recognizer.events$, () =>
		mouse([
			{ at: 0, type: "move", x: 100, y: 100 },
			{ at: 0, type: "down", button: "middle" },
			{ at: 20, type: "down" },
			{ at: 40, type: "move", x: 140, y: 100 },
			{ at: 60, type: "move", x: 180, y: 100 },
			{ at: 80, type: "up" },
			{ at: 100, type: "up", button: "middle" },
		]),
	);

	expect(
		events.map(({ type, event }) => ({
			type,
			event: event.type,
			buttons: event.buttons,
			x: event.clientX,
		})),
	).toEqual([
		{ type: "panStart", event: "pointermove", buttons: 5, x: 140 },
		{ type: "panMove", event: "pointermove", buttons: 5, x: 180 },
		// the release of the left button
		{ type: "panEnd", event: "pointermove", buttons: 4, x: 180 },
	]);
});
