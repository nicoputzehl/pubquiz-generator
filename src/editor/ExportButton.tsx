import { useState } from 'react';
import { useStorage } from '../storage/StorageProvider';
import { t } from '../strings/de';
import { downloader } from '../transfer/download';
import { exportFileName, exportQuiz } from '../transfer/quizTransfer';

/** Lädt ein Quiz als `.zip` herunter (SPEC §2). */
export function ExportButton({ quizId, title }: { quizId: string; title: string }) {
  const storage = useStorage();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    setBusy(true);
    setFailed(false);
    try {
      downloader.save(await exportQuiz(storage, quizId), exportFileName(title || t.quiz.untitled));
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="button" onClick={run} disabled={busy} aria-label={t.transfer.exportLabel(title || t.quiz.untitled)}>
        {busy ? t.transfer.exporting : t.transfer.export}
      </button>
      {failed && (
        <span className="warning" role="alert">
          {t.transfer.exportFailed}
        </span>
      )}
    </>
  );
}
