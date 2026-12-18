import { EMPTY } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createContainer,
	eventsFor,
	typesFor,
	waitFor,
} from "../../tests/utils.ts";
import { HoldRecognizer } from "../hold/HoldRecognizer.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { SwipeRecognizer } from "../swipe/SwipeRecognizer.ts";
import { TapRecognizer } from "../tap/TapRecognizer.ts";
import { type Point, sendPointer } from "../testing/index.ts";
import { Recognizer } from "./Recognizer.ts";

const mouse = { pointerType: "mouse" } as const;

let container = createContainer();
let outside = createContainer();

beforeEach(() => {
	// the waits of the gestures move the fake clock
	vi.useFakeTimers();
	container = createContainer();
	outside = createContainer();
});

afterEach(() => {
	vi.useRealTimers();
});

const summaryOf = (
	events: { type: string; event: PointerEvent; center: Point }[],
) => events.map(({ type, event, center }) => [type, event.type, center.x]);

const dragOutAndBack = async () => {
	sendPointer(container, "pointerdown", { x: 50, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(container, "pointermove", { x: 180, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(container, "pointerleave", { x: 220, y: 0 }, mouse);
	sendPointer(outside, "pointermove", { x: 220, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(outside, "pointermove", { x: 300, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(container, "pointermove", { x: 120, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(container, "pointerleave", { x: 250, y: 0 }, mouse);
	sendPointer(outside, "pointermove", { x: 250, y: 0 }, mouse);
	await waitFor(5);
	sendPointer(outside, "pointerup", { x: 250, y: 0 }, mouse);
	await waitFor(5);
};

const panOfDragOutAndBack = [
	["panStart", "pointermove", 180],
	["panMove", "pointermove", 220],
	["panMove", "pointermove", 300],
	["panMove", "pointermove", 120],
	["panMove", "pointermove", 250],
	["panEnd", "pointerup", 250],
];

/** Each `afterEventReceived` that makes new events, which lose fields. */
const copies: [string, (event: PointerEvent) => PointerEvent][] = [
	[
		"copies without pointerId, pointerType and buttons",
		(event) =>
			Object.assign(new PointerEvent(event.type), { x: event.x, y: event.y }),
	],
	[
		"copies without buttons",
		(event) =>
			Object.assign(
				new PointerEvent(event.type, {
					pointerId: event.pointerId,
					pointerType: event.pointerType,
				}),
				{ x: event.x, y: event.y },
			),
	],
];

describe("Given a mouse drag that leaves the container", () => {
	it("PanRecognizer pans until the release outside", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, dragOutAndBack);

		expect(summaryOf(events)).toEqual(panOfDragOutAndBack);
	});

	it("HoldRecognizer holds until the release outside", async () => {
		const recognizer = new HoldRecognizer({
			container,
			options: { delay: 0 },
		});

		const events = await eventsFor(recognizer.events$, dragOutAndBack);

		expect(summaryOf(events)).toEqual([
			["holdStart", "pointerdown", 50],
			["holdEnd", "pointerup", 250],
		]);
	});

	it("SwipeRecognizer swipes at the release outside", async () => {
		const recognizer = new SwipeRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointerleave", { x: 100, y: 0 }, mouse);
			sendPointer(outside, "pointermove", { x: 100, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "pointerup", { x: 200, y: 0 }, mouse);
		});

		expect(summaryOf(events)).toEqual([["swipe", "pointerup", 200]]);
	});

	it("TapRecognizer taps when released just outside", async () => {
		const recognizer = new TapRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 195, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointerleave", { x: 200, y: 0 }, mouse);
			sendPointer(outside, "pointerup", { x: 202, y: 0 }, mouse);
			await waitFor(150);
		});

		expect(events.map(({ type }) => type)).toEqual(["tap"]);
	});

	it("follows it over an element that stops the propagation of its events", async () => {
		const recognizer = new PanRecognizer({ container });

		for (const type of ["pointermove", "pointerup"]) {
			outside.addEventListener(type, (event) => event.stopPropagation());
		}

		const events = await eventsFor(recognizer.events$, dragOutAndBack);

		expect(summaryOf(events)).toEqual(panOfDragOutAndBack);
	});

	it.each(copies)(
		"follows it when afterEventReceived makes %s",
		async (_, afterEventReceived) => {
			const recognizer = new PanRecognizer({ container, afterEventReceived });

			const events = await eventsFor(recognizer.events$, dragOutAndBack);

			expect(summaryOf(events)).toEqual(panOfDragOutAndBack);
		},
	);

	it("keeps it over an element that stops the propagation of a contextmenu", async () => {
		const recognizer = new PanRecognizer({ container });

		outside.addEventListener("contextmenu", (event) => event.stopPropagation());

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 50, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 180, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "contextmenu", { x: 180, y: 0 }, mouse);
			sendPointer(outside, "pointermove", { x: 300, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "pointerup", { x: 300, y: 0 }, mouse);
		});

		expect(summaryOf(events)).toEqual([
			["panStart", "pointermove", 180],
			["panMove", "pointermove", 300],
			["panEnd", "pointerup", 300],
		]);
	});

	it("keeps it at a contextmenu whose default the page prevents", async () => {
		const recognizer = new PanRecognizer({ container });

		outside.addEventListener("contextmenu", (event) => event.preventDefault());

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 50, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 180, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "contextmenu", { x: 180, y: 0 }, mouse);
			sendPointer(outside, "pointermove", { x: 300, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "pointerup", { x: 300, y: 0 }, mouse);
		});

		expect(summaryOf(events)).toEqual([
			["panStart", "pointermove", 180],
			["panMove", "pointermove", 300],
			["panEnd", "pointerup", 300],
		]);
	});

	it("ignores a press whose pointerdown an element of the container stops", async () => {
		const recognizer = new PanRecognizer({ container });
		const child = document.createElement("div");

		container.append(child);
		child.addEventListener("pointerdown", (event) => event.stopPropagation());

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(child, "pointerdown", { x: 50, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(child, "pointermove", { x: 180, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(child, "pointerup", { x: 180, y: 0 }, mouse);
		});

		expect(events).toEqual([]);
	});

	it("ignores a press while another button stays pressed, whose pointermove an element of the container stops", async () => {
		const recognizer = new PanRecognizer({ container });
		const child = document.createElement("div");

		container.append(child);
		child.addEventListener("pointermove", (event) => event.stopPropagation());

		const events = await eventsFor(recognizer.events$, async () => {
			// the middle button, which starts no pan, then the left one
			sendPointer(
				child,
				"pointerdown",
				{ x: 50, y: 0 },
				{
					...mouse,
					button: 1,
					buttons: 4,
				},
			);
			await waitFor(5);
			sendPointer(
				child,
				"pointermove",
				{ x: 50, y: 0 },
				{
					...mouse,
					button: 0,
					buttons: 5,
				},
			);
			await waitFor(5);
			sendPointer(
				child,
				"pointermove",
				{ x: 150, y: 0 },
				{
					...mouse,
					buttons: 5,
				},
			);
			await waitFor(5);
			sendPointer(
				child,
				"pointermove",
				{ x: 150, y: 0 },
				{
					...mouse,
					button: 0,
					buttons: 4,
				},
			);
			await waitFor(5);
			sendPointer(
				child,
				"pointerup",
				{ x: 150, y: 0 },
				{
					...mouse,
					button: 1,
					buttons: 0,
				},
			);
		});

		expect(events).toEqual([]);
	});

	it("follows the mouse in the document of the container", async () => {
		const frameDocument = document.implementation.createHTMLDocument();

		container = frameDocument.createElement("div");
		outside = frameDocument.createElement("div");
		frameDocument.body.append(container, outside);

		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, dragOutAndBack);

		expect(summaryOf(events)).toEqual(panOfDragOutAndBack);
	});

	/**
	 * An app can move the container to another document after it sets it, as
	 * to a Document Picture-in-Picture window.
	 *
	 * @see https://github.com/mbret/gesturx/issues/294
	 */
	it("follows the mouse in the document that the container moved to", async () => {
		const recognizer = new PanRecognizer({ container });
		const frameDocument = document.implementation.createHTMLDocument();

		const events = await eventsFor(recognizer.events$, async () => {
			// after the recognizer read the container
			frameDocument.body.append(container, outside);
			await dragOutAndBack();
		});

		expect(summaryOf(events)).toEqual(panOfDragOutAndBack);
	});
});

/**
 * The page gets no event of a mouse over an iframe, so the container captures
 * the pointer when it goes onto one.
 *
 * @see https://github.com/mbret/gesturx/issues/295
 */
describe("Given a drag that goes onto an iframe", () => {
	const goOnto = (
		relatedTarget: Element,
		pointerType: "mouse" | "pen" | "touch",
	) =>
		outside.dispatchEvent(
			new PointerEvent("pointerout", {
				pointerId: 1,
				pointerType,
				bubbles: true,
				relatedTarget,
			}),
		);

	const dragOnto = async (
		relatedTarget: Element,
		pointerType: "mouse" | "pen" | "touch" = "mouse",
	) => {
		const recognizer = new PanRecognizer({ container });
		const capture = vi.spyOn(container, "setPointerCapture");
		const subscription = recognizer.events$.subscribe();

		sendPointer(container, "pointerdown", { x: 50, y: 0 }, { pointerType });
		sendPointer(outside, "pointermove", { x: 250, y: 0 }, { pointerType });
		goOnto(relatedTarget, pointerType);
		await waitFor(5);
		sendPointer(outside, "pointerup", { x: 250, y: 0 }, { pointerType });
		subscription.unsubscribe();

		return capture;
	};

	it.each(["iframe", "frame", "object", "embed"])(
		"captures a mouse to the container when it goes onto an %s",
		async (name) => {
			const capture = await dragOnto(document.createElement(name));

			expect(capture).toHaveBeenCalledWith(1);
		},
	);

	it("captures a pen too", async () => {
		const capture = await dragOnto(document.createElement("iframe"), "pen");

		expect(capture).toHaveBeenCalledWith(1);
	});

	it("leaves a touch, which the browser captures already", async () => {
		const capture = await dragOnto(document.createElement("iframe"), "touch");

		expect(capture).not.toHaveBeenCalled();
	});

	it("leaves a mouse that goes onto another element", async () => {
		const capture = await dragOnto(document.createElement("div"));

		expect(capture).not.toHaveBeenCalled();
	});
});

/** The releases that are not a `pointerup`, and where they leave `deltaX`. */
const otherReleases: [string, () => void, string, number][] = [
	[
		"a pointercancel",
		() => sendPointer(outside, "pointercancel", { x: 300, y: 0 }, mouse),
		"pointercancel",
		// the coordinates of a pointercancel can be far from the pointer
		0,
	],
	[
		"a contextmenu",
		() => sendPointer(outside, "contextmenu", { x: 300, y: 0 }, mouse),
		"contextmenu",
		120,
	],
	[
		"a move with no button pressed",
		() =>
			sendPointer(
				outside,
				"pointermove",
				{ x: 300, y: 0 },
				{ ...mouse, buttons: 0 },
			),
		"pointermove",
		// the button was released earlier, somewhere else
		0,
	],
];

describe.each<[string, ((event: PointerEvent) => PointerEvent) | undefined]>([
	["Given a mouse drag", undefined],
	...copies.map(([name, copy]): [string, typeof copy] => [
		`Given a mouse drag, and afterEventReceived that makes ${name}`,
		copy,
	]),
])("%s", (_, afterEventReceived) => {
	it.each(otherReleases)(
		"PanRecognizer ends at %s, and pans the next drag once",
		async (_, release, type, deltaX) => {
			const recognizer = new PanRecognizer({ container, afterEventReceived });

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 50, y: 0 }, mouse);
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 180, y: 0 }, mouse);
				await waitFor(5);
				release();
				await waitFor(5);

				sendPointer(container, "pointerdown", { x: 50, y: 0 }, mouse);
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 100, y: 0 }, mouse);
				await waitFor(5);
				sendPointer(container, "pointermove", { x: 150, y: 0 }, mouse);
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 150, y: 0 }, mouse);
			});

			expect(summaryOf(events)).toEqual([
				["panStart", "pointermove", 180],
				["panEnd", type, 300],
				["panStart", "pointermove", 100],
				["panMove", "pointermove", 150],
				["panEnd", "pointerup", 150],
			]);
			expect(events.map((event) => event.deltaX)).toEqual([
				0,
				deltaX,
				0,
				50,
				50,
			]);
		},
	);
});

describe("Given a mouse press that ends without a pointerup", () => {
	it.each<[string, () => void]>([
		[
			"a pointercancel",
			() => sendPointer(container, "pointercancel", { x: 0, y: 0 }, mouse),
		],
		[
			"a Ctrl+click on macOS: a contextmenu, then the pointerup",
			() => {
				sendPointer(container, "contextmenu", { x: 0, y: 0 }, mouse);
				sendPointer(container, "pointerup", { x: 0, y: 0 }, mouse);
			},
		],
		[
			"a move with no button pressed",
			() =>
				sendPointer(
					container,
					"pointermove",
					{ x: 0, y: 0 },
					{ ...mouse, buttons: 0 },
				),
		],
	])(
		"TapRecognizer drops it at %s, and taps the next click",
		async (_, release) => {
			const recognizer = new TapRecognizer({ container });

			const events = await eventsFor(recognizer.events$, async () => {
				sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
				await waitFor(5);
				release();
				await waitFor(200);

				sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
				await waitFor(5);
				sendPointer(container, "pointerup", { x: 0, y: 0 }, mouse);
				await waitFor(150);
			});

			expect(events.map(({ type, taps }) => [type, taps])).toEqual([
				["tap", 1],
			]);
		},
	);

	it("leaves a move with no button pressed out of pointerMove$", async () => {
		class MoveRecognizer extends Recognizer {
			public events$ = EMPTY;
			public moves$ = this.pointerMove$;
		}

		const recognizer = new MoveRecognizer({ container });

		const moves = await eventsFor(recognizer.moves$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 5, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(
				outside,
				"pointermove",
				{ x: 400, y: 0 },
				{ ...mouse, buttons: 0 },
			);
		});

		expect(moves.map(({ x }) => x)).toEqual([5]);
	});

	it("SwipeRecognizer doesn't swipe at a move with no button pressed", async () => {
		const recognizer = new SwipeRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 5, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(
				outside,
				"pointermove",
				{ x: 400, y: 0 },
				{ ...mouse, buttons: 0 },
			);
		});

		expect(events).toEqual([]);
	});
});

describe("Given a drag whose pointerup the page missed", () => {
	const dragWithoutRelease = async (pointerType?: "pen") => {
		sendPointer(container, "pointerdown", { x: 50, y: 0 }, { pointerType });
		await waitFor(5);
		sendPointer(container, "pointermove", { x: 180, y: 0 }, { pointerType });
		await waitFor(5);
	};

	// happy-dom gives no x to an event made from another, so no center or delta
	const typesOf = (events: { type: string; event: PointerEvent }[]) =>
		events.map(({ type, event }) => [type, event.type]);

	it("PanRecognizer ends it at the next press, then pans the new drag", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			await dragWithoutRelease();
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 40, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 40, y: 0 }, mouse);
		});

		expect(typesOf(events)).toEqual([
			["panStart", "pointermove"],
			["panEnd", "pointercancel"],
			["panStart", "pointermove"],
			["panEnd", "pointerup"],
		]);
	});

	it("PanRecognizer ends it at the next press outside the container", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			await dragWithoutRelease();
			sendPointer(outside, "pointerdown", { x: 400, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(outside, "pointerup", { x: 400, y: 0 }, mouse);
		});

		expect(typesOf(events)).toEqual([
			["panStart", "pointermove"],
			["panEnd", "pointercancel"],
		]);
	});

	it("TapRecognizer taps the next click", async () => {
		const recognizer = new TapRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 0, y: 0 }, mouse);
			await waitFor(150);
		});

		expect(events.map(({ type, taps }) => [type, taps])).toEqual([["tap", 1]]);
	});

	it("PanRecognizer ends a pen drag at its next move with no button pressed", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, async () => {
			await dragWithoutRelease("pen");
			sendPointer(
				outside,
				"pointermove",
				{ x: 400, y: 0 },
				{ buttons: 0, pointerType: "pen" },
			);
			await waitFor(5);
			sendPointer(
				outside,
				"pointermove",
				{ x: 600, y: 0 },
				{ buttons: 0, pointerType: "pen" },
			);
		});

		expect(summaryOf(events)).toEqual([
			["panStart", "pointermove", 180],
			["panEnd", "pointermove", 400],
		]);
		expect(events.map(({ deltaX }) => deltaX)).toEqual([0, 0]);
	});
});

describe("Given recognizers on an element and on its parent", () => {
	it("both recognize a drag on the element", async () => {
		const child = document.createElement("div");

		container.append(child);

		const parentPan = new PanRecognizer({ container });
		const childPan = new PanRecognizer({ container: child });
		const parentTypes: string[] = [];
		const parentSubscription = parentPan.events$.subscribe(({ type }) =>
			parentTypes.push(type),
		);

		const childTypes = await typesFor(childPan.events$, async () => {
			sendPointer(child, "pointerdown", { x: 0, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(child, "pointermove", { x: 50, y: 0 }, mouse);
			await waitFor(5);
			sendPointer(child, "pointerup", { x: 50, y: 0 }, mouse);
		});

		parentSubscription.unsubscribe();

		expect(childTypes).toEqual(["panStart", "panEnd"]);
		expect(parentTypes).toEqual(["panStart", "panEnd"]);
	});
});
