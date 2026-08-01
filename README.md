# Spin the Wheel

A responsive spinning-wheel app for games, classrooms, parties, team decisions,
and no-repeat draws. It includes editable entries, Normal, Elimination, and Order
modes, adjustable spin duration, sound feedback, local browser persistence, and a
history of recent results.

## Private owner controls

Outcome and appearance variations stay out of the spectator-facing interface.
Open the private setup panel in either of these ways:

- On Mac, press `Option` + `Shift` + `S`. On Windows, press
  `Alt` + `Shift` + `S`.
- Click the **Spin the Wheel** title five times quickly, or press and hold it on
  a touch device.

The owner panel supports natural, forced, and weighted outcomes plus four color
palettes. Close the panel before presenting the wheel; no status badge is shown.

## Local development

Requires Node.js `>=22.13.0`.

```bash
npm install
npm run dev
```

Use `npm test` to build the production worker and verify the rendered product.

## Privacy

Entries, duration, palette, and sound preferences are saved only in the current
browser's local storage. The app has no analytics, advertising, or server-side
database.
