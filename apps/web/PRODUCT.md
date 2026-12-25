# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

First: developers who find the project on GitHub and run it on their own machine. They want to get it running, connect their own AI keys and have a finished video soon after.

## Product Purpose

Brainrot Lab turns an idea, an article or notes into a finished short video: it writes the dialogue, voices each character, times captions to each word and renders the result over gameplay footage. Success is a finished, watchable video.

## Positioning

A self-hosted studio, released as open source under MIT. Everything stays in one folder on the user's computer, and they bring their own keys for the AI services they choose.

## Operating Context

- Flow: idea → script → edit lines and look → render → download, plus optional publishing text.
- Before a first video the user needs a voice service, a character (picture and voice sample) and a gameplay clip. A script-writing model is optional.
- Renders run in a local queue and report progress live.
- Used on desktop and on phones on the same network.

## Capabilities and Constraints

- Script providers: Claude, Gemini, OpenAI, OpenRouter. Voice providers: Fish Audio, ElevenLabs.
- Formats: vertical, square, wide. Several caption styles, plus captions off.
- React, Tailwind 4, Radix. The production content security policy does not allow data: scripts or fonts, so assets ship as files.
- Every existing feature must keep working.
- Interface text is plain, specific and in sentence case.

## Brand Commitments

- The name Brainrot Lab and the pink brain logo stay.
- The interface stays quiet: neutral greys and one accent. See DESIGN.md.

## Evidence on Hand

- `dev/` holds a mock API with original characters and sample projects, usable for screenshots.
- No testimonials, user counts or benchmarks exist. Do not invent any.
- Characters or voices belonging to other people must not ship with the app. The README screenshots are the only exception.

## Product Principles

- The user's characters and videos are the loudest things on screen.
- The path from idea to finished video is always obvious.
- Say plainly what is missing and how to fix it.
- Keys and media stay on the user's machine unless a chosen provider needs them.

## Accessibility & Inclusion

Keep what the code already does: keyboard use, a skip link, reduced motion, large touch targets, right-to-left scripts.

## Theme

One dark theme only. No light mode and no theme switch.
