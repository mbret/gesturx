import {
	distinctUntilChanged,
	EMPTY,
	exhaustAll,
	exhaustMap,
	filter,
	fromEvent,
	map,
	merge,
	type Observable,
	share,
	skip,
	startWith,
	switchMap,
	takeWhile,
	tap,
} from "rxjs";
import { applyFailWith } from "../recognizer/applyFailWith.ts";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
} from "../recognizer/Recognizer.ts";
import { scanToRecognizerEvent } from "../recognizer/scanToRecognizerEvent.ts";
import { followWheel } from "./followWheel.ts";
import type {
	PinchEvent,
	PinchRecognizerOptions,
} from "./PinchRecognizerInterface.ts";
import { scanPanEventToPinchEvent } from "./scanPanEventToPinchEvent.ts";
import { scanWheelEventToPinchEvent } from "./scanWheelEventToPinchEvent.ts";

export type {
	PinchEvent,
	PinchRecognizerOptions,
} from "./PinchRecognizerInterface.ts";

/**
 * Recognizes two or more fingers that move closer or apart, and a trackpad
 * pinch. It emits `pinchStart`, `pinchMove` and `pinchEnd`.
 *
 * @see https://github.com/mbret/gesturx#pinch
 */
export class PinchRecognizer extends Recognizer<
	PinchRecognizerOptions,
	PinchEvent
> {
	public events$: Observable<PinchEvent>;

	constructor(config?: RecognizerConfig<PinchRecognizerOptions>) {
		super(config);

		/** Each gesture of `gesture$`, from its start event to its end event. */
		const gesturesOf = <T extends { type: string }>(gesture$: Observable<T>) =>
			gesture$.pipe(
				filter((event) => event.type === "start"),
				map((start) =>
					gesture$.pipe(
						startWith(start),
						takeWhile((event) => event.type !== "end", true),
					),
				),
			);

		const fingerPinches$ = gesturesOf(this.pan$).pipe(
			map((gesture$) => gesture$.pipe(scanPanEventToPinchEvent)),
		);

		/** The element whose wheel events pinch: the container, or none if the `wheel` option is off. */
		const wheelTarget$ = this.configSubject.pipe(
			map(({ container, options }) =>
				options?.wheel === false ? null : container,
			),
			distinctUntilChanged(),
		);

		const wheel$ = wheelTarget$.pipe(
			switchMap((target) =>
				target
					? // not passive, so that preventing it stops the zoom of the page
						fromEvent<WheelEvent>(target, "wheel", { passive: false })
					: EMPTY,
			),
			filter((event) => event.ctrlKey),
			/**
			 * All of them, also when no pinch follows: Chromium lets a page stop
			 * the zoom of a trackpad pinch only if the page prevents its first event.
			 */
			tap((event) => event.preventDefault()),
			share(),
		);

		const wheelGesture$ = wheel$.pipe(
			exhaustMap((firstEvent) =>
				followWheel(firstEvent, wheel$, wheelTarget$.pipe(skip(1))).pipe(
					scanToRecognizerEvent,
					// pan$ applies failWith to the fingers, and keeps failWithActive$ subscribed
					applyFailWith(this.failWithActive$),
				),
			),
			share(),
		);

		const wheelPinches$ = gesturesOf(wheelGesture$).pipe(
			map((gesture$) => gesture$.pipe(scanWheelEventToPinchEvent)),
		);

		this.events$ = merge(fingerPinches$, wheelPinches$).pipe(
			// one pinch at a time: the fingers and a wheel don't pinch together
			exhaustAll(),
			this.reportFingers((event) => event.type === "pinchEnd"),
		);
	}

	protected override gestureSettings({
		fingers = 2,
		threshold,
	}: PinchRecognizerOptions = {}): GestureSettings {
		return { fingers: Math.max(2, fingers), threshold };
	}
}
