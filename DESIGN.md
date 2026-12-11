---
name: Relay Atmospheric Workspace
colors:
  surface: "#0b1326"
  surface-container: "#131d31"
  surface-raised: "#1b2940"
  on-surface: "#eef4fa"
  on-surface-variant: "#a3b2c7"
  primary: "#a2efdb"
  on-primary: "#122c2a"
typography:
  display:
    fontFamily: DM Sans
    fontSize: 79px
    fontWeight: "650"
    lineHeight: "1.055"
  body:
    fontFamily: DM Sans
    fontSize: 14px
    lineHeight: "1.7"
rounded:
  card: 16px
  control: 9px
spacing:
  unit: 8px
  workspace-padding: 32px
  card-gap: 14px
motion:
  interaction: 160ms
  content: 320ms
  easing: cubic-bezier(.2,.8,.2,1)
---

## Design reference

Adapted from the Atmospheric Glass example and design-system format in the user-provided design.md-main.zip. The example's navy canvas, translucent surfaces, softly defined edges, spacing rhythm, and semantic tokens guide the implementation. Relay's existing DM Sans family and mint identity carry through the new design.

## Public entry

Use a spacious editorial headline and an illustrative project panel to explain collaboration. Label the example project clearly. Give developers a primary route into the workspace and mediators an adjacent invitation route. The homepage loads public presentation content only.

## Workspace

The sidebar provides stable project navigation. A modest project summary leads into readable client data. Forms and table controls use solid dark backgrounds to preserve contrast. Table names and actions stay in view while wide records scroll. Client values receive hover titles and remain available through the record editor.

## Motion

Give navigation, buttons, and dialogs short eased transitions. The public example panel has a slow, shallow float. Support operating-system reduced-motion preferences by removing animations and transitions. The existing logo film retains its skip control and once-per-tab behavior.

## Responsive behavior

The public hero stacks on narrower screens. The authentication story gives way to a focused form on mobile. Workspace navigation becomes a drawer. Four summary metrics become a two-column grid. Wide client tables scroll within their own container.
