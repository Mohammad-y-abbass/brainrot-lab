---
name: Brainrot Lab
description: A quiet dark studio where the characters and videos bring the colour.
colors:
  accent: "#ff8fa8"
  accent-hover: "#ffa6ba"
  on-accent: "#1a0a0e"
  canvas: "#0c0c0d"
  surface: "#18181b"
  sunken: "#232327"
  raised: "#2f2f34"
  raised-hover: "#3d3d43"
  line: "#2e2e33"
  line-strong: "#6f6f78"
  ink: "#f4f4f5"
  ink-soft: "#b9b9c0"
  ink-faint: "#9a9aa3"
  danger: "#ff7a5c"
  danger-soft: "#35190f"
  ok: "#7ccf9b"
  scrim: "rgb(0 0 0 / 0.66)"
typography:
  display:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.022em"
  title-small:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.022em"
  body-large:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.45
  caption:
    fontFamily: "Geist Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
  timecode:
    fontFamily: "Geist Mono Variable, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  md: "6px"
  lg: "8px"
  control: "10px"
  xl: "12px"
  2xl: "16px"
  bubble: "20px"
  3xl: "24px"
  full: "9999px"
spacing:
  gutter: "16px"
  gutter-wide: "32px"
  tile-gap: "16px"
  tile-gap-wide: "20px"
  tile-row: "28px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-primary-large:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body-large}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.raised-hover}"
  button-ghost:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-disabled:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink-faint}"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "40px"
  nav-link:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  nav-link-active:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  speaker-chip:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.full}"
    padding: "0 12px 0 4px"
    height: "36px"
  speaker-chip-active:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  speech-bubble:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-large}"
    rounded: "{rounded.bubble}"
    padding: "10px 16px"
  speech-bubble-selected:
    backgroundColor: "{colors.raised}"
  idea-box:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
  dialog:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
---

# Design System: Brainrot Lab

This file describes the look of the web app as it is built. The values live in `src/styles.css`, and the shared parts in `src/components/ui/`. If you change either, update this file too.

## Overview

**Creative North Star: "The Quiet Studio"**

The app is a dark, plain workspace. Characters, gameplay and finished videos are the loudest things on screen, so everything around them stays grey. The logo's pink is the one accent. It points to the next step, to what is on and to progress.

There is one dark theme. There is no light mode and no theme switch.

An earlier version used a loud palette, stripes, a novelty display font and a colour for each character. It was built, tried and rejected. Please do not bring any of that back.

**Key Characteristics:**
- One dark theme with neutral greys.
- One accent: the logo's pink.
- One typeface for nearly all text.
- Selected items turn a lighter grey. Selected pictures get a white ring.
- The chosen cast stands on the top edge of the idea box.

## Colors

Neutral greys from near-black to off-white, plus one pink.

### Primary
- **Logo Pink** (`accent`): the main action, things that are on, and progress. This covers primary buttons, switches, slider fills, progress bars, the current line on the timeline, the render count and the spinner. It also marks AI actions and AI suggestions in the editor.
- **Logo Pink, Hover** (`accent-hover`): the hover state of anything filled with pink.
- **Dark Rose** (`on-accent`): text and icons on pink. White text on pink is too hard to read.

### Neutral
- **Canvas** (`canvas`): the page background, and the inside of form fields.
- **Surface** (`surface`): panels, dialogs, menus, speech bubbles and the idea box.
- **Sunken** (`sunken`): empty picture tiles, the track behind segmented controls, disabled buttons, and most hover backgrounds.
- **Raised** (`raised`): selected items and secondary buttons. **Raised, Hover** (`raised-hover`) is the button's hover state.
- **Line** (`line`): dividers and panel borders.
- **Strong Line** (`line-strong`): field borders, switches that are off, and dashed "add" circles. Do not use it for text.
- **Ink** (`ink`): main text, the focus outline and the ring around a chosen picture.
- **Soft Ink** (`ink-soft`): supporting text and unselected labels.
- **Faint Ink** (`ink-faint`): hints, placeholders and details such as dates. This is the dimmest colour for text.

### Status
- **Danger** (`danger`): errors, failed renders and delete actions. **Danger Background** (`danger-soft`) sits behind error notices.
- **OK** (`ok`): a finished step, a ready voice or a passed test. Use it for a small icon or a short line, not for large areas.

### Named Rules
**The One Accent Rule.** Pink is the only accent in the interface. Do not add a second one, and do not use pink as decoration.

**The Borrowed Colour Rule.** Any other colour comes from the user's characters, backgrounds and captions. Caption colours belong to the video, not to the interface.

**The Say It Too Rule.** Never rely on colour alone. Errors have text, and chosen faces have a check mark.

## Typography

**Display Font:** Geist (with system-ui, sans-serif)
**Body Font:** Geist (with system-ui, sans-serif)
**Label/Mono Font:** Geist Mono (with ui-monospace, monospace)

**Character:** Geist does all the everyday work. Size and weight separate headings from text, so there is no second display font.

### Hierarchy
- **Display** (600, 28px to 44px, 1.08): the question at the top of the home page.
- **Headline** (600, 1.75rem, 1.1): page titles such as "Videos" and "Settings".
- **Title** (600, 1.375rem, 1.2): section headings and dialog titles.
- **Small title** (600, 1.25rem, 1.3): editor panel headings, the project title and confirmation dialogs.
- **Large body** (400, 1.0625rem, 1.45): script lines and the box where you write the next one. Large buttons use this size at weight 600.
- **Body** (400, 0.9375rem, 1.5): everything else. Short explanations are kept to about 32rem to 42rem wide.
- **Label** (600, 0.875rem, 1.45): field labels. Hints and supporting text use the same size at weight 400.
- **Caption** (400 to 600, 0.8125rem, 1.4): names under faces, badges and tooltips.
- **Timecode** (400, 0.8125rem, 1.4): the playback time beside the timeline, in Geist Mono.

### Named Rules
**The Mono Rule.** Use Geist Mono only for timecodes and literal setting names, such as `BRAINROT_LAB_PASSWORD`. Other changing numbers stay in Geist with tabular figures, so they do not jump around.

**The Sentence Case Rule.** Interface text uses sentence case. Only captions inside a video can be all capitals.

**The Caption Font Rule.** Montserrat, Anton and Bangers are for video captions and their previews. Never use them for the interface.

## Layout

Home, Videos, Library and Settings share one centred column, up to 76rem wide. The top bar lines up with it. Side gutters are 16px on phones and 32px from 48rem.

Projects and videos use the same grid: two columns on phones, then three, four and five as space allows. Gaps are 16px, or 20px from 40rem, with 28px between rows. Tiles are 4:5.

Below 48rem, the main navigation moves from the top bar to a bottom bar, and the settings list and each settings section become separate screens.

The editor fills the window:
- **From 75rem:** script, stage, style panel and a narrow panel switcher sit side by side.
- **From 45rem to 75rem:** script and stage stay side by side, and each style panel opens as a dialog.
- **Below 45rem:** Script, Stage and Style are tabs at the bottom, next to the render button. The stage stays above the style options so changes are visible.

On touch screens, small buttons and fields grow to about 44px. If a control has to look small, only its touch area grows. Fields use 16px text there so iOS does not zoom in. Leave room for phone safe areas.

Text fields follow the direction of what is typed, so right-to-left scripts work.

## Elevation & Depth

Depth comes from grey steps: canvas, surface, sunken, raised. Panels on the page have a thin border or no border, and no shadow.

### Shadow Vocabulary
- **Pop** (`box-shadow: 0 0 0 1px #35353a, 0 16px 40px -10px rgb(0 0 0 / 0.8)`): menus, suggestion lists, dialogs, tooltips, a line being dragged, and the video stage.

### Named Rules
**The Floating Only Rule.** Use the shadow only for things that float over the page, and for the video stage. Tiles, panels and buttons stay flat.

## Shapes

Corners are rounded, and larger things get larger corners:
- **6px:** tooltips and the badges on video tiles.
- **8px:** small buttons, navigation items, menu items and caption style tiles.
- **10px:** standard buttons, fields and segmented controls.
- **12px:** large buttons, menus and notices.
- **16px:** tiles, dialogs, the idea box and the stage.
- **20px:** speech bubbles, with a 6px corner on the side of the speaker.
- **24px:** the box where you write the next line.
- **Full circle or pill:** faces, speaker chips, switches, badges with a count, and the play button.

Solid borders are 1px. A 2px dashed line means something is waiting or not there yet: an empty character slot, a queued render, or an AI suggestion that has not been accepted.

## Components

Start with the parts in `src/components/ui/`. They already handle focus, touch size, disabled and loading states.

### Buttons
- **Shape:** gently rounded (10px), 40px high. Small is 32px high with 8px corners. Large is 48px high with 12px corners.
- **Primary:** pink with dark rose text. Use it for the main action on a screen or in a dialog.
- **Secondary:** raised grey with ink text. This is the default.
- **Ghost:** no background until hover. For less important actions.
- **Danger:** danger colour with canvas text. For confirming a deletion.
- **Hover / Focus:** the background changes over 150ms. Keyboard focus shows a 2px ink outline with a 2px gap.
- **Disabled / Loading:** disabled primary and secondary buttons turn sunken grey with faint text. Loading adds a spinner and keeps the label.
- **Icon buttons:** 36px square with a tooltip. A switched-on icon button turns pink.

### Selection
There are two main ways to show what is selected:
- **Raised grey:** top navigation, settings sections, library tabs, editor panels, segmented controls, speaker chips and the selected script line.
- **White ring:** choices you make by looking at a picture. Caption styles, backgrounds and picture cutouts use a 3px ink outline with a 2px gap. Cast faces and colour swatches use 2px, and faces add a check mark.

Two cases add pink. The phone bottom bar marks the current page with a short pink line above a white label. Video format and render quality are lists of rows, so the chosen row turns sunken grey with a pink mark.

### Chips
- **Style:** a face and a name in a pill, 36px high. No border.
- **State:** the current speaker is raised grey with ink text. Others are soft ink, with a sunken background on hover.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** surface for panels, sunken behind pictures that are missing.
- **Shadow Strategy:** none. See Elevation & Depth.
- **Border:** thin line on the idea box and setup guide. Picture tiles have none.
- **Internal Padding:** 20px on phones and 28px on larger screens.
- **Picture tiles:** the title and details sit below the picture, not in a box. Length or status sits in a dark badge on the picture. A running render gets a 2px pink ring and a progress bar.

### Inputs / Fields
- **Style:** canvas background, 1px strong line at 60%, 10px corners, 40px high. The label sits above and the hint below.
- **Hover:** the border becomes a full strong line.
- **Focus:** the border and a 1px outline turn ink. The text cursor is pink.
- **Error / Disabled:** errors use a danger border and a short message below. Disabled fields turn sunken with faint text.
- **Select:** the browser's own select, because it works best on phones and with assistive technology.

### Switches and sliders
- **Switch:** a 40px by 24px pill. Strong line when off, pink when on, with a canvas-coloured thumb.
- **Slider:** a thin raised track with a pink fill and an ink thumb. The value is written out beside the label.

### Navigation
- **Top bar:** logo, name and four text links. It stays at the top while scrolling. Links are soft ink, with a surface background on hover and raised grey when current.
- **Bottom bar:** four icons with labels, on phones only.
- **Render count:** a small pink circle on Videos while something is rendering.

### Dialogs
A dialog is centred on larger screens and slides up from the bottom on phones. The title is at the top, content scrolls, and actions stay visible at the bottom. Actions that are hard to undo ask first, and the button says what will happen, such as "Delete video".

### Script editor
The script reads like a chat. The side, face and name show who is talking, not a colour. Bubbles are surface grey. The selected one is raised with a thin strong line. An AI suggestion has a dashed pink border until it is accepted.

### Standing cast
This is the app's one signature element. The chosen characters stand on the top edge of the idea box, on the right, across from the heading. Up to four show, in the order they stand in the video. If nobody is chosen, the brain logo stands there instead.

Their feet must touch the box, with no gap, frame or shadow. A new character slides up into place in 280ms. Keep this idea to the idea box so it stays special.

### Motion
Motion is short and explains a change. Menus fade in 160ms, phone sheets slide up in 260ms, and progress bars fill over 500ms. People who ask for reduced motion get almost none, so never make motion the only sign that something changed.

## Do's and Don'ts

### Do:
- **Do** use the named colours from `src/styles.css` instead of new hex values.
- **Do** let the user's characters and videos be the most colourful things on screen.
- **Do** save pink for the main action, things that are on, progress and AI actions.
- **Do** use raised grey for selected navigation, tabs, chips and lines, and a white ring for selected pictures.
- **Do** say what is missing and how to fix it, next to the thing it affects.
- **Do** check every change on a phone, with a keyboard and with reduced motion.

### Don't:
- **Don't** add a light mode or a theme switch.
- **Don't** bring back the colourful version: no loud palette, no stripes and no novelty display font.
- **Don't** give each character a colour in the interface. Use the face, the name and the side.
- **Don't** add a second accent colour.
- **Don't** use Geist Mono for headings, labels or decoration.
- **Don't** put shadows on panels, tiles or buttons that sit on the page.
- **Don't** copy the standing cast to other panels.
