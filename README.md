# Caffè Sole: 3D scroll coffee demo

A one-page scroll story for a lever espresso machine. As you scroll, a photoreal 3D machine plays frame by frame through 9 scenes. The frames were rendered in Blender. The text, buttons and the checker floor are drawn live on top, so they stay sharp at any screen size.

This is a demo concept. "Caffè Sole" is a sample brand.

## What's inside

| Path | What it is |
|---|---|
| `index.html` | The page |
| `styles.css` | Layout, type and colours |
| `app.js` | Smooth scroll, the 9 scenes, next and back buttons, the guided tour, and colours that blend between scenes |
| `player.js` | Plays the rendered frames for the current scroll position and draws the floor |
| `scene.js` | The same machine built live in three.js. It is used only when you add `?live` to the URL |
| `frames/desktop/`, `frames/mobile/` | The rendered frames as AVIF: one set for wide screens, one for phones |
| `frames/desktop.json`, `frames/mobile.json` | The frame list for each set |
| `vercel.json` | Long cache headers for the frames |

There is no build step. It is plain HTML, CSS and JavaScript. Lenis (smooth scroll) and three.js load from unpkg.

## Run it on your computer

The frames are fetched, so opening `index.html` straight from the disk will not work. Use any static server, for example:

```
npx serve .
```

Then open the address it prints.

## Deploy on Vercel

1. In Vercel, choose **Add New > Project** and import this repo.
2. Set **Framework Preset** to **Other**. Leave the build command empty. The output directory is the repo root.
3. Click **Deploy**.

Each push to `main` deploys again.
