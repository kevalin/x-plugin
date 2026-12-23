import {
  XPLUGIN_DOWNLOAD_VIDEO_MSG,
  type DownloadVideoRequest,
  type DownloadVideoResponse,
} from '@/lib/types';

function isAllowedVideoUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'video.twimg.com' || parsed.hostname.endsWith('.twimg.com'))
    );
  } catch {
    return false;
  }
}

function sanitizeFilename(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned.endsWith('.mp4') ? cleaned : `${cleaned || 'x-video'}.mp4`;
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const req = message as Partial<DownloadVideoRequest> | null;
    if (!req || req.type !== XPLUGIN_DOWNLOAD_VIDEO_MSG) return undefined;

    if (typeof req.url !== 'string' || !isAllowedVideoUrl(req.url)) {
      const res: DownloadVideoResponse = { ok: false, error: 'Unsupported video URL' };
      sendResponse(res);
      return false;
    }

    const filename = sanitizeFilename(typeof req.filename === 'string' ? req.filename : 'x-video.mp4');

    void browser.downloads
      .download({ url: req.url, filename, saveAs: false })
      .then((downloadId) => {
        const res: DownloadVideoResponse = { ok: true, downloadId };
        sendResponse(res);
      })
      .catch((err: unknown) => {
        const res: DownloadVideoResponse = {
          ok: false,
          error: err instanceof Error ? err.message : 'Download failed',
        };
        sendResponse(res);
      });

    return true;
  });
});
