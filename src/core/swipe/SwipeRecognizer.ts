import {
	filter,
	map,
	merge,
	type Observable,
	of,
	share,
	switchMap,
	takeUntil,
} from "rxjs";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
} from "../recognizer/Recognizer.ts";
import { isRecognizedAsSwipe } from "./operators.ts";
import type {
	SwipeEvent,
	SwipeRecognizerOptions,
} from "./SwipeRecognizerInterface.ts";

export type { SwipeEvent, SwipeRecognizerOptions };

/**
 * Recognizes fingers that release after a fast move. It emits `swipe`.
 *
 * @see https://github.com/mbret/gesturx#swipe
 */
export class SwipeRecognizer extends Recognizer<
	SwipeRecognizerOptions,
	SwipeEvent
> {
	public events$: Observable<SwipeEvent>;

	constructor(config?: RecognizerConfig<SwipeRecognizerOptions>) {
		super(config);

		this.events$ = this.container$.pipe(
			switchMap(() => {
				return this.panStart$.pipe(
					switchMap((start) => {
						const { options } = this.configSubject.getValue();
						const { minVelocity = 0.9, direction = "all" } = options ?? {};
						const { fingers = 1 } = this.gestureSettings(options);

						const hasMoreFingers$ = merge(of(start), this.panMove$).pipe(
							filter(({ pointers }) => pointers.length > fingers),
						);

						return this.panEnd$.pipe(
							// `failWith` and a container update, null included, end the gesture with its fingers still pressed
							filter(({ pointers }) => pointers.length < fingers),
							isRecognizedAsSwipe(minVelocity, direction),
							map((event) => ({
								...event,
								type: "swipe" as const,
								angle:
									(Math.atan2(event.velocityY, event.velocityX) * 180) /
									Math.PI,
							})),
							takeUntil(hasMoreFingers$),
						);
					}),
					share(),
				);
			}),
		);
	}

	protected override gestureSettings({
		fingers = 1,
	}: SwipeRecognizerOptions = {}): GestureSettings {
		return { fingers: Math.max(1, fingers) };
	}
}
