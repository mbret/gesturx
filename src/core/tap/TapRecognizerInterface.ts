import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface TapEvent extends RecognizerEvent {
	type: "tap";
	taps: number;
}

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
	 * Maximum number of taps allowed for the gesture. Going above will ignore the gesture.
	 * Going below will register a gesture with the number of taps.
	 *
	 * For example you can allow single and double tap only by setting `2` as value.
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

export interface TapRecognizerInterface
	extends Recognizer<TapRecognizerOptions, TapEvent> {
	events$: Observable<TapEvent>;

	update(options: RecognizerConfig<TapRecognizerOptions>): void;
}
