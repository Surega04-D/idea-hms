# CARE sign-in reference

Source inspected: `amalnathkp13-boop/care`, `develop` at `f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd`. GitHub API resolved the branch during this task. The five auth component files below have identical Git blob hashes in the remote commit and the local CARE checkout. These are source findings, not a claim of browser verification.

## Primary source files

- [AuthLayout.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Auth/AuthLayout.tsx): page frame, logo strip, background, footer, responsive layout.
- [AuthCard.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Auth/AuthCard.tsx): layered card and decorative corner pixels.
- [Login.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Auth/Login.tsx): staff/patient tabs and forgot-password composition.
- [StaffLoginForm.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Auth/StaffLoginForm.tsx): username, password, sign-in and reset actions.
- [PixelCanvas.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Auth/PixelCanvas.tsx): complete pointer animation.
- [careui.css](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/style/careui.css), [button.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/ui/button.tsx), [input.tsx](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/ui/input.tsx): typography, theme and field states.

## Page composition

- One centered vertical login column, with a `max-w-sm` form area (24rem under default Tailwind sizing). Surrounding centering container is `max-w-xl`; desktop reserves `min-h-155` so different auth cards retain their top edge. No two-column marketing/story panel.
- Emerald outer page, 2px inset white main surface, dark emerald border, small rounded top corners and more rounded bottom corners. Main surface has static 1px primary-colored dots at a 16px grid, 10% opacity. Canvas sits above the dots but below all foreground content.
- Instance logo or CARE wordmark above the form; optional deployment logos beside it. Language selector below the card. Small software-license link toward the bottom. Emerald footer strip holds network/CARE branding.
- Desktop page uses `h-dvh` and scrolls the inner main element. Mobile uses `min-h-svh` and document scrolling, specifically to avoid trapping the form behind the keyboard.
- Card has a pale outer shell: desktop only rounded-4xl border, 8px padding, neutral-50 background. Inner white section is rounded-2xl, thin neutral border, large shadow and subtle 1px foreground/5 ring. Content padding is 24px on desktop, 16px on mobile; header title is 20px semibold, description 14px muted.
- Card top-right contains a faint fixed SVG pixel decoration, masked outward. It is not animated. Header has a 32px CARE icon unless this is a back-navigation step.
- Theme uses Figtree Variable sans-serif, emerald primary palette, neutral text and borders. Light primary is emerald-800; dark theme uses emerald-400. Preserve Idea HMS identity when applying this layout.
- Standard fields are 40px high desktop, 48px mobile; desktop text 14px, mobile 16px. Focus adds an emerald border and 3px half-opacity ring. Form fields have 24px vertical gaps. Sign-in spans the form width; the underlined forgot-password action sits below it. Button hover changes the primary surface to 90% opacity, active uses 80% and inset shadow, with outer shadow removed.
- CARE optionally shows staff/patient tabs. This is configuration-dependent UI, not a requirement to add patient authentication to Idea HMS.

## Exact pointer behavior

The reference uses rounded square pixels on an orthogonal grid, not diamonds or orbiting objects. No animated characters appear in these login components.

| Property | Source behavior |
| --- | --- |
| Grid | 12px cell pitch; each drawn cell is 11px square, corner radius 12% of cell size |
| Palette | `#065f46`, `#10b981`, `#a7f3d0`, interpolated by per-cell random phase and current intensity |
| Pointer halo | 120px radius; proximity `(1 - distance / 120)^1.5`; moving intensity `proximity * 0.25` |
| Hold | Any mouse coordinate change restarts a 300ms timer |
| Reveal | After hold, 700ms smoothstep `t*t*(3 - 2*t)` changes the halo into the CARE pixel cross |
| Held surround | `proximity * 0.12` outside cross cells |
| Fade | Each frame approaches target by 0.3 when brightening, 0.045 when fading; skip drawing intensity <= 0.01 |
| Frame scheduling | Draw on demand; stop RAF when intensity differences <= 0.005 and reveal has finished |
| Pointer leave | Reset hold and pointer, then let the pixels fade out |
| Pause | Hidden document or window blur resets hold/pointer and cancels pending RAF |
| Resize | ResizeObserver rebuilds grid, retaining prior cell phase/intensity where possible; DPR capped at 2 |

CARE cross matrix, centered around the pointer grid cell with row/column offset +2:

```text
0    .4   0    .4   0
.4   0    .8   0    .4
0    .8   .8   .8   0
0    0    .8   0    0
```

The held cross also converges toward the middle palette color (`#10b981`). Moving again clears the cross target and returns to the soft randomized halo.

## Accessibility and performance guards

The canvas is decorative (`aria-hidden`), and foreground content remains above it. Mouse events are on the full background wrapper; the canvas itself has `pointer-events: none`. Foreground form elements should remain clickable.

Initialization is skipped for reduced motion, any touch support, coarse pointer, viewport <=767px, hardware concurrency <=2, device memory <=2GB, or Save-Data. Unknown core count and memory default to 4. The static dot background remains. CARE checks these conditions once at mount; a resize observer changes dimensions, but the source does not dynamically subscribe to preference changes.

For an independent plain-JS implementation, match the visual/timing behavior while supporting preference changes during the session and keeping existing authentication, validation and keyboard behavior intact.

## License

[CARE frontend LICENSE](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/LICENSE) is MIT, copyright 2024 Open Healthcare Network. If copying substantial source, retain the copyright and permission notice. The auth source credits the CareUI `staff-sign-in-01` block. No CARE logos are required for the Idea HMS implementation.

## Idea HMS adaptation

Idea HMS uses the centered layered card, faint dot background, 12px rounded pixel
halo and 300ms hold / 700ms cross reveal in its existing blue palette. The foreground
keeps the existing native sign-in and two-step clinic signup handlers. No patient
login, password-reset endpoint, external font or animation dependency was added.
The plain-JS canvas dynamically observes reduced-motion, touch/viewport and network
preferences, stops when settled, and cleans up when an auth view is replaced.

The accompanying workspace polish uses the selected plain chevron for sidebar
hide/show, removes the duplicated top avatar/search controls, and keeps the patient
row controls evenly aligned without a visible Actions column heading. Table amounts remain right-aligned. The patient
search and sidebar account controls remain available.

Validation: `npm run check`, the existing tenant/signup/login/sidebar acceptance
scenario, and rendered desktop/mobile checks. The rendered probes verify visible
hover pixels/cross, idle loop shutdown, reduced-motion/touch fallbacks, invalid
submit focus, preserved login input on server failure, no browser errors and no
page overflow at 320px/390px. A captured temporary clinic confirmed header/value
alignment and vertically centered Book/Open patient controls with a 12px gap;
its generated records were cleaned by exact identifiers. Evidence stays in ignored
`output/qa`, with no clinic records or credentials in source.
