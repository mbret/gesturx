import { describe, expect, it } from "vitest";
import { createContainer, drag, hasTouch } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import type { Point } from "../testing/index.ts";

/**
 * Without `touch-action: none`, the browser scrolls on a touch drag, and
 * cancels the pointer events, as the README says.
 */
it.runIf(hasTouch)(
	"a touch drag that scrolls the container ends the pan at its pointercancel",
	async () => {
		const container = createContainer();
		const content = document.createElement("div");

		container.style.touchAction = "auto";
		container.style.overflow = "auto";
		content.style.height = "3000px";
		container.append(content);

		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () =>
			drag("touch", {
				press: { x: 100, y: 400 },
				moves: [1, 2, 3, 4, 5, 6].map((i) => ({
					at: 16 * i,
					x: 100,
					y: 400 - 30 * i,
				})),
				liftAt: 120,
			}),
		);

		expect(container.scrollTop).toBeGreaterThan(0);
		// Chromium sends the pointercancel at (0, 0), and the deltas ignore it
		expect(
			events.map(({ type, event, deltaY }) => ({
				type,
				event: event.type,
				deltaY,
			})),
		).toEqual([
			{ type: "panStart", event: "pointermove", deltaY: 0 },
			{ type: "panEnd", event: "pointercancel", deltaY: 0 },
		]);
	},
);

/**
 * With `touch-action: pan-y`, the browser scrolls on a vertical touch drag
 * only, and a horizontal pan ignores that drag, as the README says. The same
 * for `pan-x` and a vertical pan.
 */
describe.each([
	{
		direction: "horizontal" as const,
		touchAction: "pan-y",
		along: { x: -30, y: 0 },
		across: { x: 0, y: -30 },
	},
	{
		direction: "vertical" as const,
		touchAction: "pan-x",
		along: { x: 0, y: -30 },
		across: { x: -30, y: 0 },
	},
])(
	"a $direction pan with touch-action $touchAction",
	({ direction, touchAction, along, across }) => {
		/** The events of a touch drag by `step` 6 times, and the scroll after it. */
		const touchDrag = async (step: Point) => {
			const container = createContainer();
			const content = document.createElement("div");

			container.style.touchAction = touchAction;
			container.style.overflow = "auto";
			content.style.width = "3000px";
			content.style.height = "3000px";
			container.append(content);

			const recognizer = new PanRecognizer({
				container,
				options: { direction },
			});

			const events = await eventsFor(recognizer.events$, () =>
				drag("touch", {
					press: { x: 300, y: 400 },
					moves: [1, 2, 3, 4, 5, 6].map((i) => ({
						at: 16 * i,
						x: 300 + step.x * i,
						y: 400 + step.y * i,
					})),
					liftAt: 120,
				}),
			);

			return {
				events: events.map(({ type, event, deltaX, deltaY }) => ({
					type,
					event: event.type,
					deltaX,
					deltaY,
				})),
				scroll: { x: container.scrollLeft, y: container.scrollTop },
			};
		};

		it.runIf(hasTouch)(
			"ignores a drag on the other axis, which scrolls",
			async () => {
				const { events, scroll } = await touchDrag(across);

				expect(events).toEqual([]);
				expect(Math.max(scroll.x, scroll.y)).toBeGreaterThan(0);
			},
		);

		it.runIf(hasTouch)(
			"follows a drag on its axis, which doesn't scroll",
			async () => {
				const { events, scroll } = await touchDrag(along);

				expect(scroll).toEqual({ x: 0, y: 0 });
				// from the first move, which passes the threshold, to the release
				expect(events[0]).toMatchObject({ type: "panStart" });
				expect(events[events.length - 1]).toEqual({
					type: "panEnd",
					event: "pointerup",
					deltaX: along.x * 5,
					deltaY: along.y * 5,
				});
			},
		);
	},
);
