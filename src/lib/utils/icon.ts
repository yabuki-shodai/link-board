const MAX_UPLOAD = 2 * 1024 * 1024;
export const MAX_ICON_LENGTH = 32768;

export async function resizeIcon(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("PNG・JPEG・WebP形式の画像を選択してください。");
  if (file.size > MAX_UPLOAD) throw new Error("画像は2MB以内にしてください。");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("画像を読み込めませんでした。"); });
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 16_000_000) throw new Error("画像の縦横サイズが大きすぎます。1600万画素以内にしてください。");
    const canvas = document.createElement("canvas");
    canvas.width = 64; canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザでは画像を変換できません。");
    const scale = Math.min(64 / bitmap.width, 64 / bitmap.height);
    const width = bitmap.width * scale, height = bitmap.height * scale;
    context.drawImage(bitmap, (64 - width) / 2, (64 - height) / 2, width, height);
    const result = canvas.toDataURL("image/png");
    if (result.length > MAX_ICON_LENGTH) throw new Error("変換後の画像サイズが上限を超えました。別の画像を選択してください。");
    return result;
  } finally { bitmap.close(); }
}
