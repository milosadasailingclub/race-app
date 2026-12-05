# Smoke test (by hand, about 10 minutes)

Run `node --test tests/` first. These checks need a real browser or the phone,
because the automated tests do not open the app.

## On the computer (http://localhost:8765 or 127.0.0.1:8765)

- [ ] App opens, no red errors in the console, no CSP violations.
- [ ] Weather: table, wind map and place search work.
- [ ] Racing mode: all pages open; start the timer, reload the page, the countdown continues.
- [ ] Race Map: link an event, paste a course, the map shows the points; edit one point.
- [ ] NoR / SI: add a PDF, it renders. Do not press the AI buttons (they cost money),
      unless the change is about AI.
- [ ] Debrief: import a GPX, open the replay.
- [ ] Settings: every section opens; "Delete all my data" stays disabled until DELETE is typed.

## On the phone (after the push, on the live site)

- [ ] The update banner appears; tap it, the new version number shows in Settings.
- [ ] GPS: speed and heading move while walking.
- [ ] Heel indicator reacts to tilting the phone.
- [ ] Airplane mode: the app still opens and Racing mode works.
- [ ] If the change touches it: camera recording, RaceBox / Calypso, AI summary or course.
