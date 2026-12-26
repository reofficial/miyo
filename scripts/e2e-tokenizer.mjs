import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.join(root, '.scratch', 'test-profile-tokenizer');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
const page = await app.firstWindow();
await page.waitForSelector('.welcome');

const cases = [
  {
    name: 'quotes and paragraphs',
    text: '「元気？」と彼は言った。彼女は「行く。」「行く。」と言った。\n\n今日は雨だ。',
  },
  {
    name: 'decimals and English',
    text: '価格は3.14ドルです。Hello world. Next one! 最後の文。',
  },
  {
    name: 'no punctuation',
    text: 'これは句読点のない長い文章です それでも一つの文として扱われます',
  },
  {
    name: 'mixed spacing',
    text: 'これは テスト です。\n次の行です。',
  },
  {
    name: 'combined punctuation',
    text: '本当に！？すごい。……そうか。',
  },
  {
    name: 'only punctuation',
    text: '。。。！？',
  },
  {
    name: 'empty lines',
    text: '\n\n一行目。\n\n\n二行目。\n\n',
  },
  {
    name: 'long paragraph',
    text: '今日は朝から雨が降っていたので、家でゆっくり本を読むことにした。'.repeat(8),
  },
];

const results = [];
for (const c of cases) {
  const r = await page.evaluate(async (text) => {
    const t = await window.yomu.tokenize(text);
    return {
      sentences: t.sentences.map((s) => s.text),
      paragraphs: t.paragraphs.map((p) => p.sentenceIndexes),
      sentenceCount: t.sentenceCount,
      tokenCount: t.tokenCount,
      charCount: t.charCount,
      firstTokens: t.sentences[0]?.tokens.slice(0, 8).map((tok) => ({
        s: tok.surface,
        base: tok.base,
        read: tok.reading,
        romaji: tok.romaji,
        cat: tok.category,
        pos: tok.posLabel,
      })),
    };
  }, c.text);
  results.push({ name: c.name, ...r });
  console.log('\n== ' + c.name + ' ==');
  console.log('sentences:', JSON.stringify(r.sentences));
  console.log('paragraphs:', JSON.stringify(r.paragraphs), 'sentenceCount:', r.sentenceCount, 'tokenCount:', r.tokenCount, 'charCount:', r.charCount);
  console.log('first tokens:', JSON.stringify(r.firstTokens));
}

// Basic assertions
const byName = Object.fromEntries(results.map((r) => [r.name, r]));
const assert = (cond, msg) => {
  if (!cond) {
    console.error('ASSERT FAILED:', msg);
    process.exitCode = 1;
  } else {
    console.log('ok:', msg);
  }
};
assert(byName['quotes and paragraphs'].sentences[0] === '「元気？」と彼は言った。', 'quoted question stays with the reporting verb');
assert(byName['quotes and paragraphs'].paragraphs.length === 2, 'blank line creates two paragraphs');
assert(byName['decimals and English'].sentences.includes('価格は3.14ドルです。'), 'decimal point does not split a sentence');
assert(byName['decimals and English'].sentences.includes('Hello world.'), 'English sentence boundary is respected');
assert(byName['no punctuation'].sentences.length === 1, 'unpunctuated paragraph is one sentence');
assert(byName['only punctuation'].tokenCount === 0, 'punctuation-only text has no interactive tokens');
assert(byName['empty lines'].paragraphs.length === 2, 'multiple blank lines produce two paragraphs');
assert(byName['long paragraph'].sentences.length === 8, 'repeated sentences split into 8');
const ha = byName['quotes and paragraphs'].firstTokens.find((t) => t.s === 'は') || byName['mixed spacing'].firstTokens.find((t) => t.s === 'は');
console.log('particle は token:', JSON.stringify(ha));

await app.close();
