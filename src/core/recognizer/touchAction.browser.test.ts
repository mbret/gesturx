import { expect, it } from "vitest";
import { createContainer, drag, hasTouch } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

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
