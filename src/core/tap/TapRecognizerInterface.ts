import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/** An event of `TapRecognizer`. */
export interface TapEvent extends RecognizerEvent {
	/** `tap`, the only event of a tap. */
	type: "tap";
	/** The number of taps of the gesture, from 1 to `maxTaps`. */
	taps: number;
}

/** The options of `TapRecognizer`. */
export interface TapRecognizerOptions {
	/**
	 * The fingers of each tap. They all press before the first one releases. A
	 * tap with more or fewer fingers cancels the gesture.
	 *
	 * @default 1
	 */
	fingers?: number;

	/**
	 * The time in ms to wait after a tap for one more tap. A longer time makes
	 * a multi tap easier, and delays every tap by as much.
	 *
	 * @default 300 with `maxTaps` of 2 or more, 0 otherwise
	 */
	interval?: number;

	/**
	 * The longest time in ms that a tap can last, from the first press to the
	 * last release of its fingers. A longer tap cancels the gesture.
	 *
	 * @default 150
	 */
	maxPressTime?: number;

	/**
	 * The most taps in one gesture. A gesture with more taps is ignored. With
	 * 2, the recognizer emits a single tap and a double tap: read `taps`.
	 *
	 * @default 1
	 */
	maxTaps?: number;

	/**
	 * The distance in px that a finger can move from its press, on each axis.
	 * In the next taps, the distance counts from the closest press of the first
	 * tap. A finger that moves farther cancels the gesture. At 0, a finger must
	 * not move.
	 *
	 * @default 10
	 */
	tolerance?: number;
}
