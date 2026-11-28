// 下から出す画面と、確認の小窓。HTML に最初からある <dialog> で作る（操作のとどめ方・Esc で閉じるが付いてくる）。
// 開くときに閲覧の履歴を 1 つ足し、Android の「戻る」で画面だけを閉じる（設計書 9.2 節）。
import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../../i18n';

function useDialog(open: boolean, onClose: () => void): React.RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!dialog.open) dialog.showModal();
    const marker = { sheet: Math.random() };
    history.pushState(marker, '');
    let closedByBack = false;
    const onPop = (): void => {
      closedByBack = true;
      onCloseRef.current();
    };
    const onCancel = (e: Event): void => {
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    dialog.addEventListener('cancel', onCancel);
    return () => {
      window.removeEventListener('popstate', onPop);
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
      if (!closedByBack && history.state === marker) history.back();
    };
  }, [open]);

  return ref;
}

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  headerExtra?: ReactNode;
}

export function Sheet({ open, title, onClose, children, headerExtra }: SheetProps): ReactNode {
  const ref = useDialog(open, onClose);
  const { t } = useI18n();
  return (
    <dialog ref={ref} className="sheet" aria-label={title}>
      {open && (
        <div className="sheet__inner">
          <div className="sheet__head">
            <h2 className="sheet__title">{title}</h2>
            {headerExtra}
            <button type="button" className="text-btn" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
          <div className="sheet__body">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export interface AlertAction {
  label: string;
  onClick: () => void;
  primary?: boolean;
}

interface AlertProps {
  open: boolean;
  title: string;
  text?: string;
  actions: AlertAction[];
  onClose: () => void;
}

export function Alert({ open, title, text, actions, onClose }: AlertProps): ReactNode {
  const ref = useDialog(open, onClose);
  return (
    <dialog ref={ref} className="alert" aria-labelledby="alert-title">
      {open && (
        <>
          <div className="alert__body">
            <h2 id="alert-title" className="alert__title">
              {title}
            </h2>
            {text && <p className="alert__text">{text}</p>}
          </div>
          <div className="alert__actions">
            {actions.map((a) => (
              <button key={a.label} type="button" className={a.primary ? 'primary' : undefined} onClick={a.onClick}>
                {a.label}
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}
