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

/** A fixed element at `left`, `width` px wide and 300 px high. */
const place = <T extends HTMLElement>(
	element: T,
	left: number,
	width: number,
) => {
	element.style.cssText = `position: fixed; left: ${left}px; top: 0; width: ${width}px; height: 300px; border: 0; touch-action: none`;

	return element;
};

/**
 * A drag from x 50 to x 320, over an iframe from x 200 to x 350, then its
 * release at x 320. The test page is 414 px wide.
 */
const dragOverFrame = () =>
	mouse([
		{ at: 0, type: "move", x: 50, y: 50 },
		{ at: 0, type: "down" },
		{ at: 20, type: "move", x: 100, y: 50 },
		{ at: 40, type: "move", x: 130, y: 50 },
		{ at: 60, type: "move", x: 180, y: 50 },
		{ at: 80, type: "move", x: 250, y: 50 },
		{ at: 100, type: "move", x: 320, y: 50 },
		{ at: 120, type: "up" },
	]);

/**
 * The page gets no event of a mouse over an iframe, so the container captures
 * the pointer when it goes onto one. The move that goes onto the iframe goes
 * to the iframe.
 *
 * @see https://github.com/mbret/gesturx/issues/295
 */
it.each([
	["beside the container", 150],
	["in the container", 380],
])(
	"a mouse drag over an iframe %s goes on, and ends at its release over the iframe",
	async (_, containerWidth) => {
		const container = place(document.createElement("div"), 0, containerWidth);
		const frame = place(document.createElement("iframe"), 200, 150);

		frame.srcdoc = "<body style='margin: 0'></body>";
		(containerWidth > 200 ? container : document.body).append(frame);
		document.body.append(container);
		onTestFinished(() => {
			// The drag selects the page. In WebKit, a press on a selection starts
			// a native drag, which would end the pan of the next test.
			document.getSelection()?.removeAllRanges();
			container.remove();
			frame.remove();
		});
		await new Promise((resolve) => setTimeout(resolve, 50));

		const recognizer = new PanRecognizer({ container });
		const events = await eventsFor(recognizer.events$, dragOverFrame);
		const end = events[events.length - 1];

		expect(events.map(({ type }) => type)).toContain("panMove");
		expect([end?.type, end?.deltaX, end?.event.type]).toEqual([
			"panEnd",
			220,
			"pointerup",
		]);
	},
);

it("a click on a button in the container, with a move of 1 px, reaches the button", async () => {
	const container = place(document.createElement("div"), 0, 300);
	const button = document.createElement("button");
	const clicks: EventTarget[] = [];

	button.style.cssText =
		"position: absolute; left: 20px; top: 20px; width: 80px; height: 40px";
	container.append(button);
	document.body.append(container);
	onTestFinished(() => container.remove());
	button.addEventListener("click", (event) =>
		clicks.push(event.target ?? button),
	);

	const recognizer = new PanRecognizer({ container });

	await eventsFor(recognizer.events$, () =>
		mouse([
			{ at: 0, type: "move", x: 50, y: 40 },
			{ at: 0, type: "down" },
			{ at: 20, type: "move", x: 51, y: 40 },
			{ at: 40, type: "up" },
		]),
	);

	expect(clicks).toEqual([button]);
});
