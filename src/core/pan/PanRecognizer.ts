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
import { failWithEnd } from "../recognizer/failWithEnd.ts";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
} from "../recognizer/Recognizer.ts";
import type {
	PanEvent,
	PanRecognizerOptions,
} from "./PanRecognizerInterface.ts";

export type { PanEvent, PanRecognizerOptions };

/**
 * Recognizes fingers that press and move. It emits `panStart`, then
 * `panMove` at each move, then `panEnd`.
 *
 * @see https://github.com/mbret/gesturx#pan
 */
export class PanRecognizer extends Recognizer<PanRecognizerOptions, PanEvent> {
	public events$: Observable<PanEvent>;

	constructor(config?: RecognizerConfig<PanRecognizerOptions>) {
		super(config);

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

				const trailingEndEventIfFailed$ = failingActive$.pipe(
					map(() => failWithEnd({ ...latestEvent, type: "panEnd" as const })),
					takeUntil(panEnd$),
				);

				return merge(events$, trailingEndEventIfFailed$);
			}),
			this.reportFingers((event) => event.type === "panEnd"),
		);
	}

	protected override gestureSettings(
		options: PanRecognizerOptions = {},
	): GestureSettings {
		return { threshold: 15, ...options };
	}
}
