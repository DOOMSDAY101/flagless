# Flagless design file

## Idea
Flagless is a control room for people who don't write code. The one object everyone understands is the
**on/off switch**, so the switch is the signature of the whole interface: the logo, the status pills,
the live/paused control, and the **win meter** (a toggle track whose knob leans toward the winning version).
Everything else stays flat and quiet so the switch is what you remember.

## Rules
- Never show developer words: flag, selector, SDK, experiment, variant. Say "test", "version", "what counts as a win".
- Left-aligned layouts, rows and thin borders instead of a grid of identical cards.
- No gradients, no glow, no purple, no black backgrounds.
- Motion only where it carries meaning (the knob moving as the evidence changes).

## Colour
| Token | Hex | Use |
|---|---|---|
| fog | `#EAEFF0` | Page background (cool grey-blue) |
| paper | `#FBFCFC` | Panels, top bar |
| ink | `#1E2B33` | Text (deep slate-blue, not black) |
| ink-2 | `#4B5C66` | Secondary text |
| ink-3 | `#7B8A93` | Hints, placeholders |
| line | `#D5DDE0` | Borders |
| lagoon | `#0B7A75` | Primary: actions, "on" state |
| lagoon-dark | `#085F5B` | Primary hover |
| lagoon-tint | `#D9EEEC` | Soft highlights |
| marigold | `#F2B632` | The switch knob, rollout button, new-version side |
| marigold-tint | `#FCEFCB` | Soft warning |
| good | `#2F9E62` | Success |
| bad | `#C8453B` | Errors, destructive |

## Type
- Display: **Bricolage Grotesque** (500, 700), tight tracking, for page titles and big numbers.
- Body: **Instrument Sans** (400, 500, 600).
- Fonts load from Google Fonts at runtime with system fallbacks, so builds work offline.

## Shape
- Radius: 8px inputs and buttons, 12px panels, full pill for switches and status.
- Borders 1px `line`. Shadows only on floating UI (the in-page editor panel).

## Components
- **Status pill**: mini switch + label. On = lagoon track, marigold knob.
- **Switch**: 52x30 track, used for Live / Paused.
- **Win meter**: pill track split Original (marigold-tint) | New version (lagoon-tint), knob at the probability.
- **Code box**: monospace, copy button, used for the snippet.
- **Install steps**: numbered because the order matters.
