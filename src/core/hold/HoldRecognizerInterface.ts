import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface HoldEvent extends RecognizerEvent {
	type: "holdStart" | "holdEnd";
}

export interface HoldRecognizerOptions {
	posThreshold?: number;
	/**
	 * The time in ms that the fingers stay pressed before the hold starts. It
	 * counts from the press, or from the threshold when `posThreshold` is set.
	 * A release in that time cancels the hold. Moving doesn't cancel it. At 0,
	 * the hold starts at the press.
	 *
	 * @default 500
	 */
	delay?: number;
	numInputs?: number;
}

export interface HoldRecognizerInterface
	extends Recognizer<HoldRecognizerOptions, HoldEvent> {
	events$: Observable<HoldEvent>;

	update(options: RecognizerConfig<HoldRecognizerOptions>): void;
}
