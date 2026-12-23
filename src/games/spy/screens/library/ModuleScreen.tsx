/**
 * Route { name: 'spy/module', id }: a built-in (read-only view), a user module (editor),
 * or a friendly dead end when the module no longer exists.
 *
 * Class names introduced here (for the stylist):
 *   lib-missing           – wrapper of the "module is gone" state (uses the shared .empty inside)
 *   lib-missing__action   – the «До бібліотеки» button row
 */
import { builtinOriginal, getUserModule } from '../../state/store';
import { Button, Empty, Screen, TopBar } from '../../../../core/ui/components';
import { goBack } from '../../../../core/ui/nav';
import { t } from '../../../../core/i18n';
import { BuiltinView } from './BuiltinView';
import { Editor } from './Editor';

export function ModuleScreen({ id }: { id: string }) {
  if (builtinOriginal(id)) return <BuiltinView id={id} />;
  // Reading the store here subscribes this screen, so a deletion (or an undone import)
  // swaps the editor for the dead end below instead of editing a ghost.
  if (getUserModule(id)) return <Editor key={id} id={id} />;
  return (
    <Screen name="module" game="spy">
      <TopBar title={t('spy.library.module.title')} />
      <div class="lib-missing">
        <Empty title={t('spy.library.module.goneTitle')}>
          <p>{t('spy.library.module.goneText')}</p>
          <div class="lib-missing__action">
            <Button kind="primary" icon="back" onClick={goBack}>
              {t('spy.library.module.backToLibrary')}
            </Button>
          </div>
        </Empty>
      </div>
    </Screen>
  );
}
