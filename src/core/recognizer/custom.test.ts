import { BehaviorSubject, map, type Observable } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { PinchRecognizer } from "../pinch/PinchRecognizer.ts";
import { RotateRecognizer } from "../rotate/RotateRecognizer.ts";
import { sendPointer } from "../testing/index.ts";
import {
	type FailWith,
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
	type RecognizerEvent,
} from "./Recognizer.ts";

let container = createContainer();

beforeEach(() => {
	container = createContainer();
});

interface DragEvent extends RecognizerEvent {
	type: "dragStart" | "dragMove" | "dragEnd";
}

interface DragOptions {
	/** The distance in px before the drag starts. */
	threshold?: number;
}

const dragTypes = {
	start: "dragStart",
	move: "dragMove",
	end: "dragEnd",
} as const;

/** A custom recognizer as the README writes one. */
class DragRecognizer extends Recognizer<DragOptions, DragEvent> {
	public events$: Observable<DragEvent>;

	constructor(config?: RecognizerConfig<DragOptions>) {
		super(config);

		this.events$ = this.pan$.pipe(
			map(({ type, ...event }) => ({ ...event, type: dragTypes[type] })),
			this.reportFingers((event) => event.type === "dragEnd"),
		);
	}

	protected override gestureSettings({
		threshold = 10,
	}: DragOptions = {}): GestureSettings {
		return { threshold };
	}
}

/** A drag of one finger to each `x`, from x 0. It lifts at the last `x`. */
const drag = async (on: HTMLElement, xs: number[]) => {
	sendPointer(on, "pointerdown", { x: 0, y: 0 });

	for (const x of xs) {
		await waitFor(5);
		sendPointer(on, "pointermove", { x, y: 0 });
	}

	await waitFor(5);
	sendPointer(on, "pointerup", { x: xs[xs.length - 1] ?? 0, y: 0 });
	await waitFor(5);
};

const typesFor = async (
	events$: Observable<{ type: string }>,
	gesture: () => Promise<void>,
) => (await eventsFor(events$, gesture)).map(({ type }) => type);

describe("A custom recognizer built on pan$, with failWith", () => {
	const blocked = (running: boolean) => {
		const running$ = new BehaviorSubject(running);
		const failWith: FailWith[] = [{ running$ }];

		return { running$, failWith };
	};

	it("ends its gesture at once when a source starts, and stops running", async () => {
		const { running$, failWith } = blocked(false);
		const recognizer = new DragRecognizer({ container, failWith });
		const running: boolean[] = [];
		const watching = recognizer.running$.subscribe((value) =>
			running.push(value),
		);

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });

			for (const x of [20, 30]) {
				await waitFor(5);
				sendPointer(container, "pointermove", { x, y: 0 });
			}

			await waitFor(5);
			running$.next(true);
			sendPointer(container, "pointermove", { x: 40, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 40, y: 0 });
			running$.next(false);
		});

		watching.unsubscribe();

		expect(events).toMatchObject([
			{ type: "dragStart" },
			{ type: "dragMove", deltaX: 10 },
			// where the fingers were when the source started
			{ type: "dragEnd", deltaX: 10, velocityX: 0 },
		]);
		expect(running).toEqual([false, true, false]);
	});

	it("doesn't block the recognizers that fail with it, after failWith ended its gesture", async () => {
		const { running$, failWith } = blocked(false);
		const recognizer = new DragRecognizer({ container, failWith });
		const panContainer = createContainer();
		const expected = await typesFor(
			new PanRecognizer({ container: panContainer }).events$,
			() => drag(panContainer, [20, 40, 60]),
		);
		const pan = new PanRecognizer({
			container: panContainer,
			failWith: [recognizer],
		});
		const dragging = recognizer.events$.subscribe();

		const types = await typesFor(pan.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 20, y: 0 });
			await waitFor(5);
			running$.next(true);
			sendPointer(container, "pointerup", { x: 20, y: 0 });
			running$.next(false);
			await drag(panContainer, [20, 40, 60]);
		});

		dragging.unsubscribe();

		expect(expected).toContain("panEnd");
		expect(types).toEqual(expected);
	});

	it("drops a gesture that starts while a source runs, also after the source stops, until its fingers lift", async () => {
		const expected = await typesFor(
			new DragRecognizer({ container }).events$,
			() => drag(container, [20, 40, 60]),
		);
		const { running$, failWith } = blocked(true);
		const recognizer = new DragRecognizer({ container, failWith });

		const types = await typesFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			// past the threshold: the drag would start here
			sendPointer(container, "pointermove", { x: 20, y: 0 });
			await waitFor(5);
			running$.next(false);

			for (const x of [40, 60]) {
				await waitFor(5);
				sendPointer(container, "pointermove", { x, y: 0 });
			}

			sendPointer(container, "pointerup", { x: 60, y: 0 });
			await waitFor(5);
			// the next press starts a drag
			await drag(container, [20, 40, 60]);
		});

		expect(expected).toContain("dragEnd");
		expect(types).toEqual(expected);
	});

	it("ends its gesture after the start event when the start handler starts a source", async () => {
		const { running$, failWith } = blocked(false);
		const recognizer = new DragRecognizer({ container, failWith });
		const handled: string[] = [];
		const opening = recognizer.events$.subscribe(({ type }) => {
			handled.push(type);

			if (type === "dragStart") running$.next(true);
		});

		const types = await typesFor(recognizer.events$, () =>
			drag(container, [20, 40, 60]),
		);

		opening.unsubscribe();

		// every subscriber gets the start event before the end event
		expect(handled).toEqual(["dragStart", "dragEnd"]);
		expect(types).toEqual(["dragStart", "dragEnd"]);
	});

	it("ends its gesture after the start event when the start handler moves a finger, then starts a source", async () => {
		const { running$, failWith } = blocked(false);
		const recognizer = new DragRecognizer({ container, failWith });
		const running: boolean[] = [];
		const watching = recognizer.running$.subscribe((value) =>
			running.push(value),
		);
		const handled: string[] = [];
		const opening = recognizer.events$.subscribe(({ type }) => {
			handled.push(type);

			if (type === "dragStart") {
				// the move event of this pointer event comes before the start event returns
				sendPointer(container, "pointermove", { x: 30, y: 0 });
				running$.next(true);
			}
		});

		const types = await typesFor(recognizer.events$, () =>
			drag(container, [20, 40, 60]),
		);

		opening.unsubscribe();
		watching.unsubscribe();

		expect(handled).toEqual(["dragStart", "dragMove", "dragEnd"]);
		expect(types[types.length - 1]).toBe("dragEnd");
		expect(running).toEqual([false, true, false]);
	});

	it("ends its gesture after the start event when the start handler starts a source, then releases the finger", async () => {
		const { running$, failWith } = blocked(false);
		const recognizer = new DragRecognizer({ container, failWith });
		const running: boolean[] = [];
		const watching = recognizer.running$.subscribe((value) =>
			running.push(value),
		);
		const handled: string[] = [];
		const opening = recognizer.events$.subscribe(({ type }) => {
			handled.push(type);

			if (type === "dragStart") {
				running$.next(true);
				// the gesture completes before the start event returns
				sendPointer(container, "pointerup", { x: 20, y: 0 });
			}
		});

		const types = await typesFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointermove", { x: 20, y: 0 });
			await waitFor(5);
		});

		opening.unsubscribe();
		watching.unsubscribe();

		expect(handled).toEqual(["dragStart", "dragEnd"]);
		expect(types).toEqual(handled);
		expect(running).toEqual([false, true, false]);
	});
});

describe("gestureSettings() of a custom recognizer", () => {
	it("gives the settings of the gesture from the options, after update() too", async () => {
		const recognizer = new DragRecognizer({
			container,
			options: { threshold: 10 },
		});

		const types = await typesFor(recognizer.events$, async () => {
			recognizer.update({ options: { threshold: 500 } });
			await drag(container, [100]);
			recognizer.update({ options: { threshold: 50 } });
			await drag(container, [40, 100]);
		});

		// the 100 px drag doesn't pass 500 px, and the second one starts at 100 px only
		expect(types).toEqual(["dragStart", "dragEnd"]);
	});

	it("keeps the settings of a gesture in progress, so that an update applies from the next gesture", async () => {
		const recognizer = new DragRecognizer({
			container,
			options: { threshold: 10 },
		});

		const events = await eventsFor(recognizer.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 });
			await waitFor(5);
			recognizer.update({ options: { threshold: 500 } });
			sendPointer(container, "pointermove", { x: 20, y: 0 });
			await waitFor(5);
			sendPointer(container, "pointerup", { x: 20, y: 0 });
			await waitFor(5);
			await drag(container, [20]);
		});

		expect(events.map(({ type }) => type)).toEqual(["dragStart", "dragEnd"]);
	});

	it("doesn't take a second argument in update()", () => {
		const recognizer = new DragRecognizer({ container });

		// @ts-expect-error the options are the only source of the settings
		recognizer.update({}, { threshold: 500 });
	});

	it.each<
		[
			string,
			() => {
				events$: Observable<unknown>;
				update: (config: { options: { threshold: number } }) => void;
			},
		]
	>([
		["RotateRecognizer", () => new RotateRecognizer({ container })],
		["PinchRecognizer", () => new PinchRecognizer({ container })],
	])(
		"keeps two fingers for a %s after an update of its options",
		async (_, create) => {
			const recognizer = create();

			recognizer.update({ options: { threshold: 0 } });

			const events = await eventsFor(recognizer.events$, () =>
				drag(container, [20, 40, 60]),
			);
			const twoFingerEvents = await eventsFor(recognizer.events$, async () => {
				sendPointer(
					container,
					"pointerdown",
					{ x: 0, y: 100 },
					{ pointerId: 2 },
				);
				await drag(container, [20, 40, 60]);
				sendPointer(container, "pointerup", { x: 0, y: 100 }, { pointerId: 2 });
				await waitFor(5);
			});

			expect(events).toEqual([]);
			// so that the recognizer recognizes a gesture of two fingers
			expect(twoFingerEvents).not.toEqual([]);
		},
	);
});
