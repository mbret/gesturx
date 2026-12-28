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
		expectTypeOf<gesturx.HoldRecognizerOptions>().toHaveProperty("fingers");
		expectTypeOf<gesturx.PanRecognizerOptions>().toHaveProperty("threshold");
		expectTypeOf<gesturx.PinchRecognizerOptions>().toHaveProperty("threshold");
		expectTypeOf<gesturx.RotateRecognizerOptions>().toHaveProperty("fingers");
		expectTypeOf<gesturx.SwipeRecognizerOptions>().toHaveProperty(
			"minVelocity",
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

	it("exports the types of the configs and of custom gestures", () => {
		// only tsc checks it, as part of npm run build
		expectTypeOf<gesturx.GestureSettings>().toHaveProperty("fingers");
		expectTypeOf<
			gesturx.RecognizableConfig<gesturx.PanRecognizer[]>
		>().toHaveProperty("recognizers");
		expectTypeOf<
			gesturx.RecognizableConfig<gesturx.PanRecognizer[]>
		>().not.toHaveProperty("options");
		expectTypeOf<gesturx.PanRecognizer>().toExtend<gesturx.RecognizerLike>();
		expectTypeOf<gesturx.Recognizer>().toExtend<gesturx.RecognizerLike>();
		expectTypeOf<
			gesturx.RecognizableEvent<gesturx.PanRecognizer[]>["event"]
		>().toEqualTypeOf<gesturx.PanEvent>();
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
