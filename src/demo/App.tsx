import { memo, useState } from "react";
import type { Direction } from "../core/index.ts";
import { Toaster } from "./chakra/ui/toaster.tsx";
import { Controls } from "./controls/Controls.tsx";
import { GesturesBox } from "./gesturesBox/GesturesBox.tsx";
import { useHold } from "./holds/useHold.tsx";
import { OffsetCard } from "./offset/OffsetCard.tsx";
import { Pan } from "./Pan.tsx";
import { useSwipe } from "./swipes/useSwipe.tsx";
import { useTap } from "./taps/useTap.tsx";
import { CenterTracker } from "./trackers/CenterTracker.tsx";
import { useTrackFingers } from "./trackers/useTrackFingers.tsx";
import { useRecognizable } from "./useRecognizable.ts";

export type Settings = {
	maxTaps: number;
	holdFingers: number;
	holdThreshold: number;
	holdDelay: number;
	panFingers: number;
	panThreshold: number;
	panDelay: number;
	panDirection: Direction;
	pinchThreshold: number;
	rotateFingers: number;
	rotateThreshold: number;
};

function App() {
	const [settings, setSettings] = useState<Settings>({
		maxTaps: 3,
		holdFingers: 1,
		holdThreshold: 0,
		holdDelay: 500,
		panDelay: 0,
		panFingers: 1,
		panThreshold: 15,
		panDirection: "all",
		pinchThreshold: 15,
		rotateFingers: 2,
		rotateThreshold: 15,
	});
	const { recognizable, containerRef } = useRecognizable();

	/**
	 * Detect user taps
	 */
	useTap({ recognizable, maxTaps: settings.maxTaps });

	/**
	 * Detect when user is holding the pan
	 */
	useHold({ recognizable, settings });

	/**
	 * Detect swipes
	 */
	useSwipe({
		recognizable,
	});

	/**
	 * Track number of fingers active
	 */
	const { fingers } = useTrackFingers(recognizable);

	return (
		<>
			<Controls
				fingers={fingers}
				settings={settings}
				setSettings={setSettings}
				onSettingsChange={(newSettings) => setSettings(newSettings)}
				recognizable={recognizable}
			/>
			<Pan containerRef={containerRef}>
				<GesturesBox recognizable={recognizable} settings={settings} />
				<CenterTracker recognizable={recognizable} />
				<OffsetCard />
			</Pan>
			<Toaster />
		</>
	);
}

export default memo(App);
