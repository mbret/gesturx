import {
	buffer,
	debounceTime,
	exhaustMap,
	filter,
	first,
	ignoreElements,
	map,
	merge,
	type Observable,
	of,
	switchMap,
	takeUntil,
} from "rxjs";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
import { scanToRecognizerEvent } from "../recognizer/scanToRecognizerEvent.ts";
import { shareDelivered } from "../recognizer/updates.ts";
import { trackPointers } from "../utils/events.ts";
import { shareLatest } from "../utils/operators.ts";
import { filterNotEmpty } from "../utils/utils.ts";
import {
	takeWhenOutsideThreshold,
	takeWhenPressedTooLong,
} from "./operators.ts";
import type {
	TapEvent,
	TapRecognizerOptions,
} from "./TapRecognizerInterface.ts";

export type { TapEvent, TapRecognizerOptions };

/**
 * Recognizes a finger that presses and releases quickly, one or more times.
 * It emits `tap`, and `taps` counts the presses.
 *
 * @see https://github.com/mbret/gesturx#tap
 */
export class TapRecognizer extends Recognizer<TapRecognizerOptions, TapEvent> {
	public events$: Observable<TapEvent>;

	constructor(options?: RecognizerConfig<TapRecognizerOptions>) {
		super(options);

		this.events$ = this.container$.pipe(
			switchMap(() => {
				const activePointers$ = trackPointers(this.pointerRecord$).pipe(
					shareLatest(),
				);

				const hasMoreThanOneActivePointer$ = activePointers$.pipe(
					filter(({ pointers }) => pointers.length > 1),
				);

				/**
				 * Collects the presses until `interval` after a release that no
				 * press followed: a press still down is part of the taps.
				 */
				const bufferPointerDowns =
					(interval: number) => (stream: Observable<PointerEvent>) =>
						stream.pipe(
							buffer(
								merge(this.pointerDown$, this.pointerUp$).pipe(
									debounceTime(interval),
									filter((event) => event.type === "pointerup"),
								),
							),
							first(),
						);

				const tap$ = merge(
					this.pointerDown$,
					// follows the fingers from before the first press, so that hasMoreThanOneActivePointer$ counts each finger
					activePointers$.pipe(ignoreElements()),
				).pipe(
					exhaustMap((initialPointerEvent) => {
						const { options } = this.configSubject.getValue();
						const maxTaps = options?.maxTaps ?? 1;
						const interval = options?.interval ?? (maxTaps > 1 ? 300 : 0);

						const { maxPressTime = 150, tolerance = 10 } = options ?? {};

						const pointerDowns$ = merge(
							of(initialPointerEvent),
							this.pointerDown$,
						).pipe(shareLatest());

						const pointerDownsBuffered$ = pointerDowns$.pipe(
							bufferPointerDowns(interval),
						);

						/**
						 * Exit condition for `tolerance`
						 */
						const clickedTooFarFromOriginalTap$ = pointerDowns$.pipe(
							takeWhenOutsideThreshold({
								initialPointerEvent,
								pointerRecord$: this.pointerRecord$,
								tolerance,
							}),
						);

						/**
						 * Exit condition for `maxPressTime`
						 */
						const hasFingersPressedForTooLong$ = pointerDowns$.pipe(
							takeWhenPressedTooLong({
								pointerOff$: this.pointerOff$,
								timeout: maxPressTime,
							}),
						);

						const takeUntil$ = merge(
							this.failWithActive$.pipe(filter((active) => active)),
							// a pointercancel, a contextmenu or a missed release cancels the tap
							this.pointerOff$.pipe(filter(({ type }) => type !== "pointerup")),
							hasMoreThanOneActivePointer$,
							clickedTooFarFromOriginalTap$,
							hasFingersPressedForTooLong$,
						);

						return pointerDownsBuffered$.pipe(
							filterNotEmpty,
							filter((events) => events.length <= maxTaps),
							map((events) => {
								// the finger, where it last pressed: `taps` counts the presses
								const lastPress = events[events.length - 1] ?? events[0];

								return {
									type: "tap" as const,
									taps: events.length,
									latestActivePointers: [lastPress],
									event: lastPress,
								};
							}),
							scanToRecognizerEvent,
							takeUntil(takeUntil$),
						);
					}),
				);

				return tap$;
			}),
			shareDelivered(),
		);
	}

	public update(config: RecognizerConfig<TapRecognizerOptions>): void {
		super.update(config);
	}
}
