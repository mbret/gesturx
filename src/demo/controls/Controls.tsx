import { Stack, Text } from "@chakra-ui/react";
import type { PropsWithChildren } from "react";
import {
	AccordionItem,
	AccordionItemContent,
	AccordionItemTrigger,
	AccordionRoot,
} from "../chakra/ui/accordion.tsx";
import { PanStatus } from "../gesturesBox/PanStatus.tsx";
import { PinchStatus } from "../gesturesBox/PinchStatus.tsx";
import { RotateStatus } from "../gesturesBox/RotateStatus.tsx";
import { HoldStatus } from "../holds/HoldStatus.tsx";
import { type Settings, updateInterval } from "../settings.ts";
import type { AppRecognizable } from "../useRecognizable.ts";
import { OptionFields } from "./OptionFields.tsx";
import { settingsFields } from "./settingsFields.tsx";

const Section = ({ title, children }: PropsWithChildren<{ title: string }>) => (
	<AccordionItem value={title}>
		<AccordionItemTrigger px={3} py={1}>
			{title}
		</AccordionItemTrigger>
		<AccordionItemContent px={3} pt={1} pb={4}>
			<Stack gap={3}>{children}</Stack>
		</AccordionItemContent>
	</AccordionItem>
);

export const Controls = ({
	fingers,
	recognizable,
	settings,
	onSettingsChange,
}: {
	recognizable: AppRecognizable;
	fingers: number;
	settings: Settings;
	onSettingsChange: (settings: Settings) => void;
}) => {
	return (
		<AccordionRoot
			collapsible
			multiple
			position="fixed"
			top={0}
			right={0}
			zIndex={1}
			width="200px"
			maxHeight="100dvh"
			overflowY="auto"
			bgColor="bg.panel"
			color="fg"
		>
			<Section title="Recognizable">
				<Text fontSize="xs" color="fg.muted">
					Shared by tap, pan, pinch, rotate, swipe and hold.
				</Text>
				<Text fontSize="xs">fingers: {fingers}</Text>
				<OptionFields
					fields={settingsFields.shared}
					options={settings.shared}
					onChange={(shared) => onSettingsChange({ ...settings, shared })}
				/>
			</Section>

			<Section title="tap">
				<OptionFields
					fields={settingsFields.tap}
					options={settings.tap}
					onChange={(tap) =>
						onSettingsChange({
							...settings,
							tap: updateInterval(settings.tap, tap),
						})
					}
				/>
			</Section>

			<Section title="pan">
				<PanStatus recognizable={recognizable} />
				<OptionFields
					fields={settingsFields.pan}
					options={settings.pan}
					onChange={(pan) => onSettingsChange({ ...settings, pan })}
				/>
			</Section>

			<Section title="pinch">
				<PinchStatus recognizable={recognizable} />
				<OptionFields
					fields={settingsFields.pinch}
					options={settings.pinch}
					onChange={(pinch) => onSettingsChange({ ...settings, pinch })}
				/>
			</Section>

			<Section title="rotate">
				<RotateStatus recognizable={recognizable} />
				<OptionFields
					fields={settingsFields.rotate}
					options={settings.rotate}
					onChange={(rotate) => onSettingsChange({ ...settings, rotate })}
				/>
			</Section>

			<Section title="swipe">
				<OptionFields
					fields={settingsFields.swipe}
					options={settings.swipe}
					onChange={(swipe) => onSettingsChange({ ...settings, swipe })}
				/>
			</Section>

			<Section title="hold">
				<HoldStatus recognizable={recognizable} />
				<OptionFields
					fields={settingsFields.hold}
					options={settings.hold}
					onChange={(hold) => onSettingsChange({ ...settings, hold })}
				/>
			</Section>

			<Section title="offset()">
				<Text fontSize="xs" color="fg.muted">
					For the card in its box. By default, offset() has no bounds, a
					rubberband of 0 and no inertia.
				</Text>
				<OptionFields
					fields={settingsFields.offset}
					options={settings.offset}
					onChange={(offset) => onSettingsChange({ ...settings, offset })}
				/>
			</Section>
		</AccordionRoot>
	);
};
