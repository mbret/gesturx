import { Fieldset, Stack } from "@chakra-ui/react";
import { useState } from "react";
import { Checkbox } from "../chakra/ui/checkbox.tsx";
import { Field } from "../chakra/ui/field.tsx";
import {
	NativeSelectField,
	NativeSelectRoot,
} from "../chakra/ui/native-select.tsx";
import {
	NumberInputField,
	NumberInputRoot,
} from "../chakra/ui/number-input.tsx";

export type FieldProps<Value> = {
	name: string;
	value: Value;
	onChange: (value: Value) => void;
};

export const NumberField = ({
	name,
	value,
	onChange,
	min = 0,
	max = 9999,
	step = 1,
	unit,
}: FieldProps<number> & {
	min?: number;
	max?: number;
	step?: number;
	unit?: string;
}) => {
	// the typed text, while it isn't exactly the value: an empty field, or "1." before "1.5"
	const [draft, setDraft] = useState<string>();

	return (
		<Field label={unit ? `${name} (${unit})` : name}>
			<NumberInputRoot
				size="sm"
				width="full"
				min={min}
				max={max}
				step={step}
				value={draft ?? value.toString()}
				onValueChange={({ value: text, valueAsNumber }) => {
					const isAccepted =
						valueAsNumber >= min &&
						valueAsNumber <= max &&
						// a whole step means a whole number, such as a count of fingers
						(Number.isInteger(valueAsNumber) || !Number.isInteger(step));

					if (isAccepted) {
						onChange(valueAsNumber);
					}

					setDraft(
						isAccepted && text === valueAsNumber.toString() ? undefined : text,
					);
				}}
				onValueCommit={() => setDraft(undefined)}
			>
				<NumberInputField />
			</NumberInputRoot>
		</Field>
	);
};

export const ToggleField = ({ name, value, onChange }: FieldProps<boolean>) => (
	<Checkbox
		size="sm"
		checked={value}
		onCheckedChange={({ checked }) => onChange(checked === true)}
	>
		{name}
	</Checkbox>
);

export const ChoiceField = <Choice extends string>({
	name,
	value,
	onChange,
	choices,
}: FieldProps<Choice> & { choices: Choice[] }) => (
	<Field label={name}>
		<NativeSelectRoot size="sm">
			<NativeSelectField
				items={choices}
				value={value}
				onChange={({ currentTarget }) => {
					const choice = choices.find(
						(choice) => choice === currentTarget.value,
					);

					if (choice) {
						onChange(choice);
					}
				}}
			/>
		</NativeSelectRoot>
	</Field>
);

export const ListField = <Choice extends string>({
	name,
	value,
	onChange,
	choices,
}: FieldProps<readonly Choice[]> & { choices: Choice[] }) => (
	<Fieldset.Root size="sm">
		<Fieldset.Legend>{name}</Fieldset.Legend>
		<Stack gap={2} mt={2}>
			{choices.map((choice) => (
				<ToggleField
					key={choice}
					name={choice}
					value={value.includes(choice)}
					onChange={(isAccepted) =>
						onChange(
							choices.filter((other) =>
								other === choice ? isAccepted : value.includes(other),
							),
						)
					}
				/>
			))}
		</Stack>
	</Fieldset.Root>
);
