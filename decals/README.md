# Decal index and editing rules

## Source and generated files

- `decals.txt` is the source registry. Each active row assigns one global numeric ID to a texture and its decal settings.
- `postprocess.txt` and `pbr.txt` are source configuration for generated decal assets.
- `../assets/decals/` contains generated decal output. Change the source files, then run `bun run decals` to regenerate it. Do not hand-edit generated output; regenerate it after source changes so source and output stay in parity.
- Run `bun run check` to validate the registry and decal configuration.

## Registry ID pitfall

Use `## Category name` to start a section in the decal explorer. Its entries run up to the next category heading. Single-hash comments can annotate rows within a section. Rows before the first heading appear under Uncategorized.

IDs are global across the entire `decals.txt` file, including across explorer sections. Check every active row before assigning an ID and keep each entry in the section matching its asset category.

The road entries `d5m`, `lim60`, `lim70`, `lim80`, and `lim90` already used IDs `11610`–`11614`. Later, road signs `Vietnam_road_sign_W203a` through `W205b` were assigned those same IDs, creating five collisions. The original entries keep `11610`–`11614`; the later signs use `11627`–`11631`. Keep the original entries under `## Traffic (11500-11699)` with the other road assets. Do not reassign either block without checking the full registry and updating the source entries together.

## Before and after registry edits

1. Read this index and scan all active rows in `decals.txt` for the ID and texture being changed.
2. Make the edit in source configuration only. Do not edit `assets/decals/` by hand.
3. Run `bun run check`; after changing decal source data, run `bun run decals` to refresh generated output.
