# gesturx

[![npm](https://img.shields.io/npm/v/gesturx)](https://www.npmjs.com/package/gesturx)
[![license](https://img.shields.io/npm/l/gesturx)](https://github.com/mbret/gesturx/blob/main/LICENSE)

Gesture recognition for the browser, built on [rxjs](https://rxjs.dev). gesturx turns the pointer events of touch, mouse and pen into taps, pans, pinches, rotations, swipes and holds. It also recognizes a trackpad pinch.

Try the gestures in the [demo](https://gesturx.vercel.app/).

To replace Hammer.js, or the `HammerModule` that Angular 22 removed, read [From Hammer.js](#from-hammerjs) and [Angular](#angular).

- [Installation](#installation)
- [Quick start](#quick-start)
- [Recognizable](#recognizable)
- [Recognizers](#recognizers): [Tap](#tap), [Pan](#pan), [Pinch](#pinch), [Rotate](#rotate), [Swipe](#swipe), [Hold](#hold)
- [Events](#events)
- [offset](#offset): keep the move across gestures, in bounds, with inertia
- [Pointer types and buttons](#pointer-types-and-buttons)
- [failWith](#failwith)
- [Updating a recognizer](#updating-a-recognizer)
- [Custom gestures](#custom-gestures)
- [Testing your gestures](#testing-your-gestures)
- [From Hammer.js](#from-hammerjs)
- [Angular](#angular)
- [React](#react)
- [Browser support](#browser-support)
- [Notes](#notes)

## Installation

```bash
npm install gesturx rxjs
```

- rxjs 7.2 or a later 7.x version is a peer dependency. If your app doesn't use rxjs yet, it adds rxjs to your bundle.
- gesturx is published as ES modules only.
- Its types need TypeScript 5.0 or later.
- It needs a browser with Pointer Events. See [Browser support](#browser-support).

## Quick start

```ts
import { PanRecognizer, Recognizable, TapRecognizer } from "gesturx";

const pan = new PanRecognizer();
// no tap is recognized while a pan runs
const tap = new TapRecognizer({
	options: { maxTaps: 3 },
	failWith: [pan],
});

const recognizable = new Recognizable({ recognizers: [pan, tap] });

recognizable.events$.subscribe(({ event }) => {
	if (event.type === "tap") {
		console.log(`${event.taps} taps`);
	}

	if (event.type === "panMove") {
		console.log(`moved ${event.deltaX}px, ${event.deltaY}px`);
	}
});

recognizable.update({ container: document.getElementById("app")! });
```

Recognition starts when `events$` has a subscriber and a container is set. It stops when you unsubscribe, or when you set `container: null`.

gesturx sets no style on a container. Give it `touch-action: none` from your CSS. Without it, the browser scrolls or zooms on touch screens, and cancels the pointer events. Add `user-select: none` if a drag must not select text.

```css
#app {
	touch-action: none;
}
```

`none` stops every scroll and zoom of the browser on the element. If the page must still scroll over the element, give the pans and swipes a `direction`, and let the browser scroll on the other axis:

| Gestures on the element                                                            | `touch-action` |
| ---------------------------------------------------------------------------------- | -------------- |
| Any gesture                                                                        | `none`         |
| A pan or a swipe with `direction: "horizontal"`, in a page that scrolls vertically | `pan-y`        |
| A pan or a swipe with `direction: "vertical"`, in a page that scrolls horizontally | `pan-x`        |

With `pan-y`, the browser scrolls the page when a finger moves vertically first. It then sends `pointercancel`, which ends the gesture of that finger. A pan with `direction: "horizontal"` ignores such a press, so it doesn't start before the browser takes the finger.

If a mouse drag must start a gesture on an image, a link or a `draggable` element, prevent `dragstart` in the container. Otherwise the browser starts its native drag, and the gesture ends.

```ts
import { PanRecognizer } from "gesturx";

const gallery = document.getElementById("gallery")!;

// no native drag of the images and links, so that a mouse drag pans
gallery.addEventListener("dragstart", (event) => event.preventDefault());

const pan = new PanRecognizer({ container: gallery });

pan.events$.subscribe(({ deltaX }) => {
	console.log(deltaX);
});
```

## Recognizable

A `Recognizable` puts several recognizers on one element.

```ts
import { HoldRecognizer, Recognizable, SwipeRecognizer } from "gesturx";

const recognizable = new Recognizable({
	container: document.getElementById("app")!,
	recognizers: [new SwipeRecognizer(), new HoldRecognizer()],
});

const subscription = recognizable.events$.subscribe(({ event, recognizer }) => {
	console.log(event.type, recognizer);
});

recognizable.state$.subscribe(({ fingers }) => {
	console.log(`${fingers} fingers`);
});

// to stop recognizing
subscription.unsubscribe();
```

Its constructor takes `recognizers` and these keys of the config of a recognizer, which it sets on all its recognizers:

| Key                  | Meaning                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `container`          | The element to listen on. `null` detaches the recognizers.                                                           |
| `pointerTypes`       | The pointer types whose press starts a gesture. See [Pointer types and buttons](#pointer-types-and-buttons).         |
| `buttons`            | The mouse and pen buttons whose press starts a gesture. See [Pointer types and buttons](#pointer-types-and-buttons). |
| `afterEventReceived` | A function that changes each pointer event before the recognizers read it, as in [Recognizers](#recognizers).        |

- `events$` emits `{ event, recognizer }` for the events of all its recognizers.
- `state$` emits `{ fingers }`: the most fingers that one of its recognizers recognizes at that moment. It is not the number of fingers on the screen: a pan counts its fingers from its start event only, and a tap counts none.
- `recognizers` is the array of its recognizers.
- `update(config)` takes the same keys, and sets them on all its recognizers. A key passed as `undefined` keeps its value on each recognizer. `update({ container: null })` detaches them.
- Set `options` and `failWith` on each recognizer. A `Recognizable` takes neither: each recognizer has options of its own, and a recognizer in its own `failWith` blocks itself.
- Give each recognizer to one `Recognizable` only, because each `Recognizable` writes its config to its recognizers.
- Overlapping elements with their own recognizers can recognize the same gesture.

## Recognizers

A recognizer also works alone, on any element. Its container needs a `touch-action` too, as [Quick start](#quick-start) says.

```ts
import { PanRecognizer } from "gesturx";

const card = document.getElementById("card")!;
card.style.touchAction = "none";

const pan = new PanRecognizer({ container: card });

const subscription = pan.events$.subscribe((event) => {
	if (event.type === "panMove") {
		card.style.transform = `translate(${event.deltaX}px, ${event.deltaY}px)`;
	}
});

// to stop recognizing
subscription.unsubscribe();
```

The other examples in this README use a recognizer alone, and expect `touch-action: none` on the container from your CSS.

Every recognizer takes the same config in its constructor and in `update()`:

| Key                  | Meaning                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `container`          | The element to listen on. `null` detaches the recognizer.                                                                                                                                   |
| `options`            | The options of the recognizer, listed in its section below.                                                                                                                                 |
| `failWith`           | Recognizers that block this one while they run. See [failWith](#failwith).                                                                                                                  |
| `pointerTypes`       | The pointer types whose press starts a gesture. Default: all of them. See [Pointer types and buttons](#pointer-types-and-buttons).                                                          |
| `buttons`            | The mouse and pen buttons whose press starts a gesture. Default: the primary one. See [Pointer types and buttons](#pointer-types-and-buttons).                                              |
| `afterEventReceived` | A function that changes each pointer event before the recognizer reads it. The recognizer tells a release, and a press that comes as a `pointermove`, from the event that the browser gave. |

Every recognizer has:

- `events$`: its events. A subscription starts the recognition.
- `state$`: `{ fingers }`, the fingers of the gesture it recognizes, from its start event to its end event. It is 0 at other times, and it stays 0 for a tap, a swipe or a [trackpad pinch](#trackpad-pinch).
- `running$`: `true` while it recognizes a gesture, from its start event to its end event. See [failWith](#failwith).
- `update(config)`: see [Updating a recognizer](#updating-a-recognizer).

A press ends at its release. A release is one of these events:

- A `pointerup`.
- A `pointercancel`.
- A `contextmenu` whose default the page doesn't prevent.
- A mouse or pen `pointermove` without the button of the press.

By default, only the primary button starts a gesture: a finger, a pen tip or a left click. A right click, a middle click or a pen eraser starts nothing. To change that, see [Pointer types and buttons](#pointer-types-and-buttons). The press of an accepted button starts the gesture, and the release of that button ends it, also while another button stays pressed. See [Another button pressed](#another-button-pressed).

A recognizer follows a pointer pressed in its container until its release, also outside the container. It listens to the `pointerdown`, `pointermove`, `pointerup` and `pointercancel` of that pointer on the document, in the capture phase, before any element does. An element that stops their propagation doesn't hide them. To hide a press from a recognizer, stop the propagation of its `pointerdown` in an element of the container. For a press while another button stays pressed, stop the propagation of its `pointermove`. For a mouse or a pen that goes onto an iframe, see [Iframes](#iframes).

The distances below are measured on each axis. A finger passes a 15 px threshold when it moves 15 px on the x axis or on the y axis. A tap stays within a 10 px tolerance while the finger moves 10 px or less on each axis.

### Tap

`TapRecognizer` emits `tap` when `fingers` fingers press and release quickly, one or more times. `taps` counts the taps.

| Option         | Default                                             | Meaning                                                                                                                                                                                                   |
| -------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fingers`      | `1`                                                 | The fingers of each tap. They all press before the first one releases. A tap with more or fewer fingers cancels the gesture.                                                                              |
| `maxTaps`      | `1`                                                 | The most taps in one gesture. A gesture with more taps is ignored.                                                                                                                                        |
| `interval`     | `300` ms with `maxTaps` of 2 or more, `0` otherwise | The time to wait after a tap for one more tap.                                                                                                                                                            |
| `maxPressTime` | `150` ms                                            | The longest time of a tap, from the first press to the last release of its fingers. A longer tap cancels the gesture.                                                                                     |
| `tolerance`    | `10` px                                             | The distance that a finger can move from its press. In the next taps, it counts from the closest press of the first tap. A finger that moves farther cancels the gesture. At `0`, a finger must not move. |

With `maxTaps` of 2 or more, every `tap` comes `interval` after the last release, a double tap too. After a tap fails, its fingers start no other tap until they all release.

```ts
import { TapRecognizer } from "gesturx";

const tap = new TapRecognizer({
	container: document.getElementById("app")!,
	options: { maxTaps: 2 },
});

tap.events$.subscribe(({ taps }) => {
	console.log(taps === 2 ? "double tap" : "single tap");
});
```

To tell a one-finger tap from a two-finger tap, use one recognizer for each:

```ts
import { Recognizable, TapRecognizer } from "gesturx";

const select = new TapRecognizer();
const undo = new TapRecognizer({ options: { fingers: 2 } });

const recognizable = new Recognizable({
	container: document.getElementById("drawing")!,
	recognizers: [select, undo],
});

recognizable.events$.subscribe(({ recognizer }) => {
	console.log(recognizer === undo ? "undo" : "select");
});
```

### Pan

`PanRecognizer` follows fingers that press and move. It emits `panStart`, then `panMove` at each move, then `panEnd`.

| Option      | Default | Meaning                                                                                              |
| ----------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `threshold` | `15` px | The distance that a finger moves before the pan starts.                                              |
| `delay`     | `0` ms  | The time to wait after the threshold before the pan starts. A release in that time cancels the pan.  |
| `fingers`   | `1`     | The fingers it needs. The pan ends when fewer fingers stay pressed.                                  |
| `direction` | `"all"` | The direction in which a finger must move to start the pan: `"horizontal"`, `"vertical"` or `"all"`. |

At `panEnd`, `velocityX` and `velocityY` give the speed of the fingers at their release. The `inertia` of [offset](#offset) uses them to continue the move.

With `direction: "horizontal"`, the pan starts only if a finger passes `threshold` on the x axis before the y axis. Otherwise the pan ignores the press until fewer than `fingers` fingers stay pressed. `"vertical"` does the same on the y axis. If a finger passes `threshold` on both axes in one move, the axis on which it moved farther counts. If it moved as far on both, the next move decides. So with a `threshold` of 0, a pan with a direction starts at the first move, not at the press.

The direction only decides whether the pan starts. `deltaX` and `deltaY` still follow both axes, so read the one of your axis.

To lock a pan to the axis of its first move, put a horizontal and a vertical `PanRecognizer` with the same `threshold` on the element. A press then starts one of them at most, as a table that scrolls on both axes needs.

```ts
import { PanRecognizer } from "gesturx";

const pan = new PanRecognizer({
	container: document.getElementById("app")!,
	options: { fingers: 2 },
});

pan.events$.subscribe(({ type, deltaX, deltaY }) => {
	console.log(type, deltaX, deltaY);
});
```

A swiper in a page that scrolls vertically, with `touch-action: pan-y` on the element:

```ts
import { PanRecognizer } from "gesturx";

const slides = document.getElementById("slides")!;
slides.style.touchAction = "pan-y";

const pan = new PanRecognizer({
	container: slides,
	options: { direction: "horizontal" },
});

pan.events$.subscribe(({ deltaX }) => {
	slides.style.transform = `translateX(${deltaX}px)`;
});
```

### Pinch

`PinchRecognizer` follows two or more fingers that move closer or apart, and a trackpad pinch. It emits `pinchStart`, `pinchMove` and `pinchEnd`.

| Option      | Default | Meaning                                                                                                                                                     |
| ----------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fingers`   | `2`     | The fingers it needs, 2 or more. A lower value counts as 2. The pinch ends when fewer fingers stay pressed. A [trackpad pinch](#trackpad-pinch) ignores it. |
| `threshold` | `0` px  | The distance that a finger moves before the pinch starts. At 0, the pinch starts when the last of its `fingers` presses.                                    |
| `wheel`     | `true`  | Whether a `wheel` event with `ctrlKey` pinches. See [Trackpad pinch](#trackpad-pinch).                                                                      |

Its events add these fields:

| Field           | Meaning                                                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `scale`         | The scale since the start: the product of `stepScale`. For fingers, the [`distance`](#events) between them, divided by the one at the start. |
| `deltaDistance` | The change of `distance` since the start, in px: the sum of `stepDistance`.                                                                  |
| `stepScale`     | The change of `scale` since the previous event.                                                                                              |
| `stepDistance`  | The change of `distance` since the previous event, in px.                                                                                    |

A finger that presses or releases during a pinch doesn't change `scale` or `deltaDistance`. At that event, `stepScale` is 1 and `stepDistance` is 0.

```ts
import { PinchRecognizer } from "gesturx";

const photo = document.getElementById("photo")!;
const pinch = new PinchRecognizer({ container: photo });

pinch.events$.subscribe(({ scale }) => {
	photo.style.transform = `scale(${scale})`;
});
```

#### Trackpad pinch

A pinch on a laptop trackpad sends no pointer events. Chromium, Firefox and Safari 15 or later on macOS send it as `wheel` events with `ctrlKey`. A mouse wheel turned with the Ctrl key sends the same events. Safari on iOS and iPadOS doesn't. `PinchRecognizer` reads these events on its container:

- The first event emits `pinchStart`, then `pinchMove`. Each next event emits `pinchMove`. The trackpad sends no event at the release of the fingers, so `pinchEnd` comes 150 ms after the last event. An event after that starts a new pinch.
- Each event multiplies `scale` by `Math.exp(-deltaY / 100)`, the `stepScale` of its `pinchMove`. A `deltaY` in lines counts 40 px a line, and one in pages 800 px a page. Chromium sends a trackpad pinch that scales by `s` as a `deltaY` of `-100 * ln(s)` px, so `scale` follows the fingers.
- The events have the `WheelEvent` as `event`, no `pointers`, and the cursor as `center`. `distance`, `deltaDistance` and `stepDistance` are 0, and `state$` reports 0 fingers. `running$` is `true` from `pinchStart` to `pinchEnd`, as for fingers.
- The recognizer prevents the default action of these events, so that the browser doesn't zoom the page. For that, its `wheel` listener isn't passive. `touch-action` has no effect on a trackpad pinch. A `wheel` event without `ctrlKey` scrolls the page as usual. But at the first `wheel` event of each scroll over the container, the browser can wait for the main thread of the page. If the app doesn't need the trackpad pinch, set `wheel: false`.
- It prevents them also when no pinch follows, as while a `failWith` source blocks it. Chromium lets a page stop the zoom of a trackpad pinch only if the page prevents its first event.
- A pinch with fingers and a trackpad pinch don't run together. While one runs, the other doesn't start, and its gesture is dropped.
- `wheel: false` removes the listener, and ends a trackpad pinch in progress, as a new container does.

In TypeScript, the `event` of a `PinchEvent` is a `PointerEvent | WheelEvent`. Check `"pointerId" in event` before you read a field of the `PointerEvent`:

```ts
import { PinchRecognizer } from "gesturx";

const pinch = new PinchRecognizer({
	container: document.getElementById("map")!,
});

pinch.events$.subscribe(({ event, scale }) => {
	const input = "pointerId" in event ? event.pointerType : "wheel";

	console.log(`${input} pinch at ${scale}`);
});
```

### Rotate

`RotateRecognizer` follows two or more fingers that turn around their center. It emits `rotateStart`, `rotateMove` and `rotateEnd`.

| Option      | Default | Meaning                                                                                                        |
| ----------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| `threshold` | `15` px | The distance that a finger moves before the rotation starts.                                                   |
| `fingers`   | `2`     | The fingers it needs, 2 or more. A lower value counts as 2. The rotation ends when fewer fingers stay pressed. |

The rotation starts when a finger has moved `threshold`, even if the fingers don't turn. A pinch therefore starts a rotation too, with a `rotation` near 0.

The [`rotation`](#events) of an event is the angle that the fingers turned since the start. Its events add `stepRotation`, the angle turned since the previous event: `rotation` is their sum. Both are in degrees, and a positive angle is clockwise on the screen. With three fingers or more, a finger counts more the farther it is from the center. Its distance counts now and at the last event that changed the fingers. So a finger that moves near the center barely turns the rotation.

While the same fingers stay, `rotation` depends only on where they are and on the whole turns that they made. The order in which they move doesn't change it. So a whole turn gives 360, and fingers that turn back to where they started give 0 again. A finger that presses or releases doesn't change `rotation`.

```ts
import { RotateRecognizer } from "gesturx";

const dial = document.getElementById("dial")!;
const rotate = new RotateRecognizer({ container: dial });

rotate.events$.subscribe(({ rotation }) => {
	dial.style.transform = `rotate(${rotation}deg)`;
});
```

### Swipe

`SwipeRecognizer` emits `swipe` when `fingers` fingers release after a fast move.

| Option        | Default     | Meaning                                                                                        |
| ------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `fingers`     | `1`         | The fingers of the swipe. A gesture that gets more fingers is no swipe.                        |
| `minVelocity` | `0.9` px/ms | The speed on the x axis or the y axis that the center of the fingers must have at the release. |
| `direction`   | `"all"`     | The direction of the swipes to recognize: `"horizontal"`, `"vertical"` or `"all"`.             |

Several fingers rarely release at the same time. The swipe comes when the first one releases, as the `panEnd` of a pan with as many `fingers`. The fingers that stay pressed don't change it.

The speed is the one of the release, as `velocityX` and `velocityY` give it on every end event. It counts the last 100 ms before the release. Fingers that stop for more than 40 ms before the release have a speed of 0. So a fast move that stops is no swipe. The event adds `angle`, the direction of that speed in degrees. 0 is right, 90 is down, -90 is up, and 180 or -180 is left. A slow drag to the right that ends in a quick flick to the left therefore gives a swipe to the left. With a `minVelocity` of 0, fingers without speed also swipe, and the `angle` is 0.

With `direction: "horizontal"`, the fingers must also move faster on the x axis than on the y axis at the release. So `angle` is less than 45 degrees from the x axis. A fast vertical flick is then no swipe, even if its speed on the x axis passes `minVelocity`. `"vertical"` does the same on the y axis. Fingers without speed swipe in no direction but `"all"`.

```ts
import { SwipeRecognizer } from "gesturx";

const swipe = new SwipeRecognizer({
	container: document.getElementById("app")!,
});

swipe.events$.subscribe(({ angle }) => {
	if (Math.abs(angle) <= 45) {
		console.log("right");
	} else if (Math.abs(angle) >= 135) {
		console.log("left");
	} else {
		console.log(angle > 0 ? "down" : "up");
	}
});
```

### Hold

`HoldRecognizer` emits `holdStart` when fingers stay pressed for `delay`, and `holdEnd` at their release. By default, a press must last 500 ms, so a tap is no hold. With a `delay` of 0, the hold starts at the press.

| Option      | Default  | Meaning                                                                                                                                                                                                    |
| ----------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `delay`     | `500` ms | The time that the fingers stay pressed before the hold starts. It counts from the press, or from the threshold when `threshold` is set. A release in that time cancels the hold. Moving doesn't cancel it. |
| `fingers`   | `1`      | The fingers it needs. The hold ends when fewer fingers stay pressed.                                                                                                                                       |
| `threshold` | `0` px   | The distance that a finger moves before the hold starts.                                                                                                                                                   |

```ts
import { HoldRecognizer } from "gesturx";

const hold = new HoldRecognizer({
	container: document.getElementById("app")!,
	options: { delay: 500 },
});

hold.events$.subscribe(({ type }) => {
	console.log(type === "holdStart" ? "long press" : "released");
});
```

On a touch screen, a long press can send a `contextmenu` before the hold starts. A `contextmenu` whose default the page doesn't prevent ends the press, so the hold doesn't start. See [contextmenu](#contextmenu).

## Events

The events of every recognizer have the fields below. A field whose name starts with `delta` counts from the start event, and a field whose name starts with `step` counts from the previous event.

| Field                                  | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                                 | The name of the event, for example `panMove`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `event`                                | The `PointerEvent` that caused it. For a tap, the last press. For a [trackpad pinch](#trackpad-pinch), the `WheelEvent`.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `pointers`                             | The latest `PointerEvent` of each finger that is still pressed. An end event leaves out the finger that released, so a one-finger `panEnd` has none. A swipe leaves it out too. A tap has the press of each finger of its last tap. A trackpad pinch has none.                                                                                                                                                                                                                                                                                       |
| `center`                               | The center of the fingers, `{ x, y }`, in client coordinates. For a trackpad pinch, the cursor.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `deltaX`, `deltaY`                     | The distance that the center moved since the start event, in px. They are 0 at the start event, which comes after the threshold. A finger that presses or releases doesn't change them.                                                                                                                                                                                                                                                                                                                                                              |
| `velocityX`, `velocityY`               | The recent speed of the center, in px/ms: the change of `deltaX` and `deltaY` since the oldest event of the last 100 ms, divided by the time since that event. They can be negative. If no event comes for more than 40 ms, the fingers stopped: the speed counts only the events after that pause, and it is 0 at the first event after it. At an end event, they give the speed at the release of the fingers, for momentum. They are 0 at an event that a `pointercancel` or a missed release causes, and at an end event that `failWith` causes. |
| `overallVelocityX`, `overallVelocityY` | The average speed of the center since the start event, in px/ms: `deltaX` and `deltaY` divided by `deltaTime`. They can be negative.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `deltaTime`                            | The time since the start event, in ms.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `startTime`                            | The time of the start event, from `Date.now()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `rotation`                             | The angle that the fingers turned around their center since the start event, in degrees. A positive angle is clockwise. It is 0 at the start event, and a finger that presses or releases doesn't change it. A finger counts more the farther it is from the center, now and at the last event that changed the fingers. While the same fingers stay, the angle depends only on where they are and on the whole turns that they made, not on the order in which they move. If they turn back, the angle goes back too.                               |
| `distance`                             | The average distance between two fingers, over all pairs, in px. It is 0 with one finger, and for a trackpad pinch.                                                                                                                                                                                                                                                                                                                                                                                                                                  |

A tap is one event, so its `startTime` is the time it is reported, and its `deltaTime`, `deltaX`, `deltaY` and velocities are 0.

The package exports these types:

- The events: `TapEvent`, `PanEvent`, `PinchEvent`, `RotateEvent`, `SwipeEvent`, `HoldEvent`, and their base `RecognizerEvent`. The type parameter of `RecognizerEvent` is the type of `event`.
- The options: `TapRecognizerOptions`, `PanRecognizerOptions`, `PinchRecognizerOptions`, `RotateRecognizerOptions`, `SwipeRecognizerOptions`, `HoldRecognizerOptions`, and `Direction` for the `direction` of a pan or a swipe.
- The config of every recognizer: `RecognizerConfig`, and `FailWith` for a source of `failWith`.
- For a `Recognizable`: `RecognizableConfig` for its config, `RecognizableUpdate` for what its `update()` takes, `RecognizableEvent` for the values of its `events$`, and `RecognizerLike` for what it accepts as a recognizer.
- The values of `pointerTypes` and `buttons`: `PointerType` and `PointerButton`.
- The values of `state$`: `RecognizerState` for a recognizer, and `RecognizableState` for a `Recognizable`.
- For a custom recognizer: `GestureSettings`, `RecognizerPanEvent` and `PointerRecord`. See [Custom gestures](#custom-gestures).

## offset

The deltas of the events start again at 0 at each gesture. `offset()` is an rxjs operator that keeps them across gestures, so that a gesture continues where the previous one ended. Pipe it the events of a pan, a pinch or a rotation. It adds these fields to them:

| Field                | Meaning                                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `offsetX`, `offsetY` | Where the gestures moved the content, in px: the `deltaX` and `deltaY` of the gesture, added to where the previous one ended.                                               |
| `offsetScale`        | The `scale` of the pinch, multiplied by where the previous gesture ended. It starts at 1.                                                                                   |
| `offsetRotation`     | The `rotation` of the gesture, added to where the previous gesture ended, in degrees. It starts at 0. Every gesture with two fingers or more turns it, as a pinch or a pan. |
| `inertia`            | `true` for the events of the inertia, after the release of the fingers. See [Inertia](#inertia).                                                                            |

The bounds, the rubber band and the inertia change them, as the options below say.

| Option       | Default | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bounds`     | none    | The limits of the offset: `{ x, y, scale, rotation }`, each `[min, max]` and each optional. A function that returns them runs at each start event, so that the bounds can follow the layout. A `min` greater than `max` swaps with it, so that `[0, box - content]` holds content that is smaller or larger than its box. At the end event, the offset goes back inside the bounds, unless the next gesture stops the inertia first.                                             |
| `rubberband` | `0`     | How far `offsetX` and `offsetY` go past their bounds during a gesture, from 0 to 1. At a bound, the offset moves this share of the move of the fingers. Farther out, it moves less and less, and never goes past the bound by more than the width of the bounds. Bounds with an infinite side keep the same share at any distance. At 0, or between a `min` and a `max` that are equal, the offset stops at the bound. `offsetScale` and `offsetRotation` always stop at theirs. |
| `inertia`    | `false` | Keeps `offsetX` and `offsetY` moving after the release of the fingers. Pass `true`, or `{ deceleration }` to set how fast the speed drops, in px/ms² and more than 0. The default `deceleration` is `0.002`.                                                                                                                                                                                                                                                                     |

A card that moves in its box, and keeps moving after a flick:

```ts
import { offset, PanRecognizer } from "gesturx";

const box = document.getElementById("box")!;
const card = document.getElementById("card")!;
// starts at the press, so that a press stops the inertia
const pan = new PanRecognizer({
	container: card,
	options: { threshold: 0 },
});

pan.events$
	.pipe(
		offset({
			// a function, so that the bounds follow the size of the box
			bounds: () => ({
				x: [0, box.clientWidth - card.offsetWidth],
				y: [0, box.clientHeight - card.offsetHeight],
			}),
			rubberband: 0.15,
			inertia: true,
		}),
	)
	.subscribe(({ offsetX, offsetY }) => {
		card.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
	});
```

To move one element with several recognizers, merge their events into one `offset()`. Their gestures must not overlap, so give them [failWith](#failwith): a gesture then ends before the next one starts. A pinch and a rotation run at the same time, so don't merge them. The `offset()` of a pinch gives both `offsetScale` and `offsetRotation`. A photo that pans and zooms, and keeps its zoom from one pinch to the next:

```ts
import { merge } from "rxjs";
import { offset, PanRecognizer, PinchRecognizer } from "gesturx";

const photo = document.getElementById("photo")!;
const pinch = new PinchRecognizer({ container: photo });
// a pinch ends the pan
const pan = new PanRecognizer({ container: photo, failWith: [pinch] });

merge(pan.events$, pinch.events$)
	.pipe(offset({ bounds: { scale: [1, 4] } }))
	.subscribe(({ offsetX, offsetY, offsetScale }) => {
		photo.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${offsetScale})`;
	});
```

Each subscription keeps its own offset, from 0 and a scale of 1. To start again from there, subscribe again.

### Inertia

With `inertia`, the offset keeps moving after the release of the fingers, at the speed that they had. The speed drops at a constant `deceleration`, until the offset stops.

- At each animation frame, `offset()` emits a move event, such as `panMove`. When the offset stops, it emits the end event. These events have `inertia: true`. Their other fields are the ones of the end event at the release.
- The offset doesn't go past a bound. If it gets to a bound before it stops, it slows down faster, and stops at the bound.
- An offset past the bounds, because of the rubber band, goes back to them.
- If the inertia doesn't move the offset, the end event comes at once, with `inertia: false`.
- The next event of a gesture stops the inertia. The end event comes first, where the offset got to, also past a bound. The next gesture then continues from there. A pan starts after `threshold`, so give it a `threshold` of 0 if a press on the moving content must stop it.
- The frames come from `requestAnimationFrame`, and their time from `performance.now()`. To test the inertia, fake both, as `vi.useFakeTimers()` of Vitest does.

### Types of offset

The package exports the types `OffsetOptions`, `OffsetBounds` and `OffsetEvent`, and `Interval` for the `[min, max]` of one bound.

It also exports `GestureEvent`, for a function of your own that calls `offset()`. `GestureEvent<E>` accepts the events of a gesture that starts, moves and ends, so it refuses a tap, a swipe and a hold. Constrain the type of the events with it:

```ts
import { map, type Observable } from "rxjs";
import { type GestureEvent, offset, PanRecognizer } from "gesturx";

/** The CSS transform that follows a gesture. */
const toTransform = <E extends GestureEvent<E>>(events$: Observable<E>) =>
	events$.pipe(
		offset(),
		map(
			({ offsetX, offsetY, offsetScale }) =>
				`translate(${offsetX}px, ${offsetY}px) scale(${offsetScale})`,
		),
	);

const card = document.getElementById("card")!;
const pan = new PanRecognizer({ container: card });

toTransform(pan.events$).subscribe((transform) => {
	card.style.transform = transform;
});
```

## Pointer types and buttons

Two keys of the config choose the presses that start a gesture:

- `pointerTypes`: the pointer types, among `"mouse"`, `"pen"` and `"touch"`. Default: all of them.
- `buttons`: the mouse and pen buttons, among `"primary"`, `"middle"`, `"secondary"` and `"eraser"`. Default: `["primary"]`.

The primary button is the left button of a mouse or the tip of a pen. The secondary button is the right button of a mouse or the barrel button of a pen.

```ts
import { PanRecognizer } from "gesturx";

const canvas = document.getElementById("canvas")!;

// no context menu, so that the right button can pan
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

// a finger, the middle button or the right button pans, and a left drag starts nothing
const pan = new PanRecognizer({
	container: canvas,
	buttons: ["middle", "secondary"],
});

pan.events$.subscribe(({ deltaX, deltaY }) => {
	console.log(deltaX, deltaY);
});
```

- A press that they don't accept starts nothing. It isn't a finger of a gesture, so it doesn't cancel a tap or add a finger to a pinch.
- A touch has no buttons, so `buttons` doesn't filter it. Use `pointerTypes` to leave touch out, or to keep touch only. With `pointerTypes: ["touch"]`, a finger pans and a mouse drag still selects text.
- An accepted button starts a gesture also while another button stays pressed, and the release of that button ends it. See [Another button pressed](#another-button-pressed).
- For the secondary button, prevent the default of `contextmenu`, as in the example. On macOS and Linux, the context menu opens at the press, and ends the gesture. See [contextmenu](#contextmenu).
- They read the press as `afterEventReceived` changed it. The gesture still ends at the release of the button that the browser's press gave.
- Pass them to a `Recognizable` to set them on all its recognizers.
- They filter the pointer events only. A [trackpad pinch](#trackpad-pinch) comes from `wheel` events: the `wheel` option of `PinchRecognizer` turns it off.

## failWith

`failWith` blocks a recognizer while other recognizers run:

- It doesn't start a gesture while one of them runs. That gesture is dropped, not delayed. Its fingers start no gesture until fewer fingers than it needs stay pressed, even if the source stops first.
- If one of them starts during its gesture, the gesture stops. A pan, a pinch, a rotation, a hold or a [custom gesture](#custom-gestures) emits its end event. It comes before the start event of the recognizer that stopped it. If the source starts in a handler of an event of the gesture, the end event comes after that event, for every subscriber. That end event has the `pointers`, `center`, `deltaX`, `deltaY`, `rotation` and `distance` of the fingers at that time, also for a hold that moved. Its `deltaTime` is the time since the start event. The fingers didn't release, so `velocityX` and `velocityY` are 0. A tap or a swipe emits nothing.

`failWith` accepts a recognizer, or any object with a `running$` observable. `running$` emits whether the source runs: its current value when subscribed, then each change. A `BehaviorSubject` does that:

```ts
import { BehaviorSubject } from "rxjs";
import { PanRecognizer } from "gesturx";

const dialogOpen$ = new BehaviorSubject(false);

const pan = new PanRecognizer({
	container: document.getElementById("app")!,
	failWith: [{ running$: dialogOpen$ }],
});

pan.events$.subscribe(({ type }) => {
	console.log(type);
});

// no pan from here
dialogOpen$.next(true);
// pans again from here
dialogOpen$.next(false);
```

- A source that emits nothing when subscribed counts as not running until it emits. So a plain `Subject` misses a source that started before.
- The `running$` of a recognizer is `true` from its start event to its end event, or until the last subscriber of its `events$` leaves.
- The `running$` of a tap or a swipe stays `false`, so it never blocks. For a single tap that waits for a double tap, use one `TapRecognizer` with `maxTaps: 2` and read `taps`.
- A recognizer runs only while it has a subscriber, so subscribe to a recognizer that you put in a `failWith` list. A `Recognizable` subscribes to all its recognizers while its `events$` has a subscriber.
- A recognizer reads its `failWith` sources while it has a subscriber, and lets go of them with its last subscriber. A `TapRecognizer` reads them at each press.

## Updating a recognizer

`update()` changes the config of a recognizer at any time:

```ts
import { PanRecognizer } from "gesturx";

const pan = new PanRecognizer({ container: document.getElementById("app")! });

pan.events$.subscribe(({ type }) => {
	console.log(type);
});

// the other options stay as they are
pan.update({ options: { threshold: 30 } });
```

- The options that you don't pass keep their values. `options: undefined` keeps all of them.
- An option passed as `undefined` or `NaN` keeps its value too.
- `container`, `failWith`, `pointerTypes`, `buttons` or `afterEventReceived` passed as `undefined` keep their values. Pass `container: null` to detach the recognizer, and `failWith: []` to remove `failWith`.
- A gesture keeps the options it had when its fingers pressed. New options apply from the next gesture. `wheel: false` on a `PinchRecognizer` is the exception: it ends a trackpad pinch in progress, as a new container does.
- A new `afterEventReceived` applies from the next pointer event, also during a gesture.
- A new `pointerTypes` or `buttons` applies from the next press. A gesture in progress goes on until its release.
- A new `container` moves the listeners to the new element, and `null` removes them. Both end the gesture in progress:
  - A pan, a pinch, a rotation or a hold emits its end event. Its `event` is the latest pointer event, and its `pointers` has the fingers that are still pressed. For a trackpad pinch, its `event` is the latest `wheel` event.
  - A tap or a swipe in progress emits nothing.
- While a recognizer delivers an event, or reports its fingers in `state$` and `running$`, every `update()` waits, of any recognizer or `Recognizable`. It applies in a microtask, after every subscriber gets the event, and the later `update()` calls apply after it, in order. So a new `container` from a start handler ends the gesture after its start event. An `update()` from the handler of an event that an `update()` causes, as an end event, applies right after that `update()`. Outside the handlers, `update()` applies at once, unless an `update()` from a handler still waits: it then applies after it.

## Custom gestures

To make a gesture of your own, extend `Recognizer`. The base class follows a gesture of the fingers, as the one of a pan. Override `gestureSettings(options)` to set it from your options. It returns a `GestureSettings`: `fingers`, `threshold`, `delay` and `direction`, as for a pan. The base class calls it with the current options at each pointer event while no gesture runs. A gesture keeps the settings that it had when its fingers pressed, so `update({ options })` applies from the next gesture. The options that it gets have no option set to `undefined` or `NaN`. Without an override, the gesture has one finger and starts at the press.

The base class gives you protected members:

- `pan$`: that gesture, as `RecognizerEvent`s with a `type` of `start`, `move` or `end`. `panStart$`, `panMove$` and `panEnd$` have the events of one type each, without `type`. They apply `failWith` as [failWith](#failwith) says. A gesture doesn't start while a source runs, and a source that starts during a gesture ends it with an `end` event.
- `pointerEvent$`: the events of each pointer that `pointerTypes` and `buttons` accept. It starts at a press in the container, and ends at the release of its button, also outside the container. It ignores `failWith`.
- `pointerOff$`: the releases in `pointerEvent$`. A release is a `pointerup` or a `pointercancel`. It is also a `contextmenu` whose default the page doesn't prevent, or a mouse or pen `pointermove` without the button of the press.
- `pointerDown$`: the presses in `pointerEvent$`. A press is a `pointerdown`, or a mouse or pen `pointermove` that presses a button while another button stays pressed.
- `pointerMove$`, `pointerUp$` and `pointerCancel$`: the events of `pointerEvent$` with that type. `pointerMove$` leaves out the presses and the releases.
- `pointerRecord$`: the events of `pointerEvent$`, each in a `PointerRecord` with its `kind`. The kind is `"press"` for a press, `"release"` for a release, and `"move"` for the other events. `missedRelease` is `true` for the first move after a `pointerup` that the page didn't receive, as [Missed release](#missed-release) says. The kind comes from the button of the press of this recognizer. So two recognizers can see one event as different kinds.
- `failWithActive$`: `true` while one of the `failWith` sources runs. For a gesture built on `pointerEvent$`, as a tap, drop your events while it is `true`. `pan$` applies `failWith` already.
- `configSubject`: a `BehaviorSubject` of the config. Read an option that the gesture settings don't hold with `this.configSubject.getValue().options`, as `SwipeRecognizer` reads `minVelocity` at each start of its gesture. Change the config with `update()` only.
- `container$`: the container each time it changes, and `null` while the recognizer is detached. `pan$` ends its gesture before it emits. Switch on it to reset the state of your gesture.
- `reportFingers(isEnd)`: an operator for your `events$`. It reports in `running$` that a gesture runs, and in `state$` the fingers of its events. It stops at the event for which `isEnd` returns `true`. It shares the events. Without it, `state$` stays 0 and `running$` stays `false`, so the recognizer blocks no other recognizer.

The events of `pan$`, and the events that `reportFingers` shares, hold back an `update()` from their handlers, as [Updating a recognizer](#updating-a-recognizer) says. An `update()` from a handler of other events, as from `pointerEvent$` alone, applies at once.

```ts
import { map, type Observable } from "rxjs";
import {
	type GestureSettings,
	Recognizer,
	type RecognizerConfig,
	type RecognizerEvent,
} from "gesturx";

interface TwoFingerDragEvent extends RecognizerEvent {
	type: "twoFingerDragStart" | "twoFingerDragMove" | "twoFingerDragEnd";
}

interface TwoFingerDragOptions {
	/** The distance in px that a finger moves before the drag starts. */
	threshold?: number;
}

const types = {
	start: "twoFingerDragStart",
	move: "twoFingerDragMove",
	end: "twoFingerDragEnd",
} as const;

class TwoFingerDragRecognizer extends Recognizer<
	TwoFingerDragOptions,
	TwoFingerDragEvent
> {
	public events$: Observable<TwoFingerDragEvent>;

	constructor(config?: RecognizerConfig<TwoFingerDragOptions>) {
		super(config);

		this.events$ = this.pan$.pipe(
			map(({ type, ...event }) => ({ ...event, type: types[type] })),
			this.reportFingers(({ type }) => type === "twoFingerDragEnd"),
		);
	}

	protected override gestureSettings({
		threshold = 10,
	}: TwoFingerDragOptions = {}): GestureSettings {
		return { fingers: 2, threshold };
	}
}

const drag = new TwoFingerDragRecognizer({
	container: document.getElementById("app")!,
	options: { threshold: 20 },
});

drag.events$.subscribe(({ type, deltaX, deltaY }) => {
	console.log(type, deltaX, deltaY);
});
```

A `Recognizable` accepts a custom recognizer like the others. For a complete example, read [`SwipeRecognizer`](https://github.com/mbret/gesturx/blob/277f6d7188e482ca21ba585a9e308d86e48cb534/src/core/swipe/SwipeRecognizer.ts).

## Testing your gestures

`gesturx/testing` dispatches the pointer and wheel events of a user on an element, so that your tests can check your gestures. It works in happy-dom and in browsers, with real or fake timers, and it doesn't depend on a test runner.

```ts
import { type PanEvent, PanRecognizer } from "gesturx";
import { setupGestures } from "gesturx/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

it("follows a drag", async () => {
	const gestures = setupGestures({
		advanceTimers: vi.advanceTimersByTimeAsync,
	});
	const card = document.createElement("div");
	document.body.append(card);

	const events: PanEvent[] = [];
	new PanRecognizer({ container: card }).events$.subscribe((event) => {
		events.push(event);
	});

	await gestures.pan(card, { from: { x: 0, y: 0 }, to: { x: 100, y: 0 } });

	expect(events[0]).toMatchObject({ type: "panStart" });
	expect(events[events.length - 1]).toMatchObject({
		type: "panEnd",
		center: { x: 100, y: 0 },
	});
});
```

`setupGestures()` returns the gestures below. Each gesture presses its pointers on the element, except a trackpad pinch, which sends `wheel` events. It resolves after their release, and after the timers of 0 ms that their last event started. So the events of the gesture are there when it resolves. A tap whose `interval` is above 0, as with a `maxTaps` of 2 or more, comes `interval` after the last release. Let that time pass before you read it.

| Gesture                           | What the pointers do                                                                                                                                                                                                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tap(element, options?)`          | The fingers press and release together, `taps` times.                                                                                                                                                                                                                                          |
| `hold(element, options?)`         | The fingers press, and release after `duration`, without a move.                                                                                                                                                                                                                               |
| `pan(element, options)`           | The fingers press at `from`, move to `to` at an even speed in `duration`, stop for 50 ms, and release. They release without speed, so they make no swipe.                                                                                                                                      |
| `swipe(element, options)`         | The fingers press at `from`, move to `to` at `velocity`, and release as they move.                                                                                                                                                                                                             |
| `pinch(element, options)`         | The fingers press around `at`, move apart or closer until their distance is `scale` times the one at the start, stop for 50 ms, and release.                                                                                                                                                   |
| `rotate(element, options)`        | The fingers press around `at`, turn around it by `rotation` degrees, stop for 50 ms, and release. A positive angle is clockwise.                                                                                                                                                               |
| `trackpadPinch(element, options)` | The fingers pinch on a trackpad, with the cursor at `at`. As in Chromium, the trackpad sends a `wheel` event with `ctrlKey` at each step, and the scales of the events multiply to `scale`. The gesture resolves 150 ms after the last event, when the [trackpad pinch](#trackpad-pinch) ends. |
| `move(element, options)`          | The pointers press at `path(0)`, move through `path` in `duration`, and release at `path(1)`. The other gestures are moves of this kind. Use it for a gesture of your own.                                                                                                                     |

| Option        | Gestures                                      | Default                                      | Meaning                                                                                                                                                        |
| ------------- | --------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `at`          | tap, hold, pinch, rotate, trackpadPinch       | The center of the element                    | The center of the fingers, or the cursor of a trackpad pinch.                                                                                                  |
| `from`        | pan, swipe                                    | The center of the element                    | Where the center of the fingers starts.                                                                                                                        |
| `path`        | move                                          | Required                                     | A function from the progress of the move, 0 at the press and 1 at the release, to the points of the pointers. Give the same number of points at each progress. |
| `stop`        | move                                          | `true`                                       | Whether the pointers stop for 50 ms before their release, so that they release without speed. Else they release as they move.                                  |
| `to`          | pan, swipe                                    | Required                                     | Where the center of the fingers ends.                                                                                                                          |
| `scale`       | pinch, trackpadPinch                          | Required                                     | The distance between the fingers at the end, divided by the one at the start. For a trackpad pinch, the `scale` of its `pinchEnd`.                             |
| `rotation`    | rotate                                        | Required                                     | The angle that the fingers turn, in degrees.                                                                                                                   |
| `duration`    | hold, pan, pinch, rotate, move, trackpadPinch | `600` ms for a hold, `300` ms for the others | The time that the fingers stay pressed, or that they move.                                                                                                     |
| `velocity`    | swipe                                         | `2` px/ms                                    | The speed of the fingers along the move.                                                                                                                       |
| `taps`        | tap                                           | `1`                                          | The number of taps.                                                                                                                                            |
| `pressTime`   | tap                                           | `50` ms                                      | The time that the fingers stay pressed in each tap.                                                                                                            |
| `interval`    | tap                                           | `50` ms                                      | The time from a release to the next press.                                                                                                                     |
| `fingers`     | tap, hold, pan, swipe, pinch, rotate          | `2` for a pinch and a rotation, else `1`     | The number of fingers.                                                                                                                                         |
| `radius`      | tap, hold, pan, swipe, pinch, rotate          | `50` px                                      | The distance from each finger to their center, with 2 fingers or more.                                                                                         |
| `pointerType` | tap, hold, pan, swipe, move                   | `"touch"`                                    | `"touch"`, `"mouse"` or `"pen"`. A mouse or a pen has one pointer, so it takes no `fingers`.                                                                   |

- The center of an element comes from `getBoundingClientRect()`. happy-dom has no layout, so the center is `{ x: 0, y: 0 }` there. Give `at` or `from`, or mock `getBoundingClientRect()`.
- The pointers move one step about every 16 ms, as on a screen that refreshes at 60 Hz. A trackpad pinch sends one `wheel` event at the same rate. A rotation also turns 90 degrees or less in each step.
- With 2 fingers or more, the first finger stands on the right of their center, and the others follow it clockwise, at equal angles. The `pointerId` of the first finger is 1, of the next one 2, and so on. The first finger is the primary one.
- A gesture starts after its threshold. So the `deltaX` and `deltaY` of a pan, or the `rotation` of a rotation, are smaller than the move of the fingers. See `threshold`.
- The gestures send pointer events only, and a trackpad pinch `wheel` events only: no mouse, touch or click events.
- A gesture rejects with a `RangeError` if an option is out of its range, as a negative `duration` or a `velocity` of 0.

`gesturx/testing` exports the types of the options of each gesture: `TapOptions`, `HoldOptions`, `PanOptions`, `SwipeOptions`, `PinchOptions`, `RotateOptions`, `TrackpadPinchOptions` and `MoveOptions`. The gestures with fingers share the options `Fingers`, or `Pointers` with `pointerType` too. `setupGestures()` takes `SetupGesturesOptions`, and returns `Gestures`.

### Timers

By default, a gesture waits with `setTimeout` between its steps. A timer can fire late, so the durations and the speeds are not exact.

With fake timers, give `setupGestures()` the function that advances them, as `advanceTimers`. Else a gesture waits forever. In Vitest, give `vi.advanceTimersByTimeAsync`, and in Jest, `jest.advanceTimersByTimeAsync`. The recognizers read the time from `Date.now()`, so fake `Date` too. `vi.useFakeTimers()` and `jest.useFakeTimers()` do it by default. The durations and the speeds are then exact.

### sendPointer

`sendPointer(target, type, point, init?)` dispatches one pointer event at `point`, in client coordinates, and returns it. Use it for the steps that the gestures don't do, as a finger that presses during a pan, or a `pointercancel`. `type` is `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `pointerleave` or `contextmenu`.

```ts
import { sendPointer } from "gesturx/testing";

const container = document.getElementById("app")!;

sendPointer(container, "pointerdown", { x: 0, y: 0 });
sendPointer(container, "pointermove", { x: 40, y: 0 });
sendPointer(container, "pointerdown", { x: 100, y: 0 }, { pointerId: 2 });
sendPointer(container, "pointercancel", { x: 40, y: 0 });
```

`init` sets the other fields of the event, as `pointerType` or `shiftKey`. The fields that it leaves out are those of a finger:

- `pointerType` is `"touch"`, and `pointerId` is 1. `isPrimary` is `true` for the `pointerId` 1 only.
- `button` is 0 for `pointerdown` and `pointerup`, 2 for `contextmenu`, and -1 for the others, which press no button.
- `buttons` is 1, the primary button, except 0 for `pointerup` and `pointercancel`. `pressure` is 0.5 while a button is pressed, else 0.
- The event bubbles and leaves a shadow root, except `pointerleave`.

Send the `pointerdown` on the element that the pointer presses. A recognizer reads the other events of that pointer on the document, so send them on any element of the page.

The types of its arguments are `Point`, `PointerEventType` and `SendPointerInit`, and the type of `pointerType` is `PointerType`.

### sendWheel

`sendWheel(target, point, init?)` dispatches one `wheel` event with the cursor at `point`, in client coordinates, and returns it. Use it for a trackpad pinch of your own, or for a scroll.

```ts
import { PinchRecognizer } from "gesturx";
import { sendWheel } from "gesturx/testing";

const container = document.getElementById("app")!;

new PinchRecognizer({ container }).events$.subscribe(({ type, scale }) => {
	console.log(type, scale);
});

// the fingers spread on a trackpad
const event = sendWheel(container, { x: 50, y: 50 }, { deltaY: -10 });

// true: the PinchRecognizer prevents the zoom of the page
console.log(event.defaultPrevented);

// a scroll
sendWheel(container, { x: 50, y: 50 }, { deltaY: 100, ctrlKey: false });
```

`init` sets the other fields of the event, as `deltaY` or `shiftKey`. The fields that it leaves out are those of a trackpad pinch:

- `ctrlKey` is `true`. Pass `ctrlKey: false` for a scroll.
- `deltaX`, `deltaY` and `deltaZ` are 0, and `deltaMode` is 0: the deltas are in px. A negative `deltaY` spreads the fingers, and a positive one pinches them.
- The event bubbles, can be canceled, and leaves a shadow root.

happy-dom sets neither the modifier keys nor the coordinates of a `WheelEvent`. `sendWheel` sets them. The type of `init` is `SendWheelInit`.

## From Hammer.js

The tables below map [Hammer.js](https://hammerjs.github.io/) to gesturx, with the defaults of Hammer.js 2.0.8 to 2.0.10. They cover the recognizers that `new Hammer()` adds: tap, double tap, press, pan, swipe, pinch and rotate. For Angular's `HammerModule`, read [Angular](#angular) too.

These differences apply to all gestures:

- A recognizer emits all its events in `events$`. Read `type` to tell them apart: `panStart`, not `panstart`.
- Hammer.js recognizes one gesture at a time, unless `recognizeWith` links them. gesturx recognizers run together, unless `failWith` blocks one.
- `deltaX`, `deltaY`, `deltaTime` and `rotation` count from the start event, which comes after the threshold. Hammer.js counts them from the press. So `deltaX` is 0 at `panStart`, where Hammer.js gives the distance from the press.
- `pointers` of Hammer.js is an exact number of fingers. `fingers` is exact for a tap and a swipe. For the other gestures it is the fewest fingers, so more fingers make the gesture too.
- gesturx measures a threshold on each axis, as [Recognizers](#recognizers) says. Hammer.js measures the distance in a straight line from the press.
- A `pancancel`, `pinchcancel` or `rotatecancel` of Hammer.js is an end event in gesturx. Its `event` is the `pointercancel`.
- gesturx sets no style. Hammer.js sets `touch-action` from its recognizers, and other CSS properties as `user-select: none` from its `cssProps` option. Set the ones that you need in your CSS, as [Quick start](#quick-start) says.

Recognizers and events:

| Hammer.js                                                          | gesturx                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `Tap`: `tap`                                                       | `TapRecognizer`: `tap`                                                                                 |
| `Tap` with `taps: 2`: `doubletap`                                  | `TapRecognizer` with `maxTaps: 2`: `tap` with `taps` of 2. It comes `interval` after the last release. |
| `Press`: `press`, `pressup`                                        | `HoldRecognizer`: `holdStart`, `holdEnd`                                                               |
| `Pan`: `panstart`, `panmove`, `panend`, `pancancel`                | `PanRecognizer`: `panStart`, `panMove`, `panEnd`                                                       |
| `Pan`: `pan`                                                       | Every event of `PanRecognizer`                                                                         |
| `Pan`: `panleft`, `panright`, `panup`, `pandown`                   | No event. Read the sign of `velocityX` and `velocityY`.                                                |
| `Swipe`: `swipe`                                                   | `SwipeRecognizer`: `swipe`                                                                             |
| `Swipe`: `swipeleft`, `swiperight`, `swipeup`, `swipedown`         | No event. Read `angle`, as in [Swipe](#swipe).                                                         |
| `Pinch`: `pinchstart`, `pinchmove`, `pinchend`, `pinchcancel`      | `PinchRecognizer`: `pinchStart`, `pinchMove`, `pinchEnd`                                               |
| `Pinch`: `pinch`                                                   | Every event of `PinchRecognizer`                                                                       |
| `Pinch`: `pinchin`, `pinchout`                                     | No event. `scale` is below 1 at a `pinchin`, and above 1 at a `pinchout`.                              |
| `Rotate`: `rotatestart`, `rotatemove`, `rotateend`, `rotatecancel` | `RotateRecognizer`: `rotateStart`, `rotateMove`, `rotateEnd`                                           |
| `Rotate`: `rotate`                                                 | Every event of `RotateRecognizer`                                                                      |

Options, with their defaults:

| Hammer.js                                              | gesturx                                                                                                                                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Tap` `taps`: `1`                                      | `maxTaps`: `1`. It is the most taps, not the taps needed. Read `taps` for the count.                                                                                                                                                    |
| `Tap` `interval`: `300` ms                             | `interval`: `300` ms with `maxTaps` of 2 or more                                                                                                                                                                                        |
| `Tap` `time`: `250` ms                                 | `maxPressTime`: `150` ms                                                                                                                                                                                                                |
| `Tap` `threshold`: `9` px                              | `tolerance`: `10` px                                                                                                                                                                                                                    |
| `Tap` `posThreshold`: `10` px                          | `tolerance` too                                                                                                                                                                                                                         |
| `Tap` `pointers`: `1`                                  | `fingers`: `1`                                                                                                                                                                                                                          |
| `Press` `time`: `251` ms                               | `delay`: `500` ms. Pass `251` to wait as long as Hammer.js.                                                                                                                                                                             |
| `Press` `threshold`: `9` px                            | No match. A move doesn't cancel a hold. Put a `PanRecognizer` in its `failWith`: a pan then drops a hold that didn't start, and ends a hold that started. See [failWith](#failwith).                                                    |
| `Press` `pointers`: `1`                                | `fingers`: `1`                                                                                                                                                                                                                          |
| `Pan` `threshold`: `10` px                             | `threshold`: `15` px                                                                                                                                                                                                                    |
| `Pan` `pointers`: `1`                                  | `fingers`: `1`                                                                                                                                                                                                                          |
| `Pan` `direction`: all, horizontal in `new Hammer()`   | `direction`: `"all"`. Pass `"horizontal"` as in `new Hammer()`. If the finger moves vertically first, Hammer.js still starts a horizontal pan once it moves `threshold` on the x axis. gesturx ignores that press, as [Pan](#pan) says. |
| `Swipe` `velocity`: `0.3` px/ms                        | `minVelocity`: `0.9` px/ms. Hammer.js reads the average speed since the press. gesturx reads the speed at the release of the finger.                                                                                                    |
| `Swipe` `threshold`: `10` px                           | No match. A swipe needs speed, not distance.                                                                                                                                                                                            |
| `Swipe` `direction`: all, horizontal in `new Hammer()` | `direction`: `"all"`. Pass `"horizontal"` as in `new Hammer()`. Hammer.js reads the direction of the move since the press. gesturx reads the direction of the speed at the release of the finger.                                       |
| `Swipe` `pointers`: `1`                                | `fingers`: `1`. The swipe comes when the first finger releases, as in Hammer.js.                                                                                                                                                        |
| `Pinch` `threshold`: `0`                               | `threshold`: `0` px. It is the distance that a finger moves, not a scale.                                                                                                                                                               |
| `Pinch` `pointers`: `2`                                | `fingers`: `2`. A [trackpad pinch](#trackpad-pinch) pinches too.                                                                                                                                                                        |
| `Rotate` `threshold`: `0` degrees                      | `threshold`: `15` px. It is the distance that a finger moves, not an angle.                                                                                                                                                             |
| `Rotate` `pointers`: `2`                               | `fingers`: `2`                                                                                                                                                                                                                          |
| `event`, on every recognizer                           | Not needed. Each recognizer has its own `events$`.                                                                                                                                                                                      |
| `enable`, on every recognizer                          | Unsubscribe from `events$`, or set `container: null`. To block a recognizer for a time, give it a `failWith` source, as in [failWith](#failwith).                                                                                       |
| `recognizeWith`                                        | Not needed. Recognizers run together unless `failWith` blocks them.                                                                                                                                                                     |
| `requireFailure`                                       | `failWith`. It drops the blocked gesture, and doesn't wait for the other one to fail. For a tap that waits for a double tap, use one `TapRecognizer` with `maxTaps: 2`.                                                                 |
| `touchAction`: `compute`                               | No match. Set `touch-action` in your CSS, from the table in [Quick start](#quick-start). For a horizontal pan or swipe, `compute` gives `pan-y`, as that table does.                                                                    |
| `cssProps`                                             | No match. Set the CSS properties in your CSS.                                                                                                                                                                                           |

Event fields:

| Hammer.js                                                        | gesturx                                                                                                                                             |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deltaX`, `deltaY`                                               | `deltaX`, `deltaY`, from the start event                                                                                                            |
| `deltaTime`                                                      | `deltaTime`, from the start event                                                                                                                   |
| `velocityX`, `velocityY`, `overallVelocityX`, `overallVelocityY` | The same names. See [Events](#events).                                                                                                              |
| `center`                                                         | `center`                                                                                                                                            |
| `scale`                                                          | `scale`, on the events of `PinchRecognizer`                                                                                                         |
| `rotation`                                                       | `rotation`, from the start event.                                                                                                                   |
| `tapCount`                                                       | `taps`                                                                                                                                              |
| `srcEvent`                                                       | `event`                                                                                                                                             |
| `pointers`                                                       | `pointers`, without the fingers that released                                                                                                       |
| `pointerType`, `target`, `preventDefault`                        | `event.pointerType`, `event.target`, `event.preventDefault()`. The `event` of a pinch can be a `WheelEvent`: see [Trackpad pinch](#trackpad-pinch). |
| `isFinal`                                                        | An end event, as `panEnd`                                                                                                                           |
| `angle`                                                          | `angle`, on a `swipe`: the direction of its speed. On other events, compute it from `deltaX` and `deltaY`.                                          |
| `velocity`, `overallVelocity`, `direction`, `offsetDirection`    | No match. Compute them from `deltaX`, `deltaY` and the velocities.                                                                                  |
| `distance`                                                       | No match. Compute it from `deltaX` and `deltaY`. The `distance` of gesturx is the distance between the fingers.                                     |

## Angular

Angular 20 deprecated its Hammer.js integration, `HammerModule`, and Angular 22 removed it. A directive replaces it. It creates a recognizer on its element, and gives the events of the recognizer as an output:

```ts
import {
	Component,
	Directive,
	ElementRef,
	inject,
	signal,
} from "@angular/core";
import { outputFromObservable } from "@angular/core/rxjs-interop";
import { type SwipeEvent, SwipeRecognizer } from "gesturx";

@Directive({
	selector: "[appSwipe]",
	host: { style: "touch-action: none" },
})
export class SwipeDirective {
	readonly appSwipe = outputFromObservable(
		new SwipeRecognizer({
			container: inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
		}).events$,
	);
}

@Component({
	selector: "app-carousel",
	imports: [SwipeDirective],
	template: `<div (appSwipe)="onSwipe($event)">Slide {{ slide() }}</div>`,
})
export class CarouselComponent {
	readonly slide = signal(0);

	// replaces (swipeleft)="next()" and (swiperight)="previous()"
	onSwipe({ angle }: SwipeEvent) {
		if (Math.abs(angle) >= 135) {
			this.slide.update((slide) => slide + 1);
		} else if (Math.abs(angle) <= 45) {
			this.slide.update((slide) => slide - 1);
		}
	}
}
```

- Angular subscribes to the output for each `(appSwipe)` binding. That subscription starts the recognizer.
- When Angular destroys the element, `outputFromObservable` unsubscribes with `takeUntilDestroyed`. This stops the recognizer and removes its listeners.
- The directive sets `touch-action: none`, as `HammerModule` did by default. `HammerModule` turns on pinch and rotate, and Hammer.js sets `none` on an element with a pinch or a rotation.
- For a carousel in a page that scrolls, create the recognizer with `options: { direction: "horizontal" }`, and set `touch-action: pan-y`, as in [Quick start](#quick-start). The page then scrolls on a vertical move over the carousel.
- Write a directive for each recognizer that your templates use. Several directives on one element work together.
- To set options from the template, add an input, and pass it to `update()` in an `effect()`.
- When you subscribe to `events$` in your code, stop the subscription with `takeUntilDestroyed()`.

## React

A hook creates a recognizer for each instance of a component, and sets its container in an effect:

```ts
import { useEffect, useEffectEvent, useState } from "react";
import {
	type PanEvent,
	PanRecognizer,
	type PanRecognizerOptions,
} from "gesturx";

export function usePan(
	element: HTMLElement | null,
	onPan: (event: PanEvent) => void,
	{ threshold, delay, fingers, direction }: PanRecognizerOptions = {},
) {
	const [pan] = useState(() => new PanRecognizer());
	const onEvent = useEffectEvent(onPan);

	useEffect(() => {
		pan.update({ options: { threshold, delay, fingers, direction } });
	}, [pan, threshold, delay, fingers, direction]);

	useEffect(() => {
		if (!element) {
			return;
		}

		pan.update({ container: element });

		const subscription = pan.events$.subscribe((event) => onEvent(event));

		return () => {
			subscription.unsubscribe();
			pan.update({ container: null });
		};
	}, [pan, element]);
}
```

- A component keeps its element in state, as `const [element, setElement] = useState<HTMLDivElement | null>(null)`. It renders `<div ref={setElement}>`, and calls `usePan(element, onPan)`. Give the element `touch-action: none`, as [Quick start](#quick-start) says.
- `useState` keeps one recognizer for each instance of the component, across renders.
- The second effect runs again when the element mounts, changes or unmounts. Recognition starts with the subscription, and stops when the cleanup unsubscribes.
- In development, `StrictMode` runs each effect two times. The first cleanup stops the recognition, so the component gets each event one time.
- `useEffectEvent` calls the latest `onPan`, so a new function at each render doesn't restart the recognition. It needs React 19.2 or later. In an older React, keep `onPan` in a ref.
- An option that you remove keeps its last value, as [Updating a recognizer](#updating-a-recognizer) says. To go back to a default, pass its value.

## Browser support

gesturx needs Pointer Events. Its build targets Chrome 87, Edge 88, Firefox 78 and Safari 14.

The browser tests of the repository run in Chromium, Firefox and WebKit through Playwright, with real input. The table shows the input that they send in each engine:

| Input                                      | Chromium | Firefox  | WebKit   |
| ------------------------------------------ | -------- | -------- | -------- |
| Mouse: left, middle and right buttons      | Tested   | Tested   | Tested   |
| A press while another button stays pressed | Tested   | Tested   | Tested   |
| A mouse drag over an iframe                | Tested   | Tested   | Tested   |
| A `wheel` event with `ctrlKey`             | Tested   | Tested   | Tested   |
| Touch, with one or more fingers            | Tested   | Not sent | Not sent |
| Trackpad pinch                             | Tested   | Not sent | Not sent |

Playwright sends touch and trackpad input in Chromium only. No test runs on a phone or a tablet, as with iOS Safari or Android Chrome. If a gesture fails there, open an issue with the browser, its version and the device.

A pen sends the same pointer events as a mouse, with `pointerType: "pen"`. See [Pointer types and buttons](#pointer-types-and-buttons) for its buttons.

### Page contexts

- **iframe:** a container in an iframe works, also with gesturx loaded in the parent page. A container that you move to another document after you set it works too, as to an iframe or a Document Picture-in-Picture window.
- **Shadow DOM:** a container in an open or a closed shadow root works. For an iframe in a shadow root, see [Iframes](#iframes).
- **Events that the page dispatches:** a `PointerEvent` with an empty `pointerType`, as `new PointerEvent("pointerdown")` gives, starts a gesture if `pointerTypes` is unset. Give it the button fields of a browser, as [Missed release](#missed-release) says.

### Differences between engines

- Only Chromium, Firefox and Safari 15 or later on macOS send a trackpad pinch as `wheel` events. See [Trackpad pinch](#trackpad-pinch).
- The context menu opens at the press of the right button on macOS and Linux, and at its release on Windows. See [contextmenu](#contextmenu).
- WebKit sends no `pointercancel` when it starts the native drag of an element. See [pointercancel](#pointercancel).
- Chromium holds back the timers of the page after a touch press. See [Start of a gesture](#start-of-a-gesture).
- Chromium and WebKit can send one `pointermove` for several moves when the main thread is busy. A gesture follows the position of each event, and doesn't read `getCoalescedEvents()`.

## Notes

### Start of a gesture

With a `delay` of 0, a gesture starts in the pointer event that passes its threshold. So a hold starts in the event of its press.

With a `delay`, a timer starts the gesture. A browser can hold back the timers of a page. Chromium does it after a touch press, until the first move or for about 100 ms. So a pointer event that comes `delay` or more after the threshold also starts the gesture, before that event. A release after `delay` then gives the start event, then the end event. In Chromium, a touch press that doesn't move can still start late, at about 100 ms, if `delay` is shorter than that.

### pointercancel

The browser sends `pointercancel` when it takes over a pointer, for example to start the native drag of an image. To keep a gesture on such an element, prevent `dragstart`, as [Quick start](#quick-start) says. WebKit sends no `pointercancel` when it starts a native drag. The gesture then ends at the next move, as at a [missed release](#missed-release).

The coordinates of that event can be hundreds of pixels away from the fingers. When a gesture ends with a `pointercancel`, its end event references it. But `deltaX` and `deltaY` stay as they were in the previous event, and `velocityX` and `velocityY` are 0. `center` does use its coordinates.

### contextmenu

A `contextmenu` event ends the gesture of its pointer, as a `pointerup` does, but a tap fails. A right click opens the context menu, and so can a long press on a touch screen. On macOS and Linux, the context menu opens at the press of the right button. So it ends a gesture of the `"secondary"` button at once.

To keep the gesture, prevent the default of `contextmenu` before it reaches the document, for example in the container. No menu opens then, and the gesture goes on until its release. A listener on `window` runs too late. An element that stops the propagation of `contextmenu` keeps the gesture running too.

### Another button pressed

While another button stays pressed, the browser sends a `pointermove`, not a `pointerdown` or a `pointerup`, when a button is pressed or released. For example, a left press while the middle button is down, or a pen tip that touches while the barrel button is down.

- The press of an accepted button starts a gesture as a `pointerdown` does. The events that would reference the `pointerdown` reference that `pointermove`.
- The release of the button of the gesture ends it as a `pointerup` does, but a tap fails. The end event references that `pointermove`. The `pointerup` of the other button changes nothing.
- During a gesture, the press or the release of another button is a move of the gesture, also for an accepted button.
- Each recognizer follows the button of its own press. For example, a pan of the middle button and a pan of the primary button each end at the release of their own button.

### Missed release

The page can miss the `pointerup` of a mouse or a pen. Then the next move of that pointer without the button of its press ends its gesture, and a tap fails. The end event references that `pointermove`. As for a `pointercancel`, `deltaX` and `deltaY` stay as they were in the previous event, and `velocityX` and `velocityY` are 0. A new `pointerdown` of that pointer ends the gesture as a `pointercancel` does, then starts a new one.

So each move of a pressed mouse or pen must have the button of its press in its `buttons`, as in a browser. The events of [`gesturx/testing`](#testing-your-gestures) have the primary button. For another button, give `button` and `buttons` to `sendPointer`.

### Iframes

The browser sends the events of a mouse or a pen over an iframe to the document of the iframe. The document of the container doesn't get them. The pointer of a gesture can go onto an `iframe`, `frame`, `object` or `embed` element. Then the recognizer captures the pointer to its container with `setPointerCapture()`. The gesture then gets the moves over the iframe, and ends at a release over the iframe.

- The move that goes onto the iframe goes to the iframe. The gesture gets the next moves.
- From the capture to the release, the events of the pointer target the container, and the elements under the pointer get none. The `click` after the release targets the container too.
- A gesture that doesn't reach an iframe captures nothing. A touch pointer needs no capture: the browser sends its events to the element of its press.
- If the iframe is in a shadow root, the recognizer doesn't see that the pointer goes onto it. The gesture then gets no events over it. Its release there is a [missed release](#missed-release).

## License

MIT, by [mbret](https://github.com/mbret).
