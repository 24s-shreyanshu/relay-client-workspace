---
name: WorkManaGVi
themes:
  light:
    page: "#f5f6f4"
    panel: "#ffffff"
    card: "#ffffff"
    column: "#e6e9e5"
    ink: "#121316"
    grey-text: "#565b63"
    brand: "#2b3fa8"
    field-outline: "#8a9099"
  dark:
    page: "#121316"
    panel: "#1d2025"
    card: "#2a2e35"
    column: "#1d2025"
    ink: "#f1f2f0"
    grey-text: "#a6abb3"
    brand: "#aab6f5"
    field-outline: "#6b717b"
typography:
  heading: Mona Sans, normal width, weight 650, letter spacing -0.015em
  body: Hanken Grotesk
  scale: [13, 15, 17, 20, 28, 44, 76]
rounded:
  tag: 4px
  control: 6px
  panel: 10px
field:
  height: 44px
  outline: 1px
motion:
  interaction: 150ms
  easing: cubic-bezier(.22,1,.36,1)
---

## Direction

Inside a project, quiet greys carry every page and the brand blue is only for links and the main action. In the dark theme it becomes a light blue with dark text.

The front page is coloured like the way of a lead. It starts blue, where a lead is New, and ends green, where it is Won: blue, black strip, pale blue, white, teal, pale green, green, black footer. Each section sets its own values for the shared colour names at the top of `home.css`. The sign-in page uses the same blue as the first section. Sections where people read or work (the board, the roles, the questions) have no moving background.

## Status

New, Contacted, In progress and Proposal sent are one grey tag with four small bars that fill up. Only Won is green. Lost is an outline. The tag is the same in the table, on the board, on Home and on the front page.

## Boxes

Use a fill or an outline, not both. A board is a column (fill) with cards (fill) and nothing around it. Every text box, search and dropdown has the same 1px outline and height. On phones their text is 16px, so that iPhones do not zoom in.

## Themes

Light and Dark are explicit choices. Follow the device until a person chooses. `public/theme.js` saves the choice, keeps open tabs the same and sets the theme before styles load. The stored value for Light is `day`, from an earlier version, so that saved choices keep working. The switch is in the footer on the front page and on sign-in, and in the top bar inside a project.

## Front page: the lead you follow

One idea carries the page. A visitor types a customer's name into a cell on the first screen. That name becomes a card that goes down the page with them and changes status at each stop: New, Contacted, In progress, Proposal sent, Won.

- Highlighter yellow is the visitor's own lead, the way people mark a row in a sheet. Use it for that lead and for the Won moment inside a project, and for nothing else.
- The first screen is a sheet in space. Its rows have a thickness and move like a slow wave. The visitor's row is yellow and Fernhill School is green, because it is Won.
- `home-lead.js` moves the card. The stops are the elements with `data-dock`. What the card says at each stop is in `STOPS`. While the card is away, a stop shows the moving border that Excel puts around a copied cell. When a stop leaves the screen, the card waits small at the right edge. All of it follows the scroll, so it runs backwards too.
- The name also goes into the drawing, the sample board and the last heading. It is not saved or sent.
- At the last stop the card gets a stamp and cells fly out. `won.js` does the same inside a project when someone saves a lead as Won.
- On small screens the lead is a bar at the bottom of the screen.
- People who ask for less motion see the card jump from stop to stop with no flight, wave or flying cells.

`public/index.html` uses `home.css`, `home.js`, `home-flow.js`, `home-film.js` and `home-lead.js`. It does not load the app.

- `home-flow.js` draws the moving lines: rows that cross over each other and sort themselves. The space behind small text stays calm.
- The black strip of words follows a lead from Excel to Won.
- The drawing beside the steps takes eight seconds, rests on the finished board, and starts again while it is on screen.
- The pause button on the first screen stops the lines, the wave, the strip and the moving borders. The drawing has its own.
- The sheet, the drawing, the board and the screenshots use the same leads. Keep them the same when you change one.
- Rows added in the sheet, and the buttons under Approve and undo changes, act on the board.

## Words

Say what something does in a full sentence. No slogans and no pairs of short sentences. A button says what happens: Start a project, Add 3 leads, Undo.

## Workspace

Keep project navigation stable and the client table prominent. Keep client names and record actions visible while wide tables scroll inside their container. While a page loads, show its outline. Preserve all account, project, access and field-type behavior.

## Google-first entry

The sign-in page is one box with one Google action. Show Create a project and Join a project only after a verified Google session. A project has five pages at most: Home, Leads, Tasks, Team and Settings. Place older-account recovery inside the signed-in list of projects.

## Small screens

The front page links open from a menu button. The project navigation becomes a drawer. Boards and tables scroll inside their container.

## Startup logo film

Keep the original 7.4-second logo video before the homepage, once per tab, with the portrait version on phones. Skip, Sound and footer replay remain available. Reduced motion skips automatic playback, and failed or blocked playback reveals the page. Pause the homepage scenes behind the intro and resume them when it closes.
