import {
	BehaviorSubject,
	combineLatest,
	distinctUntilChanged,
	EMPTY,
	exhaustMap,
	filter,
	finalize,
	map,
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

type PanConfig = {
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
};

const panSettingsOf = (panConfig: PanConfig = {}) => ({
	fingers: Math.max(1, panConfig.fingers ?? 1),
	threshold: Math.max(0, panConfig.threshold ?? 0),
	delay: Math.max(0, panConfig.delay ?? 0),
	direction: panConfig.direction ?? "all",
});

export interface FailWith {
	/**
	 * Whether the source runs. It emits the current value when subscribed,
	 * then each change, as a `BehaviorSubject` does. A source that emits
	 * nothing when subscribed counts as not running until it emits.
	 */
	running$: Observable<boolean>;
}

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
	options?: Options;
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

export interface RecognizerPanEvent extends RecognizerEvent {
	type: "start" | "move" | "end";
}

export type RecognizerState = {
	/**
	 * Fingers of the gesture the recognizer recognizes, as of its latest
	 * event, from its start event until its end event. None the rest of the
	 * time, none for a gesture recognized once the fingers are lifted, as a
	 * tap or a swipe, and none for a pinch from a wheel.
	 */
	fingers: number;
};

export abstract class Recognizer<
	Options extends object = never,
	Event extends RecognizerEvent<UIEvent> = RecognizerEvent,
> {
	/** The latest config. Read it, and change it with `update()` only. */
	protected configSubject = new BehaviorSubject<
		Omit<RecognizerConfig<Options>, "container"> & {
			/** `null` while the recognizer is detached. */
			container: HTMLElement | null;
			panConfig?: PanConfig;
		}
	>({ container: null });
	private stateSubject = new BehaviorSubject<
		RecognizerState & { running: boolean }
	>({
		fingers: 0,
		running: false,
	});
	private containerChanging = new Subject<void>();
	protected pan$: Observable<RecognizerPanEvent>;
	protected panStart$: Observable<RecognizerEvent>;
	protected panMove$: Observable<RecognizerEvent>;
	protected panEnd$: Observable<RecognizerEvent>;

	/**
	 * The events of `pointerEvent$`, each with its kind. The kind comes from
	 * the button of the press of this recognizer.
	 */
	protected pointerRecord$: Observable<PointerRecord>;
	protected pointerEvent$: Observable<PointerEvent>;
	protected pointerDown$: Observable<PointerEvent>;
	protected pointerUp$: Observable<PointerEvent>;
	protected pointerCancel$: Observable<PointerEvent>;
	protected pointerMove$: Observable<PointerEvent>;
	protected pointerOff$: Observable<PointerEvent>;

	public state$: Observable<RecognizerState>;
	/**
	 * Whether a gesture is in progress: `true` from the start event to the end
	 * event, or until the last subscriber of `events$` leaves, also for a pinch
	 * from a wheel, which has no fingers. It emits the current value when
	 * subscribed, and subscribing to it doesn't subscribe to `events$`. It stays
	 * `false` for a recognizer whose `events$` doesn't use `reportFingers`, as
	 * a tap or a swipe. The `failWith` of other recognizers reads it.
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

	abstract events$: Observable<Event>;

	/**
	 * Track active running failWith recognizers
	 */
	protected failWithActive$: Observable<boolean>;

	/**
	 * Reports in `running$` the gesture the recognizer's events recognize, and
	 * in `state$` its fingers, until `isEnd` tells its end event, or until
	 * nothing listens to them anymore. It shares the events, so that every
	 * subscriber reads the same gesture. An `update()` from a handler waits until
	 * every subscriber gets the event, as `update()` says.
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

	constructor(config?: RecognizerConfig<Options>, panConfig?: PanConfig) {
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

		this.pan$ = this.container$.pipe(
			switchMap(() => {
				const trackPointers$ = trackPointers(this.pointerRecord$).pipe(
					shareLatest(),
				);

				return trackPointers$.pipe(
					filter(
						({ pointers }) =>
							pointers.length >=
							panSettingsOf(this.configSubject.getValue().panConfig).fingers,
					),
					// trackPointers$ replays the update that gave the gesture its fingers
					exhaustMap(() =>
						followPan(
							trackPointers$,
							this.containerChanging,
							panSettingsOf(this.configSubject.getValue().panConfig),
						).pipe(scanToRecognizerEvent),
					),
				);
			}),
			shareDelivered(),
		);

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

		this.updateInternal(config ?? {}, panConfig);
	}

	private updateInternal(
		config: Partial<RecognizerConfig<Options>>,
		panConfig?: PanConfig,
	) {
		const { container } = config;

		if (
			container !== undefined &&
			container !== this.configSubject.getValue().container
		) {
			// before container$ switches, so that pan$ ends its gesture while it's followed
			this.containerChanging.next();
		}

		this.mergeConfig(config, panConfig);
	}

	private mergeConfig(
		config: Partial<RecognizerConfig<Options>>,
		panConfig?: PanConfig,
	) {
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
			panConfig: {
				...existingConfig.panConfig,
				...omitUnset(panConfig),
			},
		});
	}

	/**
	 * Changes the config. While a recognizer delivers an event, an `update()`
	 * waits, and applies in a microtask after every subscriber gets the event.
	 * The later `update()` calls apply after it, in order. An `update()` from
	 * the handler of an event that an `update()` causes applies right after it.
	 */
	public update(
		config: Partial<RecognizerConfig<Options>>,
		panConfig?: PanConfig,
	) {
		scheduleUpdate(() => this.updateInternal(config, panConfig));
	}
}
