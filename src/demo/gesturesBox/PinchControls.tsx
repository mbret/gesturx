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
	const { pinchPosThreshold } = settings;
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
				posThreshold: pinchPosThreshold,
			},
		});
	}, [pinchRecognizer, pinchPosThreshold]);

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
				deltaDistanceScale: ×{(event?.deltaDistanceScale ?? 1).toFixed(3)}
			</Text>
			<Text fontSize="xs">distance {(event?.distance ?? 0).toFixed(0)}px</Text>
			<Field label="posThreshold (px)" mt={1}>
				<NumberInputRoot
					defaultValue={settings.pinchPosThreshold.toString()}
					min={0}
					max={9999}
					onValueChange={(e) => {
						setSettings((state) => ({
							...state,
							pinchPosThreshold: Number.parseInt(e.value, 10),
						}));
					}}
				>
					<NumberInputField />
				</NumberInputRoot>
			</Field>
		</ControlBox>
	);
};
