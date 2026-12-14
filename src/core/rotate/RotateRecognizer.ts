import {
	filter,
	first,
	map,
	merge,
	type Observable,
	scan,
	share,
	switchMap,
	takeUntil,
	tap,
	withLatestFrom,
} from "rxjs";
import { failWithEnd } from "../recognizer/failWithEnd.ts";
import {
	Recognizer,
	type RecognizerConfig,
	type RecognizerPanEvent,
} from "../recognizer/Recognizer.ts";
import { shareLatest } from "../utils/operators.ts";
import { omitUnset } from "../utils/utils.ts";
import type {
	RotateEvent,
	RotateRecognizerInterface,
	RotateRecognizerOptions,
} from "./RotateRecognizerInterface.ts";

export type { RotateEvent, RotateRecognizerOptions };

type RotatingEvent = RecognizerPanEvent & { angle: number; deltaAngle: number };

export class RotateRecognizer
	extends Recognizer<RotateRecognizerOptions, RotateEvent>
	implements RotateRecognizerInterface
{
	public events$: Observable<RotateEvent>;

	constructor(config: RecognizerConfig<RotateRecognizerOptions> = {}) {
		super(config, {
			numInputs: 2,
			posThreshold: 15,
			...omitUnset(config.options),
		});

		this.events$ = this.container$.pipe(
			switchMap(() => {
				const rotateStart$ = this.panStart$.pipe(
					withLatestFrom(this.failWithActive$),
					filter(([, failWithActive]) => !failWithActive),
					map(([event]) => ({
						...event,
						type: "rotateStart" as const,
						angle: 0,
						deltaAngle: 0,
					})),
					shareLatest(),
				);

				const rotate$ = rotateStart$.pipe(
					switchMap((rotateStartEvent) => {
						let latestEvent: RotatingEvent = {
							...rotateStartEvent,
							type: "start",
						};

						const failingActive$ = this.failWithActive$.pipe(
							filter((isActive) => isActive),
							first(),
						);

						const events$ = this.pan$.pipe(
							scan<RecognizerPanEvent, RotatingEvent, undefined>(
								(acc, current) => {
									const angle = (acc?.angle ?? 0) + current.deltaPointersAngle;

									return {
										...acc,
										...current,
										angle,
										deltaAngle: current.deltaPointersAngle,
									};
								},
								undefined,
							),
							tap((event) => {
								latestEvent = event;
							}),
							takeUntil(failingActive$),
						);

						// stopped by failWith: it ends on the angle it reached
						const trailingEndEventIfFailed$ = failingActive$.pipe(
							map(() =>
								failWithEnd({
									...latestEvent,
									type: "end" as const,
									deltaAngle: 0,
								}),
							),
							takeUntil(this.panEnd$),
						);

						return merge(events$, trailingEndEventIfFailed$);
					}),
					share(),
				);

				const rotateMove$ = rotate$.pipe(
					filter((event) => event.type === "move"),
					map((event) => ({ ...event, type: "rotateMove" as const })),
				);

				const rotateEnd$ = rotate$.pipe(
					filter((event) => event.type === "end"),
					map((event) => ({ ...event, type: "rotateEnd" as const })),
				);

				return merge(rotateStart$, rotateMove$, rotateEnd$);
			}),
			this.reportFingers((event) => event.type === "rotateEnd"),
		);
	}

	public update(options: RecognizerConfig<RotateRecognizerOptions>) {
		super.update(options, options.options);
	}
}
