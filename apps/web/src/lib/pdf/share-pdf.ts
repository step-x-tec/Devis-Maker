import type { PdfSpec } from '@devispro/core';

export type PdfShareResult = 'shared' | 'downloaded' | 'cancelled';

/** Vrai si ce navigateur sait envoyer un FICHIER à une autre application (WhatsApp sur Android, par exemple). */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

async function make(spec: PdfSpec): Promise<File> {
  // pdf-lib (≈ 150 Ko) n'est chargé qu'ici, au clic : aucune page ne le paie d'avance
  const { renderPdf } = await import('./render-pdf');
  const bytes = await renderPdf(spec);
  return new File([bytes as BlobPart], spec.filename, { type: 'application/pdf' });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Enregistre le PDF sur l'appareil. */
export async function downloadPdf(spec: PdfSpec): Promise<void> {
  download(await make(spec));
}

/** Ouvre le partage du téléphone avec le fichier joint ; sans partage de fichiers, le PDF est téléchargé. */
export async function sharePdf(spec: PdfSpec): Promise<PdfShareResult> {
  const file = await make(spec);
  if (canShareFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${spec.title} ${spec.number}` });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'; // l'utilisateur a fermé la fenêtre de partage
      // autre échec (application absente, fichier refusé) : on retombe sur le téléchargement plutôt que de ne rien donner
    }
  }
  download(file);
  return 'downloaded';
}
