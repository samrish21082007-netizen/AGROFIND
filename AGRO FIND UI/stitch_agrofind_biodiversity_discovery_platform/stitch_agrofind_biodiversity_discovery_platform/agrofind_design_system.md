---
name: "AgroFind — Ecological Field Intelligence"
description: "Clean dark-and-white biodiversity discovery system with forest green (#10B981 / #059669) accents, glassmorphism surfaces, and scientific clarity."
---

## Overview

AgroFind is a modern biodiversity discovery and ecological monitoring web application built for Ooty Hacks 2026 (Mission 02). Its interface pairs a deep, calm dark-and-white canvas with forest green (`#10B981` and `#059669`) accents to evoke nocturnal field research and precision telemetry. Subtle glassmorphism cards float over dark botanical surfaces, keeping specimen imagery, acoustic spectrograms, and GPS cluster maps legible in both field and lab conditions.

## Colors

The palette uses deep forest-charcoal neutrals (`#0B110E` to `#26362E`) with crisp white typography (`#F4FFF6`) and vibrant forest green (`#10B981` / `#059669`) accents. Semantic status colors are reserved strictly for species classification confidence and cluster priority.

- **Forest Emerald (`#10B981`) & Forest Deep (`#059669`):** Primary brand and active action accents, paired with deep forest-black text (`#052016`) for WCAG AA contrast.
- **Surfaces:** Layered dark neutrals (`surface` -> `surface-container-low` -> `surface-container` -> `surface-container-high`) create depth without pure `#000000` halation.
- **Status Roles:** `success` (Known Species), `warning` (Ambiguous / Low Confidence), and `mystery` / `danger` (Unknown Species Candidate).

```yaml
colors:
  forest-emerald: "#10B981"
  forest-deep: "#059669"
  primary: "#10B981"
  on-primary: "#052016"
  primary-container: "#005236"
  on-primary-container: "#BEFFDB"
  secondary: "#84B69B"
  on-secondary: "#002113"
  surface: "#0B110E"
  on-surface: "#F4FFF6"
  surface-container-low: "#121A16"
  surface-container: "#16201B"
  surface-container-high: "#1D2A23"
  surface-container-highest: "#26362E"
  on-surface-variant: "#A5ADA7"
  outline: "#59605B"
  outline-variant: "#2B322D"
  success: "#10B981"
  on-success: "#052016"
  success-container: "#003824"
  on-success-container: "#6FFBBE"
  warning: "#F59E0B"
  on-warning: "#1F1400"
  warning-container: "#452B00"
  on-warning-container: "#FDE68A"
  danger: "#EF4444"
  on-danger: "#1F0505"
  danger-container: "#4C1010"
  on-danger-container: "#FECACA"
  mystery: "#A855F7"
  on-mystery: "#1A052B"
  mystery-container: "#3B155E"
  on-mystery-container: "#E9D5FF"
```

## Typography

A crisp, high-legibility sans-serif pairing from Google Fonts: **Red Hat Display** for geometric headlines, **Commissioner** for clean UI body copy and scientific metadata, and **Red Hat Mono** for GPS coordinates, Cluster IDs, confidence percentages, and timestamps (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Display"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Display"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Red Hat Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Red Hat Display"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Commissioner"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Commissioner"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

A responsive 12-column fluid grid inside a centered `max-w-7xl` (`1280px`) container with `24px` page margins on desktop and `16px` on mobile. Spacing follows a strict `4px` / `8px` modular step so cards, telemetry badges, and data tables align cleanly. On mobile viewports (`< 768px`), multi-column split views and sidebars collapse into a single vertical stack with full-width interactive controls.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on subtle glassmorphism (`backdrop-blur-md` with `bg-surface-container/80`), 1px low-contrast `outline-variant` borders, and progressive surface luminance steps rather than heavy drop shadows. Floating elements (such as the AgroBot drawer and map tooltips) sit on `surface-container-high` with a soft ambient dark shadow.

## Shapes

Modern, approachable geometry: cards and media containers use `16px` (`rounded-lg`) or `24px` (`rounded-xl`) corners, interactive buttons and inputs use `12px` (`rounded-md`), and status badges, filter pills, and toggles use pill (`rounded-full`) geometry.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp and responsive. Button hovers and toggle switches settle in `120ms`; drawers, modals, and AgroBot chat panels enter in `240ms` with smooth deceleration. Only `transform`, `opacity`, and color properties animate.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Scientific yet accessible. Copy uses sentence case for headings and buttons, concise verb-first CTAs (`Analyze Species`, `Report New Species`, `Allow Location`), and authentic Nilgiri / Western Ghats biodiversity data (scientific binomials in italics, exact GPS coordinates, and `tabular-nums` confidence scores).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
