import {
	combineLatest,
	distinctUntilChanged,
	map,
	merge,
	type Observable,
	share,
} from "rxjs";
import { scheduleUpdate } from "../recognizer/updates.ts";
import type {
	RecognizableConfig,
	RecognizableEvent,
	RecognizableInterface,
	RecognizableState,
	RecognizerLike,
	SharedConfig,
} from "./RecognizableInterface.ts";

export type {
	RecognizableConfig,
	RecognizableEvent,
	RecognizableState,
	RecognizerLike,
};

/**
 * Puts several recognizers on one element. Its `events$` emits the events of
 * all its recognizers. It sets `container`, `pointerTypes`, `buttons` and
 * `afterEventReceived` on all of them, in the constructor and in `update()`.
 *
 * @see https://github.com/mbret/gesturx#recognizable
 */
export class Recognizable<T extends RecognizerLike[]>
	implements RecognizableInterface<T>
{
	events$: Observable<RecognizableEvent<T>>;

	recognizers: T;

	state$: Observable<RecognizableState>;

	constructor({ recognizers, ...config }: RecognizableConfig<T>) {
		this.recognizers = recognizers;

		this.events$ = merge(
			...recognizers.map((recognizer) =>
				recognizer.events$.pipe(
					// TypeScript reads events$ as its constraint here: each event comes from the recognizer that it is paired with
					map((event) => ({ event, recognizer }) as RecognizableEvent<T>),
				),
			),
		).pipe(share());

		this.state$ = combineLatest(
			this.recognizers.map((recognizer) => recognizer.state$),
		).pipe(
			map((states) =>
				states.reduce((acc, state) => ({
					fingers: Math.max(acc.fingers, state.fingers),
				})),
			),
			distinctUntilChanged(
				(previous, current) => previous.fingers === current.fingers,
			),
		);

		this.update(config);
	}

	public update(config: Omit<RecognizableConfig<T>, "recognizers">) {
		scheduleUpdate(() => this.apply(config));
	}

	/**
	 * Sets only `container`, `pointerTypes`, `buttons` and
	 * `afterEventReceived`: a cast or JavaScript can pass other keys in
	 * `config`.
	 */
	private apply({
		container,
		pointerTypes,
		buttons,
		afterEventReceived,
	}: Omit<RecognizableConfig<T>, "recognizers">) {
		// every key, so that a new key of SharedConfig doesn't compile until it is set here
		const shared = {
			container,
			pointerTypes,
			buttons,
			afterEventReceived,
		} satisfies Record<keyof SharedConfig, unknown>;

		for (const recognizer of this.recognizers) {
			recognizer.update(shared);
		}
	}
}
