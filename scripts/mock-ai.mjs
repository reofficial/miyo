// Tiny OpenAI-compatible mock used by the automated UI tests.
// It does not call a real AI provider; it returns deterministic, plausible JSON so the
// Sensei panel and hover cards can be exercised without a real API key.
import http from 'node:http';

const PORT = Number(process.env.MOCK_AI_PORT || 8787);

const SENTENCE_TRANSLATIONS = new Map([
  ['今日はちょっと疲れた。', "I'm feeling a little tired today."],
  ['でも、推しの新曲を聴いたら元気が出た！', "But when I listened to my favourite's new song, it cheered me right up!"],
  ['明日も頑張ろう。', "Let's give it our best again tomorrow."],
  ['今日はとてもいい天気ですね。', "It's really lovely weather today, isn't it?"],
  ['ちょっと待って、それマジ？', 'Wait a second — are you serious?'],
  ['ちょっと待って、それマジ?', 'Wait a second — are you serious?'],
  ['彼女は駅前のカフェで友達と待ち合わせをしている。', "She's meeting a friend at the café in front of the station."],
]);

const TOKEN_INFO = {
  今日: { gloss: 'today', note: 'Time expression; は turns it into the topic — “as for today…”.' },
  は: { gloss: 'topic marker', note: 'Marks 今日 as the topic of the sentence.' },
  ちょっと: { gloss: 'a little', note: 'Softer and more conversational than 少し.' },
  疲れ: { gloss: 'got tired', note: 'Stem of 疲れる (“to get tired”), followed here by the past ending た.' },
  た: { gloss: 'past ending', note: 'Marks a completed past action: 疲れた = “got tired”.' },
  でも: { gloss: 'but', note: 'A casual conjunction that turns the sentence around.' },
  推し: {
    lemma: '推し',
    reading: 'おし',
    pos: 'noun',
    gloss: "one's favourite (idol, character, etc.)",
    note: 'Internet slang. The analyzer read 推し as a verb form of 推す, but here it is a noun.',
  },
  の: { gloss: 'possessive', note: 'Links 推し to 新曲: “my favourite’s new song”.' },
  新曲: { gloss: 'new song', note: '新 (new) + 曲 (song); a common compound.' },
  を: { gloss: 'object marker', note: 'Marks 新曲 as the direct object of 聴く.' },
  聴い: { gloss: 'listen to', note: 'Stem of 聴く; 聴いたら = “when I listened”.' },
  たら: { gloss: 'when / if', note: 'Here it means “when/after”, not a hypothetical “if”.' },
  元気: { gloss: 'energy; cheer', note: '元気が出る = “to feel energized / cheered up”.' },
  が: { gloss: 'subject marker', note: 'Marks 元気 as what came out — literally “energy came out”.' },
  出: { gloss: 'came out', note: 'Stem of 出る; 元気が出た = “felt cheered up”.' },
  明日: { gloss: 'tomorrow', note: '明日も = “again tomorrow too”.' },
  も: { gloss: 'also; too', note: 'Adds “also” — tomorrow as well as today.' },
  頑張ろ: { gloss: 'do our best', note: 'Volitional stem of 頑張る — “let’s do our best”.' },
  う: { gloss: 'volitional ending', note: 'Together with 頑張ろ it makes 頑張ろう, a warm “let’s…” pep talk.' },
  天気: { gloss: 'weather', note: 'いい天気 = “nice weather”.' },
  いい: { gloss: 'good; nice', note: 'Here it describes 天気: “nice weather”.' },
  です: { gloss: 'polite copula', note: 'Makes the observation polite.' },
  ね: { gloss: 'right?', note: 'Invites the listener to agree — “isn’t it?”.' },
  待っ: { gloss: 'wait', note: 'Stem of 待つ; 待って is a casual “wait”.' },
  て: { gloss: 'te-form connector', note: 'Links 待って to what follows.' },
  マジ: { gloss: 'for real?', note: 'Casual slang; short for マジで “seriously?”.' },
  彼女: { gloss: 'she', note: 'The topic of the sentence.' },
  駅前: { gloss: 'in front of the station', note: '駅 (station) + 前 (front).' },
  カフェ: { gloss: 'café', note: 'A loanword written in katakana.' },
  で: { gloss: 'at (place of action)', note: 'Marks カフェ as where the meeting happens.' },
  友達: { gloss: 'friend', note: '友達と = “with a friend”.' },
  と: { gloss: 'with', note: 'Marks the companion of the action.' },
  待ち合わせ: { gloss: 'meeting up (at an agreed time)', note: 'A noun; をしている makes it progressive.' },
  し: { gloss: 'do (stem of する)', note: 'Together with て and いる it forms している “is doing”.' },
  いる: { gloss: 'is doing (progressive)', note: 'て-form + いる describes an ongoing action.' },
  とても: { gloss: 'very', note: 'Adds emphasis to いい.' },
};

const OVERVIEW_HIGHLIGHTS = {
  sample: [
    {
      type: 'slang',
      text: '推し',
      sentenceIndex: 1,
      note: 'Internet slang for your favourite idol, character or performer. The analyzer read it as a verb form of 推す (“to push”), but here it is a noun.',
    },
    {
      type: 'grammar',
      text: '聴いたら',
      sentenceIndex: 1,
      note: 'たら here means “when/after I listened”, not a hypothetical “if”.',
    },
    {
      type: 'nuance',
      text: '元気が出た',
      sentenceIndex: 1,
      note: 'Literally “energy came out” — a natural way to say you felt cheered up.',
    },
    {
      type: 'nuance',
      text: '頑張ろう',
      sentenceIndex: 2,
      note: 'The volitional form of 頑張る, used as a warm pep talk to yourself: “Let’s do our best.”',
    },
  ],
  ocr: [
    {
      type: 'nuance',
      text: 'いい天気ですね',
      sentenceIndex: 0,
      note: 'A classic Japanese small-talk opener: “Lovely weather, isn’t it?” ね invites agreement.',
    },
    {
      type: 'slang',
      text: 'マジ',
      sentenceIndex: 1,
      note: 'Very casual slang for “seriously?” or “for real?”.',
    },
    {
      type: 'grammar',
      text: '待ち合わせをしている',
      sentenceIndex: 2,
      note: '待ち合わせ is a noun (“meeting up”); をしている turns it into an ongoing action.',
    },
  ],
};

function translationFor(text) {
  return SENTENCE_TRANSLATIONS.get(text) || `${text} — (mock translation)`;
}

function parseOverviewRequest(user) {
  const passageMatch = /<passage>\n([\s\S]*?)\n<\/passage>/.exec(user);
  const sentences = [];
  if (passageMatch) {
    for (const line of passageMatch[1].split('\n')) {
      const m = /^\[(\d+)\]\s?(.*)$/.exec(line);
      if (m) sentences.push({ index: Number(m[1]), text: m[2] });
    }
  }
  return sentences;
}

function buildOverview(sentences) {
  const joined = sentences.map((s) => s.text).join('');
  const isOcr = joined.includes('いい天気') || joined.includes('マジ');
  const isSample = joined.includes('推し') && joined.includes('新曲');
  const translation = sentences.map((s) => translationFor(s.text)).join(' ');
  let tone = 'Casual, conversational Japanese with a warm, upbeat finish.';
  let difficulty = 'N4 — everyday vocabulary and casual grammar, with one slangy noun.';
  let summary =
    'The speaker shakes off a tiring day by listening to their favourite artist’s new song and feels ready to face tomorrow.';
  if (isOcr) {
    tone = 'Everyday conversation: a polite observation, then two casual lines of dialogue.';
    difficulty = 'N5 — common daily phrases and straightforward sentence patterns.';
    summary = 'The speaker remarks on the lovely weather, asks a friend to wait, then describes a woman meeting a friend at a café.';
  } else if (!isSample) {
    tone = 'Neutral, explanatory Japanese.';
    difficulty = 'N4-ish — a short mix of familiar grammar.';
    summary = 'A short Japanese passage analysed by the mock server.';
  }
  const highlights = isOcr ? OVERVIEW_HIGHLIGHTS.ocr : isSample ? OVERVIEW_HIGHLIGHTS.sample : [];
  return {
    translation,
    tone,
    difficulty,
    summary,
    sentences: sentences.map((s) => ({ index: s.index, translation: translationFor(s.text) })),
    highlights,
  };
}

function parseDetailRequest(user) {
  const targetMatch = /<target>\n([\s\S]*?)\n<\/target>/.exec(user);
  const tokensMatch = /<tokens>\n([\s\S]*?)\n<\/tokens>/.exec(user);
  const contextMatch = /Target sentence \[(\d+)\]:/.exec(user);
  let tokens = [];
  try {
    tokens = tokensMatch ? JSON.parse(tokensMatch[1]) : [];
  } catch {
    tokens = [];
  }
  return {
    target: targetMatch ? targetMatch[1] : '',
    sentenceIndex: contextMatch ? Number(contextMatch[1]) : 0,
    tokens,
  };
}

function buildDetail({ target, tokens }) {
  const notes = [];
  if (target.includes('推し')) {
    notes.push('Here 推し is a noun (internet slang for your favourite), not a verb form of 推す.');
  }
  if (target.includes('たら')) {
    notes.push('V-たら usually means “when/after” for a completed action; it can also mean “if”.');
  }
  if (target.includes('頑張ろう')) {
    notes.push('The volitional form 〜おう is used for “let’s…” and for the speaker’s own resolve.');
  }
  if (target.includes('待ち合わせ')) {
    notes.push('待ち合わせ is a noun; 待ち合わせをしている = “is meeting up”.');
  }
  if (target.includes('いい天気')) {
    notes.push('いい天気ですね is a set small-talk opener: “Lovely weather, isn’t it?”');
  }
  if (notes.length < 2) {
    notes.push('The topic is marked by は, and the sentence ends with a natural, conversational ending.');
    notes.push('Particles do a lot of the work here — hover each one to see its job.');
  }
  const outTokens = tokens.map((t) => {
    const info = TOKEN_INFO[t.surface] || TOKEN_INFO[t.base] || {};
    const fallbackGloss = `${t.base || t.surface} (${(t.pos || 'word').toLowerCase()})`;
    const out = {
      i: t.i,
      gloss: info.gloss || fallbackGloss,
      note: info.note || '',
    };
    if (info.lemma) out.lemma = info.lemma;
    if (info.reading) out.reading = info.reading;
    if (info.pos) out.pos = info.pos;
    return out;
  });
  return {
    translation: translationFor(target),
    literal: tokens.length > 6 ? 'A more literal, word-by-word reading is available in the hover cards.' : '',
    tone: target.includes('！') || target.includes('?') ? 'Casual, expressive and conversational.' : 'Casual and straightforward.',
    notes: notes.slice(0, 4),
    tokens: outTokens,
  };
}

function buildRecall(user) {
  const match = /<recall_data>\s*([\s\S]*?)\s*<\/recall_data>/.exec(user);
  let data = {};
  try {
    data = match ? JSON.parse(match[1]) : {};
  } catch {
    data = {};
  }
  const word = data.word || 'この言葉';
  const surface = data.surface || word;
  const reading = data.reading || '';
  const meanings = Array.isArray(data.meanings) ? data.meanings.filter(Boolean) : [];
  const meaning = meanings[0] || 'a useful word';
  const context = data.contextSentence || '';
  const kanjiInput = Array.isArray(data.kanji) ? data.kanji : [];

  const known = new Map([
    [
      '推し',
      {
        wordHook: 'Picture a fan holding up a glowing 推し sign at a concert: “oshi” is the one you push for and cheer for.',
        soundHook: '“Oshi” sounds like “oh, she!” — the favourite you are rooting for.',
        remember: '推し = the one you cheer for',
        hooks: {
          推: '扌 is a hand and 隹 is a short-tailed bird — imagine gently pushing your favourite bird forward to centre stage. 推 means to push or recommend.',
        },
      },
    ],
    [
      '新曲',
      {
        wordHook: 'A fresh song drops: 新 (new) + 曲 (song) = 新曲, the new track you have had on repeat all week.',
        soundHook: 'しんきょく — “shin” (new) + “kyoku” (tune) — a shiny new tune.',
        remember: '新曲 = a brand-new song',
        hooks: {
          新: 'Imagine a young tree springing up beside an axe — fresh, new growth. 新 means new.',
          曲: 'Picture a song winding its way out of a bent box — a tune with a curve. 曲 means song or tune.',
        },
      },
    ],
    [
      '頑張る',
      {
        wordHook: 'Imagine planting your feet firmly and refusing to budge — 頑張る is the “I’ll do my best!” word you hear in every sports anime.',
        soundHook: 'がんばる — “gan-bar-u” sounds like “gun-bar” — stiffen up like a steel bar and keep going.',
        remember: '頑張る = do your best',
        hooks: {
          頑: 'Imagine a stubborn page (頁) refusing to turn — 頑 means stubborn or firm.',
          張: 'Picture a bow (弓) stretched tight and long (長) — 張 means to stretch or hold firm.',
        },
      },
    ],
  ]);
  const seed = known.get(word) || known.get(surface) || null;
  const hooks = {};
  for (const entry of kanjiInput) {
    const char = entry.character;
    const parts = Array.isArray(entry.components) ? entry.components.map((p) => p.character) : [];
    hooks[char] =
      seed?.hooks?.[char] ||
      `Picture ${parts.length ? parts.join(' + ') + ' building ' : ''}${char} into a little scene that means ${(entry.meanings || []).slice(0, 2).join(' / ') || 'this kanji'}.`;
  }
  return {
    wordHook:
      seed?.wordHook ||
      `Picture the scene from the sentence and attach the sound “${reading}” to it: ${surface} means ${meaning}.`,
    soundHook:
      seed?.soundHook ||
      (reading ? `Say “${reading}” out loud and link its rhythm to the meaning: ${meaning}.` : ''),
    remember: seed?.remember || `${surface} = ${meaning}`,
    kanji: kanjiInput.map((entry) => ({
      char: entry.character,
      hook: hooks[entry.character] || '',
    })),
  };
}

const server = http.createServer((req, res) => {
  if (req.method !== 'POST' || !req.url?.endsWith('/chat/completions')) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Not found' } }));
    return;
  }
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
  });
  req.on('end', () => {
    setTimeout(() => {
      try {
        const auth = req.headers.authorization || '';
        if (!auth.startsWith('Bearer ') || auth === 'Bearer sk-bad') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: { message: auth === 'Bearer sk-bad' ? 'Mock: invalid API key' : 'Mock: missing API key' },
            }),
          );
          return;
        }
        const body = JSON.parse(raw);
        const messages = body.messages || [];
        const user = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
        let content = 'OK';
        if (body.response_format?.type === 'json_object') {
          if (user.includes('<recall_data>')) {
            content = JSON.stringify(buildRecall(user));
          } else if (user.includes('<tokens>')) {
            content = JSON.stringify(buildDetail(parseDetailRequest(user)));
          } else if (user.includes('<passage>') && user.includes('"highlights"')) {
            content = JSON.stringify(buildOverview(parseOverviewRequest(user)));
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'mock-completion',
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model: body.model || 'mock-model',
            choices: [
              { index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' },
            ],
            usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: `Mock failed: ${err.message}` } }));
      }
    }, 450);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock AI provider listening on http://127.0.0.1:${PORT}`);
});
