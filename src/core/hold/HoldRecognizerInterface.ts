import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface HoldEvent extends RecognizerEvent {
	type: "holdStart" | "holdEnd";
}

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

export interface HoldRecognizerInterface
	extends Recognizer<HoldRecognizerOptions, HoldEvent> {
	events$: Observable<HoldEvent>;

	update(options: RecognizerConfig<HoldRecognizerOptions>): void;
}
