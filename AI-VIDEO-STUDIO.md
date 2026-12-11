# Zakaria Creates — AI Video Studio

This repository now includes a reusable production skill for premium UGC and cinematic product advertising.

## Where it lives
- `.agents/skills/zakaria-video-production/SKILL.md` — main production workflow
- `.agents/skills/zakaria-video-production/references/product-manifest-template.md` — product identity sheet
- `.agents/skills/zakaria-video-production/references/storyboard-template.md` — storyboard, shot plan, continuity ledger and QC
- `.agents/skills/zakaria-video-production/references/prompt-library.md` — reusable image, video and voice-over prompt frameworks

## Intended use
Use with an AI coding agent that supports Agent Skills (for example, Codex or compatible tools). Open the repository and ask:

> Use the zakaria-video-production skill to create a 15-second cinematic luxury UGC advertisement from the product references I provide. Start with the product manifest and creative direction, then create a storyboard and shot-by-shot prompts. Do not generate or publish anything until I approve the plan and any paid generation costs.

## Default creative profile
- Brand: Zakaria Creates
- Language: English
- Platforms: TikTok and Instagram Reels
- Format: vertical 9:16 by default
- Style: cinematic luxury, photorealistic, premium editorial
- Workflow: brief → product identity → creative direction → storyboard → shot prompts → generation → edit → QC → delivery

## Safety and cost controls
- No API keys or secrets in Git.
- No paid generation without explicit approval.
- No publication or client outreach without explicit approval.
- Product facts and claims must come from the client or verified source material.
- Keep source assets and approved versions; regenerate only failed shots.

## Suggested first test
Create a 15-second fragrance commercial with a 5-shot storyboard. Use supplied product images as references, lock the exact bottle and label, and produce prompts for a hook, macro detail, hero reveal, creator interaction and CTA. The product and all claims must match the supplied materials.
