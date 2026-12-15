import { describe, expect, it } from "vitest";
import { createContainer } from "../../tests/utils.ts";
import { sendWheel } from "./index.ts";

describe("sendWheel", () => {
	it("dispatches a wheel event of a trackpad pinch by default", () => {
		const container = createContainer();
		const received: Event[] = [];

		container.addEventListener("wheel", (event) => received.push(event));

		const event = sendWheel(container, { x: 10, y: 20 });

		expect(received).toEqual([event]);
		expect(event).toBeInstanceOf(WheelEvent);
		expect(event).toMatchObject({
			type: "wheel",
			ctrlKey: true,
			shiftKey: false,
			deltaX: 0,
			deltaY: 0,
			deltaMode: 0,
			bubbles: true,
			cancelable: true,
			composed: true,
		});
	});

	it("sets the coordinates of the point, x and y too", () => {
		const event = sendWheel(createContainer(), { x: 10, y: 20 });

		expect(event).toMatchObject({ clientX: 10, clientY: 20, x: 10, y: 20 });
	});

	it("takes the other fields from init", () => {
		const event = sendWheel(
			createContainer(),
			{ x: 0, y: 0 },
			{ deltaY: 3, deltaMode: 1, ctrlKey: false, shiftKey: true },
		);

		expect(event).toMatchObject({
			deltaY: 3,
			deltaMode: 1,
			ctrlKey: false,
			shiftKey: true,
		});
	});

	it("can be canceled, as a recognizer does to stop the zoom of the page", () => {
		const container = createContainer();

		container.addEventListener("wheel", (event) => event.preventDefault());

		expect(sendWheel(container, { x: 0, y: 0 }).defaultPrevented).toBe(true);
	});
});
