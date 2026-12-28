/// <reference types="@vitest/browser-playwright" />

import type { BrowserCommand, BrowserCommandContext } from "vitest/node";
import type { Point } from "../../core/testing/index.ts";

/** A step of a gesture, `at` ms after the first step. */
export type Timed<T> = T & { at: number };

export type MouseStep = Timed<
	| ({ type: "move" } & Point)
	| { type: "down" | "up"; button?: "left" | "middle" | "right" }
>;

/**
 * A step for the CDP `Input.dispatchTouchEvent` command. `points` are the
 * fingers on the screen after the event. For a `touchEnd`, they are the fingers
 * that release, or none for all of them. A `touchCancel` lists none.
 *
 * @see https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchTouchEvent
 */
export type TouchStep = Timed<{
	type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel";
	points: (Point & { id: number })[];
}>;

/**
 * Maps a point of the test iframe to the page, which receives the input. The
 * iframe moves and scales when the browser runs with a UI.
 */
const toPage = async (context: BrowserCommandContext) => {
	const iframe = await (await context.frame()).frameElement();
	const box = await iframe.boundingBox();
	const width = await iframe.evaluate(
		(element: HTMLIFrameElement) => element.offsetWidth,
	);

	if (!box) throw new Error("The test iframe is not visible");

	const scale = box.width / width;

	return ({ x, y }: Point): Point => ({
		x: box.x + x * scale,
		y: box.y + y * scale,
	});
};

/**
 * Runs `step` for each step. Before a step, it waits the time between its `at`
 * and the `at` of the previous step, from when the browser took the previous
 * step. So the steps reach the page at least as far apart as their times, and
 * the delays of the browser add up. The time runs in Node, so it goes on when
 * the browser holds back the timers of the page.
 */
const play = async <T extends { at: number }>(
	steps: T[],
	step: (step: T) => Promise<unknown>,
) => {
	let previous = 0;

	for (const next of steps) {
		const wait = next.at - previous;

		if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

		await step(next);
		previous = next.at;
	}
};

/**
 * Plays real mouse input, from Playwright, in every browser. If a step fails,
 * it releases the buttons, so that the next test starts with none pressed.
 */
export const mouse: BrowserCommand<[steps: MouseStep[]]> = async (
	context,
	steps,
) => {
	const map = await toPage(context);
	const { mouse } = context.page;

	try {
		await play(steps, (step) => {
			if (step.type !== "move")
				return mouse[step.type]({ button: step.button });

			const { x, y } = map(step);

			return mouse.move(x, y);
		});
	} catch (error) {
		for (const button of ["left", "middle", "right"] as const) {
			await mouse.up({ button }).catch(() => {});
		}

		throw error;
	}
};

/**
 * Plays real touch input, from the Chrome DevTools Protocol. Playwright has
 * no API for a finger that stays pressed or moves, so only Chromium has it.
 * If a step fails, it cancels the touch, so that the next test starts with no
 * finger down.
 */
export const touch: BrowserCommand<[steps: TouchStep[]]> = async (
	context,
	steps,
) => {
	const map = await toPage(context);
	const session = await context.page.context().newCDPSession(context.page);

	try {
		await play(steps, ({ type, points }) =>
			session.send("Input.dispatchTouchEvent", {
				type,
				touchPoints: points.map(({ id, ...point }) => ({ id, ...map(point) })),
			}),
		);
	} catch (error) {
		await session
			.send("Input.dispatchTouchEvent", {
				type: "touchCancel",
				touchPoints: [],
			})
			.catch(() => {});

		throw error;
	} finally {
		await session.detach();
	}
};

/** A `wheel` event with the cursor at its point. */
export type WheelStep = Timed<Point & { deltaY: number }>;

/**
 * Plays real `wheel` events with the Control key pressed, from Playwright, in
 * every browser, as a mouse wheel turned with Ctrl. It releases the key at
 * the end, also if a step fails.
 */
export const ctrlWheel: BrowserCommand<[steps: WheelStep[]]> = async (
	context,
	steps,
) => {
	const map = await toPage(context);
	const { keyboard, mouse } = context.page;

	await keyboard.down("Control");

	try {
		await play(steps, async (step) => {
			const { x, y } = map(step);

			await mouse.move(x, y);
			await mouse.wheel(0, step.deltaY);
		});
	} finally {
		await keyboard.up("Control");
	}
};

/**
 * Plays a real trackpad pinch around `point` that scales by `scale`, from the
 * Chrome DevTools Protocol, so only Chromium has it. It returns the scale of
 * the visual viewport of the page after the pinch: 1 if the page didn't zoom.
 *
 * @see https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-synthesizePinchGesture
 */
export const trackpadPinch: BrowserCommand<
	[point: Point, scale: number]
> = async (context, point, scale) => {
	const map = await toPage(context);
	const session = await context.page.context().newCDPSession(context.page);

	try {
		await session.send("Input.synthesizePinchGesture", {
			...map(point),
			scaleFactor: scale,
			gestureSourceType: "mouse",
		});
	} finally {
		await session.detach();
	}

	return context.page.evaluate(() => window.visualViewport?.scale ?? 1);
};
