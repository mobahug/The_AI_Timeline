/** Preserve the published aspect ratio, including unusually tall portraits. */
export const thumbnailWidth = (photo: { width: number; height: number }) =>
  Math.min(photo.width, 320, Math.round(382 * photo.width / photo.height));
