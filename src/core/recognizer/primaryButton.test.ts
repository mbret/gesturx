import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, sendMouse } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { TapRecognizer } from "../tap/TapRecognizer.ts";

/**
 * A gesture starts on a press of the primary button: a left click, a finger
 * or a pen's tip. `button` says which button a `pointerdown` pressed, and is
 * -1 on a `pointermove`, which presses none.
 *
 * @see https://w3c.github.io/pointerevents/#the-button-property
 */
const PRIMARY = 0;
const MIDDLE = 1;
const SECONDARY = 2;
const PEN_BARREL = 2;
const PEN_ERASER = 5;

/**
 * The bit of each button in `buttons`, which says which buttons are down.
 *
 * @see https://w3c.github.io/pointerevents/#the-buttons-property
 */
const BUTTONS: Record<number, number> = {
	[PRIMARY]: 1,
	[MIDDLE]: 4,
	[SECONDARY]: 2,
	[PEN_ERASER]: 32,
};

const waitFor = (time: number) =>
	new Promise((resolve) => setTimeout(resolve, time));

describe("Given a press of a button other than the primary one", () => {
	let container = document.createElement("div");

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
	});

	const send = ({
		type,
		x = 0,
		identifier = 1,
		button,
	}: {
		type: "pointerdown" | "pointermove" | "pointerup";
		x?: number;
		identifier?: number;
		button: number;
	}) => {
		const event = new PointerEvent(type, {
			clientX: x,
			clientY: 0,
			pointerId: identifier,
			pointerType: button === PEN_ERASER ? "pen" : "mouse",
			button: type === "pointermove" ? -1 : button,
			buttons: type === "pointerup" ? 0 : BUTTONS[button],
			bubbles: true,
		});

		// @ts-expect-error
		event.x = x;
		// @ts-expect-error
		event.y = 0;

		container.dispatchEvent(event);
	};

	const press = (button: number, identifier = 1) => {
		send({ type: "pointerdown", button, identifier });
		send({ type: "pointerup", button, identifier });
	};

	/** A pan starts a task after it passes its threshold, so the steps wait. */
	const drag = async (button: number) => {
		send({ type: "pointerdown", button });
		await waitFor(5);
		send({ type: "pointermove", button, x: 50 });
		await waitFor(5);
		send({ type: "pointermove", button, x: 100 });
		await waitFor(5);
		send({ type: "pointerup", button, x: 100 });
	};

	it.each([
		["a right click", SECONDARY],
		["a middle click", MIDDLE],
		["a pen's eraser", PEN_ERASER],
	])("%s is not a tap", async (_, button) => {
		const recognizer = new TapRecognizer({ container });

		expect(await eventsFor(recognizer.events$, () => press(button))).toEqual(
			[],
		);
	});

	it("while a primary press is a tap", async () => {
		const recognizer = new TapRecognizer({ container });

		expect(
			await eventsFor(recognizer.events$, () => press(PRIMARY)),
		).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("does not count towards a multi tap", async () => {
		const recognizer = new TapRecognizer({
			container,
			options: { maxTaps: 2, multiTapThreshold: 5 },
		});

		const events = await eventsFor(recognizer.events$, () => {
			press(SECONDARY, 1);
			press(PRIMARY, 2);
		});

		expect(events).toMatchObject([{ type: "tap", taps: 1 }]);
	});

	it("a drag with it is not a pan", async () => {
		const recognizer = new PanRecognizer({ container });

		expect(await eventsFor(recognizer.events$, () => drag(SECONDARY))).toEqual(
			[],
		);
	});

	it("while a drag with the primary button is", async () => {
		const recognizer = new PanRecognizer({ container });

		const events = await eventsFor(recognizer.events$, () => drag(PRIMARY));

		expect(events.map(({ type }) => type)).toEqual([
			"panStart",
			"panMove",
			"panEnd",
		]);
	});
});

/**
 * While another button stays pressed, the browser sends a `pointermove`, not a
 * `pointerup`, for the release of the primary button.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
describe("Given a drag whose primary button is released while another button stays pressed", () => {
	it.each<[string, "mouse" | "pen", number, number]>([
		["the middle button of a mouse", "mouse", MIDDLE, 4],
		["the barrel button of a pen", "pen", PEN_BARREL, 2],
	])(
		"PanRecognizer ends the pan at that release, as at a pointerup, with %s pressed",
		async (_, pointerType, other, otherButtons) => {
			const container = createContainer();
			const recognizer = new PanRecognizer({ container });
			let release: PointerEvent | undefined;

			const events = await eventsFor(recognizer.events$, async () => {
				sendMouse(container, "pointerdown", { x: 100, y: 0 }, { pointerType });
				await waitFor(5);
				sendMouse(container, "pointermove", { x: 140, y: 0 }, { pointerType });
				await waitFor(5);
				sendMouse(
					container,
					"pointermove",
					{ x: 180, y: 0 },
					{ pointerType, button: other, buttons: 1 | otherButtons },
				);
				await waitFor(5);
				release = sendMouse(
					container,
					"pointermove",
					{ x: 220, y: 0 },
					{ pointerType, button: PRIMARY, buttons: otherButtons },
				);

				for (const x of [240, 260, 280, 300]) {
					await waitFor(5);
					sendMouse(
						container,
						"pointermove",
						{ x, y: 0 },
						{ pointerType, buttons: otherButtons },
					);
				}

				await waitFor(5);
				sendMouse(
					container,
					"pointerup",
					{ x: 300, y: 0 },
					{ pointerType, button: other },
				);
			});

			expect(events.map(({ type }) => type)).toEqual([
				"panStart",
				"panMove",
				"panEnd",
			]);
			expect(events[2]?.event).toBe(release);
			// the release has the coordinates of the pointer, as a pointerup has
			expect(events.map(({ deltaX }) => deltaX)).toEqual([0, 40, 80]);
			expect(events[2]?.velocityX).toBeGreaterThan(0);
		},
	);
});
