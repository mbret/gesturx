import {
	filter,
	first,
	map,
	merge,
	type Observable,
	of,
	startWith,
	switchMap,
	takeUntil,
	withLatestFrom,
} from "rxjs";
import { failWithEnd } from "../recognizer/failWithEnd.ts";
import { Recognizer, type RecognizerConfig } from "../recognizer/Recognizer.ts";
import { omitUnset } from "../utils/utils.ts";
import type {
	HoldEvent,
	HoldRecognizerOptions,
} from "./HoldRecognizerInterface.ts";

export type { HoldEvent, HoldRecognizerOptions };

/**
 * Recognizes fingers that stay pressed. It emits `holdStart` when they stay
 * pressed for `delay`, and `holdEnd` at their release.
 *
 * @see https://github.com/mbret/gesturx#hold
 */
export class HoldRecognizer extends Recognizer<
	HoldRecognizerOptions,
	HoldEvent
> {
	public events$: Observable<HoldEvent>;

	constructor(options: RecognizerConfig<HoldRecognizerOptions> = {}) {
		super(options, {
			fingers: 1,
			delay: 500,
			threshold: 0,
			...omitUnset(options.options),
		});

		const start$ = this.panStart$.pipe(
			withLatestFrom(this.failWithActive$),
			filter(([, failWithActive]) => !failWithActive),
			map(([event]) => {
				return {
					type: "holdStart" as const,
					...event,
				};
			}),
		);

		this.events$ = start$.pipe(
			switchMap((holdStartEvent) => {
				const failingActive$ = this.failWithActive$.pipe(
					filter((isActive) => isActive),
					first(),
				);

				const end$ = this.panEnd$.pipe(
					first(),
					map((event) => {
						return {
							type: "holdEnd" as const,
							...event,
						};
					}),
					takeUntil(failingActive$),
				);

				// stopped by failWith: moving doesn't end a hold, so it ends where the fingers moved to
				const trailingEndEventIfFailed$ = failingActive$.pipe(
					withLatestFrom(this.panMove$.pipe(startWith(holdStartEvent))),
					map(([, latestEvent]) =>
						failWithEnd({ ...latestEvent, type: "holdEnd" as const }),
					),
					takeUntil(this.panEnd$),
				);

				return merge(of(holdStartEvent), end$, trailingEndEventIfFailed$);
			}),
			this.reportFingers((event) => event.type === "holdEnd"),
		);
	}

	public update(options: RecognizerConfig<HoldRecognizerOptions>) {
		super.update(options, options.options);
	}
}
