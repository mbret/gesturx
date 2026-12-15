import {
	filter,
	map,
	type Observable,
	share,
	switchMap,
	takeUntil,
	withLatestFrom,
} from "rxjs";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
import { isRecognizedAsSwipe } from "./operators.ts";
import type {
	SwipeEvent,
	SwipeRecognizerInterface,
	SwipeRecognizerOptions,
} from "./SwipeRecognizerInterface.ts";

export type { SwipeEvent, SwipeRecognizerOptions };

export class SwipeRecognizer
	extends Recognizer<SwipeRecognizerOptions, SwipeEvent>
	implements SwipeRecognizerInterface
{
	public events$: Observable<SwipeEvent>;

	constructor(config?: RecognizerConfig<SwipeRecognizerOptions>) {
		super(config, {
			posThreshold: 0,
			numInputs: 1,
		});

		this.events$ = this.container$.pipe(
			switchMap(() => {
				return this.panStart$.pipe(
					withLatestFrom(this.failWithActive$),
					filter(([, failWithActive]) => !failWithActive),
					switchMap(() => {
						const { escapeVelocity = 0.9, direction = "all" } =
							this.configSubject.getValue().options ?? {};

						return this.panEnd$.pipe(
							// numInputs is 1, so only a container update, null included, ends the pan with a finger still pressed
							filter((event) => !event.pointers.length),
							isRecognizedAsSwipe(escapeVelocity, direction),
							map((event) => ({
								...event,
								type: "swipe" as const,
								angle:
									(Math.atan2(event.velocityY, event.velocityX) * 180) /
									Math.PI,
							})),
							takeUntil(
								this.failWithActive$.pipe(filter((isActive) => isActive)),
							),
						);
					}),
					share(),
				);
			}),
		);
	}

	public update(config: RecognizerConfig<SwipeRecognizerOptions>) {
		super.update(config);
	}
}
