import {
  convertMarkdownLists,
  matchBulletTrigger,
  matchEnterListAction,
} from '@/lib/markdown-list';

const COMPOSER_SELECTOR = '[data-testid^="tweetTextarea_"][contenteditable="true"]';

function getActiveComposer(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Node)) return null;
  const el = target instanceof HTMLElement ? target : target.parentElement;
  return el?.closest<HTMLElement>(COMPOSER_SELECTOR) ?? null;
}

function getLineContext(
  composer: HTMLElement,
): { block: HTMLElement; lineBeforeCursor: string; fullLine: string } | null {
  const sel = window.getSelection();
  if (!sel || !sel.isCollapsed || !sel.focusNode) return null;
  if (!composer.contains(sel.focusNode)) return null;

  const focusEl =
    sel.focusNode instanceof HTMLElement ? sel.focusNode : sel.focusNode.parentElement;
  const block = focusEl?.closest<HTMLElement>('[data-block="true"]') ?? composer;
  if (!composer.contains(block)) return null;

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(block);
  beforeRange.setEnd(sel.focusNode, sel.focusOffset);

  const lineBeforeCursor = beforeRange.toString().replace(/\u200b/g, '');
  const fullLine = (block.textContent ?? '').replace(/\u200b/g, '');
  return { block, lineBeforeCursor, fullLine };
}

function resolveDomPoint(root: Node, targetOffset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let consumed = 0;
  let lastText: Text | null = null;
  let node = walker.nextNode() as Text | null;

  while (node) {
    lastText = node;
    const len = node.data.length;
    if (consumed + len >= targetOffset) {
      return { node, offset: targetOffset - consumed };
    }
    consumed += len;
    node = walker.nextNode() as Text | null;
  }

  if (lastText) {
    return { node: lastText, offset: lastText.data.length };
  }
  return null;
}

function selectBeforeCursor(block: HTMLElement, count: number): boolean {
  const sel = window.getSelection();
  if (!sel || !sel.isCollapsed || !sel.focusNode) return false;

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(block);
  beforeRange.setEnd(sel.focusNode, sel.focusOffset);
  const endOffset = beforeRange.toString().length;
  const startOffset = Math.max(0, endOffset - count);

  const startPoint = resolveDomPoint(block, startOffset);
  if (!startPoint) return false;

  const replaceRange = document.createRange();
  replaceRange.setStart(startPoint.node, startPoint.offset);
  replaceRange.setEnd(sel.focusNode, sel.focusOffset);

  sel.removeAllRanges();
  sel.addRange(replaceRange);
  return true;
}

function pasteIntoDraft(composer: HTMLElement, text: string): boolean {
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  const ev = new ClipboardEvent('paste', {
    clipboardData: dt,
    bubbles: true,
    cancelable: true,
  });
  return !composer.dispatchEvent(ev);
}

function replaceBeforeCursor(
  composer: HTMLElement,
  block: HTMLElement,
  count: number,
  replacement: string,
  onDone?: () => void,
): boolean {
  if (!selectBeforeCursor(block, count)) {
    onDone?.();
    return false;
  }

  // Sync Draft.js internal SelectionState with our DOM Range before pasting/deleting
  document.dispatchEvent(new Event('selectionchange'));

  if (replacement === '') {
    window.setTimeout(() => {
      try {
        const beforeInput = new InputEvent('beforeinput', {
          inputType: 'deleteContentBackward',
          bubbles: true,
          cancelable: true,
        });
        const handled = !composer.dispatchEvent(beforeInput);
        if (!handled) {
          document.execCommand('delete', false);
        }
      } finally {
        onDone?.();
      }
    }, 0);
    return true;
  }

  window.setTimeout(() => {
    try {
      if (!pasteIntoDraft(composer, replacement)) {
        document.execCommand('insertText', false, replacement);
      }
    } finally {
      onDone?.();
    }
  }, 0);
  return true;
}

/**
 * Draft.js-safe Markdown list helper for X's post composer (opt-in, default off).
 * - Line-start `- ` or `* ` -> `• ` (both while typing and on paste)
 * - Enter continues `• ` and increments `1. ` -> `2. `; empty item exits the list
 * - Strictly skips IME composition states (isComposing / keyCode 229)
 */
export class MarkdownComposer {
  private isReplacing = false;

  constructor(private readonly isEnabled: () => boolean) {
    document.addEventListener('keydown', this.handleKeyDown, true);
    document.addEventListener('paste', this.handlePaste, true);
  }

  private readonly handlePaste = (event: ClipboardEvent): void => {
    if (!this.isEnabled() || this.isReplacing) return;
    if (event.clipboardData?.files && event.clipboardData.files.length > 0) return;

    const composer = getActiveComposer(event.target);
    if (!composer) return;

    const raw = event.clipboardData?.getData('text/plain');
    if (!raw) return;

    const converted = convertMarkdownLists(raw);
    if (converted === raw) return;

    event.preventDefault();
    event.stopPropagation();
    this.isReplacing = true;
    try {
      pasteIntoDraft(composer, converted);
    } finally {
      this.isReplacing = false;
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isEnabled() || this.isReplacing) return;
    if (event.isComposing || event.keyCode === 229) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const composer = getActiveComposer(event.target);
    if (!composer) return;

    if (event.key === ' ' && !event.shiftKey) {
      const ctx = getLineContext(composer);
      if (!ctx) return;
      const trigger = matchBulletTrigger(ctx.lineBeforeCursor);
      if (!trigger) return;

      event.preventDefault();
      event.stopPropagation();
      this.isReplacing = true;
      replaceBeforeCursor(composer, ctx.block, trigger.rawLength, trigger.replacement, () => {
        this.isReplacing = false;
      });
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      const ctx = getLineContext(composer);
      if (!ctx) return;
      const action = matchEnterListAction(ctx.lineBeforeCursor, ctx.fullLine);
      if (!action) return;

      if (action.type === 'exit') {
        event.preventDefault();
        event.stopPropagation();
        this.isReplacing = true;
        replaceBeforeCursor(composer, ctx.block, action.removeLength, '', () => {
          this.isReplacing = false;
        });
        return;
      }

      const prefix = action.prefix;
      window.setTimeout(() => {
        if (!composer.isConnected || document.activeElement !== composer) return;
        this.isReplacing = true;
        try {
          if (!pasteIntoDraft(composer, prefix)) {
            document.execCommand('insertText', false, prefix);
          }
        } finally {
          this.isReplacing = false;
        }
      }, 0);
    }
  };

  public destroy(): void {
    document.removeEventListener('keydown', this.handleKeyDown, true);
    document.removeEventListener('paste', this.handlePaste, true);
  }
}
