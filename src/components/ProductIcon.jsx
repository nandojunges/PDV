import React, { memo } from "react";
import { ICONS } from "../domain/icons";

export function uiIconPath(src) {
  return src.replace("/Icons/", "/Icons-ui/");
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
