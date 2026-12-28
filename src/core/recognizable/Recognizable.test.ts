import { BehaviorSubject } from "rxjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createContainer, eventsFor, waitFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";
import { Recognizer } from "../recognizer/Recognizer.ts";
import { TapRecognizer } from "../tap/TapRecognizer.ts";
import { sendPointer } from "../testing/index.ts";
import { Recognizable } from "./Recognizable.ts";

let container = createContainer();

beforeEach(() => {
	container = createContainer();
});

/** A drag of 50 px. */
const drag = async () => {
	sendPointer(container, "pointerdown", { x: 0, y: 0 });

	for (const x of [25, 50]) {
		await waitFor(5);
		sendPointer(container, "pointermove", { x, y: 0 });
	}

	await waitFor(5);
	sendPointer(container, "pointerup", { x: 50, y: 0 });
};

const mouse = { pointerType: "mouse" } as const;

/** Options and failWith that block a 50 px pan, if they reach it. */
const blocking = () => ({
	options: { threshold: 100 },
	failWith: [{ running$: new BehaviorSubject(true) }],
});

describe("Recognizable", () => {
	it("accepts every recognizer, built-in or custom, whatever its options", () => {
		class WithoutOptions extends Recognizer {
			public events$ = this.pan$;
		}
		class WithRequiredOptions extends Recognizer<{ size: number }> {
			public events$ = this.pan$;
		}

		const recognizable = new Recognizable({
			recognizers: [
				new PanRecognizer(),
				new TapRecognizer(),
				new WithoutOptions(),
				new WithRequiredOptions({ options: { size: 1 } }),
			],
		});

		expect(recognizable.recognizers).toHaveLength(4);
	});

	it("takes no options and no failWith, in its constructor and in update()", () => {
		const recognizers = [new PanRecognizer()];
		const { options, failWith } = blocking();
		const recognizable = new Recognizable({ recognizers });

		// @ts-expect-error set the options on each recognizer
		expect(() => new Recognizable({ recognizers, options })).not.toThrow();
		// @ts-expect-error set failWith on each recognizer
		expect(() => new Recognizable({ recognizers, failWith })).not.toThrow();
		// @ts-expect-error set the options on each recognizer
		expect(() => recognizable.update({ options })).not.toThrow();
		// @ts-expect-error set failWith on each recognizer
		expect(() => recognizable.update({ failWith })).not.toThrow();
	});

	it("keeps the pointerTypes and afterEventReceived of each recognizer when update() leaves them out", async () => {
		const received: string[] = [];
		const pan = new PanRecognizer({
			pointerTypes: ["mouse"],
			afterEventReceived: (event) => {
				received.push(event.pointerType);

				return event;
			},
		});
		const recognizable = new Recognizable({ recognizers: [pan] });

		recognizable.update({ container });

		const touchEvents = await eventsFor(recognizable.events$, drag);
		const mouseEvents = await eventsFor(recognizable.events$, async () => {
			sendPointer(container, "pointerdown", { x: 0, y: 0 }, mouse);

			for (const x of [25, 50]) {
				await waitFor(5);
				sendPointer(container, "pointermove", { x, y: 0 }, mouse);
			}

			await waitFor(5);
			sendPointer(container, "pointerup", { x: 50, y: 0 }, mouse);
		});

		expect(touchEvents).toEqual([]);
		expect(mouseEvents.map(({ event }) => event.type)).toContain("panStart");
		expect(received).toContain("mouse");
	});

	it("leaves the options and failWith of its recognizers as they are, when a cast passes them to its constructor", async () => {
		const pan = new PanRecognizer();
		new Recognizable({
			recognizers: [pan],
			container,
			...blocking(),
		} as never);

		const events = await eventsFor(pan.events$, drag);

		// the container applies
		expect(events.map(({ type }) => type)).toContain("panStart");
	});

	it("leaves the options and failWith of its recognizers as they are, when a cast passes them to update()", async () => {
		const pan = new PanRecognizer();
		const recognizable = new Recognizable({ recognizers: [pan] });

		recognizable.update({ container, ...blocking() } as never);

		const events = await eventsFor(recognizable.events$, drag);

		// the container applies
		expect(events.map(({ event }) => event.type)).toContain("panStart");
	});
});
