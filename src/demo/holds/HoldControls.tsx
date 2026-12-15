import { Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { HoldRecognizer } from "../../core/index.ts";
import type { Settings } from "../App.tsx";
import { Field } from "../chakra/ui/field.tsx";
import {
	NumberInputField,
	NumberInputRoot,
} from "../chakra/ui/number-input.tsx";
import { ControlBox } from "../controls/ControlBox.tsx";
import type { AppRecognizable } from "../useRecognizable.ts";

export const HoldControls = ({
	recognizable,
	setSettings,
	settings,
}: {
	recognizable: AppRecognizable;
	settings: Settings;
	setSettings: (stateUpdate: (state: Settings) => Settings) => void;
}) => {
	const [isHolding, setIsHolding] = useState(false);
	const { holdDelay, holdFingers, holdThreshold } = settings;
	const holdRecognizer = recognizable.recognizers.find(
		(recognizer): recognizer is HoldRecognizer =>
			recognizer instanceof HoldRecognizer,
	);

	useEffect(() => {
		holdRecognizer?.update({
			options: {
				fingers: holdFingers,
				threshold: holdThreshold,
				delay: holdDelay,
			},
		});
	}, [holdRecognizer, holdDelay, holdFingers, holdThreshold]);

	useEffect(() => {
		const clickSub = recognizable.events$.subscribe(({ event }) => {
			if (event.type === "holdStart") {
				setIsHolding(true);
			}

			if (event.type === "holdEnd") {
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
				<Text fontSize="small">Hold: {isHolding ? "true" : "false"}</Text>

				<Field label="fingers" mt={1}>
					<NumberInputRoot
						defaultValue={settings.holdFingers.toString()}
						min={1}
						max={5}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								holdFingers: Number.parseInt(e.value, 10),
							}))
						}
					>
						<NumberInputField />
					</NumberInputRoot>
				</Field>

				<Field label="threshold (px)" mt={1}>
					<NumberInputRoot
						defaultValue={settings.holdThreshold.toString()}
						min={0}
						max={100}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								holdThreshold: Number.parseInt(e.value, 10),
							}))
						}
					>
						<NumberInputField />
					</NumberInputRoot>
				</Field>

				<Field label="delay (ms)" mt={1}>
					<NumberInputRoot
						defaultValue={settings.holdDelay.toString()}
						min={0}
						max={9999}
						onValueChange={(e) =>
							setSettings((state) => ({
								...state,
								holdDelay: Number.parseInt(e.value, 10),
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
