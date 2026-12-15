import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/** An event of `TapRecognizer`. */
export interface TapEvent extends RecognizerEvent {
	/** `tap`, the only event of a tap. */
	type: "tap";
	/** The number of presses of the gesture, from 1 to `maxTaps`. */
	taps: number;
}

/** The options of `TapRecognizer`. */
export interface TapRecognizerOptions {
	/**
	 * The time in ms to wait after a release for one more press. A longer time
	 * makes a multi tap easier, and delays every tap by as much.
	 *
	 * @default 300 with `maxTaps` of 2 or more, 0 otherwise
	 */
	interval?: number;

	/**
	 * The longest time in ms that a press can last. A press held longer
	 * cancels the gesture.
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
	 * The distance in px that a press can move from the first press, on each
	 * axis. A press that moves farther cancels the gesture. At 0, a press must
	 * not move.
	 *
	 * @default 10
	 */
	tolerance?: number;
}
