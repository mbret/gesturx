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
	RecognizableState,
	RecognizableUpdate,
	RecognizerLike,
} from "./RecognizableInterface.ts";

export type {
	RecognizableConfig,
	RecognizableEvent,
	RecognizableState,
	RecognizableUpdate,
	RecognizerLike,
};

/**
 * Puts several recognizers on one element. Its `events$` emits the events of
 * all its recognizers. It sets `container`, `pointerTypes`, `buttons` and
 * `afterEventReceived` on all of them, in the constructor and in `update()`.
 *
 * @see https://github.com/mbret/gesturx#recognizable
 */
export class Recognizable<T extends RecognizerLike[]> {
	/**
	 * `{ event, recognizer }` for the events of all its recognizers. A
	 * subscription starts the recognition of all of them.
	 */
	events$: Observable<RecognizableEvent<T>>;

	/** The array of its recognizers. */
	recognizers: T;

	/**
	 * `{ fingers }`: the most fingers that one of its recognizers recognizes
	 * at that moment.
	 */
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

	/**
	 * Sets `container`, `pointerTypes`, `buttons` and `afterEventReceived` on
	 * all its recognizers. A key passed as `undefined` keeps its value on each
	 * recognizer. `container: null` detaches them. While a recognizer delivers
	 * an event, it waits as `Recognizer.update()` says, for all the
	 * recognizers at once.
	 */
	public update(config: RecognizableUpdate) {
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
	}: RecognizableUpdate) {
		// every key, so that a new key of RecognizableUpdate doesn't compile until it is set here
		const shared = {
			container,
			pointerTypes,
			buttons,
			afterEventReceived,
		} satisfies Record<keyof RecognizableUpdate, unknown>;

		for (const recognizer of this.recognizers) {
			recognizer.update(shared);
		}
	}
}
