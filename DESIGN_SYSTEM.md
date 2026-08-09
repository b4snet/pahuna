# PAHUNA — Design System

One unified design system. Mobile-first. Premium, clean, professional, fast, modern, calm. No generic AI-dashboard look, no excessive gradients/glassmorphism/shadows, no random colors or icons, no gratuitous animation.

## 1. Principles

- Functionality over decoration. Visual treatment never obscures function.
- Mobile-first: design the phone experience first, then scale up.
- Consistency across every screen: buttons, forms, tables, cards, modals, badges, navigation.
- Subtle animation only where it improves comprehension (GSAP used sparingly).
- Lucide icons only. One icon library, never mixed.
- Calm color usage: neutral surfaces, one primary accent, semantic colors for meaning.

## 2. Color Tokens (Tailwind)

Implemented as Tailwind theme extensions.

### Brand

| Token | Value | Usage |
| ----- | ----- | ----- |
| `primary` | Indigo 600 `#4f46e5` | Primary actions, active nav, links |
| `primary-strong` | Indigo 700 `#4338ca` | Hover/active primary |
| `primary-soft` | Indigo 50 `#eef2ff` | Selected states, chips |
| `accent` | Teal 500 `#14b8a6` | Secondary emphasis, highlights (sparingly) |

### Neutrals

| Token | Value | Usage |
| ----- | ----- | ----- |
| `background` | `#f8fafc` (slate-50) | App background |
| `surface` | `#ffffff` | Cards, modals, sheets |
| `surface-muted` | `#f1f5f9` (slate-100) | Subtle fills, table stripes |
| `border` | `#e2e8f0` (slate-200) | Hairlines, dividers |
| `ink` | `#0f172a` (slate-900) | Primary text |
| `ink-muted` | `#64748b` (slate-500) | Secondary text |
| `ink-faint` | `#94a3b8` (slate-400) | Placeholders, disabled |

### Semantic

| Token | Value | Usage |
| ----- | ----- | ----- |
| `success` | Emerald 600 `#059669` | Confirmed, paid, available |
| `warning` | Amber 500 `#f59e0b` | Pending, partial, in progress |
| `danger` | Rose 600 `#e11d48` | Cancelled, overdue, errors, destructive actions |
| `info` | Sky 600 `#0284c7` | Informational |

Semantic colors are used for **status badges** and critical alerts only — not as decorative accents.

### Dark mode
Deferred. If added later, use the same hue ramp inverted onto slate-950 surfaces; do not invent new hues.

## 3. Typography

- **UI font:** Inter (variable). One typeface system-wide.
- Scale (Tailwind): `xs 12 / sm 14 / base 16 / lg 18 / xl 20 / 2xl 24 / 3xl 30`. Numeric values are fluid where useful on mobile.
- Heading usage is restrained — no "huge meaningless typography". Page titles ≤ `2xl`.
- Tabular numbers (`font-variant-numeric: tabular-nums`) for money, counts, and tables.

## 4. Spacing, Radius, Shadow

- **Spacing:** 4px base scale (`0,4,8,12,16,20,24,32,40,48`). Consistent gutters: `16` mobile, `24` desktop.
- **Radius:** `sm 6`, `md 8`, `lg 12`, `full` for chips/avatars. Consistent across components.
- **Shadows:** one subtle elevation level for floating elements (bottom sheet, dropdown, modal). `shadow-sm` on cards. No excessive shadowing.
- **Borders:** 1px hairlines. Surfaces separate via color and hairline, not heavy borders.

## 5. Icons

- **Lucide only.** Stroke 2, `size` 16–20 default, 24 for large touch targets where needed.
- Icons accompany labels; never icon-only for critical actions without accessible labels.
- Status icons match semantic colors.

## 6. Animation (GSAP)

- GSAP used **only** where motion clarifies state: number count-ups on dashboards, tab transitions, sheet/screen slide-ins, small attention cues.
- Defaults: `300ms`, `ease-out`, small transforms (≤8px). No bounce, no overshoot, no parallax.
- Respect `prefers-reduced-motion`: disable non-essential animation.
- Most state changes use CSS transitions; GSAP is the exception, not the default.

## 7. Component Inventory

All primitives in `client/src/components/ui/`, typed, fully responsive, accessible.

| Component | Notes |
| --------- | ----- |
| `Button` | Variants: `primary`, `secondary` (surface + border), `ghost`, `danger`, `link`. Sizes: `sm`, `md`, `lg` (≥44px on mobile). Full-width option (mobile default for primary actions). |
| `IconButton` | ≥44px touch target on mobile, accessible label. |
| `Input`, `Select`, `Textarea`, `Checkbox`, `Switch`, `SearchInput` | Labels always visible; consistent focus ring (`ring-2 ring-primary`); error + helper states; mobile `font-size:16px` to prevent iOS zoom. |
| `Card` | Surface + hairline + `shadow-sm`; optional header/footer. |
| `Badge` / `StatusBadge` | Dot + text; semantic mapping table (see §8). |
| `Table` | Desktop-friendly. Mobile: cards/summary rows or horizontal scroll — never squashed columns. Actions in trailing column. |
| `Modal` | Centered dialog on desktop; **bottom sheet on mobile** (same `Sheet` primitive). Scrim + `Escape` close + focus trap. |
| `Drawer` | For filters/details; slides from bottom on mobile, right on desktop. |
| `BottomSheet` | Primary mobile surface for creating/editing and confirming actions. |
| `Tabs` | Underline style; horizontally scrollable on mobile. |
| `Calendar` | Day/week/month views; touch-friendly hit areas; consistent busy/available/conflict colors. |
| `Toast` | Transient feedback; bottom on mobile, top-right on desktop; success/error/info variants. |
| `Skeleton` | Loading placeholders matching final layout (no spinners as default). |
| `EmptyState` | Icon + title + hint + optional action. |
| `Avatar`, `Chip`, `Divider`, `Progress`, `Spinner`, `Tooltip` | As needed. |

## 8. Status Color Mapping

| Status | Color |
| ------ | ----- |
| PENDING | warning |
| CONFIRMED | success |
| CHECKED_IN | info |
| COMPLETED | success (muted/outline) |
| CANCELLED / NO_SHOW / REJECTED / FAILED / OVERDUE | danger |
| PARTIAL / IN_PROGRESS / PREPARING / READY | warning |
| PAID / SERVED / AVAILABLE | success |
| UNPAID | danger |
| CLEANING / MAINTENANCE / OUT_OF_SERVICE | text-faint / warning |

## 9. Navigation

- **Mobile:** bottom tab bar (5 max) with active state; secondary actions in header; "more" item opens full menu sheet. Thumb-reachable (bottom of screen).
- **Tablet:** collapsible left rail + bottom bar hidden; content-first.
- **Desktop:** left sidebar (collapsible) + top bar (business/branch switcher, search, notifications, profile).
- Primary workflows (create booking, record payment) have persistent action buttons in the app bar.

## 10. Mobile-First Patterns

- **Touch targets:** ≥44×44px for all interactive controls.
- **Forms:** single column; full-width inputs; primary action sticky at bottom while keyboard is closed; no multi-column forms on phones.
- **Key actions:** primary button anchored at bottom on mobile (thumb zone) — e.g., "Confirm Booking", "Record Payment".
- **Density:** mobile uses cards/summary rows; desktop uses dense tables. Same data, different presentation.
- **Search first:** customers, bookings, and menus all offer instant search at the top.
- **Pull-to-refresh** where TanStack Query refetches naturally.
- **Offline:** not in scope for v1; graceful error/retry states required.

## 11. Accessibility

- Semantic HTML (`button`, `label`, `nav`, `dialog` with roles).
- Visible focus rings on all interactive elements.
- Keyboard operable: tabs, modals (focus trap), dropdowns, dialogs.
- `aria-live` on toasts and async regions.
- Contrast meets WCAG AA for text; semantic colors paired with text/icons (never color-only).
- `prefers-reduced-motion` respected.
