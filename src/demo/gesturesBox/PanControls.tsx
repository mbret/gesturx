import { Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { type Direction, PanRecognizer } from "../../core/index.ts";
import type { Settings } from "../App.tsx";
import { Field } from "../chakra/ui/field.tsx";
import {
	NativeSelectField,
	NativeSelectRoot,
} from "../chakra/ui/native-select.tsx";
import {
	NumberInputField,
	NumberInputRoot,
} from "../chakra/ui/number-input.tsx";
import { ControlBox } from "../controls/ControlBox.tsx";
import type { AppRecognizable } from "../useRecognizable.ts";

export const PanControl = ({
	recognizable,
	settings,
	setSettings,
}: {
	recognizable: AppRecognizable;
	settings: Settings;
	setSettings: (stateUpdate: (state: Settings) => Settings) => void;
}) => {
	const [isHolding, setIsHolding] = useState(false);
	const { panDelay, panDirection, panNumInputs, panPosThreshold } = settings;
	const panRecognizer = recognizable.recognizers.find(
		(recognizer): recognizer is PanRecognizer =>
			recognizer instanceof PanRecognizer,
	);

	/**
	 * Update settings from controls
	 */
	useEffect(() => {
		panRecognizer?.update({
			options: {
				numInputs: panNumInputs,
				posThreshold: panPosThreshold,
				delay: panDelay,
				direction: panDirection,
			},
		});
	}, [panRecognizer, panDelay, panDirection, panNumInputs, panPosThreshold]);

	useEffect(() => {
		const clickSub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "panStart") {
				setIsHolding(true);
			}

			if (event.type === "panEnd") {
				setIsHolding(false);
			}
		});

		return () => {
			clickSub.unsubscribe();
		};
	}, [recognizable]);

	return (
		<ControlBox>
			<Stack>
				<Text fontSize="small">Pan: {isHolding ? "true" : "false"}</Text>
				<Field label="numInputs" mt={1}>
					<NumberInputRoot
						defaultValue={settings.panNumInputs.toString()}
						min={1}
						max={99}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								panNumInputs: Number.parseInt(e.value, 10),
							}))
						}
					>
						<NumberInputField />
					</NumberInputRoot>
				</Field>

				<Field label="posThreshold (px)" mt={1}>
					<NumberInputRoot
						defaultValue={settings.panPosThreshold.toString()}
						min={0}
						max={9999}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								panPosThreshold: Number.parseInt(e.value, 10),
							}))
						}
					>
						<NumberInputField />
					</NumberInputRoot>
				</Field>

				<Field label="direction" mt={1}>
					<NativeSelectRoot size="sm">
						<NativeSelectField
							items={["all", "horizontal", "vertical"]}
							value={panDirection}
							onChange={(e) =>
								setSettings((state) => ({
									...state,
									panDirection: e.currentTarget.value as Direction,
								}))
							}
						/>
					</NativeSelectRoot>
				</Field>

				<Field label="delay (seconds)" mt={1}>
					<NumberInputRoot
						defaultValue={settings.panDelay.toString()}
						min={0}
						max={9999}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								panDelay: Number.parseInt(e.value, 10),
							}))
						}
					>
						<NumberInputField />
					</NumberInputRoot>
				</Field>
			</Stack>
		</ControlBox>
	);
};
