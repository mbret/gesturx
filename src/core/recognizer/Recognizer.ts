import {
	BehaviorSubject,
	combineLatest,
	distinctUntilChanged,
	EMPTY,
	exhaustMap,
	filter,
	finalize,
	ignoreElements,
	map,
	merge,
	type Observable,
	of,
	Subject,
	share,
	startWith,
	switchMap,
} from "rxjs";
import {
	followPresses,
	type PointerButton,
	type PointerRecord,
	type PointerType,
	startsGesture,
	trackPointers,
} from "../utils/events.ts";
import { shareLatest } from "../utils/operators.ts";
import { omitUnset } from "../utils/utils.ts";
import { applyFailWith } from "./applyFailWith.ts";
import type { Direction } from "./direction.ts";
import { followPan } from "./followPan.ts";
import type { RecognizerEvent } from "./RecognizerEvent.ts";
import { scanToRecognizerEvent } from "./scanToRecognizerEvent.ts";
import { scheduleUpdate, shareDelivered } from "./updates.ts";

export type {
	Direction,
	PointerButton,
	PointerRecord,
	PointerType,
	RecognizerEvent,
};

/**
 * The settings of the gesture that `pan$` follows. A recognizer gives them
 * from its options in `gestureSettings()`.
 */
export interface GestureSettings {
	/**
	 * The distance that a finger moves before the gesture starts, in px.
	 *
	 * @default 0
	 */
	threshold?: number;
	/**
	 * The time to wait after the threshold before the gesture starts, in ms.
	 *
	 * @default 0
	 */
	delay?: number;
	/**
	 * The fingers that the gesture needs. It ends when fewer fingers stay
	 * pressed.
	 *
	 * @default 1
	 */
	fingers?: number;
	/**
	 * The direction in which a finger must pass `threshold` to start the
	 * gesture. If a finger passes it along the other axis first, the gesture
	 * doesn't start until fewer than `fingers` fingers stay pressed.
	 *
	 * @default "all"
	 */
	direction?: Direction;
}

const settingsOf = (settings: GestureSettings) => ({
	fingers: Math.max(1, settings.fingers ?? 1),
	threshold: Math.max(0, settings.threshold ?? 0),
	delay: Math.max(0, settings.delay ?? 0),
	direction: settings.direction ?? "all",
});

/**
 * A source that blocks a recognizer while it runs, in `failWith`. A
 * recognizer is one.
 */
export interface FailWith {
	/**
	 * Whether the source runs. It emits the current value when subscribed,
	 * then each change, as a `BehaviorSubject` does. A source that emits
	 * nothing when subscribed counts as not running until it emits.
	 */
	running$: Observable<boolean>;
}

/**
 * The config of a recognizer, in its constructor and in `update()`. Each key
 * that you leave out, or pass as `undefined`, keeps its value.
 */
export type RecognizerConfig<Options> = {
	/**
	 * The element to listen on. `null` detaches the recognizer, and
	 * `undefined` keeps the current element.
	 */
	container?: HTMLElement | null;
	/**
	 * Changes each pointer event before the recognizer reads it, also the
	 * press that `pointerTypes` and `buttons` read. The recognizer tells a
	 * release, and a press that comes as a `pointermove`, from the event that
	 * the browser gave. So a gesture ends at the release of the button that the
	 * browser's press gave.
	 */
	afterEventReceived?: (event: PointerEvent) => PointerEvent;
	/**
	 * The options of the recognizer. In `update()`, the options that you
	 * leave out, or pass as `undefined` or `NaN`, keep their values. New
	 * options apply from the next gesture. `wheel: false` on a
	 * `PinchRecognizer` also ends a trackpad pinch in progress.
	 */
	options?: Options;
	/**
	 * The sources that block the recognizer while they run. It doesn't start
	 * a gesture while one of them runs, and a gesture in progress ends when
	 * one of them starts. `[]` removes them.
	 */
	failWith?: FailWith[];
	/**
	 * The pointer types whose press starts a gesture. A press of another type
	 * starts nothing. Every type starts one while it is unset.
	 */
	pointerTypes?: readonly PointerType[];
	/**
	 * The mouse and pen buttons whose press starts a gesture. A press of
	 * another button starts nothing. A press while another button stays
	 * pressed starts a gesture too. The gesture ends at the release of the
	 * button that started it. A touch has no buttons, so only `pointerTypes`
	 * filters it.
	 *
	 * @default ["primary"]
	 */
	buttons?: readonly PointerButton[];
};

/** An event of `pan$`, the gesture that the base class follows. */
export interface RecognizerPanEvent extends RecognizerEvent {
	/** Whether the gesture starts, moves or ends. */
	type: "start" | "move" | "end";
}

/** The state of a recognizer, in `state$`. */
export type RecognizerState = {
	/**
	 * The fingers of the gesture that the recognizer recognizes, from its
	 * start event to its end event. It is 0 at other times. It stays 0 for a
	 * tap, a swipe and a trackpad pinch.
	 */
	fingers: number;
};

/**
 * The base class of the recognizers. Extend it to make a gesture of your
 * own. Its protected streams give the presses in the container, and a
 * gesture of fingers that press and move.
 *
 * @see https://github.com/mbret/gesturx#custom-gestures
 */
export abstract class Recognizer<
	Options extends object = never,
	Event extends RecognizerEvent<UIEvent> = RecognizerEvent,
> {
	/** The latest config. Read it, and change it with `update()` only. */
	protected configSubject = new BehaviorSubject<
		Omit<RecognizerConfig<Options>, "container"> & {
			/** `null` while the recognizer is detached. */
			container: HTMLElement | null;
		}
	>({ container: null });
	private stateSubject = new BehaviorSubject<
		RecognizerState & { running: boolean }
	>({
		fingers: 0,
		running: false,
	});
	private containerChanging = new Subject<void>();
	/**
	 * The gesture that the base class follows, with a `type` of `start`,
	 * `move` or `end`. `gestureSettings()` sets its `fingers`, `threshold`,
	 * `delay` and `direction`. It applies `failWith`: a gesture doesn't start
	 * while a source runs, and a source that starts during a gesture ends it
	 * at once with an end event. If the source starts in a handler of an event
	 * of the gesture, the end event comes after that event. The fingers of a
	 * gesture that `failWith` dropped or ended start no other gesture until
	 * fewer fingers than it needs stay pressed.
	 */
	protected pan$: Observable<RecognizerPanEvent>;
	/** The start events of `pan$`. */
	protected panStart$: Observable<RecognizerEvent>;
	/** The move events of `pan$`. */
	protected panMove$: Observable<RecognizerEvent>;
	/** The end events of `pan$`. */
	protected panEnd$: Observable<RecognizerEvent>;

	/**
	 * The events of `pointerEvent$`, each with its kind. The kind comes from
	 * the button of the press of this recognizer.
	 */
	protected pointerRecord$: Observable<PointerRecord>;
	/**
	 * Each press in the container that `pointerTypes` and `buttons` accept,
	 * then the events of its pointer until the release of its button. It
	 * follows the pointer also outside the container.
	 */
	protected pointerEvent$: Observable<PointerEvent>;
	/**
	 * The presses in `pointerEvent$`. A press is a `pointerdown`, or a mouse
	 * or pen `pointermove` that presses a button while another button stays
	 * pressed.
	 */
	protected pointerDown$: Observable<PointerEvent>;
	/** The `pointerup` events in `pointerEvent$`. */
	protected pointerUp$: Observable<PointerEvent>;
	/** The `pointercancel` events in `pointerEvent$`. */
	protected pointerCancel$: Observable<PointerEvent>;
	/**
	 * The `pointermove` events in `pointerEvent$`, except the presses and the
	 * releases.
	 */
	protected pointerMove$: Observable<PointerEvent>;
	/**
	 * The releases in `pointerEvent$`. A release is one of these events:
	 *
	 * - A `pointerup`.
	 * - A `pointercancel`.
	 * - A `contextmenu` whose default the page doesn't prevent.
	 * - A mouse or pen `pointermove` without the button of the press.
	 */
	protected pointerOff$: Observable<PointerEvent>;

	/**
	 * The fingers of the gesture that the recognizer recognizes, from its
	 * start event to its end event. It emits the current value when
	 * subscribed, then each change.
	 */
	public state$: Observable<RecognizerState>;
	/**
	 * Whether a gesture is in progress. It is `true` from the start event to
	 * the end event, or until the last subscriber of `events$` leaves. A
	 * trackpad pinch, which has no fingers, sets it too. It emits the current
	 * value when subscribed, and subscribing to it doesn't subscribe to
	 * `events$`. It stays `false` for a recognizer whose `events$` doesn't use
	 * `reportFingers`, as a tap or a swipe. The `failWith` of other
	 * recognizers reads it.
	 */
	public running$: Observable<boolean>;

	/**
	 * The container, each time it changes, and `null` while the recognizer is
	 * detached. `pan$` ends its gesture before this emits. Switch on it to reset
	 * the state of a gesture.
	 */
	protected container$ = this.configSubject.pipe(
		map(({ container }) => container),
		distinctUntilChanged(),
	);

	/**
	 * The events of the recognizer. A subscription starts the recognition
	 * while a container is set, and the last unsubscription stops it.
	 */
	abstract events$: Observable<Event>;

	/**
	 * `true` while one of the `failWith` sources runs. It emits the current
	 * value when subscribed, then each change. `pan$` applies `failWith`
	 * already: read it for a gesture built on `pointerEvent$`, as a tap.
	 */
	protected failWithActive$: Observable<boolean>;

	/**
	 * Reports in `running$` the gesture that the events recognize, and in
	 * `state$` its fingers. It stops at the event for which `isEnd` returns
	 * `true`, or when nothing listens to the events. It shares the events, so
	 * that every subscriber reads the same gesture. An `update()` from a
	 * handler waits until every subscriber gets the event, as `update()` says.
	 */
	protected reportFingers =
		(isEnd: (event: Event) => boolean) => (events$: Observable<Event>) =>
			events$.pipe(
				finalize(() => {
					this.stateSubject.next({ fingers: 0, running: false });
				}),
				shareDelivered((event) => {
					const running = !isEnd(event);

					this.stateSubject.next({
						fingers: running ? event.pointers.length : 0,
						running,
					});
				}),
			);

	/**
	 * The settings of the gesture that `pan$` follows, from the current
	 * `options`. The base class calls it at each pointer event while no gesture
	 * runs, and a gesture keeps the settings that it had when its fingers
	 * pressed. So new options apply from the next gesture. `options` has no
	 * option set to `undefined` or `NaN`. The defaults are the ones of
	 * `GestureSettings`.
	 */
	protected gestureSettings(_options: Options | undefined): GestureSettings {
		return {};
	}

	constructor(config?: RecognizerConfig<Options>) {
		// each press in the container, then the events of its pointer until its release, also outside the container
		this.pointerRecord$ = this.container$.pipe(
			switchMap((container) =>
				container
					? followPresses({
							target: container,
							// read at each event, so that an update applies right away
							afterEventReceived: (event) => {
								const { afterEventReceived } = this.configSubject.getValue();

								return afterEventReceived ? afterEventReceived(event) : event;
							},
							// read at each press, so that an update applies from the next press
							startsGesture: (pointerDown) =>
								startsGesture(pointerDown, this.configSubject.getValue()),
						})
					: EMPTY,
			),
			share(),
		);

		this.pointerEvent$ = this.pointerRecord$.pipe(map(({ event }) => event));

		this.pointerDown$ = this.pointerRecord$.pipe(
			filter(({ kind }) => kind === "press"),
			map(({ event }) => event),
		);

		this.pointerUp$ = this.pointerEvent$.pipe(
			filter((event) => event.type === "pointerup"),
		);

		this.pointerMove$ = this.pointerRecord$.pipe(
			filter(
				({ kind, event }) => kind === "move" && event.type === "pointermove",
			),
			map(({ event }) => event),
		);

		this.pointerCancel$ = this.pointerEvent$.pipe(
			filter((event) => event.type === "pointercancel"),
		);

		this.pointerOff$ = this.pointerRecord$.pipe(
			filter(({ kind }) => kind === "release"),
			map(({ event }) => event),
		);

		const failWith$ = this.configSubject.pipe(
			map(({ failWith }) => failWith),
			distinctUntilChanged(),
		);

		this.failWithActive$ = failWith$.pipe(
			switchMap((failWith) =>
				failWith?.length
					? combineLatest(
							failWith.map(({ running$ }) => running$.pipe(startWith(false))),
						).pipe(map((runnings) => runnings.some(Boolean)))
					: of(false),
			),
			distinctUntilChanged(),
			// a source tells whether it runs when subscribed again, so letting go of it is safe
			shareLatest(),
		);

		/** The settings of the next gesture, from the current options. */
		const currentSettings = () =>
			settingsOf(this.gestureSettings(this.configSubject.getValue().options));

		this.pan$ = merge(
			// reads the sources while pan$ has a subscriber, so that a gesture knows at its start whether one runs
			this.failWithActive$.pipe(ignoreElements()),
			this.container$.pipe(
				switchMap(() => {
					const trackPointers$ = trackPointers(this.pointerRecord$).pipe(
						shareLatest(),
					);

					return trackPointers$.pipe(
						// trackPointers$ replays the update that gave the gesture its fingers
						exhaustMap(({ pointers }) => {
							const settings = currentSettings();

							return pointers.length < settings.fingers
								? EMPTY
								: followPan(
										trackPointers$,
										this.containerChanging,
										settings,
									).pipe(
										scanToRecognizerEvent,
										applyFailWith(this.failWithActive$),
									);
						}),
					);
				}),
			),
		).pipe(shareDelivered());

		this.panStart$ = this.pan$.pipe(
			filter((event) => event.type === "start"),
			map(({ type, ...rest }) => rest),
		);

		this.panMove$ = this.pan$.pipe(
			filter((event) => event.type === "move"),
			map(({ type, ...rest }) => rest),
		);

		this.panEnd$ = this.pan$.pipe(
			filter((event) => event.type === "end"),
			map(({ type, ...rest }) => rest),
		);

		this.state$ = this.stateSubject.pipe(
			map(({ fingers }) => ({ fingers })),
			distinctUntilChanged(
				(previous, current) => previous.fingers === current.fingers,
			),
		);

		this.running$ = this.stateSubject.pipe(
			map(({ running }) => running),
			distinctUntilChanged(),
		);

		this.updateInternal(config ?? {});
	}

	private updateInternal(config: Partial<RecognizerConfig<Options>>) {
		const { container } = config;

		if (
			container !== undefined &&
			container !== this.configSubject.getValue().container
		) {
			// before container$ switches, so that pan$ ends its gesture while it's followed
			this.containerChanging.next();
		}

		this.mergeConfig(config);
	}

	private mergeConfig(config: Partial<RecognizerConfig<Options>>) {
		const existingConfig = this.configSubject.getValue();

		this.configSubject.next({
			...existingConfig,
			// unset, as when forwarding an optional value, they stay as they are
			...omitUnset(config),
			options: config.options
				? // every option is optional, so leaving out the unset ones keeps them valid
					({
						...existingConfig.options,
						...omitUnset(config.options),
					} as Options)
				: existingConfig.options,
		});
	}

	/**
	 * Changes the config. While a recognizer delivers an event, an `update()`
	 * waits, and applies in a microtask, after every subscriber gets the event
	 * and the other recognizers that follow the pointer read the same pointer
	 * event. The later `update()` calls apply after it, in order. An `update()`
	 * from the handler of an event that an `update()` causes applies right after
	 * it.
	 */
	public update(config: Partial<RecognizerConfig<Options>>) {
		scheduleUpdate(() => this.updateInternal(config));
	}
}
