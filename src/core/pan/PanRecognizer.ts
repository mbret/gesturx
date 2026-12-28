import { map, type Observable } from "rxjs";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
} from "../recognizer/Recognizer.ts";
import type {
	PanEvent,
	PanRecognizerOptions,
} from "./PanRecognizerInterface.ts";

export type { PanEvent, PanRecognizerOptions };

const panTypes = {
	start: "panStart",
	move: "panMove",
	end: "panEnd",
} as const satisfies Record<string, PanEvent["type"]>;

/**
 * Recognizes fingers that press and move. It emits `panStart`, then
 * `panMove` at each move, then `panEnd`.
 *
 * @see https://github.com/mbret/gesturx#pan
 */
export class PanRecognizer extends Recognizer<PanRecognizerOptions, PanEvent> {
	public events$: Observable<PanEvent>;

	constructor(config?: RecognizerConfig<PanRecognizerOptions>) {
		super(config);

		this.events$ = this.pan$.pipe(
			map(({ type, ...event }) => ({ ...event, type: panTypes[type] })),
			this.reportFingers((event) => event.type === "panEnd"),
		);
	}

	protected override gestureSettings(
		options: PanRecognizerOptions = {},
	): GestureSettings {
		return { threshold: 15, ...options };
	}
}
