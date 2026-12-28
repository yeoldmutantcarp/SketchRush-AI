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

SketchRush AI now includes an optional **Generate with Free AI** mode. It uses the open-source `web-txt2img` browser library with the SD-Turbo model.

- No paid API, subscription, credits, API key, account, or credit card.
- Image inference runs locally in the browser using WebGPU; there is no image-generation server.
- The first use downloads the model files (several GB). The browser may cache them for later visits.
- Requires a compatible WebGPU browser and graphics device. If WebGPU is unavailable or the device runs out of memory, use the manual image-import option instead.
- The model generates 512×512 images. Results and speed vary by hardware.

The library and model are open source; see [web-txt2img](https://github.com/lacerbi/web-txt2img) and its [technical documentation](https://github.com/lacerbi/web-txt2img/blob/main/README.md).

## Optional Perchance import

You can still use Perchance manually if you prefer its image style:

1. Enter your idea in SketchRush AI.
2. Click Open Perchance generator.
3. Generate an image on Perchance and save it.
4. Return to SketchRush AI and import the saved image.

SketchRush does not call an undocumented Perchance API or automate another site's private browser controls.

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
