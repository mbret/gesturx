import { Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { IoArrowForward } from "react-icons/io5";
import { RotateRecognizer } from "../../core/index.ts";
import type { Settings } from "../App.tsx";
import { Field } from "../chakra/ui/field.tsx";
import {
	NumberInputField,
	NumberInputRoot,
} from "../chakra/ui/number-input.tsx";
import { ControlBox } from "../controls/ControlBox.tsx";
import type { AppRecognizable } from "../useRecognizable.ts";

export const RotateControls = ({
	recognizable,
	settings,
	setSettings,
}: {
	recognizable: AppRecognizable;
	settings: Settings;
	setSettings: (stateUpdate: (state: Settings) => Settings) => void;
}) => {
	const [rotation, setRotation] = useState(0);
	const { rotateFingers, rotateThreshold } = settings;

	useEffect(() => {
		const sub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "rotateMove") {
				setRotation(event.rotation);
			}

			if (event.type === "rotateEnd") {
				setRotation(0);
			}
		});

		return () => {
			sub.unsubscribe();
		};
	}, [recognizable]);

	const rotateRecognizer = recognizable.recognizers.find(
		(recognizer): recognizer is RotateRecognizer =>
			recognizer instanceof RotateRecognizer,
	);

	/**
	 * Update settings from controls
	 */
	useEffect(() => {
		rotateRecognizer?.update({
			options: {
				fingers: rotateFingers,
				threshold: rotateThreshold,
			},
		});
	}, [rotateRecognizer, rotateFingers, rotateThreshold]);

	return (
		<ControlBox>
			<Text fontSize="xs">
				rotation: <IoArrowForward size="20" transform={`rotate(${rotation})`} />{" "}
				{rotation.toFixed(0)} deg
			</Text>

			<Field label="threshold (px)" mt={1}>
				<NumberInputRoot
					defaultValue={settings.rotateThreshold.toString()}
					min={0}
					max={9999}
					onValueChange={(e) =>
						setSettings((state) => ({
							...state,
							rotateThreshold: Number.parseInt(e.value, 10),
						}))
					}
				>
					<NumberInputField />
				</NumberInputRoot>
			</Field>

			<Field label="fingers" mt={1}>
				<NumberInputRoot
					defaultValue={settings.rotateFingers.toString()}
					min={0}
					max={9999}
					onValueChange={(e) =>
						setSettings((state) => ({
							...state,
							rotateFingers: Number.parseInt(e.value, 10),
						}))
					}
				>
					<NumberInputField />
				</NumberInputRoot>
			</Field>
		</ControlBox>
	);
};
