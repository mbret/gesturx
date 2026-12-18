import type { Observable, ObservedValueOf } from "rxjs";
import type { RecognizerConfig } from "../recognizer/Recognizer.ts";
import type { RecognizerEvent } from "../recognizer/RecognizerEvent.ts";

/**
 * The keys of the config of a recognizer that a `Recognizable` sets on all
 * its recognizers.
 */
export type SharedConfig = Pick<
	RecognizerConfig<never>,
	"container" | "pointerTypes" | "buttons" | "afterEventReceived"
>;

/**
 * What a `Recognizable` uses of a recognizer. Every recognizer matches it,
 * built-in or custom, whatever its options and its events.
 */
export interface RecognizerLike {
	/** The events of the recognizer, which `events$` of a `Recognizable` merges. */
	readonly events$: Observable<RecognizerEvent<UIEvent>>;
	/** The fingers of the recognizer, which `state$` of a `Recognizable` reads. */
	readonly state$: Observable<{ fingers: number }>;
	/** Takes the keys that a `Recognizable` sets on all its recognizers. */
	update(config: SharedConfig): void;
}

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

/**
 * The config of a `Recognizable`: its recognizers, and the keys of the config
 * of a recognizer that it sets on all of them. Set `options` and `failWith`
 * on each recognizer.
 */
export interface RecognizableConfig<T extends RecognizerLike[]>
	extends SharedConfig {
	/** The recognizers. Give each recognizer to one `Recognizable` only. */
	recognizers: T;
}

/** An event of a `Recognizable`, with the recognizer that gave it. */
export type RecognizableEvent<T extends RecognizerLike[]> = {
	/** The event, as the recognizer gave it. */
	event: ObservedValueOf<T[number]["events$"]>;
	/** The recognizer that gave the event. */
	recognizer: T[number];
};

export interface RecognizableInterface<T extends RecognizerLike[]> {
	/** The array of its recognizers. */
	readonly recognizers: T;

	/**
	 * `{ event, recognizer }` for the events of all its recognizers. A
	 * subscription starts the recognition of all of them.
	 */
	readonly events$: Observable<RecognizableEvent<T>>;

	/**
	 * `{ fingers }`: the most fingers that one of its recognizers recognizes
	 * at that moment.
	 */
	readonly state$: Observable<RecognizableState>;

	/**
	 * Sets `container`, `pointerTypes`, `buttons` and `afterEventReceived` on
	 * all its recognizers. A key passed as `undefined` keeps its value on each
	 * recognizer. `container: null` detaches them. While a recognizer delivers
	 * an event, it waits as `Recognizer.update()` says, for all the
	 * recognizers at once.
	 */
	update(config: Omit<RecognizableConfig<T>, "recognizers">): void;
}
