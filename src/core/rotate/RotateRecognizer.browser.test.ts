import { expect, it } from "vitest";
import { createContainer, hasTouch, touch } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { RotateRecognizer } from "./RotateRecognizer.ts";

/**
 * Three fingers that turn a whole turn, in steps of 10 degrees. Chromium sends
 * one `pointermove` for each finger of a touch move, so the fingers move one
 * after the other.
 */
it.runIf(hasTouch)(
	"three fingers that turn a whole turn give a rotation of 360 degrees",
	async () => {
		const recognizer = new RotateRecognizer({
			container: createContainer(),
			options: { threshold: 0 },
		});

		const fingers = (angle: number) =>
			[0, 120, 240].map((offset, index) => {
				const radians = ((angle + offset) * Math.PI) / 180;

				return {
					id: index + 1,
					x: 200 + 100 * Math.cos(radians),
					y: 300 + 100 * Math.sin(radians),
				};
			});
		const steps = Array.from({ length: 36 }, (_, index) => index + 1);

		const events = await eventsFor(recognizer.events$, () =>
			touch([
				{ at: 0, type: "touchStart", points: fingers(0) },
				...steps.map((step) => ({
					at: 16 * step,
					type: "touchMove" as const,
					points: fingers(10 * step),
				})),
				{ at: 16 * 37, type: "touchEnd", points: [] },
			]),
		);
		const end = events[events.length - 1];

		expect(events[0]?.type).toBe("rotateStart");
		expect(end?.type).toBe("rotateEnd");
		expect(end?.rotation).toBeCloseTo(360);
	},
);
