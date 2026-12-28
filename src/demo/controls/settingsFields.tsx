import type { ReactNode } from "react";
import type { Direction } from "../../core/index.ts";
import type { Settings } from "../settings.ts";
import {
	ChoiceField,
	type FieldProps,
	ListField,
	NumberField,
	ToggleField,
} from "./fields.tsx";

type RenderField<Value> = (props: FieldProps<Value>) => ReactNode;

export type Fields<Options> = {
	[Name in keyof Options]: RenderField<Options[Name]>;
};

const px: RenderField<number> = (props) => <NumberField {...props} unit="px" />;
const ms: RenderField<number> = (props) => (
	<NumberField {...props} unit="ms" step={10} />
);
const oneOrMore: RenderField<number> = (props) => (
	<NumberField {...props} min={1} />
);
const toggle: RenderField<boolean> = (props) => <ToggleField {...props} />;
const direction: RenderField<Direction> = (props) => (
	<ChoiceField {...props} choices={["all", "horizontal", "vertical"]} />
);

export const settingsFields: {
	[Section in keyof Settings]: Fields<Settings[Section]>;
} = {
	shared: {
		pointerTypes: (props) => (
			<ListField {...props} choices={["mouse", "pen", "touch"]} />
		),
		buttons: (props) => (
			<ListField
				{...props}
				choices={["primary", "middle", "secondary", "eraser"]}
			/>
		),
	},
	tap: {
		maxTaps: oneOrMore,
		interval: ms,
		maxPressTime: ms,
		tolerance: px,
	},
	pan: { threshold: px, delay: ms, fingers: oneOrMore, direction },
	pinch: { threshold: px, wheel: toggle },
	rotate: {
		threshold: px,
		fingers: (props) => <NumberField {...props} min={2} />,
	},
	swipe: {
		minVelocity: (props) => <NumberField {...props} unit="px/ms" step={0.1} />,
		direction,
	},
	hold: { delay: ms, fingers: oneOrMore, threshold: px },
	offset: {
		bounds: toggle,
		rubberband: (props) => <NumberField {...props} max={1} step={0.05} />,
		inertia: toggle,
		deceleration: (props) => (
			<NumberField {...props} unit="px/ms²" min={0.0005} step={0.0005} />
		),
	},
};
