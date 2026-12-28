import { type Observable, scan } from "rxjs";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
	type RecognizerPanEvent,
} from "../recognizer/Recognizer.ts";
import type {
	RotateEvent,
	RotateRecognizerOptions,
} from "./RotateRecognizerInterface.ts";

export type { RotateEvent, RotateRecognizerOptions };

const rotateTypes = {
	start: "rotateStart",
	move: "rotateMove",
	end: "rotateEnd",
} as const satisfies Record<string, RotateEvent["type"]>;

/**
 * Recognizes two or more fingers that turn around their center. It emits
 * `rotateStart`, `rotateMove` and `rotateEnd`.
 *
 * @see https://github.com/mbret/gesturx#rotate
 */
export class RotateRecognizer extends Recognizer<
	RotateRecognizerOptions,
	RotateEvent
> {
	public events$: Observable<RotateEvent>;

	constructor(config?: RecognizerConfig<RotateRecognizerOptions>) {
		super(config);

		this.events$ = this.pan$.pipe(
			scan<RecognizerPanEvent, RotateEvent, undefined>(
				(previous, { type, ...event }) => ({
					...event,
					type: rotateTypes[type],
					stepRotation:
						type === "start" || !previous
							? 0
							: event.rotation - previous.rotation,
				}),
				undefined,
			),
			this.reportFingers((event) => event.type === "rotateEnd"),
		);
	}

	protected override gestureSettings({
		fingers = 2,
		threshold = 15,
	}: RotateRecognizerOptions = {}): GestureSettings {
		return { fingers: Math.max(2, fingers), threshold };
	}
}
