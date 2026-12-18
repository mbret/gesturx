import { expect, it } from "vitest";
import { createContainer, mouse } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

/**
 * Outside the container, the browser sends the events of the mouse to the
 * elements under it.
 */
it("a mouse drag pans until its release outside the container", async () => {
	const recognizer = new PanRecognizer({
		container: createContainer({ width: 150, height: 150 }),
	});

	const events = await eventsFor(recognizer.events$, () =>
		mouse([
			{ at: 0, type: "move", x: 50, y: 50 },
			{ at: 0, type: "down" },
			{ at: 20, type: "move", x: 120, y: 50 },
			{ at: 40, type: "move", x: 250, y: 50 },
			{ at: 60, type: "move", x: 400, y: 80 },
			{ at: 80, type: "up" },
		]),
	);

	expect(
		events.map(({ type, event, center }) => [type, event.type, center.x]),
	).toEqual([
		["panStart", "pointermove", 120],
		["panMove", "pointermove", 250],
		["panMove", "pointermove", 400],
		["panEnd", "pointerup", 400],
	]);
});
