import type {
	HoldRecognizerOptions,
	PanRecognizerOptions,
	PinchRecognizerOptions,
	RecognizableUpdate,
	RotateRecognizerOptions,
	SwipeRecognizerOptions,
	TapRecognizerOptions,
} from "../core/index.ts";

/**
 * Built from the option types of the library, so that a new option of a
 * recognizer doesn't compile without a default and a field.
 */
export type Settings = {
	shared: Required<
		Omit<RecognizableUpdate, "container" | "afterEventReceived">
	>;
	tap: Required<TapRecognizerOptions>;
	pan: Required<PanRecognizerOptions>;
	pinch: Required<PinchRecognizerOptions>;
	rotate: Required<RotateRecognizerOptions>;
	swipe: Required<SwipeRecognizerOptions>;
	hold: Required<HoldRecognizerOptions>;
	/** Only the options that change a pan: the card has no pinch. */
	offset: {
		/** Whether the bounds are the box of the card. */
		bounds: boolean;
		rubberband: number;
		inertia: boolean;
		deceleration: number;
	};
};

export const defaultSettings: Settings = {
	shared: {
		pointerTypes: ["mouse", "pen", "touch"],
		buttons: ["primary"],
	},
	tap: { maxTaps: 1, interval: 0, maxPressTime: 150, tolerance: 10 },
	pan: { threshold: 15, delay: 0, fingers: 1, direction: "all" },
	pinch: { threshold: 0, wheel: true },
	rotate: { threshold: 15, fingers: 2 },
	swipe: { minVelocity: 0.9, direction: "all" },
	hold: { delay: 500, fingers: 1, threshold: 0 },
	// not the defaults of the library, which leave the card without bounds and inertia
	offset: {
		bounds: true,
		rubberband: 0.15,
		inertia: true,
		deceleration: 0.002,
	},
};

const defaultInterval = (maxTaps: number) => (maxTaps > 1 ? 300 : 0);

/** Keeps `interval` at its default, which depends on `maxTaps`, until the user changes it. */
export const updateInterval = (
	previous: Settings["tap"],
	next: Settings["tap"],
): Settings["tap"] =>
	next.maxTaps !== previous.maxTaps &&
	previous.interval === defaultInterval(previous.maxTaps)
		? { ...next, interval: defaultInterval(next.maxTaps) }
		: next;
