---
name: WorkManaGVi
themes:
  day:
    canvas: "#ffffff"
    sidebar: "#f6f7f9"
    ink: "#141519"
    accent: "#1a56d6"
    primary: "#1d63ed"
  dark:
    canvas: "#141519"
    sidebar: "#101114"
    ink: "#f2f3f6"
    accent: "#8fb1ff"
    primary: "#1d63ed"
typography:
  heading: Mona Sans, wide (font-stretch 125%), weight 440 to 460
  body: Geist
rounded:
  card: 10px
  control: 6px
  tag: 5px
spacing:
  unit: 8px
  workspace-padding: 32px
motion:
  interaction: 150ms
  theme-change: 500ms
  easing: cubic-bezier(.22,1,.36,1)
---

## Direction

White, near-black and grey carry every page. One blue is used for actions and links. Other colours have a meaning: each lead status has its own tag colour, orange asks for help, and red marks late work and errors. The status colours are the same in the table, on the board, on Home and on the front page. Their values are the `--new` to `--lost` tokens in `public/styles.css`.

## Themes

Day and Dark are explicit choices on the front page, the sign-in page and in projects. Follow the device preference until a person chooses. `public/theme.js` saves the choice in local storage, keeps open tabs the same, and sets the theme before styles load. The new theme opens in a circle from the button that was pressed, except for people who ask for reduced motion.

## Public entry

Play the original 7.4-second logo film once per tab before revealing the homepage. Keep both portrait and landscape versions unchanged. Include Skip and optional Sound, a footer replay action, and a timeout/error fallback. Respect reduced motion by skipping automatic playback. Pause the homepage wall and product-tour animation while the logo film is open.

The front page is `public/index.html` with `home.css`, `home.js` and the files in `public/home`. It does not load the app. It shows the product first: a curved wall of pictures that turns slowly and can be dragged, then a short film, a board to try, three working examples, what a project contains, common questions and how to start. All names and leads on it are examples. The film is drawn live by `home-film.js` from one clock, so there is no video file to load or block. It plays by itself whenever it is on screen. The picture wall and the film have no play or pause buttons. When a person's device asks for less motion, the wall stands still and the film becomes a slow change of still scenes.

## Workspace

Keep project navigation stable and the client table prominent. Use readable solid surfaces, clear input borders, and understated status colors. Keep client names and record actions visible while wide tables scroll inside their container. Preserve all account, project, access, and field-type behavior.

## Motion

Use short interaction transitions. The startup logo intro, picture wall, product film and theme change are the large movements. Respect reduced-motion preferences throughout.

## Responsive behavior

Stack the public hero and feature panels on small screens. Keep the theme switch available on every screen. Focus mobile authentication on the form. Convert workspace navigation into a drawer, show summary metrics in two columns, and keep table scrolling local to its container.

## Google-first entry

Use one public Sign in / Get started route. The sign-in page contains one Google action and a short three-step explanation. Show Create a project and Join a project only after a verified Google session. A project has five pages at most: Home, Leads, Tasks, Team and Settings. Use everyday words and avoid new terms. Keep role-specific create and join actions together with saved workspaces. Place older-account recovery inside the authenticated dashboard.

## Readable typography and home navigation

Use self-hosted Geist for the interface and Mona Sans for page headings. Write labels in sentence case. The complete brand mark and wordmark link to the public homepage on every page, including both workspace roles; this navigation preserves the signed-in session.
