import { filter, map, type Observable } from "rxjs";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
} from "../recognizer/Recognizer.ts";
import type {
	HoldEvent,
	HoldRecognizerOptions,
} from "./HoldRecognizerInterface.ts";

export type { HoldEvent, HoldRecognizerOptions };

/**
 * Recognizes fingers that stay pressed. It emits `holdStart` when they stay
 * pressed for `delay`, and `holdEnd` at their release.
 *
 * @see https://github.com/mbret/gesturx#hold
 */
export class HoldRecognizer extends Recognizer<
	HoldRecognizerOptions,
	HoldEvent
> {
	public events$: Observable<HoldEvent>;

	constructor(config?: RecognizerConfig<HoldRecognizerOptions>) {
		super(config);

		this.events$ = this.pan$.pipe(
			// moving doesn't end a hold, and a hold has no move events
			filter((event) => event.type !== "move"),
			map(({ type, ...event }) => ({
				...event,
				type: type === "start" ? ("holdStart" as const) : ("holdEnd" as const),
			})),
			this.reportFingers((event) => event.type === "holdEnd"),
		);
	}

	protected override gestureSettings(
		options: HoldRecognizerOptions = {},
	): GestureSettings {
		return { delay: 500, ...options };
	}
}
