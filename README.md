# PantryPulse · live prototype

Interactive prototype of **PantryPulse** (reverse-recipe and expiration rescue). Plain HTML, CSS and JavaScript. No build step, no dependencies.

Flow: Home → Scan (open fridge or receipt) → Confirm the unsure item → Pick ingredients and up to 2 staples → Recipes → Recipe with a countdown timer.

The receipt path reads a demo receipt line by line, then shows a review screen where you confirm the one uncertain item.

Edge-case simulator (left panel on desktop): force a "too dark" photo or a "too few items" scan, then restart.

## Run locally
Open `index.html` in a browser, or serve the folder:

    python3 -m http.server 8080   # then open http://localhost:8080

## Deploy on GitHub Pages
1. Create a repo and push these files to `main`.
2. Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Your prototype is live at `https://<user>.github.io/<repo>/`. Link it from the portfolio case study.

## Detection (photo and receipt) is simulated
`src/detect.js` exposes `PP.detectItems(canvas, opts)` and returns `{status, items, luminance}`. Swap its body for a real vision model (an API call or an on-device model). Keep the return shape and the UI keeps working. Photos with a mean luminance below 0.16 return `dark`.

## Illustrations
The app shows `assets/illustrations/<key>.svg` and falls back to emoji if a file is missing. Keys: `tomato lemon salad blueberry egg cheese strawberry coconut mushroom`. To use your Figma illustrations, export the layers named "Detailed · tomato" and so on as SVG into that folder.

## Structure
    index.html       markup and the five screens
    src/styles.css   palette, gradients, layout
    src/data.js      ingredients, staples, recipes
    src/detect.js    simulated detection (replace me)
    src/app.js       navigation, carousel, matching, timer
