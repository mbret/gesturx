import { filter, map, type Observable } from "rxjs";
import type { PointerRecord } from "../utils/events.ts";

/** The events of the releases in `pointerRecord$`. */
export const filterPointerOff = (pointerRecord$: Observable<PointerRecord>) =>
	pointerRecord$.pipe(
		filter(({ kind }) => kind === "release"),
		map(({ event }) => event),
	);
