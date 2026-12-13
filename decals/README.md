# Decal index and editing rules

## Source and generated files

- `decals.txt` is the source registry. Each active row assigns one global numeric ID to a texture and its decal settings.
- `postprocess.txt` and `pbr.txt` are source configuration for generated decal assets.
- `../assets/decals/` contains generated decal output. Change the source files, then run `bun run decals` to regenerate it. Do not hand-edit generated output; regenerate it after source changes so source and output stay in parity.
- Run `bun run check` to validate the registry and decal configuration.

## Registry ID pitfall

Use `## Category name` to start a section in the decal explorer. Its entries run up to the next category heading. Single-hash comments can annotate rows within a section. Rows before the first heading appear under Uncategorized.

IDs are global across the entire `decals.txt` file, including across explorer sections. Check every active row before assigning an ID and keep each entry in the section matching its asset category.

IDs `11610`–`11614` were historically used by `d5m` and `lim60`–`lim90`, then reused for `Vietnam_road_sign_W203a` through `W205b`. The `d5m`/`lim` entries duplicated clearance and speed-limit decals already represented in the registry, so those five rows were removed. Keep `11610`–`11614` assigned to the W203a–W205b road signs. Before changing IDs, check every active registry row; section headings do not create separate ID namespaces.

## Before and after registry edits

1. Read this index and scan all active rows in `decals.txt` for the ID and texture being changed.
2. Make the edit in source configuration only. Do not edit `assets/decals/` by hand.
3. Run `bun run check`; after changing decal source data, run `bun run decals` to refresh generated output.
