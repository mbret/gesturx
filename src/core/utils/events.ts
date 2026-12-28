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
	share,
	takeWhile,
	tap,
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
 * Whether the browser's `event` is the first move after a `pointerup` that the
 * page didn't receive, for a pointer pressed with the button `button`. The
 * move that releases that button while another button stays pressed has a
 * `button` of `button`.
 */
const followsMissedRelease = (event: PointerEvent, button: number) =>
	event.type === "pointermove" &&
	event.button !== button &&
	releasesPointer(event, button);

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
 * An event of a pointer that a recognizer follows, with what it does to that
 * pointer. The recognizer tells it from the browser's event and the button of
 * the press. So two recognizers can see one event as different kinds, and an
 * `afterEventReceived` that changes the event doesn't change its kind.
 */
export type PointerRecord = {
	/**
	 * `"press"` for the press of the pointer, `"release"` for its release, and
	 * `"move"` for its other events.
	 */
	kind: "press" | "move" | "release";
	/**
	 * Whether the event is the first move after a `pointerup` that the page
	 * didn't receive. Such a move is a release.
	 */
	missedRelease: boolean;
	/** The event, as `afterEventReceived` changed it. */
	event: PointerEvent;
};

/**
 * The stream that `listen` makes for each target. Its subscribers share its
 * listeners, and the last one to leave removes them. So the recognizers of a
 * container don't each add the same listeners.
 */
const sharedPerTarget = <Target extends object>(
	listen: (target: Target) => Observable<PointerEvent>,
) => {
	const streams = new WeakMap<Target, Observable<PointerEvent>>();

	return (target: Target) => {
		const stream = streams.get(target) ?? listen(target).pipe(share());

		streams.set(target, stream);

		return stream;
	};
};

/** The browser's events that press a button, or a finger, on an element. */
const pressesOn = sharedPerTarget((element: Element) =>
	merge(
		fromEvent<PointerEvent>(element, "pointerdown"),
		fromEvent<PointerEvent>(element, "pointermove").pipe(
			filter(isChordedPress),
		),
	),
);

/** The browser's events of the pointers on a document, to follow a press. */
const pointerEventsOn = sharedPerTarget((document: Document) =>
	merge(
		// in the capture phase, so that an element that stops their propagation can't hide them
		...[
			"pointerdown",
			"pointermove",
			"pointerup",
			"pointercancel",
			"pointerout",
		].map((type) => fromEvent<PointerEvent>(document, type, { capture: true })),
		// in the bubble phase, so that an element that stops its propagation keeps the gesture
		fromEvent<PointerEvent>(document, "contextmenu"),
	),
);

/** The elements that show another document, which gets their pointer events. */
const frameNames = new Set(["IFRAME", "FRAME", "OBJECT", "EMBED"]);

/**
 * Whether `event` is a `pointerout` of a mouse or a pen onto an element that
 * shows another document. The page gets no event of the pointer over it.
 */
const entersFrame = (event: PointerEvent) =>
	event.type === "pointerout" &&
	(event.pointerType === "mouse" || event.pointerType === "pen") &&
	frameNames.has((event.relatedTarget as Node | null)?.nodeName ?? "");

/**
 * Sends the next events of the pointer `pointerId` to `target`, also over
 * another document. A dispatched event has no active pointer, so the capture
 * can fail.
 */
const capturePointer = (target: Element, pointerId: number) => {
	try {
		if (!target.hasPointerCapture(pointerId)) {
			target.setPointerCapture(pointerId);
		}
	} catch {
		// the page keeps the events it gets
	}
};

/**
 * The events of the pointer `pointerId` on the document of `target`, as
 * `afterEventReceived` changes them, until the release of `button`, the
 * `button` of its press. When a mouse or a pen goes onto an iframe, `target`
 * captures the pointer, so that the page keeps its events.
 */
const followPointer = ({
	target,
	pointerId,
	button,
	afterEventReceived,
}: {
	target: Element;
	pointerId: number;
	button: number;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
}) =>
	pointerEventsOn(target.ownerDocument).pipe(
		filter((event) => event.pointerId === pointerId),
		tap((event) => {
			if (entersFrame(event)) {
				capturePointer(target, pointerId);
			}
		}),
		filter(
			(event) =>
				event.type !== "pointerout" &&
				// a prevented contextmenu opens no menu, so the pointer keeps its events
				!(event.type === "contextmenu" && event.defaultPrevented),
		),
		map((received): PointerRecord => {
			// a new press of the pointer cancels the press whose release the page missed
			const event =
				received.type === "pointerdown"
					? new PointerEvent("pointercancel", received)
					: received;

			return {
				kind: releasesPointer(event, button) ? "release" : "move",
				missedRelease: followsMissedRelease(event, button),
				event: afterEventReceived(event),
			};
		}),
		takeWhile(({ kind }) => kind !== "release", true),
	);

/**
 * Each press on `target` that `startsGesture` accepts, as `afterEventReceived`
 * changes it, then the events of its pointer on the document of `target` until
 * the release of its button, each with its kind. A press is a `pointerdown`, or a move
 * that presses a button while another button stays pressed.
 */
export const followPresses = ({
	target,
	afterEventReceived,
	startsGesture,
}: {
	target: Element;
	afterEventReceived: (event: PointerEvent) => PointerEvent;
	/** Whether a press, as `afterEventReceived` changed it, starts a gesture. */
	startsGesture: (press: PointerEvent) => boolean;
}): Observable<PointerRecord> =>
	defer(() => {
		/** The pointers whose events a press follows. */
		const followed = new Set<number>();

		return pressesOn(target).pipe(
			// WebKit repeats the `button` of a chorded press on the next move, so it presses only a pointer that no press follows
			filter(
				({ type, pointerId }) =>
					type === "pointerdown" || !followed.has(pointerId),
			),
			mergeMap((event) => {
				// the browser's, as the release is told from the browser's events
				const { pointerId, button } = event;
				const press = afterEventReceived(event);

				if (!startsGesture(press)) {
					return EMPTY;
				}

				followed.add(pointerId);

				return merge(
					of<PointerRecord>({
						kind: "press",
						missedRelease: false,
						event: press,
					}),
					// it reads the document of the target at each press, as the target can move to another document
					followPointer({ target, pointerId, button, afterEventReceived }),
				).pipe(
					// a new `pointerdown` of the pointer ends its previous press first, in the capture phase
					finalize(() => followed.delete(pointerId)),
				);
			}),
		);
	});

/**
 * Each record of `pointerRecord$`, with the pressed pointers after it.
 * `pointerRecord$` has each press, then the events of its pointer until its
 * release. It skips the events of a pointer pressed before it subscribed.
 */
export const trackPointers = (pointerRecord$: Observable<PointerRecord>) =>
	defer(() => {
		/** The latest event of each pressed pointer, by `pointerId`. */
		const pressed: Record<number, PointerEvent> = {};

		return pointerRecord$.pipe(
			filter(
				({ kind, event }) => kind === "press" || event.pointerId in pressed,
			),
			map((record) => {
				const { kind, event } = record;

				if (kind === "release") {
					delete pressed[event.pointerId];
				} else {
					pressed[event.pointerId] = event;
				}

				return { ...record, pointers: Object.values(pressed) };
			}),
		);
	});
