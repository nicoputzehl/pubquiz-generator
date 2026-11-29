/** Datei-Download aus dem Browser (als Objekt, damit Tests `save` ersetzen können). */
export const downloader = {
  save(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.append(a);
    a.click();
    a.remove();
    // Safari braucht die URL noch kurz nach dem Klick
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
