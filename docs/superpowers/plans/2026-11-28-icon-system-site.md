# Standardized Icon System for Institutional Site — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify the institutional site icons into one canonical catalog with tokens, states, accessibility, and validation.

**Architecture:** Keep a canonical icon catalog (paths equivalent to Lucide) with wrappers: `window.icon(name, cls)` for static and a reusable `Icon` component for React. Replacements happen through semantic mapping, without changing function.

**Tech Stack:** Static HTML/CSS/JS plus React 18/TypeScript/Tailwind 4; inline SVG icons; Vitest tests.

**Spec:** `docs/superpowers/specs/2026-11-28-icon-system-design.md`

## Global Constraints

- Static: catalog in `pastorhub-static/js/icons.js`; styles `.icon`, `.icon-sm`, `.icon-lg` in the site CSS.
- React: Lucide components with normalized semantic names and aliases.
- Tokens: size, stroke, color, states, focus; no parallel design system.
- Accessibility: decorative icons use `aria-hidden`; controls keep labels/state accessible.
- Do not migrate icons outside the institutional site scope in this phase.

## Review Focus

- Visual regression at 375/820/1280px on the institutional site.
- Existing functionality regressions (navigation, buttons, menus, CTAs).
- Hover/focus/active/disabled state preservation.
- Static-to-React consistency.

---

### Task 1: Map current institutional icon usage

**Files:**
- Read: `pastorhub-static/js/icons.js`, `src/features/site/SitePage.tsx`
- Create: inventory notes in this plan or a docs file

**Interfaces:**
- Consumes: current catalog and site icon calls.
- Produces: list of icon names, contexts, semantic meaning.

- [ ] **Step 1: Inventory current icon usage**
- [ ] **Step 2: Build semantic mapping old name -> canonical name**
- [ ] **Step 3: Commit**

### Task 2: Create canonical catalog and style tokens

**Files:**
- Modify: `pastorhub-static/js/icons.js`
- Modify: `pastorhub-static/css/site.css`
- Modify: `src/styles/site.css`
- Test: add or update icon/token tests

**Interfaces:**
- Produces: `icon(name, cls)` and React `Icon` API.

- [ ] **Step 1: Write failing token test**
- [ ] **Step 2: Implement canonical catalog/tokens**
- [ ] **Step 3: Run tests**

### Task 3: Migrate static institutional icons

**Files:**
- Modify: site static modules/views used by `site.html`

**Interfaces:**
- Consumes: canonical catalog.
- Produces: replaced icon calls.

- [ ] **Step 1: Replace icon calls**
- [ ] **Step 2: Validate static rendering**
- [ ] **Step 3: Commit**

### Task 4: Migrate React institutional icons

**Files:**
- Modify: `src/features/site/SitePage.tsx`, related components

**Interfaces:**
- Consumes: React icon API.
- Produces: normalized icon usage.

- [ ] **Step 1: Replace icon usage**
- [ ] **Step 2: Validate React rendering**
- [ ] **Step 3: Commit**

### Task 5: States and accessibility

**Files:**
- Modify: icon CSS/components and interactive markup

**Interfaces:**
- Produces: hover/focus/active/disabled behavior.

- [ ] **Step 1: Add state styles**
- [ ] **Step 2: Add ARIA handling**
- [ ] **Step 3: Run checks**

### Task 6: Documentation and final validation

**Files:**
- Create: icon system docs

**Interfaces:**
- Produces: usage guide.

- [ ] **Step 1: Write docs**
- [ ] **Step 2: Run full checks**
- [ ] **Step 3: Final report

---

Self-review notes:
- Coverage: design goals covered by tasks 2-6; semantic mapping task 1.
- Steps: each task has one deliverable.
- Type consistency: names must be consistent between static and React.
- Review focus: visual regression, functionality, states, a11y, static/React consistency.

Plan saved at `docs/superpowers/plans/2026-11-28-icon-system-site.md`.
