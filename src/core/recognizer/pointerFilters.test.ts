import { map, merge } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { Recognizable } from "../recognizable/Recognizable.ts";
import { TapRecognizer } from "../tap/TapRecognizer.ts";
import {
	type Point,
	type PointerEventType,
	type SendPointerInit,
	sendPointer,
} from "../testing/index.ts";

/**
 * The `button` of the event that presses a button, and its bit in `buttons`.
 *
 * @see https://w3c.github.io/pointerevents/#the-button-property
 */
const PRIMARY = { button: 0, bit: 1 };
const MIDDLE = { button: 1, bit: 4 };
const SECONDARY = { button: 2, bit: 2 };
const ERASER = { button: 5, bit: 32 };

/** Dispatches a mouse event, or a pen event with a `pointerType` of `"pen"`. */
const sendMouse = (
	target: EventTarget,
	type: PointerEventType,
	point: Point,
	init: SendPointerInit = {},
) => sendPointer(target, type, point, { pointerType: "mouse", ...init });

let container = createContainer();

beforeEach(() => {
	container = createContainer();
});

const typesOf = (events: { type: string }[]) => events.map(({ type }) => type);

/** A drag from x 0 to x 100 with `button` of a mouse or a pen. */
const dragWith = async (
	{ button, bit }: { button: number; bit: number },
	pointerType: "mouse" | "pen" = "mouse",
) => {
	sendMouse(
		container,
		"pointerdown",
		{ x: 0, y: 0 },
		{ pointerType, button, buttons: bit },
	);
	await waitFor(5);
	sendMouse(
		container,
		"pointermove",
		{ x: 50, y: 0 },
		{ pointerType, buttons: bit },
	);
	await waitFor(5);
	sendMouse(
		container,
		"pointermove",
		{ x: 100, y: 0 },
		{ pointerType, buttons: bit },
	);
	await waitFor(5);
	return sendMouse(
		container,
		"pointerup",
		{ x: 100, y: 0 },
		{ pointerType, button },
	);
};

/** A drag of the finger `id` from x 0 to x 100. */
const dragFinger = async (id = 1) => {
	sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: id });
	await waitFor(5);
	sendPointer(container, "pointermove", { x: 50, y: 0 }, { pointerId: id });
	await waitFor(5);
	sendPointer(container, "pointermove", { x: 100, y: 0 }, { pointerId: id });
	await waitFor(5);
	sendPointer(container, "pointerup", { x: 100, y: 0 }, { pointerId: id });
};

describe("Given pointerTypes", () => {
	it("a touch-only pan ignores a mouse drag", async () => {
		const pan = new PanRecognizer({ container, pointerTypes: ["touch"] });

		expect(
			await eventsFor(pan.events$, async () => {
				await dragWith(PRIMARY);
			}),
		).toEqual([]);
	});

	it("a touch-only pan pans with a finger", async () => {
		const pan = new PanRecognizer({ container, pointerTypes: ["touch"] });

		expect(typesOf(await eventsFor(pan.events$, () => dragFinger()))).toEqual([
			"panStart",
			"panMove",
			"panEnd",
		]);
	});

	it("a press of another type does not count as a finger", async () => {
		const tap = new TapRecognizer({ container, pointerTypes: ["touch"] });

		const events = await eventsFor(tap.events$, () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 2 });
			// a second pointer would cancel the tap
			sendMouse(container, "pointerdown", { x: 0, y: 0 });
			sendMouse(container, "pointerup", { x: 0, y: 0 });
			sendPointer(container, "pointerup", { x: 0, y: 0 }, { pointerId: 2 });
		});

		expect(events).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("an empty list starts nothing", async () => {
		const pan = new PanRecognizer({ container, pointerTypes: [] });

		expect(await eventsFor(pan.events$, () => dragFinger())).toEqual([]);
	});
});

describe("Given buttons", () => {
	it("a middle-button pan starts on the middle button, and ends at its pointerup", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			release = await dragWith(MIDDLE);
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[2]?.event).toBe(release);
	});

	it("a middle-button pan ignores a drag with the primary button", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });

		expect(
			await eventsFor(pan.events$, async () => {
				await dragWith(PRIMARY);
			}),
		).toEqual([]);
	});

	it("a middle-button pan ends at the release of the middle button, while the primary one stays pressed", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 50, y: 0 },
				{ buttons: MIDDLE.bit },
			);
			await waitFor(5);
			// the primary button presses
			sendMouse(
				container,
				"pointermove",
				{ x: 100, y: 0 },
				{ button: PRIMARY.button, buttons: MIDDLE.bit | PRIMARY.bit },
			);
			await waitFor(5);
			// the middle button releases
			release = sendMouse(
				container,
				"pointermove",
				{ x: 150, y: 0 },
				{ button: MIDDLE.button, buttons: PRIMARY.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 200, y: 0 },
				{ buttons: PRIMARY.bit },
			);
			await waitFor(5);
			sendMouse(container, "pointerup", { x: 200, y: 0 });
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[2]?.event).toBe(release);
		expect(events[2]?.deltaX).toBe(100);
	});

	it("a middle-button pan goes on after the release of the primary button", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 50, y: 0 },
				{ button: PRIMARY.button, buttons: MIDDLE.bit | PRIMARY.bit },
			);
			await waitFor(5);
			// the primary button releases
			sendMouse(
				container,
				"pointermove",
				{ x: 100, y: 0 },
				{ button: PRIMARY.button, buttons: MIDDLE.bit },
			);
			await waitFor(5);
			release = sendMouse(
				container,
				"pointerup",
				{ x: 150, y: 0 },
				{ button: MIDDLE.button },
			);
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[2]?.event).toBe(release);
		expect(events[2]?.deltaX).toBe(100);
	});

	it("a middle-button pan ends at a move without the middle button, as after a missed release", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 50, y: 0 },
				{ buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(container, "pointermove", { x: 300, y: 0 }, { buttons: 0 });
		});

		expect(typesOf(events)).toEqual(["panStart", "panEnd"]);
		// the deltas ignore the move after a missed release
		expect(events[1]?.deltaX).toBe(0);
		expect(events[1]?.velocityX).toBe(0);
	});

	it("a middle-button pan starts at a press of the middle button while the primary one stays pressed", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: PRIMARY.button, buttons: PRIMARY.bit },
			);
			await waitFor(5);
			// the middle button presses
			sendMouse(
				container,
				"pointermove",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: PRIMARY.bit | MIDDLE.bit },
			);

			for (const x of [50, 100]) {
				await waitFor(5);
				sendMouse(
					container,
					"pointermove",
					{ x, y: 0 },
					{ buttons: PRIMARY.bit | MIDDLE.bit },
				);
			}

			await waitFor(5);
			// the middle button releases
			release = sendMouse(
				container,
				"pointermove",
				{ x: 100, y: 0 },
				{ button: MIDDLE.button, buttons: PRIMARY.bit },
			);
			await waitFor(5);
			sendMouse(container, "pointerup", { x: 100, y: 0 });
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[2]?.event).toBe(release);
		expect(events.map(({ deltaX }) => deltaX)).toEqual([0, 50, 50]);
	});

	it("a pan with several buttons goes on at the press and the release of another of them", async () => {
		const pan = new PanRecognizer({
			container,
			buttons: ["primary", "middle"],
		});
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendMouse(container, "pointermove", { x: 50, y: 0 });
			await waitFor(5);
			// the middle button presses
			sendMouse(
				container,
				"pointermove",
				{ x: 50, y: 0 },
				{ button: MIDDLE.button, buttons: PRIMARY.bit | MIDDLE.bit },
			);
			await waitFor(5);
			// the middle button releases
			sendMouse(
				container,
				"pointermove",
				{ x: 100, y: 0 },
				{ button: MIDDLE.button, buttons: PRIMARY.bit },
			);
			await waitFor(5);
			release = sendMouse(container, "pointerup", { x: 150, y: 0 });
		});

		expect(typesOf(events).filter((type) => type !== "panMove")).toEqual([
			"panStart",
			"panEnd",
		]);
		const end = events[events.length - 1];
		expect(end?.event).toBe(release);
		expect(end?.deltaX).toBe(100);
	});

	it("a pan with several buttons starts on each of them", async () => {
		const pan = new PanRecognizer({
			container,
			buttons: ["primary", "middle"],
		});

		const events = await eventsFor(pan.events$, async () => {
			await dragWith(PRIMARY);
			await dragWith(MIDDLE);
			await dragWith(SECONDARY);
		});

		expect(typesOf(events)).toEqual([
			"panStart",
			"panMove",
			"panEnd",
			"panStart",
			"panMove",
			"panEnd",
		]);
	});

	it("a pan with the eraser of a pen starts on the eraser only", async () => {
		const pan = new PanRecognizer({ container, buttons: ["eraser"] });

		const events = await eventsFor(pan.events$, async () => {
			await dragWith(PRIMARY, "pen");
			await dragWith(ERASER, "pen");
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[0]?.event.buttons).toBe(ERASER.bit);
	});

	it("does not filter a touch", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });

		expect(typesOf(await eventsFor(pan.events$, () => dragFinger()))).toEqual([
			"panStart",
			"panMove",
			"panEnd",
		]);
	});

	it("goes with pointerTypes", async () => {
		const pan = new PanRecognizer({
			container,
			pointerTypes: ["mouse"],
			buttons: ["middle"],
		});

		const events = await eventsFor(pan.events$, async () => {
			await dragFinger();
			await dragWith(MIDDLE, "pen");
			await dragWith(MIDDLE);
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[0]?.event.pointerType).toBe("mouse");
	});
});

describe("Given a pan with the primary button beside a pan with the middle button", () => {
	/**
	 * Presses the middle button on `target`, then the primary button, and
	 * drags. Releases the middle button, drags on with the primary button,
	 * then releases it.
	 */
	const middleThenPrimary = async (target: EventTarget) => {
		sendMouse(
			target,
			"pointerdown",
			{ x: 0, y: 0 },
			{ button: MIDDLE.button, buttons: MIDDLE.bit },
		);
		await waitFor(5);
		// the primary button presses
		sendMouse(
			target,
			"pointermove",
			{ x: 0, y: 0 },
			{ button: PRIMARY.button, buttons: MIDDLE.bit | PRIMARY.bit },
		);
		await waitFor(5);
		sendMouse(
			target,
			"pointermove",
			{ x: 40, y: 0 },
			{ buttons: MIDDLE.bit | PRIMARY.bit },
		);
		await waitFor(5);
		sendMouse(
			target,
			"pointermove",
			{ x: 80, y: 0 },
			{ buttons: MIDDLE.bit | PRIMARY.bit },
		);
		await waitFor(5);
		// the middle button releases
		sendMouse(
			target,
			"pointermove",
			{ x: 80, y: 0 },
			{ button: MIDDLE.button, buttons: PRIMARY.bit },
		);
		await waitFor(5);
		sendMouse(
			target,
			"pointermove",
			{ x: 120, y: 0 },
			{ buttons: PRIMARY.bit },
		);
		await waitFor(5);
		sendMouse(
			target,
			"pointermove",
			{ x: 160, y: 0 },
			{ buttons: PRIMARY.bit },
		);
		await waitFor(5);
		sendMouse(target, "pointerup", { x: 160, y: 0 });
	};

	it.each([
		["on the same element", false],
		["on a parent element", true],
	])(
		"each pan ends at the release of its own button, with the middle pan %s",
		async (_, middleOnParent) => {
			const child = document.createElement("div");

			container.append(child);

			const middle = new PanRecognizer({
				container: middleOnParent ? container : child,
				buttons: ["middle"],
			});
			const primary = new PanRecognizer({
				container: child,
				buttons: ["primary"],
			});

			const events = await eventsFor(
				merge(
					middle.events$.pipe(map((event) => ({ pan: "middle", ...event }))),
					primary.events$.pipe(map((event) => ({ pan: "primary", ...event }))),
				),
				() => middleThenPrimary(child),
			);

			const eventsOf = (pan: string) =>
				events
					.filter((event) => event.pan === pan)
					.map(({ type, deltaX, event }) => ({
						type,
						deltaX,
						event: event.type,
						buttons: event.buttons,
					}));

			expect(eventsOf("middle")).toEqual([
				{ type: "panStart", deltaX: 0, event: "pointermove", buttons: 5 },
				{ type: "panMove", deltaX: 40, event: "pointermove", buttons: 5 },
				// the release of the middle button
				{ type: "panEnd", deltaX: 40, event: "pointermove", buttons: 1 },
			]);
			expect(eventsOf("primary")).toEqual([
				{ type: "panStart", deltaX: 0, event: "pointermove", buttons: 5 },
				{ type: "panMove", deltaX: 40, event: "pointermove", buttons: 5 },
				// the release of the middle button
				{ type: "panMove", deltaX: 40, event: "pointermove", buttons: 1 },
				{ type: "panMove", deltaX: 80, event: "pointermove", buttons: 1 },
				{ type: "panMove", deltaX: 120, event: "pointermove", buttons: 1 },
				{ type: "panEnd", deltaX: 120, event: "pointerup", buttons: 0 },
			]);
		},
	);
});

/**
 * On macOS and Linux, the browser sends the `contextmenu` of the secondary
 * button right after its `pointerdown`.
 */
describe("Given a press of the secondary button that sends a contextmenu", () => {
	const dragWithContextMenu = async () => {
		sendMouse(
			container,
			"pointerdown",
			{ x: 0, y: 0 },
			{ button: SECONDARY.button, buttons: SECONDARY.bit },
		);
		sendMouse(
			container,
			"contextmenu",
			{ x: 0, y: 0 },
			{ buttons: SECONDARY.bit },
		);
		await waitFor(5);
		sendMouse(
			container,
			"pointermove",
			{ x: 50, y: 0 },
			{ buttons: SECONDARY.bit },
		);
		await waitFor(5);
		sendMouse(
			container,
			"pointermove",
			{ x: 100, y: 0 },
			{ buttons: SECONDARY.bit },
		);
		await waitFor(5);
		sendMouse(
			container,
			"pointerup",
			{ x: 100, y: 0 },
			{ button: SECONDARY.button },
		);
	};

	const preventContextMenu = () =>
		container.addEventListener("contextmenu", (event) =>
			event.preventDefault(),
		);

	it("PanRecognizer pans if the page prevents the context menu", async () => {
		preventContextMenu();
		const pan = new PanRecognizer({ container, buttons: ["secondary"] });

		const events = await eventsFor(pan.events$, dragWithContextMenu);

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events.map(({ event }) => event.type)).toEqual([
			"pointermove",
			"pointermove",
			"pointerup",
		]);
	});

	it("PanRecognizer does not pan if the context menu opens", async () => {
		const pan = new PanRecognizer({ container, buttons: ["secondary"] });

		expect(await eventsFor(pan.events$, dragWithContextMenu)).toEqual([]);
	});

	it.each<[string, boolean, string[]]>([
		["taps if the page prevents the context menu", true, ["tap"]],
		["does not tap if the context menu opens", false, []],
	])("TapRecognizer %s", async (_, prevent, expected) => {
		if (prevent) {
			preventContextMenu();
		}

		const tap = new TapRecognizer({ container, buttons: ["secondary"] });

		const events = await eventsFor(tap.events$, () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: SECONDARY.button, buttons: SECONDARY.bit },
			);
			sendMouse(
				container,
				"contextmenu",
				{ x: 0, y: 0 },
				{ buttons: SECONDARY.bit },
			);
			sendMouse(
				container,
				"pointerup",
				{ x: 0, y: 0 },
				{ button: SECONDARY.button },
			);
		});

		expect(typesOf(events)).toEqual(expected);
	});
});

describe("Given an update of pointerTypes during a gesture", () => {
	it("the gesture goes on, and the new value applies from the next press", async () => {
		const pan = new PanRecognizer({ container });

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendMouse(container, "pointermove", { x: 50, y: 0 });
			pan.update({ pointerTypes: ["touch"] });
			await waitFor(5);
			sendMouse(container, "pointermove", { x: 100, y: 0 });
			await waitFor(5);
			sendMouse(container, "pointerup", { x: 100, y: 0 });
			await waitFor(5);
			await dragWith(PRIMARY);
			await dragFinger();
		});

		expect(events.map(({ type, event }) => [type, event.pointerType])).toEqual([
			["panStart", "mouse"],
			["panMove", "mouse"],
			["panEnd", "mouse"],
			["panStart", "touch"],
			["panMove", "touch"],
			["panEnd", "touch"],
		]);
	});
});

describe("Given an update of buttons during a gesture", () => {
	it("the gesture ends at the release of its button, and the new value applies from the next press", async () => {
		const pan = new PanRecognizer({ container, buttons: ["middle"] });

		const events = await eventsFor(pan.events$, async () => {
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 50, y: 0 },
				{ buttons: MIDDLE.bit },
			);
			pan.update({ buttons: ["primary"] });
			await waitFor(5);
			sendMouse(
				container,
				"pointermove",
				{ x: 100, y: 0 },
				{ buttons: MIDDLE.bit },
			);
			await waitFor(5);
			sendMouse(
				container,
				"pointerup",
				{ x: 100, y: 0 },
				{ button: MIDDLE.button },
			);
			await waitFor(5);
			await dragWith(MIDDLE);
			await dragWith(PRIMARY);
		});

		expect(events.map(({ type, event }) => [type, event.type])).toEqual([
			["panStart", "pointermove"],
			["panMove", "pointermove"],
			["panEnd", "pointerup"],
			["panStart", "pointermove"],
			["panMove", "pointermove"],
			["panEnd", "pointerup"],
		]);
		expect(events[3]?.event.buttons).toBe(PRIMARY.bit);
	});
});

describe("Given an afterEventReceived that changes the button of a press", () => {
	/** Makes the secondary button act as the primary one. */
	const asPrimary = (event: PointerEvent) =>
		event.type === "pointerdown" && event.button === SECONDARY.button
			? Object.assign(
					new PointerEvent(event.type, {
						pointerId: event.pointerId,
						pointerType: event.pointerType,
						button: PRIMARY.button,
						buttons: PRIMARY.bit,
					}),
					// happy-dom does not derive them from clientX and clientY
					{ x: event.x, y: event.y },
				)
			: event;

	it("the buttons read the changed press, and the gesture ends at the release of the browser's button", async () => {
		const pan = new PanRecognizer({ container, afterEventReceived: asPrimary });
		let release: PointerEvent | undefined;

		const events = await eventsFor(pan.events$, async () => {
			release = await dragWith(SECONDARY);
		});

		expect(typesOf(events)).toEqual(["panStart", "panMove", "panEnd"]);
		expect(events[2]?.event).toBe(release);
	});
});

describe("Given pointerTypes and buttons on a Recognizable", () => {
	it("they apply to each of its recognizers", async () => {
		const pan = new PanRecognizer();
		const tap = new TapRecognizer();
		const recognizable = new Recognizable({
			container,
			recognizers: [pan, tap],
			pointerTypes: ["mouse"],
			buttons: ["middle"],
		});

		const events = await eventsFor(recognizable.events$, async () => {
			await dragFinger();
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			sendPointer(container, "pointerup", { x: 0, y: 0 });
			await waitFor(5);
			await dragWith(PRIMARY);
			sendMouse(container, "pointerdown", { x: 0, y: 0 });
			sendMouse(container, "pointerup", { x: 0, y: 0 });
			await waitFor(5);
			await dragWith(MIDDLE);
			sendMouse(
				container,
				"pointerdown",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button, buttons: MIDDLE.bit },
			);
			sendMouse(
				container,
				"pointerup",
				{ x: 0, y: 0 },
				{ button: MIDDLE.button },
			);
		});

		expect(events.map(({ event }) => event.type)).toEqual([
			"panStart",
			"panMove",
			"panEnd",
			"tap",
		]);
	});
});
