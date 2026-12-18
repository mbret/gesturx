import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/** An event of `HoldRecognizer`. */
export interface HoldEvent extends RecognizerEvent {
	/** `holdStart` when the hold starts, and `holdEnd` when it ends. */
	type: "holdStart" | "holdEnd";
}

/** The options of `HoldRecognizer`. */
export interface HoldRecognizerOptions {
	/**
	 * The distance that a finger moves before the hold starts, in px.
	 *
	 * @default 0
	 */
	threshold?: number;
	/**
	 * The time in ms that the fingers stay pressed before the hold starts. It
	 * counts from the press, or from the threshold when `threshold` is set.
	 * A release in that time cancels the hold. Moving doesn't cancel it. At 0,
	 * the hold starts at the press.
	 *
	 * @default 500
	 */
	delay?: number;
	/**
	 * The fingers that the hold needs. The hold ends when fewer fingers stay
	 * pressed.
	 *
	 * @default 1
	 */
	fingers?: number;
}
