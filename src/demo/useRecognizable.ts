import { useEffect, useState } from "react";
import { distinctUntilChanged, fromEvent, map, startWith } from "rxjs";
import {
	type FailWith,
	HoldRecognizer,
	PanRecognizer,
	PinchRecognizer,
	Recognizable,
	RotateRecognizer,
	SwipeRecognizer,
	TapRecognizer,
} from "../core/index.ts";
import type { Settings } from "./settings.ts";

export type AppRecognizable = ReturnType<
	typeof useRecognizable
>["recognizable"];

/**
 * Example of how to fail a gesture on specific event
 */
const failWithTextSelection: FailWith = {
	running$: fromEvent(document, "selectionchange").pipe(
		// so that it tells the selection when subscribed, as failWith expects
		startWith(undefined),
		map(() => !!document.getSelection()?.toString()),
		distinctUntilChanged(),
	),
};

const panRecognizer = new PanRecognizer({
	failWith: [failWithTextSelection],
});
const swipeRecognizer = new SwipeRecognizer({
	failWith: [failWithTextSelection],
});
const rotateRecognizer = new RotateRecognizer();
const pinchRecognizer = new PinchRecognizer();
const holdRecognizer = new HoldRecognizer();
const tapRecognizer = new TapRecognizer({
	failWith: [panRecognizer],
});

export const useRecognizable = (settings: Settings) => {
	const [container, containerRef] = useState<HTMLElement | undefined | null>();
	const [recognizable] = useState(
		() =>
			new Recognizable({
				recognizers: [
					tapRecognizer,
					panRecognizer,
					swipeRecognizer,
					rotateRecognizer,
					pinchRecognizer,
					holdRecognizer,
				],
			}),
	);

	useEffect(() => {
		if (container) {
			recognizable.update({ container });
		}
	}, [container, recognizable]);

	useEffect(() => {
		recognizable.update(settings.shared);
		tapRecognizer.update({ options: settings.tap });
		panRecognizer.update({ options: settings.pan });
		pinchRecognizer.update({ options: settings.pinch });
		rotateRecognizer.update({ options: settings.rotate });
		swipeRecognizer.update({ options: settings.swipe });
		holdRecognizer.update({ options: settings.hold });
	}, [recognizable, settings]);

	return { recognizable, containerRef };
};
