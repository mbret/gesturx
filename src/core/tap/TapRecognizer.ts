import {
	EMPTY,
	exhaustMap,
	filter,
	type Observable,
	switchMap,
	takeUntil,
} from "rxjs";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
import { scanToRecognizerEvent } from "../recognizer/scanToRecognizerEvent.ts";
import { shareDelivered } from "../recognizer/updates.ts";
import { trackPointers } from "../utils/events.ts";
import { shareLatest } from "../utils/operators.ts";
import { followTaps } from "./followTaps.ts";
import type {
	TapEvent,
	TapRecognizerOptions,
} from "./TapRecognizerInterface.ts";

export type { TapEvent, TapRecognizerOptions };

/**
 * Recognizes fingers that press and release quickly, one or more times. It
 * emits `tap`, and `taps` counts the taps.
 *
 * @see https://github.com/mbret/gesturx#tap
 */
export class TapRecognizer extends Recognizer<TapRecognizerOptions, TapEvent> {
	public events$: Observable<TapEvent>;

	constructor(options?: RecognizerConfig<TapRecognizerOptions>) {
		super(options);

		this.events$ = this.container$.pipe(
			switchMap(() => {
				const trackPointers$ = trackPointers(this.pointerRecord$).pipe(
					shareLatest(),
				);

				return trackPointers$.pipe(
					// trackPointers$ replays the press that begins the taps
					exhaustMap(({ kind, pointers }) => {
						// the fingers of taps that failed begin no other taps until they all release
						if (kind !== "press" || pointers.length > 1) {
							return EMPTY;
						}

						const {
							fingers = 1,
							maxTaps = 1,
							interval = maxTaps > 1 ? 300 : 0,
							maxPressTime = 150,
							tolerance = 10,
						} = this.configSubject.getValue().options ?? {};

						return followTaps(trackPointers$, {
							fingers: Math.max(1, fingers),
							maxTaps,
							interval,
							maxPressTime,
							tolerance,
						}).pipe(
							scanToRecognizerEvent,
							takeUntil(this.failWithActive$.pipe(filter((active) => active))),
						);
					}),
				);
			}),
			shareDelivered(),
		);
	}
}
