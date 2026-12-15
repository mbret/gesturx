import { expect, it, onTestFinished } from "vitest";
import { mouse } from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

/** An iframe over the left part of the viewport, once its document loaded. */
const createFrame = async () => {
	const frame = document.createElement("iframe");

	frame.style.cssText =
		"position: fixed; left: 0; top: 0; width: 300px; height: 300px; border: 0";
	document.body.append(frame);
	onTestFinished(() => frame.remove());
	await new Promise((resolve) => setTimeout(resolve, 50));

	const frameDocument = frame.contentDocument;

	if (!frameDocument) {
		throw new Error("The iframe has no document");
	}

	return frameDocument;
};

/**
 * An app can move the container to another document after it sets it, as to
 * a Document Picture-in-Picture window.
 *
 * @see https://github.com/mbret/gesturx/issues/294
 */
it("a mouse drag pans a container moved to an iframe after it was set", async () => {
	const frameDocument = await createFrame();
	const container = document.createElement("div");

	container.style.cssText =
		"position: fixed; left: 0; top: 0; width: 200px; height: 300px; touch-action: none";
	document.body.append(container);

	const recognizer = new PanRecognizer({ container });

	const events = await eventsFor(recognizer.events$, () => {
		// after the recognizer read the container
		frameDocument.body.append(container);

		return mouse([
			{ at: 0, type: "move", x: 50, y: 50 },
			{ at: 0, type: "down" },
			{ at: 20, type: "move", x: 100, y: 50 },
			{ at: 40, type: "move", x: 150, y: 50 },
			{ at: 60, type: "up" },
		]);
	});

	expect(
		events.map(({ type, deltaX, event }) => [type, deltaX, event.type]),
	).toEqual([
		["panStart", 0, "pointermove"],
		["panMove", 50, "pointermove"],
		["panEnd", 50, "pointerup"],
	]);
});
