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

## Perchance image generation
SketchRush AI uses Perchance's free AI image generator:
https://perchance.org/ai-text-to-image-generator

1. Enter your idea in SketchRush AI and select a difficulty.
2. Click Create Challenge.
3. Click Copy prompt, then Open Perchance generator.
4. Paste your copied prompt into Perchance and generate an image.
5. Save the generated image from Perchance.
6. Return to SketchRush AI and click Import generated image.
7. Start drawing.

**Integration note:** Perchance provides a text-to-image plugin for generators built on Perchance, but does not document a public third-party API. This version uses Perchance's official generator with image import. It does not pretend to call an undocumented API or silently use another image provider.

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
