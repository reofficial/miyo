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

// Renshuu-style, context-free study entries for the mock provider. Every text
// here stands on its own: no sentence, passage or reading context is mentioned.
const KNOWN_RECALL = new Map([
  [
    '推し',
    {
      usage:
        'Casual noun for your favourite idol, character or performer. Often 推しの〜 (“my favourite’s…”) or 推しがいる (“to have a favourite”); fans also say 推し活 for fan activities.',
      mnemonics: [
        {
          style: 'parts',
          text: '推 means to push or support, and し makes it a noun: the one you push for is your 推し — your favourite.',
        },
        {
          style: 'sound',
          text: 'おし (oshi) sounds like “oh, she!” — the favourite you cheer for.',
        },
        {
          style: 'scene',
          text: 'Picture a fan holding up a glowing 推し sign at a concert, pushing their favourite into the spotlight.',
        },
      ],
      examples: [
        { ja: '推しのライブに行きたい！', en: "I want to go to my favourite's live show!" },
        { ja: '彼女の推しはあの歌手だ。', en: 'Her favourite is that singer.' },
      ],
      kanji: {
        推: [
          {
            style: 'parts',
            text: 'A hand (扌) pushes a bird (隹) toward the stage — 推 means to push, support or recommend; 推し is the one you push for.',
          },
          {
            style: 'sound',
            text: 'おす (osu) is the verb “to push”; its stem おし gives 推し. Hear “oh, push!” as you say おし.',
          },
        ],
      },
    },
  ],
  [
    '新曲',
    {
      usage:
        'Common noun for a newly released song: 新 (new) + 曲 (song). Often 新曲を出す (“release a new song”) or 新曲を聴く (“listen to the new song”).',
      mnemonics: [
        { style: 'parts', text: '新 (new) + 曲 (song/tune) = 新曲: a brand-new song.' },
        {
          style: 'sound',
          text: 'しんきょく (shinkyoku) — “shin” (new) + “kyoku” (tune) — a shiny new tune.',
        },
        {
          style: 'scene',
          text: 'Picture a fresh track dropping onto your playlist: 新曲, the new song you replay all day.',
        },
      ],
      examples: [
        { ja: '新曲がもう配信された。', en: 'The new song is already out for streaming.' },
        { ja: 'このバンドの新曲はいいね。', en: "This band's new song is great, isn't it?" },
      ],
      kanji: {
        新: [
          {
            style: 'parts',
            text: 'A tree (木) stands (立) beside an axe (斤) — freshly cut wood is 新, new.',
          },
          {
            style: 'sound',
            text: 'シン (shin) sounds like “shiny” — 新 means new, as in 新曲 (a new song).',
          },
        ],
        曲: [
          {
            style: 'parts',
            text: 'A sun (日) shines over twenty (廾) hands clapping along, while a voice says (曰) “encore!” — 曲 means a tune or melody.',
          },
          {
            style: 'sound',
            text: 'キョク (kyoku) sounds like “cue-cue”: cue the music — 曲 is a tune or piece of music.',
          },
        ],
      },
    },
  ],
  [
    '頑張る',
    {
      usage:
        'Casual verb meaning “to do one’s best” or “to persevere”. Often 頑張って！ (“Do your best!” / “Good luck!”) and 頑張ろう (“Let’s do our best”).',
      mnemonics: [
        {
          style: 'parts',
          text: '頑 (stubborn, firm) + 張る (to stretch taut): stay firm and stretched toward your goal — 頑張る means to do your best.',
        },
        {
          style: 'sound',
          text: 'がんばる (ganbaru) — “gan-bar-u” — stiffen up like a steel bar and keep going.',
        },
        {
          style: 'scene',
          text: 'Picture someone planting their feet at the starting line, fists clenched, ready to give it everything: 頑張る.',
        },
      ],
      examples: [
        { ja: '明日も頑張るぞ！', en: "I'm going to do my best tomorrow too!" },
        { ja: '試験、頑張ってね。', en: 'Good luck on your exam!' },
      ],
      kanji: {
        頑: [
          {
            style: 'parts',
            text: 'A stubborn page (頁) refuses to go back to its origin (元) — 頑 means stubborn or firm.',
          },
          {
            style: 'sound',
            text: 'ガン (gan) sounds like “gun” — imagine a stubborn gun that will not budge; 頑 means stubborn or firm.',
          },
        ],
        張: [
          {
            style: 'parts',
            text: 'A bow (弓) stretched out long (長) — 張 means to stretch or pull taut.',
          },
          {
            style: 'sound',
            text: 'はる (haru) sounds like “hurl” — hurl a bowstring and stretch it tight; 張る means to stretch.',
          },
        ],
      },
    },
  ],
  [
    'でも',
    {
      usage:
        'Casual conjunction meaning “but” or “however”, often opening a remark after a second thought. After a noun it can also mean “even” (子供でも).',
      mnemonics: [
        {
          style: 'parts',
          text: 'Hear でも in two beats: で (the て-form of だ, “being / and then”) + も (“also”) — “even so” turns into “but”.',
        },
        {
          style: 'sound',
          text: 'でも sounds like “demo” — like a demo that stops and switches direction: “but…”',
        },
        {
          style: 'scene',
          text: 'Picture someone about to agree, then pausing with a raised finger: “でも…” — the classic “but wait” word.',
        },
      ],
      examples: [
        { ja: 'でも、まだ時間があるよ。', en: "But there's still time." },
        { ja: '行きたい。でも、お金がない。', en: "I want to go. But I don't have money." },
      ],
      kanji: {},
    },
  ],
]);

function recallComponents(entry) {
  const components = Array.isArray(entry?.components) ? entry.components : [];
  return components
    .filter(
      (part) =>
        part &&
        typeof part.character === 'string' &&
        part.character &&
        part.character !== entry.character,
    )
    .map((part) => {
      const meaning = typeof part.meaning === 'string' ? part.meaning.trim() : '';
      return meaning ? `${part.character} (${meaning})` : part.character;
    });
}

function genericKanjiMnemonics(entry) {
  const character = entry.character;
  const meanings = Array.isArray(entry.meanings)
    ? entry.meanings.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const meaning = meanings.slice(0, 2).join(' / ') || 'this kanji';
  const parts = recallComponents(entry);
  const readings = [
    ...(Array.isArray(entry.on) ? entry.on : []),
    ...(Array.isArray(entry.kun) ? entry.kun : []),
  ].filter((item) => typeof item === 'string' && item.trim());
  const partsText = parts.length
    ? `Build ${character} from ${parts.join(' + ')} — picture those pieces coming together to mean “${meaning}”.`
    : `Link the shape of ${character} to a quick picture of “${meaning}”.`;
  const soundText = readings.length
    ? `Hear ${character} in its readings: ${readings.slice(0, 3).join(', ')} — say them aloud and tie the sound to “${meaning}”.`
    : `Say ${character} aloud and tie its sound to “${meaning}”.`;
  return [
    { style: 'parts', text: partsText },
    { style: 'sound', text: soundText },
  ];
}

function genericWordMnemonics({ word, surface, reading, romaji, meaning, kanjiInput }) {
  const clues = [];
  for (const entry of kanjiInput) {
    const parts = recallComponents(entry);
    const meanings = Array.isArray(entry.meanings)
      ? entry.meanings.filter((item) => typeof item === 'string' && item.trim()).slice(0, 2)
      : [];
    if (parts.length) clues.push(`${entry.character}: ${parts.join(' + ')}`);
    else if (meanings.length) clues.push(`${entry.character}: ${meanings.join(' / ')}`);
  }
  const partsText = clues.length
    ? `Break ${word} into its kanji clues — ${clues.join('; ')} — and link those pieces to “${meaning}”.`
    : `Break ${surface} into its sound chunks (${reading || surface}) and link them to “${meaning}”.`;
  const soundCue = romaji || reading || surface;
  const soundText = `Say “${soundCue}” out loud a few times and attach its rhythm to “${meaning}”.`;
  const sceneText = `Picture a bright sign with ${surface} on it and a quick scene that captures “${meaning}”.`;
  return [
    { style: 'parts', text: partsText },
    { style: 'sound', text: soundText },
    { style: 'scene', text: sceneText },
  ];
}

function genericRecallExamples({ surface, reading, meaning }) {
  const examples = [
    {
      ja: `「${surface}」という言葉を覚えた。`,
      en: `I learned the word “${surface}” — ${meaning}.`,
    },
  ];
  if (reading && reading !== surface) {
    examples.push({
      ja: `「${surface}」は「${reading}」と読みます。`,
      en: `“${surface}” is read “${reading}”.`,
    });
  }
  return examples;
}

function genericRecallUsage(partOfSpeech, meaning) {
  const kind = partOfSpeech ? partOfSpeech.toLowerCase() : 'word';
  return `A common ${kind} meaning “${meaning}”. Notice the particles and endings it takes, and whether it sounds casual or polite in a given situation.`;
}

const KNOWN_KANJI_RECALL = new Map([
  [
    '時',
    {
      usage:
        'On its own, 時 is usually read とき (“time; when”). In compounds it is often ジ, as in 時間 (じかん, time) and 時計 (とけい, clock) — watch which reading a word uses.',
      mnemonics: [
        {
          style: 'parts',
          text: '日 (sun) rises over 寺 (temple): the sun over the temple marks the time of day.',
        },
        {
          style: 'sound',
          text: 'Read it とき — it sounds like “tock”, the tick of a clock as time passes.',
        },
        {
          style: 'scene',
          text: 'A temple bell rings as the sun climbs overhead: it is time.',
        },
      ],
    },
  ],
]);

function buildKanjiRecall(data) {
  const entry = (Array.isArray(data.kanji) ? data.kanji[0] : null) || {};
  const character = typeof entry.character === 'string' && entry.character ? entry.character : data.word || '漢';
  const meanings = Array.isArray(entry.meanings)
    ? entry.meanings.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const meaning = meanings.slice(0, 2).join(' / ') || 'this kanji';
  const known = KNOWN_KANJI_RECALL.get(character);
  if (known) {
    return { ...known, examples: [], kanji: [] };
  }
  const mnemonics = genericKanjiMnemonics({ ...entry, character, meanings });
  mnemonics.push({
    style: 'scene',
    text: `Picture the shape of ${character} in a bright scene that means “${meaning}”.`,
  });
  const readings = [
    ...(Array.isArray(entry.on) ? entry.on : []),
    ...(Array.isArray(entry.kun) ? entry.kun : []),
  ].filter((item) => typeof item === 'string' && item.trim());
  const usage = `A kanji meaning “${meaning}”.${
    readings.length ? ` Its readings include ${readings.slice(0, 4).join(', ')}; notice which one a word uses.` : ''
  }`;
  return { usage, mnemonics, examples: [], kanji: [] };
}

function buildRecall(user) {
  const match = /<recall_data>\s*([\s\S]*?)\s*<\/recall_data>/.exec(user);
  let data = {};
  try {
    data = match ? JSON.parse(match[1]) : {};
  } catch {
    data = {};
  }
  if (data.mode === 'kanji') return buildKanjiRecall(data);
  const word = typeof data.word === 'string' && data.word ? data.word : 'この言葉';
  const surface = typeof data.surface === 'string' && data.surface ? data.surface : word;
  const reading = typeof data.reading === 'string' ? data.reading : '';
  const romaji = typeof data.romaji === 'string' ? data.romaji : '';
  const partOfSpeech = typeof data.partOfSpeech === 'string' ? data.partOfSpeech : '';
  const meanings = Array.isArray(data.meanings)
    ? data.meanings.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const meaning = meanings[0] || 'a useful word';
  const kanjiInput = Array.isArray(data.kanji) ? data.kanji : [];
  const seed = KNOWN_RECALL.get(word) || KNOWN_RECALL.get(surface) || null;
  const knownKanji = seed?.kanji || {};
  const kanji = kanjiInput
    .map((entry) => {
      const character = entry?.character;
      if (typeof character !== 'string' || !character) return null;
      const known = knownKanji[character];
      const mnemonics =
        Array.isArray(known) && known.length ? known.slice(0, 2) : genericKanjiMnemonics(entry);
      return { character, mnemonics };
    })
    .filter(Boolean);

  return {
    usage: seed?.usage || genericRecallUsage(partOfSpeech, meaning),
    mnemonics:
      seed?.mnemonics ||
      genericWordMnemonics({ word, surface, reading, romaji, meaning, kanjiInput }),
    examples: seed?.examples || genericRecallExamples({ surface, reading, meaning }),
    kanji,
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
