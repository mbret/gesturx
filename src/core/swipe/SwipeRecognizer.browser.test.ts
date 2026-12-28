import { merge } from "rxjs";
import { expect, it } from "vitest";
import { createContainer, hasTouch, touch } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { SwipeRecognizer } from "./SwipeRecognizer.ts";

/**
 * Three fingers that move to the right, and release one after the other. A
 * browser under load changes their speed, so any speed is a swipe here.
 */
it.runIf(hasTouch)(
	"three fingers swipe once with fingers 3 only, at the release of the first one",
	async () => {
		const container = createContainer();
		const [oneFinger, twoFingers, threeFingers] = [1, 2, 3].map(
			(fingers) =>
				new SwipeRecognizer({
					container,
					options: { fingers, minVelocity: 0 },
				}),
		) as [SwipeRecognizer, SwipeRecognizer, SwipeRecognizer];
		const points = (x: number) =>
			[1, 2, 3].map((id) => ({ id, x, y: 100 * id }));

		const events = await eventsFor(
			merge(oneFinger.events$, twoFingers.events$, threeFingers.events$),
			() =>
				touch([
					{ at: 0, type: "touchStart", points: points(100) },
					...[1, 2, 3, 4, 5].map((step) => ({
						at: 16 * step,
						type: "touchMove" as const,
						points: points(100 + 30 * step),
					})),
					{ at: 90, type: "touchEnd", points: points(250).slice(0, 1) },
					{ at: 110, type: "touchEnd", points: points(250).slice(1, 2) },
					{ at: 130, type: "touchEnd", points: [] },
				]),
		);

		expect(
			events.map(({ type, deltaX, pointers }) => [
				type,
				deltaX,
				pointers.length,
			]),
		).toEqual([["swipe", 150, 2]]);
	},
);
