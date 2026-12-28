/**
 * The two kinds of work, the same on one phone and in a room: words to draw, and a drawing to put into
 * words. What stands in the band and what the big button does is the caller's.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { IconButton, toast } from '../../../core/ui/components';
import { Icon } from '../../../core/ui/icons';
import { haptic } from '../../../core/ui/device';
import { useKeyboardRoom } from '../../../core/ui/keyboard';
import type { Points } from '../../../core/logic/line';
import { t } from '../../../core/i18n';
import { SAY_MAX } from '../logic/chain';
import { addStroke, isFull, undoStroke, widthOf } from '../logic/sketch';
import { colourOf, Easel, Sketch, Slip, type Tool } from './Paper';

interface WorkProps {
  band: ComponentChildren;
  /** The time is up: what is there stays as it is. */
  locked?: boolean;
  /** «Передати» or «Готово». */
  action: ComponentChildren;
}

export function DrawWork({ band, words, code, onCode, onSwap, armAt, locked, action }: WorkProps & { words: string; code: string; onCode: (code: string) => void; /** Another task; only the first player may ask for one, and only before the first line. */ onSwap?: () => void; armAt: number }) {
  const [tool, setTool] = useState<Tool>({ pen: 0, wide: false });
  const stroke = (raw: Points) => {
    const next = addStroke(code, tool.pen, tool.wide, raw);
    if (next === code) toast(t('telephone.turn.full'));
    else onCode(next);
  };
  // Said once, when the last line that fits has been drawn.
  const full = isFull(code);
  useEffect(() => {
    if (full && !locked) toast(t('telephone.turn.full'));
  }, [full]);
  return (
    <div class="play tel tel--draw">
      {band}
      <Slip text={words}>
        {onSwap && <IconButton icon="dice" label={t('telephone.turn.swap')} class={code ? 'tel-swap is-gone' : 'tel-swap'} disabled={!!code} onClick={onSwap} />}
      </Slip>
      <div class="tel__stage">
        <Easel code={code} tool={tool} onTool={setTool} onStroke={stroke} armAt={armAt} locked={locked} />
        {!code && !locked && <p class="tel__hint">{t('telephone.turn.hint')}</p>}
      </div>
      <div class="dock tel__dock">
        <button
          type="button"
          class="btn btn--secondary tel-undo"
          aria-label={t('telephone.turn.undo')}
          disabled={!code || locked}
          onClick={() => {
            haptic(8);
            onCode(undoStroke(code));
          }}
        >
          <Icon name="undo" size={28} />
        </button>
        <button type="button" class="btn tel-width" aria-label={t(tool.wide ? 'telephone.turn.thick' : 'telephone.turn.thin')} disabled={locked} onClick={() => setTool({ ...tool, wide: !tool.wide })}>
          {/* As wide as it is on the sheet, and on the same paper. */}
          <svg viewBox="0 0 160 160" aria-hidden="true">
            <path d="M34 112C52 40 78 62 82 84S112 122 128 50" fill="none" stroke={tool.pen > 5 ? '#e8788a' : colourOf(tool.pen)} stroke-width={Math.min(widthOf(tool.pen, tool.wide), 60)} stroke-linecap="round" />
          </svg>
        </button>
        {action}
      </div>
    </div>
  );
}

export function SayWork({ band, code, text, onText, locked, action }: WorkProps & { /** The drawing. */ code: string; text: string; onText: (text: string) => void }) {
  const page = useRef<HTMLDivElement>(null);
  useKeyboardRoom(page);
  return (
    <div class="play tel tel--say" ref={page}>
      {band}
      <div class="tel__stage">
        <Sketch code={code} />
      </div>
      <div class="tel__say">
        <textarea
          class="field tel-field"
          rows={2}
          value={text}
          maxLength={SAY_MAX}
          placeholder={t('telephone.turn.ask')}
          aria-label={t('telephone.turn.ask')}
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="done"
          name="shp-say"
          disabled={locked}
          onInput={(e) => onText((e.currentTarget as HTMLTextAreaElement).value.replace(/\s*\n\s*/g, ' '))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            (e.currentTarget as HTMLTextAreaElement).blur();
          }}
        />
      </div>
      <div class="dock">{action}</div>
    </div>
  );
}
