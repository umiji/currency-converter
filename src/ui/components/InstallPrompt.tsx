// ホーム画面への追加・インストールの案内（R-OFF-05、T-009）。
// Android: 画面上部のバー。ブラウザーのインストールの小窓を出せるときは「インストール」のボタンを付け、出せないときはメニューの手順を書く。
// iPhone: Safari には自動でインストールする仕組みが無いので、手順を図付きで示す小窓を出す。
import type { ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { Sheet } from './Sheet';
import { IconAddSquare, IconDownload, IconMore, IconShare } from './icons';

export type InstallBarKind = 'prompt' | 'android' | 'inApp';

interface InstallBarProps {
  kind: InstallBarKind;
  onInstall: () => void;
  onDismiss: () => void;
}

export function InstallBar({ kind, onInstall, onDismiss }: InstallBarProps): ReactElement {
  const { t } = useI18n();
  const title = kind === 'inApp' ? t('install.title') : t('install.barTitle');
  const text = kind === 'prompt' ? t('install.barText') : kind === 'android' ? t('install.android') : t('install.inApp');
  return (
    <div className="install-bar" role="region" aria-label={title} data-testid="install-bar">
      <span className="install-bar__icon" aria-hidden>
        <img src="icon-192.png" alt="" width={36} height={36} />
      </span>
      <p className="install-bar__text">
        <strong>{title}</strong>
        <span>{text}</span>
      </p>
      <div className="install-bar__actions">
        {kind === 'prompt' && (
          <button type="button" className="install-bar__install" onClick={onInstall}>
            <IconDownload />
            {t('install.button')}
          </button>
        )}
        <button type="button" className="text-btn" onClick={onDismiss}>
          {kind === 'prompt' ? t('install.later') : t('install.dismiss')}
        </button>
      </div>
    </div>
  );
}

type StepIcon = (p: { title?: string }) => ReactElement;

/** 手順。右端の図は、Safari の画面で探すボタンの形（3 つ目は文字のボタンなので、文字で示す） */
const IOS_STEPS: { title: MessageKey; sub?: MessageKey; icons: StepIcon[] | 'add' | 'app' }[] = [
  { title: 'install.iosStep1', sub: 'install.iosStep1Sub', icons: [IconShare, IconMore] },
  { title: 'install.iosStep2', sub: 'install.iosStep2Sub', icons: [IconAddSquare] },
  { title: 'install.iosStep3', icons: 'add' },
  { title: 'install.iosStep4', sub: 'install.iosStep4Sub', icons: 'app' },
];

interface IosInstallSheetProps {
  open: boolean;
  onClose: () => void;
}

export function IosInstallSheet({ open, onClose }: IosInstallSheetProps): ReactElement {
  const { t, lang } = useI18n();
  return (
    <Sheet open={open} title={t('install.iosTitle')} onClose={onClose}>
      <div className="ios-guide" data-testid="ios-install">
        <img className="ios-guide__app" src="icon-192.png" alt="" width={64} height={64} />
        <p className="ios-guide__lead">{t('install.iosLead')}</p>
        <ol className="card ios-steps">
          {IOS_STEPS.map(({ title, sub, icons }, i) => (
            <li key={title} className="ios-step">
              <span className="ios-step__num" aria-hidden>
                {i + 1}
              </span>
              <span className="ios-step__body">
                <span className="ios-step__title">{t(title)}</span>
                {sub && <span className="ios-step__sub">{t(sub)}</span>}
              </span>
              <span className="ios-step__icons" aria-hidden>
                {icons === 'add' ? (
                  <span className="ios-step__word">{lang === 'ja' ? '追加' : 'Add'}</span>
                ) : icons === 'app' ? (
                  <img src="icon-192.png" alt="" width={28} height={28} className="ios-step__app" />
                ) : (
                  icons.map((Icon, k) => <Icon key={k} />)
                )}
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="primary-btn" data-autofocus onClick={onClose}>
          {t('install.iosDone')}
        </button>
      </div>
    </Sheet>
  );
}
