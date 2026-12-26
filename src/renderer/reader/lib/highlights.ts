export interface HighlightMeta {
  label: string;
  color: string;
  soft: string;
}

export const HIGHLIGHT_META: Record<string, HighlightMeta> = {
  slang: { label: 'Slang', color: '#B04E70', soft: 'rgba(176, 78, 112, 0.11)' },
  idiom: { label: 'Idiom', color: '#A66A20', soft: 'rgba(166, 106, 32, 0.12)' },
  grammar: { label: 'Grammar', color: '#3F5D8F', soft: 'rgba(63, 93, 143, 0.11)' },
  culture: { label: 'Culture', color: '#4F7A5C', soft: 'rgba(79, 122, 92, 0.11)' },
  nuance: { label: 'Nuance', color: '#7B5AA6', soft: 'rgba(123, 90, 166, 0.11)' },
  keigo: { label: 'Keigo', color: '#2F7F86', soft: 'rgba(47, 127, 134, 0.11)' },
  other: { label: 'Note', color: '#756E64', soft: 'rgba(117, 110, 100, 0.11)' },
};

export function highlightMeta(type: string): HighlightMeta {
  return HIGHLIGHT_META[type] || HIGHLIGHT_META.other;
}
