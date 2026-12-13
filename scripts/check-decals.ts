import { existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { decalModes, globToRegex, pbrMetals } from "./decal-format.ts";

const registry = "decals/decals.txt";
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ids = new Map<number, string>();
const textures = new Map<string, string>();
let errors = 0;
let images = 0;

function report(location: string, message: string) {
  console.error(`${location}: ${message}`);
  errors++;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function* records(file: string) {
  let raw: string;
  try {
    raw = await Bun.file(file).text();
  } catch (error) {
    report(file, errorMessage(error));
    return;
  }

  for (const [index, text] of raw.split("\n").entries()) {
    const line = text.trim();
    if (line && !line.startsWith("#")) {
      yield { location: `${file}:${index + 1}`, fields: line.split(/\s+/) };
    }
  }
}

function isRelativePath(value: string) {
  return (
    !/[\\:<>?"|\p{Cc}]/u.test(value) &&
    value.split("/").every((part) => part && part !== "." && part !== "..")
  );
}

function isDecimal(value: string) {
  return decimal.test(value) && Number.isFinite(Number(value));
}

function addTexture(location: string, field: string, value: string) {
  if (!isRelativePath(value) || /\.png$/i.test(value) || value.includes("*")) {
    report(
      location,
      `invalid ${field} path "${value}" (expected a path relative to decals/ without .png)`,
    );
    return;
  }
  if (!textures.has(value)) textures.set(value, location);
}

async function checkRegistry() {
  let count = 0;
  for await (const { location, fields } of records(registry)) {
    count++;
    const [
      id = "",
      texture,
      mode,
      x = "",
      y = "",
      scale = "",
      optional,
      trailing,
    ] = fields;
    const number = Number(id);
    if (
      !/^\d+$/.test(id) ||
      number <= 0 ||
      !Number.isSafeInteger(number) ||
      Math.fround(number) !== number
    ) {
      report(
        location,
        `invalid decal ID "${id}" (expected a positive integer representable as a model threshold)`,
      );
    } else {
      const first = ids.get(number);
      if (first)
        report(
          location,
          `duplicate decal ID ${number} (first defined at ${first})`,
        );
      else ids.set(number, location);
    }

    if (fields.length < 6) {
      report(
        location,
        "expected <id> <texture> <mode> <x> <y> <scale> [depth_scale] [stencil]",
      );
      continue;
    }

    if (texture) addTexture(location, "texture", texture);
    if (!mode || !Object.hasOwn(decalModes, mode)) {
      report(
        location,
        `unknown mode "${mode}" (expected ${Object.keys(decalModes).join(", ")})`,
      );
    }

    for (const [label, value] of [
      ["x", x],
      ["y", y],
      ["scale", scale],
    ] as const) {
      if (!isDecimal(value) || (label === "scale" && Number(value) <= 0)) {
        report(
          location,
          `invalid ${label} "${value}" (expected a ${label === "scale" ? "positive" : "finite"} number)`,
        );
      }
    }

    // Match the generator's decision about whether the seventh field is depth or a stencil.
    const hasDepth =
      optional !== undefined && !Number.isNaN(Number.parseFloat(optional));
    if (hasDepth && (!isDecimal(optional) || Number(optional) < 0)) {
      report(
        location,
        `invalid depth_scale "${optional}" (expected a non-negative number)`,
      );
    }
    const stencil = hasDepth ? trailing : optional;
    if (stencil) addTexture(location, "stencil", stencil);
    if (fields.length > (hasDepth ? 8 : 7))
      report(location, "unexpected trailing parameters");
  }

  if (!count && errors === 0) report(registry, "no active decals");
  return count;
}

function checkSelectors(location: string, selector: string) {
  const names = [...textures.keys()];
  for (const part of selector.split(",")) {
    const pattern = part.trim();
    if (!isRelativePath(pattern)) {
      report(location, `invalid texture selector "${pattern}"`);
      continue;
    }
    const regex = globToRegex(pattern);
    if (!names.some((name) => regex.test(name) || regex.test(`${name}.png`))) {
      report(
        location,
        `texture selector "${pattern}" matches no registered texture or stencil`,
      );
    }
  }
}

async function checkRules() {
  for await (const { location, fields } of records("decals/postprocess.txt")) {
    const size = fields.pop() ?? "";
    const pixels = Number.parseInt(size, 10);
    if (
      !/^\d+f?s?n?a?$/.test(size) ||
      !Number.isSafeInteger(pixels) ||
      pixels <= 0
    ) {
      report(
        location,
        `invalid resize value "${size}" (expected a positive integer followed by optional f, s, n, a flags in order)`,
      );
    }
    checkSelectors(location, fields.join(" "));
  }

  for await (const { location, fields } of records("decals/pbr.txt")) {
    const last = fields.at(-1) ?? "";
    if (fields.length >= 6 && /^[a-z]+$/i.test(last)) {
      fields.pop();
      if (!/^(d|n|dn|nd)$/.test(last))
        report(location, `invalid PBR flags "${last}"`);
    }
    if (fields.length < 5) {
      report(
        location,
        "expected <selector> <roughness> <metalness> <ao> <glowness> [flags]",
      );
      continue;
    }

    const [roughness = "", metalness = "", ao = "", glowness = ""] =
      fields.splice(-4);
    for (const [label, value] of Object.entries({
      roughness,
      metalness,
      ao,
      glowness,
    })) {
      if (
        label === "metalness" &&
        Object.hasOwn(pbrMetals, value.toLowerCase())
      )
        continue;
      if (!isDecimal(value) || Number(value) < 0 || Number(value) > 10) {
        report(
          location,
          `invalid ${label} "${value}" (expected a number from 0 to 10${label === "metalness" ? " or a named metal" : ""})`,
        );
      }
    }
    checkSelectors(location, fields.join(" "));
  }
}

async function checkPng(location: string, file: string) {
  try {
    const data = Buffer.from(await Bun.file(file).arrayBuffer());
    if (!data.subarray(0, pngSignature.length).equals(pngSignature)) {
      report(location, `${file} is not a PNG`);
      return;
    }
    const { info } = await sharp(data)
      .raw()
      .toBuffer({ resolveWithObject: true });
    images++;
    return info;
  } catch (error) {
    report(location, `${file}: ${errorMessage(error)}`);
  }
}

async function checkTextures() {
  for (const [name, location] of textures) {
    const base = join("decals", name);
    await checkPng(location, `${base}.png`);

    const normalPath = `${base}_n.png`;
    const depthPath = `${base}_d.png`;
    const specPath = `${base}_s.png`;
    const hasNormal = existsSync(normalPath);
    const normal = hasNormal ? await checkPng(location, normalPath) : undefined;
    if (existsSync(specPath)) await checkPng(location, specPath);
    if (existsSync(depthPath)) {
      const depth = await checkPng(location, depthPath);
      if (!hasNormal) {
        report(location, `${depthPath} requires ${normalPath}`);
      } else if (
        normal &&
        depth &&
        (normal.width !== depth.width || normal.height !== depth.height)
      ) {
        report(
          location,
          `${depthPath} and ${normalPath} must have matching dimensions`,
        );
      }
    }
  }
}

const count = await checkRegistry();
await checkRules();
await checkTextures();

if (errors) {
  console.error(`Decal check failed with ${errors} error(s).`);
  process.exitCode = 1;
} else {
  console.log(`Checked ${count} decals and ${images} PNGs.`);
}
