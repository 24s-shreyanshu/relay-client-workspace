---
name: WorkManaGVi Structured Workspace
themes:
  day:
    canvas: "#eceef0"
    surface: "#f6f7f8"
    ink: "#202327"
    accent: "#6056b8"
    primary: "#25282d"
  dark:
    canvas: "#101112"
    surface: "#191b1e"
    ink: "#eeeef0"
    accent: "#e8b44d"
    primary: "#e8b44d"
typography:
  heading: Inter
  body: Inter
  labels: system monospace
rounded:
  card: 4px
  control: 3px
spacing:
  unit: 8px
  workspace-padding: 32px
  card-gap: 14px
motion:
  interaction: 150ms
  content: 300ms
  easing: cubic-bezier(.2,.8,.2,1)
---

## Direction

Use the user's gray and charcoal references as the palette and layout direction. Fine grid lines, defined borders, open headings, and readable labels give WorkManaGVi a practical technical character. Orange, violet, and amber mark individual details. The token-based design-system format comes from the user-provided design.md-main.zip.

## Themes

Expose Day and Dark as explicit choices on the homepage, sign-in pages, and workspace. Follow the device preference until a user chooses. Save that choice in local storage and synchronize it between tabs. Set the theme before styles load to avoid a flash. Both themes use semantic tokens for surfaces, forms, borders, text, status, and actions.

Day pairs cool gray surfaces with dark ink, violet highlights, and orange details. Dark pairs charcoal surfaces with light text and amber actions. The illustrative workstation remains charcoal in both modes. Brand artwork uses amber with a small violet accent.

## Public entry

Lead with a concise heading and one entry point. Place a narrow scrolling feature-photo strip directly between the top navigation and the hero, with a high-contrast ink gradient and no visible controls. A four-chapter video demonstrates adding leads, sharing with a team, checking an edit and setting a follow-up. Label it as example data, provide pause and chapter controls, and default to a still poster for reduced motion. Load public presentation content only before sign-in.

## Workspace

Keep project navigation stable and the client table prominent. Use readable solid surfaces, clear input borders, and understated status colors. Keep client names and record actions visible while wide tables scroll inside their container. Preserve all account, project, access, and field-type behavior.

## Motion

Use short content entrances and interaction transitions. A small signal travels along the example handoff connection. The 7.4-second WorkManaGVi film moves from scattered light streams to one continuous W route, then reveals the exact WorkManaGVi wordmark. It uses a charcoal, warm silver and amber palette, restrained optical glow and typography. Landscape and portrait edits are rendered at 60 fps. It plays once per tab, includes optional sound and a skip control, and offers replay from the homepage footer. Respect reduced-motion preferences throughout.

## Responsive behavior

Stack the public hero and feature panels on small screens. Keep the theme switch available on every screen. Focus mobile authentication on the form. Convert workspace navigation into a drawer, show summary metrics in two columns, and keep table scrolling local to its container.

## Google-first entry

Use one public Sign in / Get started route. The sign-in page contains one Google action and a short three-step explanation. Show Create a project and Join a project only after a verified Google session. A project has five pages at most: Home, Leads, Tasks, Team and Settings. Use everyday words and avoid new terms. Keep role-specific create and join actions together with saved workspaces. Place older-account recovery inside the authenticated dashboard.

## Readable typography and home navigation

Use self-hosted Inter for the interface and headings, with text sizes increased by 1 px from the previous scale. Keep technical labels in monospace. The complete brand mark and wordmark link to the public homepage on every page, including both workspace roles; this navigation preserves the signed-in session.
