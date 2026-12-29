# SketchRush AI

**See it. Sketch it. Beat the clock.**

SketchRush AI is a free browser drawing challenge. Enter an idea, generate a reference image locally with SD-Turbo, and race the timer to recreate it.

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

## AI drawing comparison

The results screen uses **DINOv2-small** from Hugging Face through the official `@huggingface/transformers` JavaScript library.

- Model: [Xenova/dinov2-small](https://huggingface.co/Xenova/dinov2-small)
- The model produces learned image features for local regions as well as a global image feature.
- SketchRush compares corresponding regions and nearby regions in both directions.
- A blank white canvas is analysed as a per-round baseline, so the shared white background cannot by itself produce a passing score.
- The AI region features provide the main score; a small coverage term checks how much of the composition has been drawn.
- Runs locally in the browser with WebGPU when available and falls back to WASM.
- First comparison downloads the quantized model from Hugging Face; later visits can use the browser cache.
- No API key, paid inference endpoint, subscription, credits, account, or credit card is required.

The displayed percentage is an **AI visual-match estimate**, not a scientifically calibrated probability or a judgement of artistic skill. DINOv2 is a general-purpose vision model, not a model trained specifically to grade hand-drawn copies. The blank-canvas baseline reduces one major false-positive cause, but a truly calibrated score would require a labelled dataset of reference/drawing pairs and validation across drawing styles.

## Run locally

Install Node.js, run `npm install`, then `npm run build`. Open the generated `dist` folder through a local web server. The project uses Vite to bundle the Hugging Face model runtime and the image-generation worker.

## Publish with GitHub Pages
1. Open Settings → Pages in this repository.
2. Under Build and deployment, choose Deploy from a branch.
3. Select branch main and folder /(root).
4. Save and wait for GitHub Pages to publish.

Site URL: https://yeoldmutantcarp.github.io/SketchRush-AI/

## Privacy
Prompts and drawings stay in the browser unless you choose to use the external Perchance website. SketchRush AI does not include analytics, accounts or a custom backend.
