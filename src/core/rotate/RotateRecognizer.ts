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
	RotateRecognizerOptions,
} from "./RotateRecognizerInterface.ts";

export type { RotateEvent, RotateRecognizerOptions };

type RotatingEvent = RecognizerPanEvent & { stepRotation: number };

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

	constructor(config: RecognizerConfig<RotateRecognizerOptions> = {}) {
		super(config, {
			fingers: 2,
			threshold: 15,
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
						stepRotation: 0,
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
							scan<RecognizerPanEvent, RotatingEvent>(
								(previous, current) => ({
									...current,
									stepRotation: current.rotation - previous.rotation,
								}),
								latestEvent,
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
									stepRotation: 0,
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
