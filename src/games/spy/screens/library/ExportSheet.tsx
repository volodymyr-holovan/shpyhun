/**
 * «Поділитися» / «Експорт ваших модулів» — messenger text ("# Назва / > опис") or a JSON file.
 *
 * Class names introduced here (for the stylist):
 *   exp              – sheet body wrapper
 *   exp__actions     – stack of the share / copy / save buttons
 *   exp__label       – caption above the preview
 *   exp__preview     – <pre> with the first lines of the exported text (user text, wraps)
 *   exp__more        – "і ще 20 рядків" under the preview
 *   exp__hint        – small explanation (format, how to import on the other phone)
 *   exp__manual      – read-only textarea with the full text, shown when copying failed
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { exportJSON, exportText, fileNameFor, type ModuleData } from '../../logic/modules';
import { countLabel } from '../../../../core/logic/text';
import { canShare, copyText, saveFile, shareText } from '../../../../core/platform/platform';
import { Button, Sheet, toast } from '../../../../core/ui/components';

const LINE_FORMS = ['рядок', 'рядки', 'рядків'] as const;
const PREVIEW_LINES = 12;

export function ExportSheet({ modules, onClose }: { modules: readonly ModuleData[]; onClose: () => void }) {
  const one = modules.length === 1 ? modules[0] : undefined;
  // Text ("# Назва / > опис / локації") for messengers, JSON for the file; both import back.
  const text = useMemo(() => exportText(modules), [modules]);
  const json = useMemo(() => exportJSON(modules), [modules]);
  const title = one ? one.name : 'Ваші модулі';
  const fileName = fileNameFor(one ? one.name : 'мої модулі');

  const [manual, setManual] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const manualRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (manual) manualRef.current?.select();
  }, [manual]);

  const share = () => {
    // No await before this call: Safari drops the tap's user activation otherwise.
    void shareText(title, text).then((r) => {
      if (!alive.current) return;
      if (r === 'shared') onClose();
      else if (r === 'copied') toast('Поділитися не вийшло, тож ми скопіювали текст — вставте його в месенджер.');
      else if (r === 'failed') {
        setManual(true);
        toast('Не вдалося поділитися. Скопіюйте текст вручну.');
      }
    });
  };

  const copy = () => {
    void copyText(text).then((ok) => {
      if (!alive.current) return;
      if (ok) toast('Текст скопійовано.');
      else {
        setManual(true);
        toast('Не вдалося скопіювати. Виділіть текст нижче й скопіюйте вручну.');
      }
    });
  };

  const save = () => {
    void saveFile(fileName, json).then((r) => {
      if (r === 'saved') toast('Файл збережено.');
      else if (r === 'failed') toast('Не вдалося зберегти файл.');
    });
  };

  const lines = text.split('\n');
  const rest = lines.length - PREVIEW_LINES;

  return (
    <Sheet open onClose={onClose} title={one ? 'Поділитися модулем' : 'Експорт модулів'}>
      <div class="exp">
        <div class="exp__actions">
          {canShare() && (
            <Button kind="primary" block icon="share" onClick={share}>
              Поділитися текстом
            </Button>
          )}
          <Button kind={canShare() ? 'secondary' : 'primary'} block icon="copy" onClick={copy}>
            Скопіювати текст
          </Button>
          <Button kind="secondary" block icon="download" onClick={save}>
            Зберегти файл
          </Button>
        </div>
        <p class="exp__hint">
          {one ? 'Текст' : 'Текст з усіма модулями'} можна надіслати в месенджер, а файл — зберегти. На іншому телефоні: «Модулі» → «Імпорт».
        </p>

        {manual ? (
          <textarea class="exp__manual" ref={manualRef} readOnly rows={8} value={text} dir="auto" aria-label="Текст для копіювання" onFocus={(e) => e.currentTarget.select()} />
        ) : (
          <>
            <p class="exp__label">Попередній перегляд</p>
            <pre class="exp__preview" dir="auto">
              {lines.slice(0, PREVIEW_LINES).join('\n')}
            </pre>
            {rest > 0 && <p class="exp__more">і ще {countLabel(rest, LINE_FORMS)}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
