import { onTestFinished } from "vitest";
import { commands, server } from "vitest/browser";
import type { Point } from "../../core/testing/index.ts";
import type { MouseStep, Timed, TouchStep, WheelStep } from "./commands.ts";

declare module "vitest/browser" {
	interface BrowserCommands {
		mouse: (steps: MouseStep[]) => Promise<void>;
		touch: (steps: TouchStep[]) => Promise<void>;
		ctrlWheel: (steps: WheelStep[]) => Promise<void>;
		trackpadPinch: (point: Point, scale: number) => Promise<number>;
	}
}

/**
 * Whether the tests can send touch input in this browser. Only Chromium can,
 * through the Chrome DevTools Protocol.
 */
export const hasTouch = server.browser === "chromium";

/** The pointer types that the tests can send in this browser. */
export const pointerTypes: ("mouse" | "touch")[] = hasTouch
	? ["mouse", "touch"]
	: ["mouse"];

/**
 * A container that covers the viewport, so that the input reaches it, or of
 * `size` at the top left of the viewport. It has the `touch-action: none` that
 * the README asks for. The test removes it at its end.
 */
export const createContainer = (size?: { width: number; height: number }) => {
	const container = document.createElement("div");

	container.style.position = "fixed";
	container.style.inset = "0";

	if (size) {
		container.style.right = "auto";
		container.style.bottom = "auto";
		container.style.width = `${size.width}px`;
		container.style.height = `${size.height}px`;
	}

	container.style.touchAction = "none";
	document.body.append(container);
	onTestFinished(() => container.remove());

	return container;
};

/** Plays real mouse input, in every browser. */
export const mouse = (steps: MouseStep[]) => commands.mouse(steps);

/** Plays real touch input, in Chromium only. */
export const touch = (steps: TouchStep[]) => commands.touch(steps);

/** Plays real `wheel` events with the Control key pressed, in every browser. */
export const ctrlWheel = (steps: WheelStep[]) => commands.ctrlWheel(steps);

/**
 * Whether the tests can send a real trackpad pinch in this browser. Only
 * Chromium can, through the Chrome DevTools Protocol.
 */
export const hasTrackpad = server.browser === "chromium";

/**
 * Plays a real trackpad pinch around `point`, in Chromium only. It resolves
 * with the scale of the page after the pinch: 1 if the page didn't zoom.
 */
export const trackpadPinch = (point: Point, scale: number) =>
	commands.trackpadPinch(point, scale);

/**
 * Presses the left button of the mouse, or a finger, at `press`, moves it
 * through `moves`, and releases it at `liftAt`, in ms after the press.
 */
export const drag = (
	pointerType: "mouse" | "touch",
	{
		press,
		moves = [],
		liftAt,
	}: { press: Point; moves?: Timed<Point>[]; liftAt: number },
) => {
	if (pointerType === "mouse") {
		return mouse([
			{ at: 0, type: "move", ...press },
			{ at: 0, type: "down" },
			...moves.map((move): MouseStep => ({ type: "move", ...move })),
			{ at: liftAt, type: "up" },
		]);
	}

	return touch([
		{ at: 0, type: "touchStart", points: [{ id: 1, ...press }] },
		...moves.map(
			({ at, ...point }): TouchStep => ({
				at,
				type: "touchMove",
				points: [{ id: 1, ...point }],
			}),
		),
		{ at: liftAt, type: "touchEnd", points: [] },
	]);
};
