import { describe, expect, it } from "vitest";
import {
	createContainer,
	drag,
	pointerTypes,
} from "../../tests/browser/input.ts";
import { typesFor } from "../../tests/utils.ts";
import { PanRecognizer } from "../pan/PanRecognizer.ts";

describe.each(pointerTypes)("With the %s", (pointerType) => {
	// after each listener of an event that comes from real input, the browser runs the microtasks, where a held update() applies
	it("applies an update() from a handler after the other recognizers read the same event", async () => {
		const container = createContainer();
		const other = new PanRecognizer({ container });
		const subscription = new PanRecognizer({ container }).events$.subscribe(
			({ type }) => {
				if (type === "panStart") other.update({ container: null });
			},
		);

		const types = await typesFor(other.events$, () =>
			drag(pointerType, {
				press: { x: 100, y: 100 },
				moves: [
					{ at: 30, x: 150, y: 100 },
					{ at: 60, x: 200, y: 100 },
				],
				liftAt: 90,
			}),
		);

		subscription.unsubscribe();

		// it starts at the event that starts the first pan, then the update ends it
		expect(types).toEqual(["panStart", "panEnd"]);
	});
});
