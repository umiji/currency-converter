// 下から出す画面と、確認の小窓。HTML に最初からある <dialog> で作る（操作のとどめ方・Esc で閉じるが付いてくる）。
// 開くときに閲覧の履歴を 1 つ足し、Android の「戻る」で画面だけを閉じる（設計書 9.2 節）。
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useI18n } from '../../i18n';

function useDialog(open: boolean, onClose: () => void, lightDismiss = false): React.RefObject<HTMLDialogElement | null> {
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
    let pressedOutside = false;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent): void => {
      pressedOutside = lightDismiss && outside(e);
    };
    const onPointerUp = (e: PointerEvent): void => {
      if (lightDismiss && pressedOutside && outside(e)) onCloseRef.current();
      pressedOutside = false;
    };
    window.addEventListener('popstate', onPop);
    dialog.addEventListener('cancel', onCancel);
    if (lightDismiss) {
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
    }
    return () => {
      window.removeEventListener('popstate', onPop);
      dialog.removeEventListener('cancel', onCancel);
      if (lightDismiss) {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      }
      if (dialog.open) dialog.close();
      if (!closedByBack && history.state === marker) history.back();
    };
  }, [open, lightDismiss]);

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
  const ref = useDialog(open, onClose, !confirm);
  const titleId = useId();
  const { t } = useI18n();
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={titleId}>
      {open && (
        <div className="sheet__inner">
          <div className="sheet__grabber" aria-hidden />
          {confirm ? (
            <div className="sheet__head sheet__head--form">
              <button type="button" className="text-btn" onClick={onClose}>
                {t('common.cancel')}
              </button>
              <h1 id={titleId} className="sheet__title">
                {title}
              </h1>
              <button type="button" className="text-btn text-btn--strong" disabled={confirm.disabled} onClick={confirm.onClick}>
                {confirm.label}
              </button>
            </div>
          ) : (
            <div className="sheet__head">
              <h1 id={titleId} className="sheet__title">
                {title}
              </h1>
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
  const titleId = useId();
  return (
    <dialog ref={ref} className="alert" aria-labelledby={titleId}>
      {open && (
        <>
          <div className="alert__body">
            <h1 id={titleId} className="alert__title">
              {title}
            </h1>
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
