import { shareReplay } from "rxjs";

/**
 * Shares the latest value with late subscribers, and unsubscribes from the
 * source along with the last subscriber, which shareReplay(1) doesn't do.
 */
export const shareLatest = <T>() =>
	shareReplay<T>({ bufferSize: 1, refCount: true });
