import { map, type Observable } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { PinchRecognizer } from "../pinch/PinchRecognizer.ts";
import { RotateRecognizer } from "../rotate/RotateRecognizer.ts";
import { sendPointer } from "../testing/index.ts";
import {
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

	it("reads them at the press, so that an update applies from the next gesture", async () => {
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
