"use client";

// Whether a screenshot couldn't be loaded: the scanner refuses one when too many are asked for,
// deletes them after a week, and any request can fail. The part of the report it belongs to then
// says so (words.ts, SCREENSHOT_NOT_LOADED) instead of showing a broken picture.
import { useState } from "react";

/** `image` goes on the <img> whose address is `url`; `failed` is true once that address has failed. */
export function useImageFailed(url: string | null) {
  // The address that failed, not a yes or no, so another report's screenshot starts afresh.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = url !== null && failedUrl === url;
  const image = {
    onError: () => setFailedUrl(url),
    // An example's screenshot is in the page's HTML and can fail before React listens for it.
    ref: (img: HTMLImageElement | null) => {
      if (img !== null && img.complete && img.naturalWidth === 0) setFailedUrl(url);
    },
  };
  return { failed, image };
}
