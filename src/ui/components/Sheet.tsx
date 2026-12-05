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
    // 開いたら、最初に入れてほしい欄（data-autofocus）に入力の位置を置く。無ければ <dialog> の既定（最初の押せる部品）
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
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

/** 入力の板の確定の操作。渡すと、見出しを iOS の入力の形（左にキャンセル、中央に題、右に確定）にする */
export interface SheetConfirm {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  headerExtra?: ReactNode;
  confirm?: SheetConfirm;
}

export function Sheet({ open, title, onClose, children, headerExtra, confirm }: SheetProps): ReactNode {
  const ref = useDialog(open, onClose);
  const { t } = useI18n();
  return (
    <dialog ref={ref} className="sheet" aria-label={title}>
      {open && (
        <div className="sheet__inner">
          {confirm ? (
            <div className="sheet__head sheet__head--form">
              <button type="button" className="text-btn" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <h2 className="sheet__title">{title}</h2>
              <button type="button" className="text-btn text-btn--strong" disabled={confirm.disabled} onClick={confirm.onClick}>
                {confirm.label}
              </button>
            </div>
          ) : (
            <div className="sheet__head">
              <h2 className="sheet__title">{title}</h2>
              {headerExtra}
              <button type="button" className="text-btn" onClick={onClose}>
                {t('common.close')}
              </button>
            </div>
          )}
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
  /** 消すなど、取り消せない操作（赤い文字） */
  destructive?: boolean;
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
              <button key={a.label} type="button" className={[a.primary ? 'primary' : '', a.destructive ? 'destructive' : ''].filter(Boolean).join(' ') || undefined} onClick={a.onClick}>
                {a.label}
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}

interface DrawerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** 横から出す一覧（サイドバー）。下から出す画面と同じく、Android の「戻る」と Esc で閉じる（T-010） */
export function Drawer({ open, title, onClose, children }: DrawerProps): ReactNode {
  const ref = useDialog(open, onClose);
  const { t } = useI18n();
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-label={title}
      onClick={(e) => {
        // 背景（dialog 自身）を押したら閉じる
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="drawer__inner">
          <div className="sheet__head">
            <h2 className="sheet__title">{title}</h2>
            <button type="button" className="text-btn" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
          <div className="drawer__body">{children}</div>
        </div>
      )}
    </dialog>
  );
}
