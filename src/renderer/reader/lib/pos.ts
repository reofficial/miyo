import type { PosCategory } from '@shared/types';

export interface PosMeta {
  name: string;
  color: string;
  soft: string;
}

export const POS_META: Record<PosCategory, PosMeta> = {
  noun: { name: 'Noun', color: 'var(--pos-noun-color)', soft: 'var(--pos-noun-soft)' },
  verb: { name: 'Verb', color: 'var(--pos-verb-color)', soft: 'var(--pos-verb-soft)' },
  adjective: { name: 'Adjective', color: 'var(--pos-adjective-color)', soft: 'var(--pos-adjective-soft)' },
  adverb: { name: 'Adverb', color: 'var(--pos-adverb-color)', soft: 'var(--pos-adverb-soft)' },
  particle: { name: 'Particle', color: 'var(--pos-particle-color)', soft: 'var(--pos-particle-soft)' },
  auxiliary: { name: 'Auxiliary', color: 'var(--pos-auxiliary-color)', soft: 'var(--pos-auxiliary-soft)' },
  conjunction: { name: 'Conjunction', color: 'var(--pos-conjunction-color)', soft: 'var(--pos-conjunction-soft)' },
  interjection: { name: 'Interjection', color: 'var(--pos-interjection-color)', soft: 'var(--pos-interjection-soft)' },
  determiner: { name: 'Determiner', color: 'var(--pos-determiner-color)', soft: 'var(--pos-determiner-soft)' },
  prefix: { name: 'Prefix', color: 'var(--pos-prefix-color)', soft: 'var(--pos-prefix-soft)' },
  suffix: { name: 'Suffix', color: 'var(--pos-suffix-color)', soft: 'var(--pos-suffix-soft)' },
  symbol: { name: 'Symbol', color: 'var(--pos-symbol-color)', soft: 'var(--pos-symbol-soft)' },
  whitespace: { name: 'Space', color: 'var(--pos-whitespace-color)', soft: 'var(--pos-whitespace-soft)' },
  other: { name: 'Word', color: 'var(--pos-other-color)', soft: 'var(--pos-other-soft)' },
};

export const LEGEND_ORDER: PosCategory[] = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'particle',
  'auxiliary',
  'conjunction',
  'interjection',
  'other',
];

const AI_POS_MAP: Record<string, { category: PosCategory; label: string }> = {
  noun: { category: 'noun', label: 'Noun' },
  pronoun: { category: 'noun', label: 'Pronoun' },
  verb: { category: 'verb', label: 'Verb' },
  adjective: { category: 'adjective', label: 'Adjective' },
  adverb: { category: 'adverb', label: 'Adverb' },
  particle: { category: 'particle', label: 'Particle' },
  auxiliary: { category: 'auxiliary', label: 'Auxiliary' },
  conjunction: { category: 'conjunction', label: 'Conjunction' },
  interjection: { category: 'interjection', label: 'Interjection' },
  determiner: { category: 'determiner', label: 'Determiner' },
  prefix: { category: 'prefix', label: 'Prefix' },
  suffix: { category: 'suffix', label: 'Suffix' },
  expression: { category: 'other', label: 'Expression' },
};

export function normalizeAiPos(pos: string | undefined): { category: PosCategory; label: string } | null {
  if (!pos) return null;
  return AI_POS_MAP[pos.toLowerCase()] || null;
}

export function metaForCategory(category: PosCategory): PosMeta {
  return POS_META[category] || POS_META.other;
}
