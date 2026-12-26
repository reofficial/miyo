import type { PosCategory } from '@shared/types';

export interface PosMeta {
  name: string;
  color: string;
  soft: string;
}

export const POS_META: Record<PosCategory, PosMeta> = {
  noun: { name: 'Noun', color: '#3F5D8F', soft: 'rgba(63, 93, 143, 0.11)' },
  verb: { name: 'Verb', color: '#C1462E', soft: 'rgba(193, 70, 46, 0.10)' },
  adjective: { name: 'Adjective', color: '#B0771F', soft: 'rgba(176, 119, 31, 0.13)' },
  adverb: { name: 'Adverb', color: '#7B5AA6', soft: 'rgba(123, 90, 166, 0.11)' },
  particle: { name: 'Particle', color: '#52795A', soft: 'rgba(82, 121, 90, 0.13)' },
  auxiliary: { name: 'Auxiliary', color: '#2F8580', soft: 'rgba(47, 133, 128, 0.11)' },
  conjunction: { name: 'Conjunction', color: '#946A3D', soft: 'rgba(148, 106, 61, 0.12)' },
  interjection: { name: 'Interjection', color: '#B85778', soft: 'rgba(184, 87, 120, 0.11)' },
  determiner: { name: 'Determiner', color: '#6E695F', soft: 'rgba(110, 105, 95, 0.11)' },
  prefix: { name: 'Prefix', color: '#7D7466', soft: 'rgba(125, 116, 102, 0.11)' },
  suffix: { name: 'Suffix', color: '#7D7466', soft: 'rgba(125, 116, 102, 0.11)' },
  symbol: { name: 'Symbol', color: '#9A9184', soft: 'rgba(154, 145, 132, 0.10)' },
  whitespace: { name: 'Space', color: '#9A9184', soft: 'rgba(154, 145, 132, 0.10)' },
  other: { name: 'Word', color: '#756E64', soft: 'rgba(117, 110, 100, 0.11)' },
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
