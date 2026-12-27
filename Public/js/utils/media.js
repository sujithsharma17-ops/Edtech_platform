import { escapeHtml, safeUrl } from "./dom.js";

export function detectVideoProvider(rawUrl = "") {
  const url = String(rawUrl).trim();
  if (!url) return "youtube";
  if (/youtu\.be|youtube\.com/i.test(url)) return "youtube";
  if (/vimeo\.com/i.test(url)) return "vimeo";
  if (/drive\.google\.com/i.test(url)) return "drive";
  return "mp4";
}

export function extractYouTubeId(url = "") {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /^[A-Za-z0-9_-]{11}$/
  ];
  for (const re of patterns) {
    const m = String(url).trim().match(re);
    if (m) return m[1] || m[0];
  }
  return "";
}

export function extractVimeoId(url = "") {
  const m = String(url).match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return m ? m[1] : "";
}

export function extractDriveId(url = "") {
  const m = String(url).match(/\/file\/d\/([A-Za-z0-9_-]+)/) || String(url).match(/[?&]id=([A-Za-z0-9_-]+)/);
  return m ? m[1] : "";
}

export function buildVideoEmbedHtml(rawUrl = "", provider = "") {
  const url = String(rawUrl || "").trim();
  if (!url) {
    return `<div class="video-placeholder"><p>No video link has been added for this lesson yet.</p></div>`;
  }
  const detected = provider || detectVideoProvider(url);

  if (detected === "youtube") {
    const id = extractYouTubeId(url);
    if (id) {
      return `<iframe src="https://www.youtube-nocookie.com/embed/${escapeHtml(id)}?rel=0&modestbranding=1" title="Course video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    }
  }

  if (detected === "vimeo") {
    const id = extractVimeoId(url);
    if (id) {
      return `<iframe src="https://player.vimeo.com/video/${escapeHtml(id)}" title="Course video" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    }
  }

  if (detected === "drive") {
    const id = extractDriveId(url);
    if (id) {
      return `<iframe src="https://drive.google.com/file/d/${escapeHtml(id)}/preview" title="Course video" allow="autoplay" allowfullscreen></iframe>`;
    }
  }

  const safe = safeUrl(url);
  if (safe) {
    return `<video controls playsinline preload="metadata" src="${escapeHtml(safe)}"></video>`;
  }
  return `<div class="video-placeholder"><p>Invalid video URL format. Use YouTube, Vimeo, Google Drive, or an HTTPS MP4 link.</p></div>`;
}

export function buildPdfEmbedUrl(rawUrl = "") {
  const url = String(rawUrl || "").trim();
  const driveId = extractDriveId(url);
  if (driveId) return `https://drive.google.com/file/d/${driveId}/preview`;
  return safeUrl(url);
}
