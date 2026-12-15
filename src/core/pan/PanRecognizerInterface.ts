import type { Observable } from "rxjs";
import type { Direction } from "../recognizer/direction.ts";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

export interface PanEvent extends RecognizerEvent {
	type: "panStart" | "panMove" | "panEnd";
}

export interface PanRecognizerOptions {
	/**
	 * The distance that a finger moves before the pan starts, in px.
	 *
	 * @default 15
	 */
	threshold?: number;
	/**
	 * The time to wait after the threshold before the pan starts, in ms. A
	 * release in that time cancels the pan.
	 *
	 * @default 0
	 */
	delay?: number;
	/**
	 * The fingers that the pan needs. The pan ends when fewer fingers stay
	 * pressed.
	 *
	 * @default 1
	 */
	fingers?: number;
	/**
	 * The direction in which a finger must move to start the pan. With
	 * `"horizontal"`, the pan starts only if a finger passes `threshold` on
	 * the x axis before the y axis. Else the pan ignores the press until fewer
	 * than `fingers` fingers stay pressed. `"vertical"` does the same on the
	 * y axis. If a finger passes `threshold` on both axes in one move, the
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
