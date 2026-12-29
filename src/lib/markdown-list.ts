export interface BulletTriggerMatch {
  rawLength: number;
  replacement: string;
}

export type EnterListAction =
  | { type: 'continue'; prefix: string }
  | { type: 'exit'; removeLength: number };

/**
 * Replaces line-start `- ` or `* ` bullets (with optional indent) with `• ` when pasting.
 */
export function convertMarkdownLists(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^(\s*)[-*]\s+/, '$1• '))
    .join('\n');
}

/**
 * Matches `-` or `*` at line start (with optional indent) right as the user presses Space.
 */
export function matchBulletTrigger(lineBeforeCursor: string): BulletTriggerMatch | null {
  const m = /^(\s*)([-*])$/.exec(lineBeforeCursor);
  if (!m) return null;
  const indent = m[1] ?? '';
  return {
    rawLength: m[0].length,
    replacement: `${indent}• `,
  };
}

/**
 * Computes Enter behavior inside a bullet (`• `) or numbered (`1. `) list line.
 * Returns `{ type: 'exit' }` when the current list item has no content left.
 */
export function matchEnterListAction(
  lineBeforeCursor: string,
  fullLine: string,
): EnterListAction | null {
  const bulletMatch = /^(\s*)•(\s?)(.*)$/.exec(fullLine);
  if (bulletMatch) {
    const indent = bulletMatch[1] ?? '';
    const space = bulletMatch[2] ?? '';
    const content = (bulletMatch[3] ?? '').trim();
    const prefixLen = indent.length + 1 + space.length;

    if (lineBeforeCursor.length < prefixLen) return null;
    if (content.length === 0) {
      return { type: 'exit', removeLength: lineBeforeCursor.length };
    }
    return { type: 'continue', prefix: `${indent}• ` };
  }

  const orderedMatch = /^(\s*)(\d+)\.(\s+)(.*)$/.exec(fullLine);
  if (orderedMatch) {
    const indent = orderedMatch[1] ?? '';
    const numStr = orderedMatch[2] ?? '1';
    const space = orderedMatch[3] ?? ' ';
    const content = (orderedMatch[4] ?? '').trim();
    const num = Number.parseInt(numStr, 10);
    if (!Number.isFinite(num) || num < 0 || num > 999) return null;

    const prefixLen = indent.length + numStr.length + 1 + space.length;
    if (lineBeforeCursor.length < prefixLen) return null;
    if (content.length === 0) {
      return { type: 'exit', removeLength: lineBeforeCursor.length };
    }
    return { type: 'continue', prefix: `${indent}${num + 1}. ` };
  }

  return null;
}
