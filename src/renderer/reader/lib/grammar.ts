import type { PosCategory, Token } from '@shared/types';

export interface GrammarNote {
  kind: 'particle' | 'auxiliary';
  title: string;
  /** One-line function shown in the hover card. */
  summary: string;
  /** Added detail, contrasts and usage tips. */
  detail: string;
}

const P = (title: string, summary: string, detail: string): GrammarNote => ({
  kind: 'particle',
  title,
  summary,
  detail,
});

const A = (title: string, summary: string, detail: string): GrammarNote => ({
  kind: 'auxiliary',
  title,
  summary,
  detail,
});

export const PARTICLE_NOTES: Record<string, GrammarNote> = {
  は: P(
    'Topic marker',
    'Puts the word before it in the spotlight as the topic — “as for X…”.',
    'は is read “wa” as a particle. It sets the topic or draws a contrast. が marks the grammatical subject and often introduces new information; は often contrasts or refers to something already known.',
  ),
  が: P(
    'Subject marker',
    'Marks the grammatical subject — often new, emphasized, or simply “the thing that does/is”.',
    'With verbs like ある, わかる, 出る, and with adjectives, が often marks what is doing or feeling something (e.g., 元気が出た). It can also join clauses with “but”.',
  ),
  を: P(
    'Direct object marker',
    'Marks the thing the action is done to. Read “o” as a particle.',
    'を points to the direct object (本を読む) or a path through space (公園を歩く). Very casual speech sometimes drops it.',
  ),
  に: P(
    'Target, time & recipient marker',
    'Points to a destination, a specific time, a recipient, or a purpose.',
    'に marks where something ends up (駅に行く), a point in time (三時に), who receives something (友達に), or a purpose with a verb (買いに行く). Compare で, which marks where an action happens.',
  ),
  で: P(
    'Place of action, means or cause',
    'Marks where an action happens, the tool/means used, or a cause.',
    'で marks the setting of an action (カフェで待つ), a method or tool (バスで行く), a cause (風邪で休む), or a material (木で作る). Compare に for destination/time.',
  ),
  と: P(
    'And / with / quotation',
    'Joins nouns (“and”), marks who you do something with, or quotes what is said/thought.',
    'と joins nouns exhaustively (パンと牛乳), marks a companion (友達と行く), or quotes speech/thought before verbs like 言う, 思う, 聞く. With verbs it can also mean “if/when” (春になると…).',
  ),
  も: P(
    'Also / too / even',
    'Adds “also”, “too”, or “even” — and often replaces は, が or を.',
    'も includes something in addition to what was already mentioned. With a question word + negative it means “no one / nothing” (誰もいない). It can also express strong emotion (三時間も待った).',
  ),
  の: P(
    'Possession & linking particle',
    'Links two nouns (“X’s Y”, “Y of X”) or attaches a phrase to a noun.',
    'の connects nouns (駅前のカフェ), explains or describes (日本語の先生), or turns a phrase into a noun (食べるのが好き). At sentence end it can sound explanatory or soft (行くの？).',
  ),
  へ: P(
    'Direction marker',
    'Marks the direction you are heading towards. Read “e” as a particle.',
    'へ focuses on direction rather than a specific destination (日本へ行く). It is often interchangeable with に, but sounds a little more literary or travel-oriented.',
  ),
  から: P(
    'From / since / because',
    'Marks a starting point (“from”) or a reason (“because”).',
    'から marks a place/time/person of origin (駅から), the start of an action (朝から), or a reason. Before a reason, から sounds more subjective than ので and is common in casual speech.',
  ),
  まで: P(
    'Until / as far as',
    'Marks the endpoint of a place or time — “up to”, “until”.',
    'まで is the partner of から (駅から家まで). With a verb it can mean “even to the extent of” (笑うまで). までに means “by (a deadline)”.',
  ),
  より: P(
    'Than / from (formal)',
    'Marks a comparison (“than”) or a formal starting point (“from”).',
    'より marks the standard of comparison (思ったより) and appears in formal writing for “from”. In casual speech, のほうが…より is common.',
  ),
  や: P(
    'And (among others)',
    'Lists nouns as examples — “A and B, among other things”.',
    'や gives a non-exhaustive list (パンや卵を買う), implying there may be more. For a complete list, use と.',
  ),
  か: P(
    'Question marker / or',
    'Turns a statement into a question, or offers a choice (“or”).',
    'At sentence end, か makes a question (even without a question mark). Between nouns or clauses it means “or” (コーヒーか紅茶). With question words it can make an indefinite (誰か = someone).',
  ),
  ね: P(
    'Confirmation & shared feeling',
    'Seeks agreement or softens a statement — like “right?”, “isn’t it?”, or “huh”.',
    'ね invites the listener to agree or share the feeling. It makes an observation sound warmer and more conversational (いい天気ですね).',
  ),
  よ: P(
    'Emphasis & informing',
    'Adds emphasis or tells the listener something they may not know — “you know”, “I’m telling you”.',
    'よ pushes information toward the listener and can sound reassuring, insistent, or gently warning depending on tone. ね seeks agreement; よ gives information.',
  ),
  な: P(
    'Prohibition / softener / na-adjective',
    'After a verb it can forbid (“don’t”); at sentence end it softens a feeling; after a na-adjective stem it links to a noun.',
    'Casual and often masculine: 行くな = “don’t go”. At sentence end, な can sound like a quiet, emotional “huh” or “I wonder” (いいな). After a na-adjective stem, な links to a noun (静かな部屋).',
  ),
  ぞ: P(
    'Strong emphasis (casual)',
    'A punchy sentence-ending particle: “I’m telling you!”, “for real!”',
    'ぞ adds strong, often masculine or rough emphasis, especially in games, anime and casual speech. It can sound threatening, determined or excited (行くぞ！).',
  ),
  ぜ: P(
    'Casual emphasis',
    'A masculine/rough sentence-ending particle that adds swagger or friendly push.',
    'ぜ adds emphasis in a casual, often masculine way (行こうぜ！). It is softer and friendlier than ぞ in many contexts.',
  ),
  わ: P(
    'Soft sentence-ending emphasis',
    'Adds a gentle, often feminine or Kansai-style emphasis.',
    'In standard Tokyo speech わ softens a statement or adds quiet emotion (うれしいわ). In Kansai dialect わ can be a neutral sentence ender used regardless of gender.',
  ),
  さ: P(
    'Casual emphasis / filler',
    'A light, casual sentence-ending particle, or a filler like “you know”.',
    'さ makes a statement sound casual and matter-of-fact (大丈夫さ). It can also fill a pause or soften a question (どこ行くのさ？).',
  ),
  って: P(
    'Casual quotation / topic marker',
    'A casual と: it quotes speech or thought, or brings something up as a topic — “they say…”, “speaking of…”.',
    'って is very common in conversation, manga and games (行くって言った). It can also mean “I heard that…” or “someone said…”.',
  ),
  とか: P(
    'And such / or something',
    'Lists things vaguely or softens a suggestion — “or something like that”.',
    'とか makes a list sound casual and incomplete (寿司とか食べたい). It can also turn a phrase into a casual noun (“reading”, “studying” — 読書とか).',
  ),
  だけ: P(
    'Only / just',
    'Limits something to a single thing — “only”, “just”.',
    'だけ marks a limit (一つだけ). With a verb it can mean “as much as” or “just” (見るだけ). だけ focuses on the limit itself; しか needs a negative verb.',
  ),
  しか: P(
    'Only (with a negative)',
    '“Nothing but…” — must be paired with a negative verb.',
    'しか always comes with a negative ending and feels more exclusive than だけ: 水しかない = “there is nothing but water”.',
  ),
  ばかり: P(
    'Only / nothing but',
    'Suggests something happens too much or keeps happening — “always”, “nothing but”.',
    'ばかり often carries a hint of complaint or excess (ゲームばかりしている). After a past-tense verb it can mean “just did” (食べたばかり).',
  ),
  など: P(
    'Etc. / and so on',
    'Marks examples or softens a statement — “such as”, “and so on”.',
    'など is more formal than とか. It can also make a statement sound humble or dismissive (私などには…).',
  ),
  くらい: P(
    'Approximately / to the extent',
    'Shows an approximate amount or how far something goes — “about”, “enough to”.',
    'くらい (or ぐらい) marks an approximate quantity (十分くらい) or the extent of a state/action (泣きたいくらい).',
  ),
  ぐらい: P(
    'Approximately / to the extent',
    'Shows an approximate amount or extent — “about”, “enough to”.',
    'ぐらい is a more colloquial variant of くらい. Both can mean “at least” when paired with a negative (挨拶ぐらいしなさい).',
  ),
  ほど: P(
    'To the extent / about',
    'Marks the degree or extent of something — “so … that”, “about”.',
    'ほど shows extent (死ぬほど疲れた) or an approximate amount. With a negative, ほど…ない means “not as … as”.',
  ),
  こそ: P(
    'Precisely / emphasis',
    'Puts a spotlight on the preceding word — “this is the one”, “precisely”.',
    'こそ emphasizes a topic strongly (今日こそ). In set phrases it adds determination or contrast (こちらこそ = “likewise / the pleasure is mine”).',
  ),
  さえ: P(
    'Even',
    '“Even” — often with a conditional, “if only”.',
    'さえ marks an extreme example (子供さえわかる). With ば it means “if only” (時間さえあれば).',
  ),
  でも: P(
    'Even / or something',
    '“Even” after a noun, or “or something” to soften a suggestion.',
    'でも marks an extreme example (子供でもわかる) or makes a casual suggestion (お茶でも飲む？). At the start of a sentence it can also mean “but”.',
  ),
  のに: P(
    'Although / even though',
    'Contrasts an expectation with reality, often with surprise or frustration.',
    'のに connects clauses like “even though …”. It often carries emotion (一生懸命勉強したのに…). It is different from ので (“because”).',
  ),
  ので: P(
    'Because / since',
    'Gives a reason in a softer, more objective way than から.',
    'ので sounds polite and gentle, and is common in explanations and apologies (雨なので行きません). In casual speech it shortens to んで.',
  ),
  けど: P(
    'But / although (casual)',
    'A casual “but” or “although” that joins clauses or softens a statement.',
    'けど is the casual form of けれど/けれども. At sentence end it often trails off to soften a request or opinion (ちょっと高いけど…).',
  ),
  けれど: P(
    'But / although',
    'A slightly more formal “but” or “although”.',
    'けれど joins contrasting clauses. At sentence end it often softens a statement or request (失礼しますけれど…).',
  ),
  けれども: P(
    'But / although (formal)',
    'A formal “but” or “although”.',
    'けれども is more written/formal than けど. It can also open a sentence with “however”.',
  ),
  ながら: P(
    'While / although',
    'Marks two actions happening at the same time (“while”), or a contrast (“although”).',
    'ながら attaches to a verb stem: 音楽を聴きながら勉強する = “study while listening to music”. It can also mean “although” in formal phrasing (知りながら…).',
  ),
  たり: P(
    'Doing things like… / sometimes',
    'Pairs with another たり to list representative actions or states.',
    'V-たり V-たりする lists examples rather than everything (映画を見たり、ゲームをしたりする). It can also mean “sometimes” with a single たり (忘れたりする).',
  ),
  だり: P(
    'Doing things like…',
    'The voiced form of たり, used after verbs like 読む → 読んだり.',
    'だり works exactly like たり; it appears after verbs whose て-form ends in で (読んで → 読んだり, 遊んで → 遊んだり).',
  ),
  ても: P(
    'Even if / even though',
    'Makes a concessive clause — “even if”, “no matter how”.',
    'ても attaches to a verb/adjective て-form (行っても). With question words + ても it means “no matter …” (何をしても). In casual speech it often becomes たって or だって.',
  ),
  し: P(
    'And (listing reasons)',
    'Lists two or more reasons or qualities — “not only … but also …”.',
    'し often implies “and besides” (疲れたし、お腹も空いた). A sentence ending in し can trail off, suggesting there are more unstated reasons.',
  ),
  ば: P(
    'If (conditional)',
    'A conditional form — “if”, “whenever”.',
    'ば attaches to the conditional form of verbs/adjectives (行けば). It tends to sound hypothetical or general. With a question word + ば it means “whenever” (何時に行けばいい？).',
  ),
  なら: P(
    'If (given that) / as for',
    '“If we’re talking about X…”, “if that’s the case…”.',
    'なら bases a condition on something just said or assumed (行くなら). It often means “in that case” and is common in casual advice.',
  ),
  じゃ: P(
    'Casual では / then',
    'A casual contraction of では — “then”, “well then”, or “isn’t”.',
    'じゃ is very common in speech (じゃあ、行こう). As a copula contraction, じゃない = ではない (“isn’t”).',
  ),
  て: P(
    'Te-form connector',
    'Links actions or clauses — sequence, reason, manner, or a soft request.',
    'The て-form connects verbs/adjectives: 起きて顔を洗う (“get up and wash”), 疲れて休む (“rest because tired”), 待って (“wait”). Its meaning depends on context.',
  ),
};

// When the same surface exists for both particles and auxiliaries, keep the
// surface keys that behave differently from their dictionary form.
export const AUX_SURFACE_NOTES: Record<string, GrammarNote> = {
  たら: A(
    'Conditional たら',
    '“If” or “when” — a very common conditional ending.',
    'たら attaches to the past-tense form (食べたら, 行ったら). It often means “when/after” for a completed action or “if” for a hypothetical (時間があったら行く).',
  ),
  たり: A(
    'Doing things like…',
    'Lists representative actions; pairs with another たり + する.',
    'たり attaches to the past-tense form (読んだり). It often appears as 〜たり〜たりする and implies there are other actions too.',
  ),
  だり: A(
    'Doing things like…',
    'The voiced form of たり after verbs whose て-form ends in で.',
    'Examples: 読んだり (読む), 遊んだり (遊ぶ). It works exactly like たり.',
  ),
  なけれ: A(
    'Negative ば-form (ない → なければ)',
    'Part of なければ — “if not”, “must”.',
    'なければならない = “must / have to”; なければいけない = “must not / can’t”. In casual speech the whole thing often becomes なきゃ or なくちゃ.',
  ),
  なきゃ: A(
    'Casual contraction of なければ',
    '“Have to” or “must” in casual speech.',
    'なきゃ is short for なければ (ならない / いけない): 行かなきゃ = “I have to go”. At sentence end it can trail off as “I’d better…”.',
  ),
  なくちゃ: A(
    'Casual contraction of なくては',
    '“Have to” or “must” in casual speech.',
    'なくちゃ is short for なくては (いけない): 食べなくちゃ = “I have to eat”. It is warm and conversational.',
  ),
};

export const AUX_NOTES: Record<string, GrammarNote> = {
  た: A(
    'Past / perfect',
    'Marks a past action or a completed state — “did”, “was”.',
    'た attaches to the past form (食べた, 行った). It is also used for discovery or realization (あった！ = “there it is!”) and for polite requests with たら.',
  ),
  だ: A(
    'Plain copula',
    'The plain “is / am / are” ending after nouns and na-adjectives.',
    'だ makes a statement casual and plain (学生だ). Its て-form is で (静かで便利), its negative is じゃない / ではない, and its past is だった. In casual sentences it is often dropped entirely, especially after adjectives.',
  ),
  です: A(
    'Polite copula',
    'The polite “is / am / are” ending after nouns and na-adjectives.',
    'です makes a statement polite (学生です). It often follows an adjective for politeness too (おいしいです). Its negative is ではありません / じゃないです, and its past is でした.',
  ),
  ます: A(
    'Polite verb ending',
    'Makes a verb polite — the neutral “masu” form used with strangers and in formal settings.',
    'ます attaches to the verb stem (食べます, 行きます). Related forms: ません (negative), ました (past), ませんでした (past negative), ましょう (let’s / probably).',
  ),
  ない: A(
    'Negative',
    'Makes a verb or adjective negative — “not”, “don’t”.',
    'ない attaches to the negative stem (食べない, 行かない). In casual speech ないです / ないんだ are common; for ある the negative is ない (not あらない).',
  ),
  ぬ: A(
    'Negative (literary)',
    'A formal or literary “not” ending, still heard in set phrases.',
    'ぬ attaches like ない (知らぬ, 言わぬ). 〜ねばならない (“must”) and 〜ぬうちに (“before …”) are common set patterns.',
  ),
  ず: A(
    'Negative (formal)',
    'A formal/written “without doing” or “not”.',
    'ず attaches to the negative stem (食べず, 行かず). 〜ずに = “without doing”; ずとも = “even without”.',
  ),
  たい: A(
    'Desire (want to)',
    'Expresses the speaker’s wish to do something — “want to”.',
    'たい attaches to the verb stem (食べたい, 行きたい) and conjugates like an i-adjective (食べたくない, 食べたかった). It usually describes the speaker’s own desire; for others, たがる is often used.',
  ),
  たがる: A(
    'Third-person desire',
    'Shows that someone else wants to do something — “(they) want to”.',
    'たがる attaches to the verb stem (行きたがる) and describes another person’s visible desire. たがっている is common for “is wanting / is eager to”.',
  ),
  れる: A(
    'Passive / potential / honorific',
    'One ending, several jobs: passive (“is done to”), potential (“can”), honorific, or spontaneous.',
    'For godan verbs ending in う: 書かれる. Context decides: 先生に褒められた (passive), この魚は食べれる (potential, casual), 先生が来られる (honorific).',
  ),
  られる: A(
    'Passive / potential / honorific / spontaneous',
    'The all-purpose -rareru ending for ichidan verbs and 来る/する.',
    'られる can be passive (食べられる = “is eaten”), potential (食べられる = “can eat”), honorific (来られる), or spontaneous (思い出される). In casual speech the potential is often shortened to ら抜き (食べれる).',
  ),
  せる: A(
    'Causative (“make/let do”)',
    'Shows that someone causes or allows another to do something.',
    'For godan verbs: 行かせる = “make/let someone go”. With て-form + あげる/もらう it becomes a favor (“let someone do”).',
  ),
  させる: A(
    'Causative (“make/let do”)',
    'The causative ending for ichidan verbs and する/来る.',
    '食べさせる = “make/let someone eat”; させる = “make/let someone do”. Combined with られる (させられる) it becomes causative-passive: “be made to do”.',
  ),
  う: A(
    'Volitional (“let’s / I will”)',
    'The plain volitional ending — “let’s”, “I’ll”, or “probably”.',
    'For godan verbs: 行こう = “let’s go / I’ll go”. With と思う it expresses intention (行こうと思う). It can also express conjecture (雨が降ろう = “it will probably rain”).',
  ),
  よう: A(
    'Volitional / “seems” / “in order to”',
    'A multi-purpose ending: volitional (“let’s”), appearance (“seems”), or purpose (“so that”).',
    'Volitional: 食べよう (“let’s eat”), ようと思う (“I think I’ll…”). Appearance: ようだ / みたい (“seems like”). Purpose: 忘れないように (“so that I don’t forget”).',
  ),
  そう: A(
    'Looks like / hearsay',
    'Two different “seems”: appearance from what you see, or hearsay from what you heard.',
    'Appearance: verb stem + そう (雨が降りそう = “looks like it will rain”); hearsay: plain form + そう (雨が降るそう = “I hear it will rain”). For adjectives the two forms differ (おいしそう vs おいしいそう).',
  ),
  らしい: A(
    'Seems / typical of',
    'Shows inference from evidence or hearsay — “apparently”, “seems”, or “very much like”.',
    '雨らしい = “apparently it’s rain” / “seems like rain”. After a noun it can mean “typical of” (彼らしい = “just like him”).',
  ),
  みたい: A(
    'Casual “like / seems”',
    'A casual ようだ: “like”, “as if”, or “seems”.',
    '子供みたい = “like a child”; 行ったみたい = “seems they went”. It is very common in conversation, manga and games.',
  ),
  べき: A(
    'Should / ought to',
    'Marks something that is right or expected to be done — “should”.',
    '行くべき = “should go”. べきだ is strong and often moral or logical; べきではない = “should not”. In casual speech べき can feel stiff.',
  ),
  まい: A(
    'Negative volition / conjecture',
    'A literary “won’t” or “probably not”.',
    '行くまい = “I won’t go / I doubt I’ll go”. It appears in formal writing, older speech, and dramatic game/anime dialogue.',
  ),
};

type GrammarToken = Pick<Token, 'category' | 'surface' | 'base'> & { pos?: PosCategory };

export function lookupGrammar(token: GrammarToken): GrammarNote | null {
  const pos = token.pos ?? token.category;
  const surface = token.surface ?? '';
  const base = token.base && token.base !== '*' ? token.base : surface;
  if (pos === 'particle') {
    return (
      PARTICLE_NOTES[surface] ||
      PARTICLE_NOTES[base] || {
        kind: 'particle',
        title: 'Particle',
        summary: 'A particle that shows how this word relates to the rest of the sentence.',
        detail: 'Particles carry a lot of the grammar in Japanese. Click the sentence to see how Sensei explains it in context.',
      }
    );
  }
  if (pos === 'auxiliary') {
    return (
      AUX_SURFACE_NOTES[surface] ||
      AUX_NOTES[base] ||
      AUX_NOTES[surface] || {
        kind: 'auxiliary',
        title: 'Auxiliary',
        summary: 'An ending that adds grammar such as tense, negation, politeness or nuance.',
        detail: 'Auxiliaries attach to the word before them and change its meaning. Click the sentence for a contextual breakdown.',
      }
    );
  }
  return null;
}
