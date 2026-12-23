import sharp from "sharp";

// Undefined keeps the saved image, null explicitly removes it.
export async function readAvatar(form: FormData): Promise<string | null | undefined> {
  const file = form.get("avatar");
  if (!(file instanceof File) || !file.size) return form.has("removeAvatar") ? null : undefined;
  if (file.size > 5 * 1024 * 1024) throw Error("Das Profilbild darf maximal 5 MB groß sein.");

  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 30_000_000 });
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format)) throw Error();
    const avatar = await image
      .autoOrient()
      .resize(160, 160, { fit: "cover" })
      .webp({ quality: 85 })
      .toBuffer();
    return "data:image/webp;base64," + avatar.toString("base64");
  } catch {
    throw Error(
      "Bitte ein gültiges JPG-, PNG- oder WebP-Bild mit maximal 30 Megapixeln auswählen.",
    );
  }
}
