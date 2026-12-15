import {
	defer,
	EMPTY,
	filter,
	finalize,
	fromEvent,
	map,
	merge,
	mergeMap,
	type Observable,
	of,
	scan,
	takeWhile,
} from "rxjs";

export function matchPointer(pointer: PointerEvent) {
	return (stream: Observable<PointerEvent>) =>
		stream.pipe(
			filter((newPointer) => newPointer.pointerId === pointer.pointerId),
		);
}

/** A type of pointer, as `pointerType` gives it. */
export type PointerType = "mouse" | "pen" | "touch";

/**
 * A button of a mouse or a pen. The primary button is the left button of a
 * mouse or the tip of a pen, and the secondary button is the right button of
 * a mouse or the barrel button of a pen.
 */
export type PointerButton = "primary" | "middle" | "secondary" | "eraser";

/**
 * The `button` of the event that presses each button.
 *
 * @see https://w3c.github.io/pointerevents/#the-button-property
 */
const BUTTON_VALUES: Record<PointerButton, number> = {
	primary: 0,
	middle: 1,
	secondary: 2,
	eraser: 5,
};

/**
 * The bit in `buttons` of the button whose press has a `button` of `button`.
 * The middle and the secondary buttons have each other's place.
 *
 * @see https://w3c.github.io/pointerevents/#the-buttons-property
 */
const bitOf = (button: number) =>
	button === 1 ? 4 : button === 2 ? 2 : 2 ** button;

/**
 * Whether `press` starts a gesture: `pointerTypes` has its type, and
 * `buttons` has the button of a mouse or a pen. A touch has no buttons, so
 * only `pointerTypes` filters it. All types pass when `pointerTypes` is unset.
 */
export const startsGesture = (
	press: PointerEvent,
	{
		pointerTypes,
		buttons = ["primary"],
	}: {
		pointerTypes?: readonly PointerType[];
		buttons?: readonly PointerButton[];
	},
) =>
	(!pointerTypes ||
		pointerTypes.some((pointerType) => pointerType === press.pointerType)) &&
	(press.pointerType === "touch" ||
		buttons.some((button) => BUTTON_VALUES[button] === press.button));

/**
 * Whether the browser's `event` releases its pointer, pressed with the button
 * `button`. A mouse or pen move without that button releases it too. The
 * browser sends that move for the release while another button stays pressed.
 * It is also the first move after a `pointerup` that the page didn't receive.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
const releasesPointer = (event: PointerEvent, button: number) =>
	event.type === "pointerup" ||
	event.type === "pointercancel" ||
	event.type === "contextmenu" ||
	(event.type === "pointermove" &&
		(event.pointerType === "mouse" || event.pointerType === "pen") &&
		(event.buttons & bitOf(button)) === 0);

/**
 * The releases that `followPointer` found, as `afterEventReceived` changed
 * them. A changed event can lose the fields that tell a release.
 */
const releases = new WeakSet<PointerEvent>();

/** Whether `event`, from `followPointer`, releases its pointer. */
export const isPointerOffEvent = (event: PointerEvent) => releases.has(event);

/**
 * Whether the browser's `event` is the first move after a `pointerup` that the
 * page didn't receive, for a pointer pressed with the button `button`. The
 * move that releases that button while another button stays pressed has a
 * `button` of `button`.
 */
const followsMissedRelease = (event: PointerEvent, button: number) =>
	event.type === "pointermove" &&
	event.button !== button &&
	releasesPointer(event, button);

/** The moves after a missed release that `followPointer` found, as `releases`. */
const missedReleases = new WeakSet<PointerEvent>();

/**
 * Whether `event`, from `followPointer`, is the first move after a `pointerup`
 * that the page didn't receive.
 */
export const isMissedReleaseEvent = (event: PointerEvent) =>
	missedReleases.has(event);

/**
 * Whether the browser's `event` is a mouse or pen move that presses a button
 * while another button stays pressed: its `button` is in its `buttons`. The
 * browser sends that move, not a `pointerdown`, for the press.
 *
 * @see https://w3c.github.io/pointerevents/#chorded-button-interactions
 */
const isChordedPress = (event: PointerEvent) =>
	event.type === "pointermove" &&
	(event.pointerType === "mouse" || event.pointerType === "pen") &&
	event.button >= 0 &&
	(event.buttons & bitOf(event.button)) !== 0;

/**
 * The presses that `followPresses` found, as `afterEventReceived` changed them.
 * A changed event can lose the fields that tell a press.
 */
const presses = new WeakSet<PointerEvent>();

/** Whether `event`, from `followPresses`, presses its pointer. */
export const isPointerDownEvent = (event: PointerEvent) => presses.has(event);

/**
 * The events of the pointer `pointerId` on `document`, as `afterEventReceived`
 * changes them, until the release of `button`, the `button` of its press.
 */
const followPointer = ({
	document,
	pointerId,
	button,
	afterEventReceived,
}: {
	document: Document;
	pointerId: number;
	button: number;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
}) =>
	merge(
		// in the capture phase, so that an element that stops their propagation can't hide them
		...["pointerdown", "pointermove", "pointerup", "pointercancel"].map(
			(type) => fromEvent<PointerEvent>(document, type, { capture: true }),
		),
		// in the bubble phase, so that an element that stops its propagation keeps the gesture
		fromEvent<PointerEvent>(document, "contextmenu"),
	).pipe(
		filter(
			(event) =>
				event.pointerId === pointerId &&
				// a prevented contextmenu opens no menu, so the pointer keeps its events
				!(event.type === "contextmenu" && event.defaultPrevented),
		),
		// a new press of the pointer cancels the press whose release the page missed
		map((event) =>
			event.type === "pointerdown"
				? new PointerEvent("pointercancel", event)
				: event,
		),
		takeWhile((event) => !releasesPointer(event, button), true),
		map((event) => {
			const received = afterEventReceived(event);

			if (releasesPointer(event, button)) {
				releases.add(received);
			}

			if (followsMissedRelease(event, button)) {
				missedReleases.add(received);
			}

			return received;
		}),
	);

/**
 * Each press on `target` that `startsGesture` accepts, as `afterEventReceived`
 * changes it, then the events of its pointer on `document` until the release
 * of its button. A press is a `pointerdown`, or a move that presses a button
 * while another button stays pressed.
 */
export const followPresses = ({
	target,
	document,
	afterEventReceived,
	startsGesture,
}: {
	target: EventTarget;
	document: Document;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
	/** Whether a press, as `afterEventReceived` changed it, starts a gesture. */
	startsGesture: (press: PointerEvent) => boolean;
}): Observable<PointerEvent> =>
	defer(() => {
		/** The pointers whose events a press follows. */
		const followed = new Set<number>();

		return merge(
			fromEvent<PointerEvent>(target, "pointerdown"),
			fromEvent<PointerEvent>(target, "pointermove").pipe(
				// WebKit repeats the `button` of such a press on the next move, so it presses only a pointer that no press follows
				filter(
					(event) => isChordedPress(event) && !followed.has(event.pointerId),
				),
			),
		).pipe(
			mergeMap((event) => {
				// the browser's, as the release is told from the browser's events
				const { pointerId, button } = event;
				const press = afterEventReceived(event);

				if (!startsGesture(press)) {
					return EMPTY;
				}

				presses.add(press);
				followed.add(pointerId);

				return merge(
					of(press),
					followPointer({ document, pointerId, button, afterEventReceived }),
				).pipe(
					// a new `pointerdown` of the pointer ends its previous press first, in the capture phase
					finalize(() => followed.delete(pointerId)),
				);
			}),
		);
	});

type TrackedPointers = {
	event?: PointerEvent;
	pointers: Record<number, PointerEvent>;
};

/**
 * The pressed pointers after each event of `pointerEvent$`, which has each
 * press, then the events of its pointer until its release. It skips the
 * events of a pointer pressed before it subscribed.
 */
export const trackPointers = (pointerEvent$: Observable<PointerEvent>) =>
	pointerEvent$.pipe(
		scan<PointerEvent, TrackedPointers>(
			({ pointers }, event) => {
				if (!isPointerDownEvent(event) && !(event.pointerId in pointers)) {
					return { pointers };
				}

				const { [event.pointerId]: _previous, ...others } = pointers;

				return {
					event,
					pointers: isPointerOffEvent(event)
						? others
						: { ...others, [event.pointerId]: event },
				};
			},
			{ pointers: {} },
		),
		filter(
			(tracked): tracked is Required<TrackedPointers> =>
				tracked.event !== undefined,
		),
		map(({ event, pointers }) => ({
			event,
			pointers: Object.values(pointers),
		})),
	);
