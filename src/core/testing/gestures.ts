import { WHEEL_PAUSE } from "../pinch/wheelPause.ts";
import {
	type Point,
	type PointerEventType,
	type PointerType,
	sendPointer,
} from "./sendPointer.ts";
import { sendWheel } from "./sendWheel.ts";

/** The time between two moves, as on a screen that refreshes at 60 Hz. */
const FRAME_TIME = 16;

/**
 * The time that the fingers stay still before their release, when they stop.
 * After 40 ms without a move, the recognizers count the fingers as stopped,
 * so the fingers release without speed.
 */
const STOP_TIME = 50;

/**
 * The largest turn of a step of a rotation, in degrees. The fingers of a step
 * move one after the other, and the recognizers tell the whole turns apart
 * from the angle at the previous event. So the fingers must turn less than
 * half a turn between two events.
 */
const MAX_STEP_ANGLE = 90;

/** Fingers, which stand on a circle around their center. */
export interface Fingers {
	/**
	 * The number of fingers.
	 *
	 * @default 2 for a pinch and a rotation, else 1
	 */
	fingers?: number;
	/**
	 * The distance from each finger to their center, in px, with 2 fingers or
	 * more. The first finger stands on the right of the center, and the others
	 * follow it clockwise, at equal angles.
	 *
	 * @default 50
	 */
	radius?: number;
}

/** Fingers, or a mouse or a pen, which has one pointer only. */
export type Pointers =
	| (Fingers & {
			/**
			 * The type of the pointers: `"touch"` for fingers.
			 *
			 * @default "touch"
			 */
			pointerType?: "touch";
	  })
	| {
			/** The type of the pointer: a mouse or a pen, which has one pointer. */
			pointerType: "mouse" | "pen";
			/** A mouse or a pen is one finger. */
			fingers?: 1;
			/** A mouse or a pen has no fingers around a center. */
			radius?: never;
	  };

/** The options of `move()`. */
export interface MoveOptions {
	/**
	 * Where the pointers stand at `progress`, from 0 at the press to 1 at the
	 * release. Give the same number of points at each progress: one for each
	 * finger, or one for a mouse or a pen.
	 */
	path: (progress: number) => Point[];
	/**
	 * The time of the move, in ms.
	 *
	 * @default 300
	 */
	duration?: number;
	/**
	 * Whether the pointers stop for 50 ms before their release. Then they
	 * release without speed. Else they release as they move.
	 *
	 * @default true
	 */
	stop?: boolean;
	/**
	 * The type of the pointers. A mouse or a pen has one pointer.
	 *
	 * @default "touch"
	 */
	pointerType?: PointerType;
}

/** The options of `tap()`. */
export type TapOptions = Pointers & {
	/**
	 * The center of the fingers.
	 *
	 * @default the center of the element
	 */
	at?: Point;
	/**
	 * The number of taps.
	 *
	 * @default 1
	 */
	taps?: number;
	/**
	 * The time that the fingers stay pressed in each tap, in ms.
	 *
	 * @default 50
	 */
	pressTime?: number;
	/**
	 * The time from a release to the next press, in ms.
	 *
	 * @default 50
	 */
	interval?: number;
};

/** The options of `hold()`. */
export type HoldOptions = Pointers & {
	/**
	 * The center of the fingers.
	 *
	 * @default the center of the element
	 */
	at?: Point;
	/**
	 * The time that the fingers stay pressed, in ms.
	 *
	 * @default 600
	 */
	duration?: number;
};

/** The options of `pan()`. */
export type PanOptions = Pointers & {
	/**
	 * Where the center of the fingers starts.
	 *
	 * @default the center of the element
	 */
	from?: Point;
	/** Where the center of the fingers ends. */
	to: Point;
	/**
	 * The time of the move, in ms.
	 *
	 * @default 300
	 */
	duration?: number;
};

/** The options of `swipe()`. */
export type SwipeOptions = Pointers & {
	/**
	 * Where the center of the fingers starts.
	 *
	 * @default the center of the element
	 */
	from?: Point;
	/** Where the center of the fingers ends. */
	to: Point;
	/**
	 * The speed of the fingers along the move, in px/ms.
	 *
	 * @default 2
	 */
	velocity?: number;
};

/** The options of `pinch()`. */
export type PinchOptions = Fingers & {
	/**
	 * The center of the fingers.
	 *
	 * @default the center of the element
	 */
	at?: Point;
	/**
	 * The distance between the fingers at the end, divided by the one at the
	 * start.
	 */
	scale: number;
	/**
	 * The time of the move, in ms.
	 *
	 * @default 300
	 */
	duration?: number;
};

/** The options of `rotate()`. */
export type RotateOptions = Fingers & {
	/**
	 * The center of the fingers.
	 *
	 * @default the center of the element
	 */
	at?: Point;
	/**
	 * The angle that the fingers turn around their center, in degrees. A
	 * positive angle is clockwise.
	 */
	rotation: number;
	/**
	 * The time of the move, in ms.
	 *
	 * @default 300
	 */
	duration?: number;
};

/** The options of `trackpadPinch()`. */
export interface TrackpadPinchOptions {
	/**
	 * Where the cursor stands.
	 *
	 * @default the center of the element
	 */
	at?: Point;
	/** The scale at the end: the product of the scales of the events. */
	scale: number;
	/**
	 * The time from the touch of the fingers to the last event, in ms.
	 *
	 * @default 300
	 */
	duration?: number;
}

/** The options of `setupGestures()`. */
export interface SetupGesturesOptions {
	/**
	 * Lets `ms` pass between two steps of a gesture. By default, it waits with
	 * `setTimeout`. With fake timers, give the function that advances them, as
	 * `vi.advanceTimersByTimeAsync`. Else a gesture waits forever.
	 */
	advanceTimers?: (ms: number) => unknown;
}

/**
 * The gestures of a user. Each gesture presses its pointers on the element.
 * It resolves after their release, and after the timers of 0 ms that their
 * last event started. The pointers move one step about every 16 ms. A
 * gesture rejects with a `RangeError` if an option is out of its range, as a
 * negative duration.
 */
export interface Gestures {
	/** The fingers press and release together, `taps` times. */
	tap(element: Element, options?: TapOptions): Promise<void>;
	/** The fingers press, and release after `duration`, without a move. */
	hold(element: Element, options?: HoldOptions): Promise<void>;
	/**
	 * The fingers press at `from`, move to `to` at an even speed in
	 * `duration`, stop for 50 ms, and release. They release without speed, so
	 * they make no swipe.
	 */
	pan(element: Element, options: PanOptions): Promise<void>;
	/**
	 * The fingers press at `from`, move to `to` at `velocity`, and release as
	 * they move.
	 */
	swipe(element: Element, options: SwipeOptions): Promise<void>;
	/**
	 * The fingers press around `at`, move apart or closer until their distance
	 * is `scale` times the one at the start, stop for 50 ms, and release.
	 */
	pinch(element: Element, options: PinchOptions): Promise<void>;
	/**
	 * The fingers press around `at`, turn around it by `rotation` degrees,
	 * stop for 50 ms, and release.
	 */
	rotate(element: Element, options: RotateOptions): Promise<void>;
	/**
	 * The fingers pinch on a trackpad, with the cursor at `at`. As in
	 * Chromium, the trackpad sends a `wheel` event with `ctrlKey` at each step,
	 * and their scales multiply to `scale`. It resolves 150 ms after the last
	 * event, once the trackpad pinch ends.
	 */
	trackpadPinch(element: Element, options: TrackpadPinchOptions): Promise<void>;
	/**
	 * The pointers press at `path(0)`, move through `path` in `duration`, and
	 * release at `path(1)`. The other gestures are moves of this kind. Use it
	 * for a gesture of your own, as a finger that stays while another one
	 * moves.
	 */
	move(element: Element, options: MoveOptions): Promise<void>;
}

const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Throws a `RangeError` with `message` unless `valid`. */
const check = (valid: boolean, message: string) => {
	if (!valid) {
		throw new RangeError(message);
	}
};

const checkTime = (name: string, ms: number) =>
	check(ms >= 0, `${name} must be 0 or more, not ${ms}`);

const checkCount = (name: string, count: number) =>
	check(
		Number.isInteger(count) && count >= 1,
		`${name} must be a whole number of 1 or more, not ${count}`,
	);

const centerOf = (element: Element): Point => {
	const { left, top, width, height } = element.getBoundingClientRect();

	return { x: left + width / 2, y: top + height / 2 };
};

/**
 * `Math.cos` or `Math.sin` of an angle, with 0 for the rounding error that
 * they give instead, as `Math.sin(Math.PI)` does. Else the finger on the left
 * of the center would be 1e-15 px below it.
 */
const withoutRoundingError = (value: number) =>
	Math.abs(value) < 1e-12 ? 0 : value;

/**
 * Where `fingers` stand around `center`, as `Fingers` says, after they turned
 * by `angle` degrees. One finger stands on the center.
 */
const fingersAround = (
	center: Point,
	{ fingers, radius }: Required<Fingers>,
	angle = 0,
): Point[] =>
	fingers === 1
		? [center]
		: Array.from({ length: fingers }, (_, index) => {
				const radians = ((angle + (360 * index) / fingers) * Math.PI) / 180;

				return {
					x: center.x + radius * withoutRoundingError(Math.cos(radians)),
					y: center.y + radius * withoutRoundingError(Math.sin(radians)),
				};
			});

const between = (from: Point, to: Point, progress: number): Point => ({
	x: from.x + (to.x - from.x) * progress,
	y: from.y + (to.y - from.y) * progress,
});

/**
 * The fingers of `options`, with `fingers` by default, or the one pointer of
 * a mouse or a pen.
 */
const fingersOf = (options: Pointers, fingers = 1): Required<Fingers> => {
	const pointers =
		options.pointerType === "mouse" || options.pointerType === "pen"
			? 1
			: (options.fingers ?? fingers);
	const radius = options.radius ?? 50;

	checkCount("fingers", pointers);
	check(radius > 0, `radius must be more than 0, not ${radius}`);

	return { fingers: pointers, radius };
};

/**
 * Returns the gestures of a user. Give `advanceTimers` to use them with fake
 * timers.
 */
export const setupGestures = ({
	advanceTimers = sleep,
}: SetupGesturesOptions = {}): Gestures => {
	/** Lets `ms` pass: the next step comes in a task of its own, as in a browser. */
	const wait = async (ms: number) => {
		await advanceTimers(ms);
	};

	/** Dispatches `type` for each pointer, at its point in `points`. */
	const sendAll = (
		element: Element,
		type: PointerEventType,
		points: Point[],
		pointerType: PointerType,
	) => {
		points.forEach((point, index) => {
			sendPointer(element, type, point, { pointerType, pointerId: index + 1 });
		});
	};

	/**
	 * A `move`, in one step a frame, and in `steps` at least, so that each
	 * step stays small.
	 */
	const moveInSteps = async (
		element: Element,
		{ path, duration = 300, stop = true, pointerType = "touch" }: MoveOptions,
		steps = 1,
	) => {
		const start = path(0);

		checkTime("duration", duration);
		check(
			start.length >= 1,
			`path must give a point for each pointer, not ${start.length}`,
		);
		check(
			pointerType === "touch" || start.length === 1,
			`a ${pointerType} has one pointer, not ${start.length}`,
		);

		const count = Math.max(steps, Math.round(duration / FRAME_TIME), 1);
		// in whole ms, as timers count them, so that the steps last `duration` in all
		const timeOf = (step: number) => Math.round((duration * step) / count);

		sendAll(element, "pointerdown", start, pointerType);

		for (let step = 1; step <= count; step++) {
			await wait(timeOf(step) - timeOf(step - 1));
			sendAll(element, "pointermove", path(step / count), pointerType);
		}

		await wait(stop ? STOP_TIME : 0);
		sendAll(element, "pointerup", path(1), pointerType);
		await wait(0);
	};

	return {
		tap: async (element, options = {}) => {
			const {
				at = centerOf(element),
				taps = 1,
				pressTime = 50,
				interval = 50,
				pointerType = "touch",
			} = options;
			const points = fingersAround(at, fingersOf(options));

			checkCount("taps", taps);
			checkTime("pressTime", pressTime);
			checkTime("interval", interval);

			for (let tap = 1; tap <= taps; tap++) {
				sendAll(element, "pointerdown", points, pointerType);
				await wait(pressTime);
				sendAll(element, "pointerup", points, pointerType);
				await wait(tap < taps ? interval : 0);
			}
		},

		hold: async (element, options = {}) => {
			const { at = centerOf(element), duration = 600 } = options;
			const points = fingersAround(at, fingersOf(options));
			const pointerType = options.pointerType ?? "touch";

			checkTime("duration", duration);

			sendAll(element, "pointerdown", points, pointerType);
			await wait(duration);
			sendAll(element, "pointerup", points, pointerType);
			await wait(0);
		},

		pan: async (element, options) => {
			const { from = centerOf(element), to, duration } = options;
			const fingers = fingersOf(options);

			await moveInSteps(element, {
				path: (progress) => fingersAround(between(from, to, progress), fingers),
				duration,
				pointerType: options.pointerType,
			});
		},

		swipe: async (element, options) => {
			const { from = centerOf(element), to, velocity = 2 } = options;
			const fingers = fingersOf(options);

			check(velocity > 0, `velocity must be more than 0, not ${velocity}`);

			await moveInSteps(element, {
				path: (progress) => fingersAround(between(from, to, progress), fingers),
				duration: Math.hypot(to.x - from.x, to.y - from.y) / velocity,
				stop: false,
				pointerType: options.pointerType,
			});
		},

		pinch: async (element, options) => {
			const { at = centerOf(element), scale, duration } = options;
			const { fingers, radius } = fingersOf(options, 2);

			check(scale > 0, `scale must be more than 0, not ${scale}`);

			await moveInSteps(element, {
				path: (progress) =>
					fingersAround(at, {
						fingers,
						radius: radius * (1 + (scale - 1) * progress),
					}),
				duration,
			});
		},

		rotate: async (element, options) => {
			const { at = centerOf(element), rotation, duration } = options;
			const fingers = fingersOf(options, 2);

			await moveInSteps(
				element,
				{
					path: (progress) => fingersAround(at, fingers, rotation * progress),
					duration,
				},
				Math.ceil(Math.abs(rotation) / MAX_STEP_ANGLE),
			);
		},

		trackpadPinch: async (
			element,
			{ at = centerOf(element), scale, duration = 300 },
		) => {
			checkTime("duration", duration);
			check(scale > 0, `scale must be more than 0, not ${scale}`);

			const count = Math.max(Math.round(duration / FRAME_TIME), 1);
			const timeOf = (step: number) => Math.round((duration * step) / count);
			// Chromium sends a pinch that scales by `s` as a `deltaY` of `-100 * ln(s)` px
			const deltaY = (-100 * Math.log(scale)) / count;

			// the fingers touch at 0, and send no event before they move
			for (let step = 1; step <= count; step++) {
				await wait(timeOf(step) - timeOf(step - 1));
				sendWheel(element, at, { deltaY });
			}

			await wait(WHEEL_PAUSE);
		},

		move: (element, options) => moveInSteps(element, options),
	};
};
