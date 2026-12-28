# SketchRush AI

**See it. Sketch it. Beat the clock.**

SketchRush AI is a free browser drawing challenge. Enter an idea, generate a reference image with Perchance, and race the timer to recreate it.

## Features
- Four difficulties: Easy (3:00), Normal (2:00), Hard (1:15), Expert (0:45).
- Custom prompts and random idea suggestions.
- Drawing canvas with pen, eraser, colour, brush size, undo, redo and clear.
- Import your AI reference image.
- Approximate visual similarity score with a 50% pass target.
- Download the reference and your drawing.
- Desktop, tablet and touch support.
- Custom SVG favicon. No account or paid API required.

## Automatic free AI image generation

SketchRush AI automatically generates the reference image when you click **Create Challenge**. It uses the open-source `web-txt2img` library and SD-Turbo model.

- No paid API, subscription, credits, API key, account, or credit card.
- Image inference runs locally in the browser using WebGPU; there is no generation server.
- The first use downloads model and tokenizer files (several GB); browser caching can speed up later visits.
- Requires a compatible WebGPU browser and graphics device. The model may be too demanding for some integrated graphics devices.
- If WebGPU is unavailable or the model cannot fit in graphics memory, automatic generation will show an error instead of sending you to another website.
- Generated images are 512×512. Speed and quality depend on hardware.

The integration follows the library's documented worker API and Vite build setup: [web-txt2img documentation](https://github.com/lacerbi/web-txt2img).

## Build and publish

This repository uses Vite to bundle the AI worker and its dependencies. GitHub Actions builds the site and deploys the `dist` folder.

In repository **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. The workflow is `.github/workflows/pages.yml`.

## Scoring
The score is calculated locally in the browser. It combines downscaled luminance structure, edge patterns and coarse colour distribution. It is an approximate visual similarity measure, not an AI judgement of artistic quality. A score of 50% or higher passes the round.

## Run locally
Open index.html in a modern browser. No build step or package installation is needed.

## Publish with GitHub Pages
1. Open Settings → Pages in this repository.
2. Under Build and deployment, choose Deploy from a branch.
3. Select branch main and folder /(root).
4. Save and wait for GitHub Pages to publish.

Site URL: https://yeoldmutantcarp.github.io/SketchRush-AI/

## Privacy
Prompts and drawings stay in the browser unless you choose to use the external Perchance website. SketchRush AI does not include analytics, accounts or a custom backend.
