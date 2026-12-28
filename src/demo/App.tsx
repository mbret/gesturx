import { memo, useState } from "react";
import { Toaster } from "./chakra/ui/toaster.tsx";
import { Controls } from "./controls/Controls.tsx";
import { GesturesBox } from "./gesturesBox/GesturesBox.tsx";
import { Header } from "./Header.tsx";
import { useHold } from "./holds/useHold.tsx";
import { OffsetCard } from "./offset/OffsetCard.tsx";
import { Pan } from "./Pan.tsx";
import { defaultSettings } from "./settings.ts";
import { useSwipe } from "./swipes/useSwipe.tsx";
import { useTap } from "./taps/useTap.tsx";
import { CenterTracker } from "./trackers/CenterTracker.tsx";
import { useTrackFingers } from "./trackers/useTrackFingers.tsx";
import { useRecognizable } from "./useRecognizable.ts";

function App() {
	const [settings, setSettings] = useState(defaultSettings);
	const { recognizable, containerRef } = useRecognizable(settings);

	/**
	 * Detect user taps
	 */
	useTap({ recognizable });

	/**
	 * Detect when user is holding the pan
	 */
	useHold({ recognizable });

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
			<Header />
			<Controls
				fingers={fingers}
				settings={settings}
				onSettingsChange={setSettings}
				recognizable={recognizable}
			/>
			<Pan
				containerRef={containerRef}
				preventsContextMenu={settings.shared.buttons.includes("secondary")}
			>
				<GesturesBox recognizable={recognizable} />
				<CenterTracker recognizable={recognizable} />
				<OffsetCard settings={settings.offset} />
			</Pan>
			<Toaster />
		</>
	);
}

export default memo(App);
