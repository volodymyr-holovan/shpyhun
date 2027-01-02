/** The testers' code in the settings, and in the test version the way back (core/platform/tester.ts). */
import { useLayoutEffect, useState } from 'preact/hooks';
import { t } from '../i18n';
import { appUpdate, checkForUpdate, forgetOffer, startUpdate } from '../platform/update';
import { inTestVersion, isTesterCode, leaveTest, setWantsTest, showTesterCode, TESTER_CODE_LENGTH, testerWay, toTestPage, wantsTest } from '../platform/tester';
import { Button, Row, Sheet, toast } from '../ui/components';
import './online/code-field.css';

export function TesterSettings() {
  const [open, setOpen] = useState(false);
  const [wants, setWants] = useState(wantsTest);
  const way = testerWay();
  if (!way) return null;
  if (!inTestVersion() && !wants)
    return (
      <section class="block">
        <Row label={t('core.settings.testRow')} onClick={() => setOpen(true)} />
        <TesterSheet open={open} onClose={() => setOpen(false)} onIn={() => setWants(true)} />
      </section>
    );
  const back = () => {
    leaveTest();
    setWants(false);
    if (way === 'apk' && inTestVersion()) toast(t('core.settings.testBackLater'));
  };
  return (
    <section class="block">
      <h2 class="block__title">{t('core.settings.testTitle')}</h2>
      <p class="block__hint">{t(inTestVersion() ? 'core.settings.testHint' : 'core.settings.testSoon')}</p>
      {(wants || way === 'page') && (
        <div class="block__buttons">
          <Button onClick={back}>{t('core.settings.testBack')}</Button>
        </div>
      )}
    </section>
  );
}

function TesterSheet({ open, onClose, onIn }: { open: boolean; onClose: () => void; onIn: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<'testBad' | 'testNone' | null>(null);
  useLayoutEffect(() => {
    setCode('');
    setSaid(null);
  }, [open]);
  const whole = code.replace('-', '').length === TESTER_CODE_LENGTH;
  const go = async () => {
    if (busy || !whole) return;
    setBusy(true);
    setSaid(null);
    try {
      if (!(await isTesterCode(code))) return setSaid('testBad');
      if (testerWay() === 'page') {
        setWantsTest(true);
        if (await toTestPage()) return;
        setWantsTest(false);
        return setSaid('testNone');
      }
      setWantsTest(true);
      forgetOffer();
      onIn();
      onClose();
      // The block of updates on the same page shows how it goes.
      if ((await checkForUpdate(true)) && appUpdate.value.kind === 'available') await startUpdate();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('core.settings.testRow')}
      footer={
        <Button kind="primary" block disabled={!whole || busy} onClick={() => void go()}>
          {t('core.settings.testGo')}
        </Button>
      }
    >
      <input
        class="field online-code online-code--sheet online-code--tester"
        aria-label={t('core.settings.testRow')}
        autocomplete="off"
        autocapitalize="characters"
        autocorrect="off"
        enterKeyHint="go"
        spellcheck={false}
        placeholder="XXXXX-XXXXX"
        data-autofocus=""
        value={code}
        onInput={(e) => {
          const el = e.currentTarget as HTMLInputElement;
          const v = showTesterCode(el.value);
          setCode(v);
          setSaid(null);
          if (el.value !== v) el.value = v;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void go();
        }}
      />
      <p class="online-code__said" role="status">
        {busy ? t('core.settings.testWait') : t(said ? `core.settings.${said}` : 'core.settings.testHint')}
      </p>
    </Sheet>
  );
}
