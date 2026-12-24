import { getMessages, type ResolvedLocale } from '@/lib/i18n';
import { formatDurationMs } from '@/lib/metrics';
import type { TweetVideoMedia } from '@/lib/types';

export const VIDEO_MENU_ID = 'xm-video-menu';

function formatVideoMeta(video: TweetVideoMedia): string {
  const parts: string[] = [];
  if (video.width && video.height) {
    const shortSide = Math.min(video.width, video.height);
    if (shortSide >= 140) parts.push(`${shortSide}p`);
  }
  const dur = formatDurationMs(video.durationMs);
  if (dur) parts.push(dur);
  return parts.join(' · ');
}

function createRowDownloadIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-vm-icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M12 16.41l-5.7-5.7 1.41-1.42L11 12.59V3h2v9.59l3.29-3.3 1.41 1.42L12 16.41zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z',
  );
  svg.appendChild(path);
  return svg;
}

export class VideoPickerMenu {
  private menu: HTMLDivElement | null = null;
  private activeTrigger: HTMLElement | null = null;
  private supportsNativePopover = Object.hasOwn(HTMLElement.prototype, 'popover');

  private ensureMenu(): HTMLDivElement {
    if (this.menu && this.menu.isConnected) return this.menu;

    const existing = document.getElementById(VIDEO_MENU_ID) as HTMLDivElement | null;
    if (existing) {
      this.menu = existing;
      return existing;
    }

    const menu = document.createElement('div');
    menu.id = VIDEO_MENU_ID;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('popover', 'manual');
    document.body.appendChild(menu);
    this.menu = menu;
    return menu;
  }

  public isOpen(): boolean {
    if (!this.menu) return false;
    return this.supportsNativePopover
      ? this.menu.matches(':popover-open')
      : this.menu.classList.contains(':popover-open');
  }

  public isOpenFor(trigger: HTMLElement): boolean {
    return this.isOpen() && this.activeTrigger === trigger;
  }

  public show(
    trigger: HTMLElement,
    videos: TweetVideoMedia[],
    locale: ResolvedLocale,
    onSelect: (video: TweetVideoMedia, index: number) => void,
    onSelectAll: () => void,
  ): void {
    const t = getMessages(locale);
    const menu = this.ensureMenu();
    menu.replaceChildren();

    const header = document.createElement('div');
    header.className = 'xm-vm-header';
    header.textContent = t.downloadPickerTitle;
    menu.appendChild(header);

    videos.forEach((video, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.className = 'xm-vm-row';

      const textWrap = document.createElement('span');
      textWrap.className = 'xm-vm-text';

      const title = document.createElement('span');
      title.className = 'xm-vm-title';
      title.textContent =
        video.kind === 'animated_gif' ? t.mediaGifLabel(idx + 1) : t.mediaVideoLabel(idx + 1);

      const metaStr = formatVideoMeta(video);
      if (metaStr) {
        const meta = document.createElement('span');
        meta.className = 'xm-vm-meta';
        meta.textContent = metaStr;
        textWrap.append(title, meta);
      } else {
        textWrap.append(title);
      }

      btn.append(textWrap, createRowDownloadIcon());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hide();
        onSelect(video, idx);
      });
      menu.appendChild(btn);
    });

    if (videos.length > 1) {
      const divider = document.createElement('div');
      divider.className = 'xm-vm-divider';
      menu.appendChild(divider);

      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.setAttribute('role', 'menuitem');
      allBtn.className = 'xm-vm-row xm-vm-row--all';
      allBtn.textContent = t.downloadAll(videos.length);
      allBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hide();
        onSelectAll();
      });
      menu.appendChild(allBtn);
    }

    this.activeTrigger = trigger;

    if (this.supportsNativePopover) {
      if (!menu.matches(':popover-open')) {
        menu.showPopover();
      }
    } else {
      menu.classList.add(':popover-open');
    }

    this.position(menu, trigger);
  }

  private position(menu: HTMLDivElement, trigger: HTMLElement): void {
    const rect = trigger.getBoundingClientRect();
    const width = menu.offsetWidth || 184;
    const height = menu.offsetHeight || 140;
    const margin = 10;

    let left = rect.right - width;
    if (left < margin) left = margin;
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - width - margin;
    }

    let top = rect.top - height - 8;
    if (top < margin) {
      top = rect.bottom + 8;
    }

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(Math.max(margin, top))}px`;
  }

  public hide(): void {
    if (!this.menu || !this.isOpen()) return;
    if (this.supportsNativePopover) {
      if (this.menu.matches(':popover-open')) {
        this.menu.hidePopover();
      }
    } else {
      this.menu.classList.remove(':popover-open');
    }
    this.activeTrigger = null;
  }

  public containsTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    return Boolean(this.menu?.contains(target) || this.activeTrigger?.contains(target));
  }

  public destroy(): void {
    this.hide();
    if (this.menu) {
      this.menu.remove();
      this.menu = null;
    }
  }
}
