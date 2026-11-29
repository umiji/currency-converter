// 「その他」のサイドバー（T-010）。下のタブに入りきらない機能の一覧。
// 機能を足すときは MORE_SECTIONS に 1 行足す（TabId・entitlements の flag・文言・画面も足す）。
import type { ReactElement } from 'react';
import { useI18n, type MessageKey } from '../i18n';
import type { TabId } from '../core/entitlements';
import { Drawer } from './components/Sheet';
import { IconAtm, IconCalc, IconChevronRight } from './components/icons';

export interface MoreItem {
  id: TabId;
  icon: (p: { title?: string }) => ReactElement;
  /** 丸い印の色（tokens.css の --color-shop-N） */
  tone: number;
  sub: MessageKey;
}

export const MORE_SECTIONS: { title: MessageKey; items: MoreItem[] }[] = [
  { title: 'more.tools', items: [{ id: 'calc', icon: IconCalc, tone: 3, sub: 'more.calcSub' }] },
  { title: 'more.guides', items: [{ id: 'atm', icon: IconAtm, tone: 1, sub: 'more.atmSub' }] },
];

export const MORE_TABS: ReadonlySet<TabId> = new Set(MORE_SECTIONS.flatMap((s) => s.items.map((i) => i.id)));

interface MoreDrawerProps {
  open: boolean;
  current: TabId;
  isEnabled: (id: TabId) => boolean;
  onPick: (id: TabId) => void;
  onClose: () => void;
}

export function MoreDrawer({ open, current, isEnabled, onPick, onClose }: MoreDrawerProps): ReactElement {
  const { t } = useI18n();
  return (
    <Drawer open={open} title={t('tab.more')} onClose={onClose}>
      {MORE_SECTIONS.map((section) => {
        const items = section.items.filter((i) => isEnabled(i.id));
        if (items.length === 0) return null;
        return (
          <section key={section.title} aria-label={t(section.title)}>
            <h3 className="section-title">{t(section.title)}</h3>
            <ul className="list card">
              {items.map(({ id, icon: Icon, tone, sub }) => (
                <li key={id}>
                  <button type="button" className="row row--button more-row" aria-current={current === id ? 'page' : undefined} onClick={() => onPick(id)}>
                    <span className={`more-row__icon shop-badge--${tone}`} aria-hidden>
                      <Icon />
                    </span>
                    <span className="row__main">
                      <span className="more-row__title">{t(`tab.${id}` as MessageKey)}</span>
                      <span className="row__name more-row__sub">{t(sub)}</span>
                    </span>
                    <span className="chevron" aria-hidden>
                      <IconChevronRight />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="note">{t('more.footer')}</p>
    </Drawer>
  );
}
