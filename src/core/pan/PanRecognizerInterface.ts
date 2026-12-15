import type { Observable } from "rxjs";
import type { Direction } from "../recognizer/direction.ts";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface PanEvent extends RecognizerEvent {
	type: "panStart" | "panMove" | "panEnd";
}

export interface PanRecognizerOptions {
	/**
	 * @default 15
	 */
	posThreshold?: number;
	delay?: number;
	numInputs?: number;
	/**
	 * The direction in which a finger must move to start the pan. With
	 * `"horizontal"`, the pan starts only if a finger passes `posThreshold` on
	 * the x axis before the y axis. Else the pan ignores the press until fewer
	 * than `numInputs` fingers stay pressed. `"vertical"` does the same on the
	 * y axis. If a finger passes `posThreshold` on both axes in one move, the
	 * axis on which it moved farther counts, and the next move decides if it
	 * moved as far on both. The direction only decides whether the pan starts:
	 * `deltaX` and `deltaY` still follow both axes.
	 *
	 * @default "all"
	 */
	direction?: Direction;
}

export interface PanRecognizerInterface
	extends Recognizer<PanRecognizerOptions, PanEvent> {
	events$: Observable<PanEvent>;

	update(options: RecognizerConfig<PanRecognizerOptions>): void;
}
