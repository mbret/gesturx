import { Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { type PinchEvent, PinchRecognizer } from "../../core/index.ts";
import type { Settings } from "../App.tsx";
import { Field } from "../chakra/ui/field.tsx";
import {
	NumberInputField,
	NumberInputRoot,
} from "../chakra/ui/number-input.tsx";
import { ControlBox } from "../controls/ControlBox.tsx";
import type { AppRecognizable } from "../useRecognizable.ts";

export const PinchControls = ({
	recognizable,
	settings,
	setSettings,
}: {
	recognizable: AppRecognizable;
	settings: Settings;
	setSettings: (stateUpdate: (state: Settings) => Settings) => void;
}) => {
	const [event, setEvent] = useState<PinchEvent | undefined>(undefined);
	const { pinchThreshold } = settings;
	const pinchRecognizer = recognizable.recognizers.find(
		(recognizer): recognizer is PinchRecognizer =>
			recognizer instanceof PinchRecognizer,
	);

	/**
	 * Update settings from controls
	 */
	useEffect(() => {
		pinchRecognizer?.update({
			options: {
				threshold: pinchThreshold,
			},
		});
	}, [pinchRecognizer, pinchThreshold]);

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (
				event.type === "pinchEnd" ||
				event.type === "pinchMove" ||
				event.type === "pinchStart"
			) {
				setEvent(event);
			}

			if (event.type === "pinchEnd") {
				setEvent(undefined);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	return (
		<ControlBox>
			<Text fontSize="xs">scale: ×{(event?.scale ?? 1).toFixed(2)}</Text>
			<Text fontSize="xs">
				stepScale: ×{(event?.stepScale ?? 1).toFixed(3)}
			</Text>
			<Text fontSize="xs">distance: {(event?.distance ?? 0).toFixed(0)}px</Text>
			<Text fontSize="xs">
				deltaDistance: {(event?.deltaDistance ?? 0).toFixed(0)}px
			</Text>
			<Field label="threshold (px)" mt={1}>
				<NumberInputRoot
					defaultValue={settings.pinchThreshold.toString()}
					min={0}
					max={9999}
					onValueChange={(e) => {
						setSettings((state) => ({
							...state,
							pinchThreshold: Number.parseInt(e.value, 10),
						}));
					}}
				>
					<NumberInputField />
				</NumberInputRoot>
			</Field>
		</ControlBox>
	);
};
