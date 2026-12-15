import { describe, expect, it } from "vitest";
import { createContainer } from "../../tests/utils.ts";
import { type PointerEventType, sendPointer } from "./index.ts";

describe("sendPointer", () => {
	it.each<
		[
			PointerEventType,
			{
				button: number;
				buttons: number;
				bubbles: boolean;
				cancelable: boolean;
			},
		]
	>([
		["pointerdown", { button: 0, buttons: 1, bubbles: true, cancelable: true }],
		[
			"pointermove",
			{ button: -1, buttons: 1, bubbles: true, cancelable: true },
		],
		["pointerup", { button: 0, buttons: 0, bubbles: true, cancelable: true }],
		[
			"pointercancel",
			{ button: -1, buttons: 0, bubbles: true, cancelable: false },
		],
		[
			"pointerleave",
			{ button: -1, buttons: 1, bubbles: false, cancelable: false },
		],
		["contextmenu", { button: 2, buttons: 1, bubbles: true, cancelable: true }],
	])("dispatches a %s of the primary finger by default", (type, fields) => {
		const container = createContainer();
		const received: Event[] = [];

		container.addEventListener(type, (event) => received.push(event));

		const event = sendPointer(container, type, { x: 10, y: 20 });

		expect(received).toEqual([event]);
		expect(event).toBeInstanceOf(PointerEvent);
		expect(event).toMatchObject({
			type,
			pointerId: 1,
			pointerType: "touch",
			isPrimary: true,
			pressure: fields.buttons ? 0.5 : 0,
			composed: fields.bubbles,
			...fields,
		});
	});

	it("sets the coordinates of the point, x and y too", () => {
		const event = sendPointer(createContainer(), "pointerdown", {
			x: 10,
			y: 20,
		});

		expect(event).toMatchObject({ clientX: 10, clientY: 20, x: 10, y: 20 });
	});

	it("makes the pointerId 1 the primary pointer", () => {
		const container = createContainer();

		expect(
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, { pointerId: 2 }),
		).toMatchObject({ pointerId: 2, isPrimary: false });
	});

	it("takes the other fields from init", () => {
		const event = sendPointer(
			createContainer(),
			"pointermove",
			{ x: 0, y: 0 },
			{
				pointerId: 7,
				pointerType: "pen",
				isPrimary: false,
				buttons: 0,
				shiftKey: true,
			},
		);

		expect(event).toMatchObject({
			pointerId: 7,
			pointerType: "pen",
			isPrimary: false,
			buttons: 0,
			pressure: 0,
			shiftKey: true,
		});
	});

	it("reaches the document from a shadow root, as the events of a browser do", () => {
		const host = createContainer();
		const element = document.createElement("div");
		const received: Event[] = [];

		host.attachShadow({ mode: "open" }).appendChild(element);
		document.addEventListener("pointermove", (event) => received.push(event), {
			once: true,
		});

		const event = sendPointer(element, "pointermove", { x: 0, y: 0 });

		expect(received).toEqual([event]);
	});
});
