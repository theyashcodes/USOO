export async function avatarThumbnail(file: File): Promise<string> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 4 * 1024 * 1024
  ) {
    throw Error("Choose a JPG, PNG or WebP image smaller than 4 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Image resizing is unavailable.");
    const side = Math.min(image.width, image.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      128,
      128,
    );
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    image.close();
  }
}

export async function memoryThumbnail(file: File): Promise<string> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 6 * 1024 * 1024
  ) {
    throw Error("Choose a JPG, PNG or WebP image smaller than 6 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    for (const [maxSide, quality] of [
      [360, 0.78],
      [280, 0.7],
      [200, 0.65],
    ] as const) {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw Error("Image resizing is unavailable.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= 40000) return dataUrl;
    }
    throw Error("That photo is too detailed to fit. Try another image.");
  } finally {
    image.close();
  }
}

export function untilAnnual(value: string, today = new Date()): string {
  const [, month, day] = value.split("-").map(Number);
  const midnight = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  let next = Date.UTC(today.getFullYear(), month - 1, day);
  if (next < midnight) next = Date.UTC(today.getFullYear() + 1, month - 1, day);
  const days = (next - midnight) / 86400000;
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
}
