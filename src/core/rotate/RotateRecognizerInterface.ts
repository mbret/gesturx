import type { Observable } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface RotateEvent extends RecognizerEvent {
	type: "rotateMove" | "rotateStart" | "rotateEnd";
	/**
	 * The angle that the fingers turned since the start, in degrees: the
	 * `pointersAngle` of the event. A positive angle is clockwise.
	 */
	angle: number;
	/** The angle that the fingers turned since the previous event, in degrees. */
	deltaAngle: number;
}

export interface RotateRecognizerOptions {
	/**
	 * @default 15
	 */
	posThreshold?: number;
	/**
	 * Minimum fingers required to trigger.
	 *
	 * A value lower than 2 will not work
	 *
	 * @default 2
	 */
	numInputs?: number;
}

export interface RotateRecognizerInterface
	extends Recognizer<RotateRecognizerOptions, RotateEvent> {
	events$: Observable<RotateEvent>;

	update(options: RecognizerConfig<RotateRecognizerOptions>): void;
}
