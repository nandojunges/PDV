import React, { memo } from "react";
import { ICONS } from "../domain/icons";

export function uiIconPath(src) {
  return src.replace("/Icons/", "/Icons-ui/");
}

// Pre-decode only small interface images, after the initial screen is ready.
let warmed = false;
const warmImages = [];
export function preloadProductIcons() {
  if (warmed || typeof Image === "undefined") return;
  warmed = true;
  for (const url of Object.values(ICONS)) {
    const img = new Image();
    img.decoding = "async";
    img.src = uiIconPath(url);
    warmImages.push(img);
    if (typeof img.decode === "function") img.decode().catch(() => {});
  }
}

// Keep the original image as a fallback on builds without generated thumbnails.
export default memo(function ProductIcon({ iconKey, size = 42 }) {
  const original = ICONS[iconKey];
  if (!original) return null;
  return (
    <img
      key={original}
      src={uiIconPath(original)}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size, objectFit: "contain", display: "block" }}
      loading="eager"
      decoding="async"
      onError={(event) => {
        const img = event.currentTarget;
        if (img.getAttribute("src") !== original) img.src = original;
        else img.style.visibility = "hidden";
      }}
    />
  );
});
