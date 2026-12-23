# PS4 controller

Pair a DualShock 4 (Bluetooth or USB), open the game and press any button. "PS4 Controller Connected" appears and
the on-screen hints switch to PlayStation buttons. That first press only wakes the controller; it doesn't pick anything.
Touch a key, the mouse or the screen and the normal hints come back.

## Menus (title, character, world, pause, passport, about, campus menu)

| Button | What it does |
| --- | --- |
| D-pad or left stick | Move the highlight; left / right changes a setting |
| × | Select |
| ○ | Back / close / resume (does nothing on the title) |
| OPTIONS | Straight on: Play, Next, Enter campus, or Resume / close |
| △ | Shuffle the outfit (character screen) |
| Right stick | Scroll long panels |

The highlight starts on the obvious choice, so × × × goes from the title to campus. On the NAME box, × or left / right picks a nickname.

## On campus

| Button | On foot | Bike / e-scooter | Helicopter | Iron Man suit |
| --- | --- | --- | --- | --- |
| Left stick | Walk | Steer and ride | Turn, fly | Walk; turn, fly |
| L3 (click) | Sprint until you stop | Turbo | Boost | Sprint / afterburner |
| Right stick | Look | Look | Look | Look |
| R3 (click) | Zoom: close, normal, far | same | same | same |
| R2 | Hold to web-swing (run, during tag) | Throttle | Lift off, throttle | Take off, throttle |
| L2 | Sprint / reel boost on a web | Brake | Reverse | Sprint; brake in the air |
| × | Jump, web-launch off a web | Hop | Climb, or cancel a landing | Take off, climb, cancel a landing |
| ○ | Web-zip | Web-zip off the bike | Descend | Descend |
| □ | Tag the person in the prompt, else ride (nearest scooter or your bike) | Get off | Land | Land, then suit down |
| △ | Change suit | Change suit | Aerial view | Helmet view |
| L1 / R1 | Previous / next: walk, bike, e-scooter, helicopter | same | same (lands first) | Take the suit off first |

| Button | Anywhere on campus |
| --- | --- |
| D-pad up, or touchpad click | Campus map |
| D-pad down, or SHARE | Campus Passport |
| D-pad left | Iron Man suit on / off (land the helicopter first) |
| D-pad right | Campus menu: Hilltop Tour, Find Peruna, restart, give up, quick chat |
| OPTIONS | Pause and settings |
| □ / ○ | Accept / turn down when someone challenges you to tag |

## Campus map

Left stick pans under the crosshair, R2 / L2 (or right stick) zoom, D-pad steps through landmarks nearest first.
× picks the place under the crosshair, × again travels there, □ sets a waypoint, △ centres on you, ○ backs out, OPTIONS closes.

## What changed

- `src/gamepad.js` (new): reads the controller each frame, drives the menus and fills in the controls. Also understands a DualShock 4 the browser reports without the standard mapping.
- `src/gamepad.css` (new): highlight, hints and toast, shown only while a controller is in use.
- `src/player.js`: `Input` accepts the controller alongside keys and touch. Other files got controller wording for messages.
- If the controller drops out while you play, the game pauses.
- Fixed on the way: pressing Back on the World screen while flying left the game stuck with no controls. It now returns to the pause menu.

## Check it

`npm run check:controller` plays the game in headless Chrome with a pretend DualShock 4. It needs Google Chrome and playwright-core
(`npm install --no-save playwright-core`). `CHECK_SHOTS=folder` saves screenshots; add `-- play` or `-- looks` for half of it. Allow up to 20 minutes without a graphics card.

## Still weak

- Checked with a simulated controller only. A real DualShock 4 on Will's Mac and iPhone still needs a try, above all the non-standard layouts, which are written from the known button orders.
- Safari may keep sound off until the first click, tap or key press; browsers decide that.
- Typing (your own name, free chat, map search) still needs a keyboard. Nicknames, three chat lines and landmark stepping stand in.
- If the game is shown inside another page's frame, click it once if the controller isn't noticed; that page may also need `allow="gamepad"`.
- No vibration.
