import {
	filter,
	first,
	map,
	merge,
	type Observable,
	of,
	share,
	switchMap,
	takeUntil,
	tap,
	withLatestFrom,
} from "rxjs";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
import { omitUnset } from "../utils/utils.ts";
import type {
	PanEvent,
	PanRecognizerInterface,
	PanRecognizerOptions,
} from "./PanRecognizerInterface.ts";

export type { PanEvent, PanRecognizerOptions };

export class PanRecognizer
	extends Recognizer<PanRecognizerOptions, PanEvent>
	implements PanRecognizerInterface
{
	public events$: Observable<PanEvent>;

	constructor(config?: RecognizerConfig<PanRecognizerOptions>) {
		super(config, {
			posThreshold: 15,
			...omitUnset(config?.options),
		});

		const panStart$ = this.panStart$.pipe(
			map((event) => ({
				type: "panStart" as const,
				...event,
			})),
			withLatestFrom(this.failWithActive$),
			filter(([, failWithActive]) => !failWithActive),
			map(([event]) => event),
			share(),
		);

		const panEnd$ = this.panEnd$.pipe(
			map((event) => ({
				type: "panEnd" as const,
				...event,
			})),
			share(),
		);

		const panMove$ = this.panMove$.pipe(
			map((event) => ({
				type: "panMove" as const,
				...event,
			})),
		);

		this.events$ = panStart$.pipe(
			switchMap((panStartEvent) => {
				let latestEvent: PanEvent = panStartEvent;

				const panStarted$ = of(panStartEvent);

				const failingActive$ = this.failWithActive$.pipe(
					filter((isActive) => isActive),
					first(),
				);

				const events$ = merge(panStarted$, panMove$, panEnd$).pipe(
					tap((event) => {
						latestEvent = event;
					}),
					takeUntil(failingActive$),
				);

				// the fingers didn't lift, so it gives no speed for momentum
				const trailingEndEventIfFailed$ = failingActive$.pipe(
					map(() => ({
						...latestEvent,
						type: "panEnd" as const,
						velocityX: 0,
						velocityY: 0,
					})),
					takeUntil(panEnd$),
				);

				return merge(events$, trailingEndEventIfFailed$);
			}),
			this.reportFingers((event) => event.type === "panEnd"),
		);
	}

	public update(config: RecognizerConfig<PanRecognizerOptions>) {
		super.update(config, config.options);
	}
}
