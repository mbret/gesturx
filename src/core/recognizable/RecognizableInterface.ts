import type { Observable, ObservedValueOf } from "rxjs";
import type { Recognizer, RecognizerConfig } from "../recognizer/Recognizer.ts";

/** The state of a `Recognizable`, in `state$`. */
export type RecognizableState = {
	/**
	 * The most fingers that one of its recognizers recognizes at that moment:
	 * the largest `fingers` of their `state$`. It is not the number of fingers
	 * on the screen. A pan counts its fingers from its start event only, and a
	 * tap counts none.
	 */
	fingers: number;
};

// biome-ignore lint/suspicious/noExplicitAny: TODO
export interface RecognizableInterface<T extends Recognizer<any, any>[]> {
	/** The array of its recognizers. */
	readonly recognizers: T;

	/**
	 * `{ event, recognizer }` for the events of all its recognizers. A
	 * subscription starts the recognition of all of them.
	 */
	readonly events$: Observable<{
		event: ObservedValueOf<T[number]["events$"]>;
		recognizer: T[number];
	}>;

	/**
	 * `{ fingers }`: the most fingers that one of its recognizers recognizes
	 * at that moment.
	 */
	readonly state$: Observable<RecognizableState>;

	/**
	 * Sets the config of all its recognizers. Use it for `container`,
	 * `pointerTypes` and `buttons`, and set the options of each recognizer on
	 * the recognizer itself. `container: null` detaches them. While a
	 * recognizer delivers an event, it waits as `Recognizer.update()` says,
	 * for all the recognizers at once.
	 */
	update(options: RecognizerConfig<unknown>): void;
}
