import { map, merge } from "rxjs";
import { describe, expect, it } from "vitest";
import { server } from "vitest/browser";
import {
	createContainer,
	drag,
	hasTouch,
	mouse,
} from "../../tests/browser/input.ts";
import { eventsFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

const typesOf = (events: { type: string; event: PointerEvent }[]) =>
	events.map(({ type, event }) => [type, event.type]);

/** A drag from (100, 100) to (220, 100) with `button` of the mouse. */
const dragWith = (button: "left" | "middle" | "right") =>
	mouse([
		{ at: 0, type: "move", x: 100, y: 100 },
		{ at: 0, type: "down", button },
		{ at: 20, type: "move", x: 140, y: 100 },
		{ at: 40, type: "move", x: 180, y: 100 },
		{ at: 60, type: "move", x: 220, y: 100 },
		{ at: 80, type: "up", button },
	]);

const fullPan = [
	["panStart", "pointermove"],
	["panMove", "pointermove"],
	["panMove", "pointermove"],
	["panEnd", "pointerup"],
];

describe("Given a pan with the middle button", () => {
	it("pans with a middle drag, until its release", async () => {
		const pan = new PanRecognizer({
			container: createContainer(),
			buttons: ["middle"],
		});

		const events = await eventsFor(pan.events$, () => dragWith("middle"));

		expect(typesOf(events)).toEqual(fullPan);
		expect(events[0]?.event.buttons).toBe(4);
	});

	it("pans from a press of the middle button while the left button stays pressed, until its release", async () => {
		const pan = new PanRecognizer({
			container: createContainer(),
			buttons: ["middle"],
		});

		const events = await eventsFor(pan.events$, () =>
			mouse([
				{ at: 0, type: "move", x: 100, y: 100 },
				{ at: 0, type: "down" },
				{ at: 20, type: "down", button: "middle" },
				{ at: 40, type: "move", x: 140, y: 100 },
				{ at: 60, type: "move", x: 180, y: 100 },
				{ at: 80, type: "up", button: "middle" },
				{ at: 100, type: "up" },
			]),
		);

		expect(
			events.map(({ type, event }) => ({
				type,
				event: event.type,
				buttons: event.buttons,
				x: event.clientX,
			})),
		).toEqual([
			{ type: "panStart", event: "pointermove", buttons: 5, x: 140 },
			{ type: "panMove", event: "pointermove", buttons: 5, x: 180 },
			// the release of the middle button
			{ type: "panEnd", event: "pointermove", buttons: 1, x: 180 },
		]);
	});

	it("ignores a left drag", async () => {
		const pan = new PanRecognizer({
			container: createContainer(),
			buttons: ["middle"],
		});

		expect(await eventsFor(pan.events$, () => dragWith("left"))).toEqual([]);
	});
});

describe("Given a pan with the left button beside a pan with the middle button", () => {
	it.each([
		["on the same element", false],
		["on a parent element", true],
	])(
		"each pan ends at the release of its own button, with the middle pan %s",
		async (_, middleOnParent) => {
			const container = createContainer();
			const child = createContainer();

			container.append(child);

			const middle = new PanRecognizer({
				container: middleOnParent ? container : child,
				buttons: ["middle"],
			});
			const left = new PanRecognizer({
				container: child,
				buttons: ["primary"],
			});

			const events = await eventsFor(
				merge(
					middle.events$.pipe(map((event) => ({ pan: "middle", ...event }))),
					left.events$.pipe(map((event) => ({ pan: "left", ...event }))),
				),
				() =>
					mouse([
						{ at: 0, type: "move", x: 100, y: 100 },
						{ at: 0, type: "down", button: "middle" },
						{ at: 20, type: "down", button: "left" },
						{ at: 40, type: "move", x: 140, y: 100 },
						{ at: 60, type: "move", x: 180, y: 100 },
						{ at: 80, type: "up", button: "middle" },
						{ at: 100, type: "move", x: 220, y: 100 },
						{ at: 120, type: "move", x: 260, y: 100 },
						{ at: 140, type: "up", button: "left" },
					]),
			);

			/** The last event of `pan`. */
			const endOf = (pan: string) =>
				events
					.filter((event) => event.pan === pan)
					.map(({ type, deltaX, event }) => ({
						type,
						deltaX,
						event: event.type,
						buttons: event.buttons,
					}))
					.pop();

			// the release of the middle button
			expect(endOf("middle")).toEqual({
				type: "panEnd",
				deltaX: 40,
				event: "pointermove",
				buttons: 1,
			});
			expect(endOf("left")).toEqual({
				type: "panEnd",
				deltaX: 120,
				event: "pointerup",
				buttons: 0,
			});
		},
	);
});

/**
 * On Linux and macOS, the browser sends the `contextmenu` of the right button
 * at its press.
 */
it("a pan with the right button pans with a right drag, if the page prevents the context menu", async () => {
	const container = createContainer();

	container.addEventListener("contextmenu", (event) => event.preventDefault());

	const pan = new PanRecognizer({ container, buttons: ["secondary"] });

	const events = await eventsFor(pan.events$, () => dragWith("right"));

	expect(typesOf(events)).toEqual(fullPan);
	expect(events[0]?.event.buttons).toBe(2);
});

/** The browser opens the context menu at the release of the button on Windows. */
it.runIf(server.platform !== "win32")(
	"a pan with the right button ends at the contextmenu of the press, if the page doesn't prevent it",
	async () => {
		const container = createContainer();
		const contextmenus: Event[] = [];

		container.addEventListener("contextmenu", (event) =>
			contextmenus.push(event),
		);

		const pan = new PanRecognizer({ container, buttons: ["secondary"] });

		const events = await eventsFor(pan.events$, () =>
			mouse([
				{ at: 0, type: "move", x: 100, y: 100 },
				{ at: 0, type: "down", button: "right" },
				{ at: 20, type: "move", x: 140, y: 100 },
				{ at: 40, type: "move", x: 180, y: 100 },
				{ at: 60, type: "up", button: "right" },
			]),
		);

		expect(contextmenus).toHaveLength(1);
		expect(events).toEqual([]);
	},
);

describe("Given a pan with touch only", () => {
	it("ignores a mouse drag", async () => {
		const pan = new PanRecognizer({
			container: createContainer(),
			pointerTypes: ["touch"],
		});

		expect(await eventsFor(pan.events$, () => dragWith("left"))).toEqual([]);
	});

	it.runIf(hasTouch)("pans with a finger", async () => {
		const pan = new PanRecognizer({
			container: createContainer(),
			pointerTypes: ["touch"],
		});

		const events = await eventsFor(pan.events$, () =>
			drag("touch", {
				press: { x: 100, y: 100 },
				moves: [
					{ at: 20, x: 140, y: 100 },
					{ at: 40, x: 180, y: 100 },
					{ at: 60, x: 220, y: 100 },
				],
				liftAt: 80,
			}),
		);

		expect(typesOf(events)).toEqual(fullPan);
	});
});
