export async function savePhotoBlob(blob: Blob, name: string) {
  const extension = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
  const filename = `${name}.${extension}`;

  if (navigator.userActivation?.isActive !== false && navigator.canShare && window.matchMedia("(pointer: coarse)").matches) {
    const files = [new File([blob], filename, { type: blob.type })];
    if (navigator.canShare({ files })) {
      try {
        await navigator.share({ files });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        // An unavailable share sheet should not prevent a direct download.
      }
    }
  }

  // Cross-origin photo URLs cannot use the download attribute directly.
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}
