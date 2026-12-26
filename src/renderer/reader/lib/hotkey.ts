export function compactHotkey(accelerator: string): string {
  if (!accelerator) return '';
  return accelerator.replace(/CommandOrControl/g, 'Ctrl').replace(/Control/g, 'Ctrl').replace(/\s+/g, '');
}

export function spokenHotkey(accelerator: string): string {
  const compact = compactHotkey(accelerator);
  return compact ? compact.replace(/\+/g, ' + ') : '';
}
