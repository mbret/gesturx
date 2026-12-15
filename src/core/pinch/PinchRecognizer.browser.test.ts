import { expect, it } from "vitest";
import { createContainer, hasTouch, touch } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PinchRecognizer } from "./PinchRecognizer.ts";

/**
 * Two fingers that spread from 100 px to 200 px apart. Chromium sends one
 * `pointermove` for each finger of a touch move.
 */
it.runIf(hasTouch)("two fingers that spread are a pinch", async () => {
	const recognizer = new PinchRecognizer({ container: createContainer() });

	const fingers = (spread: number) => [
		{ id: 1, x: 150 - spread, y: 300 },
		{ id: 2, x: 250 + spread, y: 300 },
	];

	const events = await eventsFor(recognizer.events$, () =>
		touch([
			{ at: 0, type: "touchStart", points: fingers(0) },
			...[1, 2, 3, 4, 5].map((i) => ({
				at: 16 * i,
				type: "touchMove" as const,
				points: fingers(10 * i),
			})),
			{ at: 100, type: "touchEnd", points: [] },
		]),
	);

	expect(events.map(({ type, scale }) => ({ type, scale }))).toEqual([
		{ type: "pinchStart", scale: 1 },
		...[1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2].map((scale) => ({
			type: "pinchMove",
			scale,
		})),
		{ type: "pinchEnd", scale: 2 },
	]);
});
