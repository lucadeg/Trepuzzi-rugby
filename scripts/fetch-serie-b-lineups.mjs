#!/usr/bin/env node
/* Ingestion sicura e idempotente delle formazioni ufficiali senior di Serie B.
   - Legge solo fonti pubbliche HTTPS marcate autoEligible: true in data/serie-b-sources.json.
   - NON aggira login, CAPTCHA o protezioni anti-bot sui social network.
   - NON sovrascrive mai una formazione già verificata con risposte vuote o errori.
   - Solo prime squadre senior (nessun dato di minori). */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SOURCES_PATH = path.join(ROOT, 'data/serie-b-sources.json');
const LINEUPS_PATH = path.join(ROOT, 'data/serie-b-lineups.json');

export function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\r/g, '');
}

/**
 * Cerca una formazione numerata 1..15 in un testo pubblico.
 * Restituisce un array di 15 voci solo se tutti i numeri 1..15 sono presenti in ordine pulito.
 */
export function extractNumberedXV(rawText) {
  const lines = String(rawText || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
  const found = new Map();
  for (const line of lines) {
    const m = /^(\d{1,2})\s*[).\-–:]\s*([A-Za-zÀ-ÖØ-öø-ÿ'’\-\s]{3,40})$/.exec(line);
    if (!m) continue;
    const num = Number(m[1]);
    if (num >= 1 && num <= 15 && !found.has(num)) {
      found.set(num, m[2].replace(/\s+/g, ' ').trim());
    }
  }
  if (found.size !== 15) return null;
  return Array.from({ length: 15 }, (_, i) => ({ number: i + 1, name: found.get(i + 1) }));
}

export function mergeLineupRecord(prev, nextCandidate) {
  if (!nextCandidate) return prev;
  // Non sovrascrivere una formazione verificata con una vuota o in errore
  if (prev && prev.status === 'verified' && (!nextCandidate.xv || nextCandidate.xv.length !== 15)) {
    return prev;
  }
  if (nextCandidate.xv && nextCandidate.xv.length === 15) {
    return {
      teamId: nextCandidate.teamId,
      status: 'manual_review',
      source: nextCandidate.source,
      sourceType: nextCandidate.sourceType,
      publishedAt: nextCandidate.publishedAt || new Date().toISOString(),
      match: nextCandidate.match || null,
      xv: nextCandidate.xv
    };
  }
  return prev || {
    teamId: nextCandidate.teamId,
    status: 'pending_source',
    source: nextCandidate.source,
    sourceType: nextCandidate.sourceType,
    publishedAt: null,
    match: null,
    xv: []
  };
}

export async function runIngestion({ dryRun = false, fetchImpl = fetch } = {}) {
  const sources = JSON.parse(fs.readFileSync(SOURCES_PATH, 'utf8'));
  const current = JSON.parse(fs.readFileSync(LINEUPS_PATH, 'utf8'));
  const lineups = { ...(current.lineups || {}) };
  const report = [];

  for (const club of sources.clubs || []) {
    if (!club.autoEligible || !club.url || !String(club.url).startsWith('https://')) {
      report.push({ teamId: club.teamId, status: 'skipped_manual_required' });
      continue;
    }
    try {
      const res = await fetchImpl(club.url, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const html = await res.text();
      const xv = extractNumberedXV(stripHtml(html));
      lineups[club.teamId] = mergeLineupRecord(lineups[club.teamId], {
        teamId: club.teamId,
        source: club.url,
        sourceType: club.sourceType,
        xv: xv || []
      });
      report.push({ teamId: club.teamId, status: xv ? 'candidate_found' : 'no_public_xv_found' });
    } catch (err) {
      report.push({ teamId: club.teamId, status: 'fetch_error', error: String(err.message || err) });
    }
  }

  const nextDoc = {
    updatedAt: new Date().toISOString(),
    policy: current.policy,
    lineups
  };
  if (!dryRun) {
    fs.writeFileSync(LINEUPS_PATH, JSON.stringify(nextDoc, null, 2) + '\n', 'utf8');
  }
  return { dryRun, report, updatedAt: nextDoc.updatedAt };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dryRun = process.argv.includes('--dry-run');
  runIngestion({ dryRun }).then(res => console.log(JSON.stringify(res, null, 2)));
}
