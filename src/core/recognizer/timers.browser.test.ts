import { map } from "rxjs";
import { describe, expect, it } from "vitest";
import {
	createContainer,
	drag,
	pointerTypes,
} from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { HoldRecognizer } from "../hold/HoldRecognizer.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

/**
 * After a touch press, Chromium holds back the timers of the page until the
 * first move, the next touch event, or about 100 ms. A gesture that waits for
 * a timer to start then starts late, or not at all. A touch must give the
 * same events as the mouse.
 *
 * @see https://github.com/mbret/gesturx/issues/240
 */
describe.each(pointerTypes)("With the %s", (pointerType) => {
	const press = { x: 100, y: 100 };

	it("with a delay of 0, a press of 60 ms without a move is a hold, which starts at the press", async () => {
		const recognizer = new HoldRecognizer({
			container: createContainer(),
			options: { delay: 0 },
		});

		const events = await eventsFor(
			recognizer.events$.pipe(
				map(({ type, event }) => ({
					type,
					// the time since the pointer event that the hold event references
					delay: performance.now() - event.timeStamp,
				})),
			),
			() => drag(pointerType, { press, liftAt: 60 }),
		);

		expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
		// not about 100 ms later, when Chromium runs the timers again
		expect(events[0]?.delay).toBeLessThan(50);
	});

	it("with its defaults, a press of 600 ms without a move is a hold, which starts 500 ms after the press", async () => {
		const recognizer = new HoldRecognizer({ container: createContainer() });

		const events = await eventsFor(
			recognizer.events$.pipe(
				map(({ type, event }) => ({
					type,
					event: event.type,
					// the time since the pointer event that the hold event references
					delay: performance.now() - event.timeStamp,
				})),
			),
			() => drag(pointerType, { press, liftAt: 600 }),
		);

		expect(events.map(({ type, event }) => [type, event])).toEqual([
			["holdStart", "pointerdown"],
			["holdEnd", "pointerup"],
		]);
		// about 500 ms, as the browsers round their clocks
		expect(events[0]?.delay).toBeGreaterThanOrEqual(490);
	});

	it("with a delay of 50 ms, a press of 80 ms without a move is a hold", async () => {
		const recognizer = new HoldRecognizer({
			container: createContainer(),
			options: { delay: 50 },
		});

		const events = await eventsFor(recognizer.events$, () =>
			drag(pointerType, { press, liftAt: 80 }),
		);

		expect(events.map(({ type }) => type)).toEqual(["holdStart", "holdEnd"]);
	});

	it("a pan with posThreshold 0 starts at its press, and counts the first move", async () => {
		const recognizer = new PanRecognizer({
			container: createContainer(),
			options: { posThreshold: 0 },
		});

		const events = await eventsFor(recognizer.events$, () =>
			drag(pointerType, {
				press,
				moves: [
					{ at: 30, x: 150, y: 100 },
					{ at: 60, x: 200, y: 100 },
				],
				liftAt: 60,
			}),
		);

		expect(
			events.map(({ type, center, deltaX }) => ({
				type,
				x: center.x,
				deltaX,
			})),
		).toEqual([
			{ type: "panStart", x: 100, deltaX: 0 },
			{ type: "panMove", x: 150, deltaX: 50 },
			{ type: "panMove", x: 200, deltaX: 100 },
			{ type: "panEnd", x: 200, deltaX: 100 },
		]);
	});
});
