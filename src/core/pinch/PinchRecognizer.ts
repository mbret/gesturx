import {
	concat,
	defer,
	distinctUntilChanged,
	EMPTY,
	exhaustAll,
	exhaustMap,
	filter,
	first,
	fromEvent,
	map,
	merge,
	type Observable,
	of,
	share,
	skip,
	startWith,
	switchMap,
	takeUntil,
	takeWhile,
	tap,
	withLatestFrom,
} from "rxjs";
import { failWithEnd } from "../recognizer/failWithEnd.ts";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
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
		super(config, {
			threshold: config?.options?.threshold,
			fingers: 2,
		});

		/**
		 * The starts of the gestures of `gesture$` while no `failWith` source
		 * runs. A gesture that starts while one runs is dropped.
		 */
		const startsOf = <T extends { type: string }>(gesture$: Observable<T>) =>
			gesture$.pipe(
				filter((event) => event.type === "start"),
				withLatestFrom(this.failWithActive$),
				filter(([, failWithActive]) => !failWithActive),
				map(([event]) => event),
			);

		/**
		 * The events of `pinch$` until a `failWith` source starts to run. It
		 * then ends where it got to, on its latest event.
		 */
		const untilFailWith = (pinch$: Observable<PinchEvent>) =>
			defer(() => {
				let latest: PinchEvent | undefined;

				return concat(
					pinch$.pipe(
						takeUntil(this.failWithActive$.pipe(filter(Boolean), first())),
						tap((event) => {
							latest = event;
						}),
					),
					defer(() =>
						latest && latest.type !== "pinchEnd"
							? of({
									...failWithEnd(latest),
									type: "pinchEnd" as const,
									stepDistance: 0,
									stepScale: 1,
								})
							: EMPTY,
					),
				);
			});

		const fingerPinches$ = startsOf(this.pan$).pipe(
			map((start) =>
				this.pan$.pipe(
					startWith(start),
					takeWhile((event) => event.type !== "end", true),
					scanPanEventToPinchEvent,
				),
			),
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
				),
			),
			share(),
		);

		const wheelPinches$ = startsOf(wheelGesture$).pipe(
			map((start) =>
				wheelGesture$.pipe(
					startWith(start),
					takeWhile((event) => event.type !== "end", true),
					scanWheelEventToPinchEvent,
				),
			),
		);

		this.events$ = merge(fingerPinches$, wheelPinches$).pipe(
			map(untilFailWith),
			// one pinch at a time: the fingers and a wheel don't pinch together
			exhaustAll(),
			this.reportFingers((event) => event.type === "pinchEnd"),
		);
	}

	public update(options: RecognizerConfig<PinchRecognizerOptions>) {
		super.update(options, { threshold: options.options?.threshold });
	}
}
