// The ?v= cache keys must be the sha256 prefix of the files they point at, and favicon.ico must hold 16/32/48 RGBA PNG entries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(ROOT, p));
const sha8 = (p) => createHash("sha256").update(read(p)).digest("hex").slice(0, 8);

test("brand ?v= values match the files they version", () => {
  const mark = read("src/components/site/Mark.tsx").toString();
  for (const [file, url] of [["public/brand/mark.webp", "/brand/mark.webp"], ["public/brand/mark-tile.webp", "/brand/mark-tile.webp"]]) {
    const m = mark.match(new RegExp(`${url.replace(/[./]/g, "\\$&")}\\?v=([0-9a-f]{8})`));
    assert.ok(m, `${url} has a ?v= in Mark.tsx`);
    assert.equal(m[1], sha8(file), `${url} ?v=`);
  }
  const og = read("src/lib/seo.ts").toString().match(/OG_V = "([0-9a-f]{8})"/);
  assert.equal(og?.[1], sha8("src/app/opengraph-image.jpg"), "OG_V");
  assert.equal(sha8("src/app/twitter-image.jpg"), sha8("src/app/opengraph-image.jpg"), "twitter image = OG image");
});

test("favicon.ico holds 16, 32 and 48 px 32-bit PNG entries with alpha", () => {
  const ico = read("src/app/favicon.ico");
  assert.equal(ico.readUInt16LE(2), 1);
  const n = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < n; i++) {
    const e = 6 + 16 * i;
    assert.equal(ico.readUInt16LE(e + 6), 32, "32 bpp");
    const off = ico.readUInt32LE(e + 12);
    assert.equal(ico.subarray(off, off + 8).toString("hex"), "89504e470d0a1a0a", "PNG entry");
    assert.equal(ico[off + 25], 6, "colour type 6 = RGBA");
    sizes.push(ico.readUInt32BE(off + 16));
  }
  assert.deepEqual(sizes, [16, 32, 48]);
});

test("placeholder share art is gone", () => {
  assert.equal(existsSync(path.join(ROOT, "public/brand/share.webp")), false);
});
