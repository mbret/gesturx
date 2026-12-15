import { describe, expect, expectTypeOf, it } from "vitest";
import * as gesturx from "./index.ts";

describe("gesturx", () => {
	it.each([
		"HoldRecognizer",
		"PanRecognizer",
		"PinchRecognizer",
		"Recognizable",
		"Recognizer",
		"RotateRecognizer",
		"SwipeRecognizer",
		"TapRecognizer",
	])("exports %s", (name) => {
		expect(gesturx).toHaveProperty(name, expect.any(Function));
	});

	it("exports the offset operator and its types", () => {
		expect(gesturx).toHaveProperty("offset", expect.any(Function));
		// only tsc checks the types, as part of npm run build
		expectTypeOf<gesturx.OffsetOptions>().toHaveProperty("inertia");
		expectTypeOf<gesturx.OffsetBounds>().toHaveProperty("scale");
		expectTypeOf<gesturx.OffsetEvent<gesturx.PanEvent>>().toHaveProperty(
			"offsetX",
		);
	});

	it("exports the type of the hold events", () => {
		// only tsc checks it, as part of npm run build
		expectTypeOf<gesturx.HoldEvent["type"]>().toEqualTypeOf<
			"holdStart" | "holdEnd"
		>();
	});

	it("exports the types of the options, the events and the state", () => {
		// only tsc checks it, as part of npm run build
		expectTypeOf<gesturx.HoldRecognizerOptions>().toHaveProperty("numInputs");
		expectTypeOf<gesturx.PanRecognizerOptions>().toHaveProperty("posThreshold");
		expectTypeOf<gesturx.PinchRecognizerOptions>().toHaveProperty(
			"posThreshold",
		);
		expectTypeOf<gesturx.RotateRecognizerOptions>().toHaveProperty("numInputs");
		expectTypeOf<gesturx.SwipeRecognizerOptions>().toHaveProperty(
			"escapeVelocity",
		);
		expectTypeOf<gesturx.TapRecognizerOptions>().toHaveProperty("maxTaps");
		expectTypeOf<gesturx.Direction>().toEqualTypeOf<
			"all" | "horizontal" | "vertical"
		>();
		expectTypeOf<gesturx.RecognizerEvent>().toHaveProperty("pointers");
		expectTypeOf<gesturx.RecognizableState>().toHaveProperty("fingers");
		expectTypeOf<"touch">().toExtend<gesturx.PointerType>();
		expectTypeOf<"middle">().toExtend<gesturx.PointerButton>();
		expectTypeOf<gesturx.PointerRecord["kind"]>().toEqualTypeOf<
			"press" | "move" | "release"
		>();
	});

	it("takes any recognizer as a failWith source", () => {
		// only tsc checks it, as part of npm run build
		expectTypeOf<gesturx.PanRecognizer>().toExtend<gesturx.FailWith>();
		expectTypeOf<gesturx.PinchRecognizer>().toExtend<gesturx.FailWith>();
		expectTypeOf<gesturx.RotateRecognizer>().toExtend<gesturx.FailWith>();
		expectTypeOf<gesturx.HoldRecognizer>().toExtend<gesturx.FailWith>();
		expectTypeOf<gesturx.TapRecognizer>().toExtend<gesturx.FailWith>();
		expectTypeOf<gesturx.SwipeRecognizer>().toExtend<gesturx.FailWith>();
	});
});
