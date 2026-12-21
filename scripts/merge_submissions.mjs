#!/usr/bin/env node
// Maintainer tool: merge approved GitHub "spot-submission" issues into web/places_data.js
// Usage:
//   node scripts/merge_submissions.mjs --dry-run
//   node scripts/merge_submissions.mjs --file sample.json --dry-run
//   GITHUB_TOKEN=xxx node scripts/merge_submissions.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const REPO = process.env.GITHUB_REPO || "JOHN-261204/jpgo-japan-map";
const PLACES_PATH = path.resolve("web/places_data.js");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const fileIdx = args.indexOf("--file");
const localFile = fileIdx >= 0 ? args[fileIdx + 1] : "";

if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: node scripts/merge_submissions.mjs [--dry-run] [--file <submissions.json>]");
  process.exit(0);
}

function haversineM(a, b, c, d) {
  const toR = Math.PI / 180;
  const dLat = (c - a) * toR;
  const dLon = (d - b) * toR;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function loadExistingPlaces() {
  const src = fs.readFileSync(PLACES_PATH, "utf8");
  const ctx = { window: {} };
  vm.runInNewContext(src, ctx);
  const arr = ctx.window.JAPAN_PLACES;
  if (!Array.isArray(arr)) throw new Error("window.JAPAN_PLACES not found in " + PLACES_PATH);
  return arr;
}

function inferRegion(pref, existing) {
  const hit = existing.find(p => p.p === pref && p.r);
  return hit ? hit.r : "其他";
}

function parseIssueJson(body) {
  const m = /```json\s*([\s\S]*?)```/i.exec(String(body || ""));
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

async function fetchSubmissions() {
  if (localFile) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(localFile), "utf8").replace(/^\uFEFF/, ""));
    return Array.isArray(raw) ? raw : [raw];
  }
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "jpgo-merge-submissions" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const url = `https://api.github.com/repos/${REPO}/issues?state=open&labels=spot-submission,approved&per_page=100`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const issues = await res.json();
  return issues.map(it => ({ issueNumber: it.number, ...parseIssueJson(it.body) })).filter(x => x && x.title);
}

const existing = loadExistingPlaces();
let maxId = existing.reduce((m, p) => Math.max(m, Number(p.id) || 0), 1000000000);
const prefMap = new Set(existing.map(p => p.p));
const submissions = await fetchSubmissions();

const added = [];
const skipped = [];

for (const sub of submissions) {
  const lat = Number(sub.lat);
  const lng = Number(sub.lng);
  const title = String(sub.title || "").trim();
  if (!title || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 46 || lng < 122 || lng > 154) {
    skipped.push({ title: title || "(untitled)", reason: "invalid_fields_or_bounds" });
    continue;
  }
  const dup = existing.find(p => haversineM(lat, lng, p.la, p.ln) <= 50);
  if (dup && !sub.forceDuplicate) {
    skipped.push({ title, reason: `duplicate_within_50m:${dup.t}` });
    continue;
  }
  const pref = prefMap.has(sub.pref) ? sub.pref : (existing.reduce((best, p) => {
    const d = haversineM(lat, lng, p.la, p.ln);
    return d < best.d ? { d, p: p.p } : best;
  }, { d: Infinity, p: "東京都" }).p);

  maxId += 1;
  const entry = {
    id: maxId,
    t: title.slice(0, 80),
    r: inferRegion(pref, existing),
    p: pref,
    c: String(sub.cat || "自然風景・公園・展望").slice(0, 40),
    la: Number(lat.toFixed(6)),
    ln: Number(lng.toFixed(6)),
    n: String(sub.note || "").slice(0, 260),
    u: /^https?:\/\//i.test(String(sub.url || "")) ? String(sub.url).slice(0, 350) : `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`,
    d: 0,
    ja: String(sub.ja || "").slice(0, 80),
    by: String(sub.by || "").slice(0, 40),
  };
  existing.push(entry);
  added.push(entry);
}

if (!dryRun && added.length > 0) {
  const out = `window.JAPAN_PLACES = ${JSON.stringify(existing)};\n`;
  fs.writeFileSync(PLACES_PATH, out, "utf8");
}

console.log(JSON.stringify({ dryRun, addedCount: added.length, skippedCount: skipped.length, added: added.map(x => ({ id: x.id, t: x.t, p: x.p, by: x.by })), skipped }, null, 2));
