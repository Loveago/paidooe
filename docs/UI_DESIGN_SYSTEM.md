# Toppify UI Design System & Brand Architecture

This document defines the visual identity, design tokens, typography, layout shells, and component standards for **Toppify** (`toppify.com`).

---

## 1. Brand Identity

- **Platform Name:** `Toppify`
- **Primary Domain:** `toppify.com` (`api.toppify.com`, `shop.toppify.com`)
- **Tagline:** `TELECOM & DATA DISTRIBUTION`
- **Brand Mark (`BrandMark` in `src/components/brand-logo.tsx`):**
  - Geometric upward-stepping 3-pillar signal mark paired with an orbital trajectory arc and beacon node.
  - Uses Indigo (`#4F46E5` light / `#6366F1` dark) and Teal (`#0D9488` light / `#14B8A6` dark).
  - App icons (`src/app/icon.svg`, `src/app/store/icon.svg`, `src/app/store/apple-icon.svg`) render the signal-orbit mark on Obsidian (`#090B10`) with a `#252B3B` hairline border.

---

## 2. Color Tokens (`src/app/globals.css`)

Toppify uses a **Slate / Obsidian** neutral system paired with **Indigo / Teal** brand accents, supporting both light and dark modes (`.dark` class via `next-themes`).

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | `#090B10` | Page background |
| `--bg-surface` | `#FFFFFF` | `#11141D` | Cards, panels, modals, sidebars |
| `--bg-subtle` | `#F1F5F9` | `#1A1F2C` | Secondary surfaces, hover states, chips |
| `--border-hairline` | `#E2E8F0` | `#252B3B` | Hairline borders and dividers |
| `--ink-primary` | `#0F172A` | `#F8FAFC` | Primary headings and body text |
| `--ink-secondary` | `#475569` | `#94A3B8` | Muted labels, captions, metadata |
| `--brand-primary` | `#4F46E5` | `#6366F1` | Primary CTAs, active nav, focus rings |
| `--brand-accent` | `#0D9488` | `#14B8A6` | Secondary highlights, status beacons, gradients |

### Tailwind `@theme` Scales
- `--color-brand-50` through `--color-brand-950`: Indigo scale (`#eef2ff` → `#1e1b4b`).
- `--color-accent-400` through `--color-accent-600`: Teal scale (`#2dd4bf`, `#14b8a6`, `#0d9488`).

---

## 3. Typography (`src/app/layout.tsx`)

| Role | Font Family | CSS Variable | Utility |
| :--- | :--- | :--- | :--- |
| **Display / Headings** | `Space Grotesk` | `--font-space-grotesk` | `font-display` |
| **Body / UI** | `DM Sans` | `--font-dm-sans` | `font-sans` |
| **Monospace / Tabular** | `JetBrains Mono` | `--font-jetbrains-mono` | `font-mono` |

Numeric readouts (wallet balances, order counts, uptime percentages) use `font-mono tabular-nums`.

---

## 4. Layout Shells & Pages

1. **Home Page (`src/app/page.tsx`)**:
   - Authenticated sessions redirect to `/dashboard`.
   - Unauthenticated visitors see a Toppify gateway landing page with `BrandLogo`, platform value proposition, Carrier Dispatch Health summary (MTN Ghana, Telecel, AT Ghana), and CTAs to `/register`, `/login`, and `/store`.
2. **Auth Shell (`src/components/auth/auth-shell.tsx`) & Auth Routes (`src/app/(auth)/*`)**:
   - Left-hand clean authentication form card on Slate/Obsidian canvas.
   - Right-hand Obsidian (`#090B10`) showcase panel with subtle Indigo/Teal radial glow, `BrandLogo variant="dark"`, Carrier Dispatch Health card, and reliability badges.
3. **Dashboard Shell (`src/components/app-shell.tsx`, `src/components/app-nav.tsx`, `src/components/bundle-portal-shell.tsx`)**:
   - Indigo-to-Teal top accent bar and `AnnouncementBar`.
   - Refined sidebar and mobile dock with Indigo/Teal active indicator pills, Slate/Obsidian surfaces, and `from-indigo-600 to-teal-500` user avatar.
   - Charts (`src/components/dashboard/dashboard-sales-chart.tsx`) use Indigo (`#4F46E5`/`#6366F1`) and Teal (`#0D9488`/`#14B8A6`) strokes/gradients.
4. **Admin Command Center (`src/components/admin/admin-shell.tsx`, `src/app/admin/**`)**:
   - Slate/Obsidian top header and grouped sidebar (`COMMAND HUB`, `TELECOM & DISPATCH`, `FINANCE & SETTLEMENTS`, `CATALOGUE & RATES`, `MERCHANTS & USERS`, `SYSTEM & ENGINE`).
   - Indigo/Teal active indicators, `font-display` section headers, and `Toppify Core` / `Toppify Admin` / `Toppify Operations Desk` branding.
5. **Storefront & Legal (`src/app/store/**`, `src/components/store/*`, `src/components/legal/legal-page-shell.tsx`)**:
   - Storefront Directory (`/store`) and merchant storefronts (`/store/[slug]`) use Toppify `BrandLogo` and Slate/Obsidian + Indigo/Teal styling.
   - Legal pages (`/privacy`, `/terms`, `/refund-policy`) reference `Toppify` and `toppify.com`.

---

## 5. Core UI Primitives (`src/components/ui/*`)

- `Button` (`button.tsx`): `default` (Indigo), `destructive`, `outline`, `secondary`, `ghost`, `link` variants with `rounded-lg` and Slate/Obsidian focus ring offsets.
- `Card` (`card.tsx`): `rounded-xl` surface with `#E2E8F0` / `#252B3B` hairline border.
- `Input`, `Badge`, `Dialog`, `Sheet`, `Table`, `Pagination`, `Progress`, `ScrollableTabs`, `ConfirmDialog`: Standardized on Toppify Slate/Obsidian surfaces, `font-display` headings, and Indigo/Teal accents.
- `ToastProvider` (`toast.tsx`) & `NavigationProgress` (`navigation-progress.tsx`): Slate/Obsidian toast cards and Indigo-to-Teal top progress bar.

---

## 6. Service & Integration Branding Standards

All user-facing outputs generated by backend routes and helpers must reflect **Toppify**:
- `package.json`: `"name": "toppify"`
- Email templates & defaults (`src/lib/email.ts`, `src/app/api/admin/email/test/route.ts`): `Toppify` / `https://toppify.com`
- Exports & XLSX templates (`src/app/api/admin/export/route.ts`, `src/app/api/orders/template/route.ts`, `src/lib/order-export.ts`): `Toppify` creator & `toppify-*` filenames
- OpenAPI specification (`src/lib/openapi-spec.ts`): `Toppify Developer API Platform`
- Domain fallbacks (`src/app/api/auth/forgot-password/route.ts`, `src/app/api/store/[slug]/*`): `toppify.com`
- Client storage keys: `toppify_user_walkthrough_completed_v1`, `toppify_playground_api_key`, `toppify_popup_*`
