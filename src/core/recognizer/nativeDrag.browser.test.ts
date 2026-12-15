import { describe, expect, it, onTestFinished } from "vitest";
import { createContainer, mouse } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

/**
 * A mouse drag on a link, an image or a `draggable` element starts the native
 * drag of the browser, which takes the pointer. The README tells the app to
 * prevent `dragstart` in the container.
 *
 * @see https://github.com/mbret/gesturx/issues/296
 */
describe.each([
	[
		"a link",
		() => {
			const link = document.createElement("a");

			link.href = "#";
			link.textContent = "link";

			return link;
		},
	],
	[
		"an image",
		() => {
			const image = document.createElement("img");

			image.src =
				"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='40'/>";
			image.alt = "image";

			return image;
		},
	],
	[
		"a draggable element",
		() => {
			const element = document.createElement("div");

			element.draggable = true;
			element.textContent = "draggable";

			return element;
		},
	],
])("Given %s in the container", (_, create) => {
	it("a mouse drag from it pans until its release, if the page prevents dragstart", async () => {
		const container = createContainer();
		const element = create();

		element.style.cssText =
			"position: absolute; left: 40px; top: 40px; width: 80px; height: 40px";
		container.append(element);

		let dragStarts = 0;

		container.addEventListener("dragstart", (event) => {
			dragStarts++;
			event.preventDefault();
		});
		onTestFinished(() => {
			// in WebKit, a press on a selection starts a native drag
			document.getSelection()?.removeAllRanges();
		});

		const recognizer = new PanRecognizer({ container });
		const events = await eventsFor(recognizer.events$, () =>
			mouse([
				{ at: 0, type: "move", x: 60, y: 60 },
				{ at: 0, type: "down" },
				...Array.from({ length: 8 }, (_, index) => ({
					at: 20 * (index + 1),
					type: "move" as const,
					x: 60 + 15 * (index + 1),
					y: 60,
				})),
				{ at: 180, type: "up" },
			]),
		);
		const end = events[events.length - 1];

		// the browser started a native drag, and the page prevented it
		expect(dragStarts).toBeGreaterThan(0);
		expect(events.filter(({ type }) => type === "panMove")).toHaveLength(7);
		expect([end?.type, end?.event.type, end?.deltaX]).toEqual([
			"panEnd",
			"pointerup",
			105,
		]);
	});
});
