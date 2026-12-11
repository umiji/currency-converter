// 画面を通した試験（受け入れ基準 AC-xx に対応）。外部への通信は偽の応答に置き換える。
import AxeBuilder from '@axe-core/playwright';
import { expect, mockNetwork, openTab, press, test } from './fixtures';

const APP = '/app/';

test.describe('日本語・日本の地域', () => {
  test.use({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });

  test.beforeEach(async ({ context }) => {
    await mockNetwork(context);
  });

  test('AC-21・AC-01: 初めは日本円と米ドル。1 万円を入れると換算される', async ({ page }) => {
    await page.goto(APP);
    await expect(page.getByTestId('row-JPY')).toBeVisible();
    await expect(page.getByTestId('row-USD')).toBeVisible();
    await expect(page.getByTestId('rate-status')).toContainText('時点');
    await page.getByTestId('row-JPY').getByRole('button').click();
    await press(page, ['1', '0', '0', '0', '0']);
    await expect(page.getByTestId('amount-JPY')).toContainText('10,000'); // 打っている間も桁区切りを出す（T-013）
    await expect(page.getByTestId('amount-USD')).toHaveText('66.67');
  });

  test('R-CONV-09: 換算の欄で式を入れられる', async ({ page }) => {
    await page.goto(APP);
    await page.getByTestId('row-USD').getByRole('button').click();
    await press(page, ['1', '2', '掛ける', '3']);
    await expect(page.getByTestId('amount-JPY')).toHaveText('5,400');
  });

  test('通貨を国の名前で探して加え、編集で並べ替え、開き直しても順番が保たれる（AC-12c）', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '通貨を追加' }).click();
    await page.getByRole('searchbox').fill('タイ');
    await page.getByRole('dialog').getByRole('button', { name: /THB/ }).click();
    await expect(page.getByTestId('row-THB')).toBeVisible();
    await page.getByRole('button', { name: '編集' }).click();
    await page.getByRole('button', { name: 'THB を上に移動' }).click();
    await page.getByRole('button', { name: 'THB を上に移動' }).click();
    await page.getByRole('button', { name: '完了' }).click();
    const order = async (): Promise<string[]> => page.locator('[data-testid^="row-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!));
    await expect.poll(order).toEqual(['row-THB', 'row-JPY', 'row-USD']);
    await page.waitForTimeout(500); // 保存の待ち（300 ミリ秒後に保存する）
    await page.reload();
    await expect.poll(order).toEqual(['row-THB', 'row-JPY', 'row-USD']);
  });

  test('AC-15a・AC-16: 電卓の括弧とパーセント、換算へ送る', async ({ page }) => {
    await page.goto(APP);
    await openTab(page, '電卓');
    await press(page, ['開き括弧', '2', '足す', '3', '閉じ括弧', '掛ける', '4']);
    await expect(page.getByTestId('calc-result')).toHaveText('20');
    await press(page, ['クリア', '1', '0', '0', '足す', '1', '0', 'パーセント']);
    await expect(page.getByTestId('calc-result')).toHaveText('110');
    await press(page, ['クリア', '1', '割る', '0']);
    await expect(page.getByTestId('calc-result')).toHaveText('エラー');
    await press(page, ['クリア', '3', '0', '0', '0']);
    await page.getByLabel('換算する通貨').selectOption('JPY');
    await page.getByRole('button', { name: '換算に使う' }).click();
    await expect(page.getByTestId('amount-JPY')).toContainText('3,000');
    await expect(page.getByTestId('amount-USD')).toHaveText('20.00');
  });

  /** 両替のタブを開き、両替先（受け取りたい通貨）を選ぶ */
  const openFee = async (page: import('@playwright/test').Page, to?: string): Promise<void> => {
    await page.goto(APP);
    await page.getByRole('button', { name: '両替', exact: true }).click();
    if (to) {
      await page.getByTestId('fee-to').click();
      const picker = page.getByRole('dialog', { name: '両替先' });
      await picker.getByRole('searchbox').fill(to);
      await picker.getByRole('button', { name: new RegExp(`^${to}`) }).first().click();
      await expect(picker).toBeHidden();
    }
  };
  const wantField = (page: import('@playwright/test').Page) => page.getByRole('textbox', { name: /^受け取りたい額/ });

  test('AC-08・AC-10: 両替所の手数料（店頭の形「1 USD = 140 JPY」）。市場レートより有利なら「なし」と注記', async ({ page }) => {
    await openFee(page, 'JPY');
    await wantField(page).fill('15000');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await expect(sheet.getByTestId('fee-preview')).toHaveCount(0); // レートを入れるまで手数料は出さない
    await expect(sheet.getByRole('textbox', { name: '店頭のレート' })).toBeFocused(); // 開いたらすぐ打てる
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('140');
    // 15,000 円を受け取るには 107.14 USD。市場レート（150）なら 100 USD なので、手数料は 1,071 円（7.1%）
    await expect(sheet.locator('.rate-draft__pay')).toHaveText('￥15,000 を受け取るには $107.14 を支払う');
    await expect(sheet.getByTestId('fee-preview')).toContainText('￥1,071');
    await expect(sheet.getByTestId('fee-preview')).toContainText('7.1%');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    const row = page.getByTestId('fee-row-0');
    await expect(row).toContainText('$107.14 を支払う');
    await expect(row).toContainText('手数料￥1,0717.1%');
    await expect(page.getByTestId('fee-legend-A')).toHaveCount(0);
    // 行を押して、市場レートより良い値に直す（AC-10）
    await row.click();
    const edit = page.getByRole('dialog', { name: '両替所を編集' });
    await edit.getByRole('textbox', { name: '店頭のレート' }).fill('155');
    await edit.getByRole('button', { name: '完了' }).click();
    await expect(row).toContainText('なし');
    await expect(row).toContainText('￥484 おトク');
    await expect(row.getByRole('img', { name: '入力の確認' })).toBeVisible();
    await expect(page.getByTestId('fee-legend-A')).toContainText('「買取（WE BUY）」と「販売（WE SELL）」を取り違えていないか');
  });

  test('AC-09: 受け取った金額の形は、支払った額と受け取った額で同じ結果', async ({ page }) => {
    await openFee(page, 'JPY');
    await wantField(page).fill('15000');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('combobox', { name: /^表示形式/ }).selectOption('received');
    await expect(sheet).toContainText('両替で支払った額と、実際に受け取った額を入れてください。');
    await sheet.getByRole('textbox', { name: '支払った額（USD）' }).fill('100');
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('14000');
    await expect(sheet.getByTestId('fee-preview')).toContainText('7.1%');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    await expect(page.getByTestId('fee-row-0')).toContainText('$100.00 → ￥14,000');
    await expect(page.getByTestId('fee-row-0')).toContainText('7.1%');
  });

  test('店頭のレートを逆向きに入れると、形の切り替えを勧める', async ({ page }) => {
    await openFee(page, 'JPY');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('0.0071');
    await expect(sheet.getByRole('alert')).toContainText('1 JPY あたり');
    await sheet.getByRole('button', { name: '切り替える' }).click();
    await expect(sheet.getByTestId('fee-preview')).toContainText('6.5%'); // 1 ÷ 0.0071 = 140.85
  });

  test('T-017: 表示形式のヘルプは、組と市場レートに合わせた例を出し、押すとその形式になる', async ({ page }) => {
    await openFee(page, 'JPY');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await expect(sheet).toContainText('店頭の表の USD の行から、「買取（WE BUY）」の数字を入れてください（1 USD = ○○ JPY の ○○）。');
    await sheet.getByRole('button', { name: '表示形式の選び方' }).click();
    const help = page.getByRole('dialog', { name: '表示形式の選び方' });
    const rows = help.getByTestId('form-help').getByRole('button');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('USD 150');
    await expect(rows.nth(0)).toContainText('USD 1 単位あたりの JPY');
    await expect(rows.nth(1)).toContainText('USD 0.006667');
    await expect(rows.nth(2)).toContainText('100 JPY 0.6667');
    await expect(rows.nth(3)).toContainText('レシート');
    await expect(help).toContainText('「1 USD = ○○ JPY」が店頭の表と同じ読み方になる形式');
    await rows.nth(1).click();
    await expect(help).toBeHidden();
    await expect(sheet.getByLabel('表示形式（USD → JPY）')).toHaveValue('perTo');
    await expect(sheet).toContainText('（1 JPY = ○○ USD の ○○）');
  });

  test('U-10〜U-13: 両替所の記録に名前が付き、手数料の小さい順に並び、開き直しても残る', async ({ page }) => {
    await openFee(page); // JPY → USD
    await wantField(page).fill('100');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    let sheet = page.getByRole('dialog');
    await expect(sheet.getByText('1 USD =', { exact: true })).toBeVisible(); // 既定は店頭の掲示の形
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('165');
    await sheet.getByRole('textbox', { name: '両替所の名前（省略可）' }).fill('空港');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    await page.getByRole('button', { name: '両替所を追加' }).click();
    sheet = page.getByRole('dialog');
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('151');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    const list = page.getByTestId('fee-compare');
    await expect(list.getByRole('listitem').first()).toContainText('両替所 B'); // 151 円のほうが手数料が小さい
    // 「最良レート」の札は、手数料のいちばん小さいカードに 1 つだけ付く（T-012）
    await expect(list.getByRole('listitem').first().getByTestId('fee-best')).toHaveText('最良レート');
    await expect(page.getByTestId('fee-best')).toHaveCount(1);
    await expect(list).toContainText('空港');
    // 端末の中の保存（IndexedDB）に 2 件書かれたのを確かめてから開き直す（決まった時間は待たない）
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const req = indexedDB.open('keyval-store');
              req.onerror = () => resolve(-1);
              req.onsuccess = () => {
                const get = req.result.transaction('keyval', 'readonly').objectStore('keyval').get('fee');
                get.onerror = () => resolve(-1);
                get.onsuccess = () => resolve((get.result as { data?: { shops?: unknown[] } } | undefined)?.data?.shops?.length ?? 0);
              };
            }),
        ),
      )
      .toBe(2);
    await page.reload();
    await page.getByRole('button', { name: '両替', exact: true }).click();
    await expect(page.getByTestId('fee-compare')).toContainText('空港');
    await expect(wantField(page)).toHaveValue('100');
    // 両替先を変えると、その両替先の記録は出ない（U-13）
    await page.getByTestId('fee-to').click();
    await page.getByRole('dialog', { name: '両替先' }).getByRole('searchbox').fill('EUR');
    await page.getByRole('dialog', { name: '両替先' }).getByRole('button', { name: /^EUR/ }).first().click();
    await expect(page.getByTestId('fee-compare')).toHaveCount(0);
    await page.getByTestId('fee-to').click();
    await page.getByRole('dialog', { name: '両替先' }).getByRole('searchbox').fill('USD');
    await page.getByRole('dialog', { name: '両替先' }).getByRole('button', { name: /^USD/ }).first().click();
    // 板の中から削除できる
    await page.getByTestId('fee-shop-A').locator('.swipe__front').click();
    await page.getByRole('dialog').getByRole('button', { name: 'この両替所を削除' }).click();
    // 消す前に確かめる。キャンセルすると消えない（T-016）
    let confirm = page.getByRole('dialog', { name: '「空港」を削除しますか？' });
    await expect(confirm).toContainText('レート（1 件）もすべて消えます');
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(confirm).toBeHidden();
    await page.getByRole('dialog').getByRole('button', { name: 'この両替所を削除' }).click();
    confirm = page.getByRole('dialog', { name: '「空港」を削除しますか？' });
    await confirm.getByRole('button', { name: '削除', exact: true }).click();
    await expect(page.getByTestId('fee-compare')).not.toContainText('空港');
  });

  test('T-007: チップの国を名前で検索して選べる。目安の無い国も選べる', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('navigation').getByRole('button', { name: 'チップ' }).click();
    await page.getByRole('button', { name: /国を選択/ }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('searchbox')).toBeFocused();
    await sheet.getByRole('searchbox').fill('ふらんす'); // ひらがなでも
    await sheet.getByRole('button', { name: /フランス/ }).click();
    await expect(page.getByTestId('tip-guide')).toContainText('タクシー'); // 4 場面を一度に
    await page.getByRole('button', { name: /国を選択/ }).click();
    await page.getByRole('dialog').getByRole('searchbox').fill('Iceland');
    await expect(page.getByRole('dialog')).toContainText('目安なし');
    await page.getByRole('dialog').getByRole('button', { name: /アイスランド/ }).click();
    await expect(page.getByTestId('tip-nodata')).toBeVisible();
  });

  test('T-009: 受け取りたい額が空のまま両替所のレートを入れると、額を入れるよう促す', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '両替', exact: true }).click();
    await expect(page.getByRole('heading', { name: '両替所の手数料比較' })).toBeVisible();
    await expect(page.getByText('市場レートに対するおよその手数料を計算できます')).toBeVisible();
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await sheet.getByRole('textbox', { name: '店頭のレート' }).fill('165');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    const warn = page.getByTestId('fee-need-amount');
    await expect(warn).toContainText('受け取りたい額を入力してください');
    await expect(page.getByText('未入力', { exact: true })).toBeVisible();
    // 額が無くても、手数料の % で比べられる
    await expect(page.getByTestId('fee-row-0')).toContainText('10.0%');
    await warn.getByRole('button', { name: '額を入力する' }).click();
    await expect(page.getByRole('textbox', { name: /^受け取りたい額/ })).toBeFocused();
    await page.getByRole('textbox', { name: /^受け取りたい額/ }).fill('100');
    await expect(warn).toHaveCount(0);
    await expect(page.getByText('未入力', { exact: true })).toHaveCount(0);
    await expect(page.getByTestId('fee-row-0')).toContainText('$10.00');
  });

  test('T-009: チャートの通貨の組に国旗を添える', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: 'チャート' }).click();
    await expect(page.locator('.pair__btn').first()).toContainText('🇺🇸');
    await expect(page.locator('.pair__btn').first()).toContainText('1 USD');
    await expect(page.locator('.pair__btn').last()).toContainText('🇯🇵');
  });

  test('T-010: 「その他」でサイドバーが開き、機能の一覧から開ける。戻るでサイドバーだけ閉じる', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('navigation').getByRole('button', { name: 'その他' }).click();
    const drawer = page.getByRole('dialog', { name: 'その他' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('button', { name: /^電卓/ })).toBeVisible();
    await expect(drawer.getByRole('button', { name: /^海外キャッシング/ })).toBeVisible();
    await page.goBack();
    await expect(drawer).toBeHidden();
    await expect(page.locator('h1')).toHaveText('換算');
    await openTab(page, '海外キャッシング');
    await expect(page.locator('h1')).toHaveText('海外キャッシング');
    await expect(page.getByRole('navigation').getByRole('button', { name: 'その他' })).toHaveAttribute('aria-current', 'page');
  });

  test('T-012: 海外キャッシングのガイド。共通の内容は折りたたみ、国は検索の欄から選ぶ', async ({ page }) => {
    await page.goto(APP);
    await openTab(page, '海外キャッシング');
    // 共通の内容は、初めは閉じている
    await expect(page.getByTestId('atm-steps')).toBeHidden();
    await page.getByTestId('atm-steps-toggle').click();
    await expect(page.getByTestId('atm-steps').getByRole('listitem')).toHaveCount(10);
    await expect(page.getByTestId('atm-steps')).toContainText('「円で精算」を聞かれたら断る');
    await page.getByTestId('atm-pitfalls-toggle').click();
    await expect(page.getByTestId('atm-pitfalls')).toContainText('銀行系の ATM を探して引き出してください');
    await expect(page.getByTestId('atm-prechecks')).toContainText('カードの差し込み口');
    // 利息の計算は「かかるお金」の中にあり、金額を変えられる
    await page.getByRole('group').filter({ hasText: 'かかるお金' }).first().locator('summary').click();
    await expect(page.getByTestId('atm-interest-result')).toContainText('1,479');
    await page.getByLabel('利用額 (JPY)').fill('200000');
    await expect(page.getByTestId('atm-interest-result')).toContainText('2,959');

    // 現在地が分からなければ、国は選ばれていない
    await expect(page.getByTestId('atm-country')).toHaveCount(0);
    const search = page.getByRole('searchbox', { name: '国名で検索' });
    const choose = async (name: string): Promise<void> => {
      await search.fill(name);
      await page.getByTestId('atm-results').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
      await expect(page.getByTestId('atm-results')).toHaveCount(0);
    };

    await choose('タイ');
    await expect(page.getByTestId('atm-country')).toHaveAttribute('data-label', 'special');
    await expect(page.getByRole('heading', { name: 'タイの ATM' })).toBeVisible();
    await expect(page.getByTestId('atm-region')).toContainText('250 バーツ');

    await choose('スペイン');
    await expect(page.getByTestId('atm-region')).toContainText('Euronet');
    await expect(page.getByTestId('atm-country')).toContainText('ヨーロッパの観光地に共通の内容です');

    await choose('台湾');
    await expect(page.getByTestId('atm-country')).toHaveAttribute('data-label', 'general');
    await expect(page.getByTestId('atm-country')).toContainText('台湾では、一般的なキャッシング手順で引き出せます');

    await choose('日本');
    await expect(page.getByTestId('atm-country')).toHaveAttribute('data-label', 'noInfo');
    await expect(page.getByRole('heading', { name: '日本の ATM' })).toBeVisible();
    await expect(page.getByTestId('atm-region')).toHaveCount(0);
    await expect(page.getByTestId('atm-country')).toContainText('日本では、一般的なキャッシング手順で引き出せます。現地の ATM の手数料は、引き出す前に画面で確かめてください。');
  });

  test('T-012: 両替所以外のブロック。カード支払いの手数料はその場で変えられ、海外キャッシングはガイドへ移る', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '両替', exact: true }).click();
    await page.getByRole('textbox', { name: /^受け取りたい額/ }).fill('100'); // 100 USD を受け取る
    const other = page.getByTestId('fee-other');
    await expect(page.getByRole('heading', { name: '両替所以外' })).toBeVisible();
    await expect(page.getByTestId('fee-card-result')).toContainText('$2.50'); // 手数料 2.5%
    await expect(page.getByTestId('fee-card')).toContainText('￥15,375 を支払う');
    await page.getByTestId('fee-card').click();
    const sheet = page.getByRole('dialog', { name: 'カード支払いの手数料' });
    await sheet.getByRole('textbox').fill('1.6');
    await sheet.getByRole('button', { name: '完了' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId('fee-card-result')).toContainText('$1.60');
    await expect(other).toContainText('手数料 1.6%');
    // 両替先が自国通貨のときは、カード支払いは出さない
    await page.getByTestId('fee-to').click();
    await page.getByRole('dialog', { name: '両替先' }).getByRole('searchbox').fill('JPY');
    await page.getByRole('dialog', { name: '両替先' }).getByRole('button', { name: /^JPY/ }).first().click();
    await expect(page.getByTestId('fee-card')).toHaveCount(0);
    await expect(page.getByText('カード支払いとの比較は、両替先が自国通貨以外のときに表示されます。')).toBeVisible();
    // 設定の画面からは、カードの手数料の欄を外した
    await page.getByRole('button', { name: '設定' }).click();
    await expect(page.getByRole('dialog', { name: '設定' })).not.toContainText('カード');
    await page.getByRole('dialog', { name: '設定' }).getByRole('button', { name: '閉じる' }).click();
    await page.getByTestId('fee-atm').click();
    await expect(page.locator('h1')).toHaveText('海外キャッシング');
  });

  test('T-012: ページの上にサービス名を出す', async ({ page }) => {
    await page.goto(APP);
    await expect(page.locator('.topbar__brand')).toHaveText('Travel FX');
  });

  test('T-013: 数を入れる欄に、打つたびに桁区切りが入る', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '両替', exact: true }).click();
    const want = page.getByRole('textbox', { name: /^受け取りたい額/ });
    await want.pressSequentially('1234567');
    await expect(want).toHaveValue('1,234,567');
    await want.press('Backspace');
    await expect(want).toHaveValue('123,456');
    await want.pressSequentially('.5');
    await expect(want).toHaveValue('123,456.5');
    // 区切り入りでも計算に使える（持っている通貨に、市場レートで要る額が出る）
    await expect(page.getByTestId('fee-need-JPY')).toContainText('￥18,518,475');
    // 電卓の式の表示も区切る
    await openTab(page, '電卓');
    await press(page, ['1', '2', '0', '0', '0', '掛ける', '3']);
    await expect(page.getByTestId('calc-expr')).toHaveText('12,000×3');
  });

  test('T-015・T-017: 1 つの両替所の画面で両替元の違うレートをまとめて入れ、受け取りたい額に対する手数料で比べる', async ({ page }) => {
    await openFee(page, 'VND'); // 市場レートで 1 JPY ≒ 169.33 VND、1 USD = 25,400 VND
    await page.getByRole('textbox', { name: /^受け取りたい額/ }).fill('1000000');
    // 持っている通貨（最初は自国通貨）に、市場レートで要る額を出す。通貨を足せる
    await expect(page.getByTestId('fee-need-JPY')).toContainText('￥5,906');
    await page.getByTestId('fee-add-holding').click();
    await page.getByRole('dialog', { name: '持っている通貨' }).getByRole('searchbox').fill('EUR');
    await page.getByRole('dialog', { name: '持っている通貨' }).getByRole('button', { name: /^EUR/ }).first().click();
    await expect(page.getByTestId('fee-need-EUR')).toContainText('€35.43');

    /** 板の中の n 番目の通貨の欄に、両替元と「1 両替元 = いくら」のレートを入れる */
    const fillDraft = async (n: number, code: string | undefined, value: string): Promise<void> => {
      const draft = page.getByTestId(`rate-draft-${n}`);
      if (code) {
        await draft.getByTestId('shop-from').click();
        const picker = page.getByRole('dialog', { name: '両替元' });
        await picker.getByRole('searchbox').fill(code);
        await picker.getByRole('button', { name: new RegExp(`^${code}`) }).first().click();
        await expect(picker).toBeHidden();
      }
      await draft.getByRole('combobox', { name: /^表示形式/ }).selectOption('perFrom');
      await draft.getByRole('textbox', { name: /店頭のレート/ }).fill(value);
    };

    // 両替所 A（空港）: 1 つの画面で JPY → VND と USD → VND をまとめて入れる
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    let sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await expect(sheet.locator('h3').first()).toHaveText('名前'); // 名前の欄はいちばん上
    await expect(sheet.getByTestId('rate-draft-0')).toContainText('JPY → VND'); // 最初の候補は持っている通貨
    await sheet.getByRole('textbox', { name: '両替所の名前（省略可）' }).fill('空港');
    await fillDraft(0, undefined, '160');
    await sheet.getByTestId('shop-add-currency').click();
    await expect(sheet.getByTestId('rate-draft-1')).toContainText('EUR → VND'); // 次の候補は、持っている通貨のうちまだ無いもの
    await fillDraft(1, 'USD', '25000');
    // 1,000,000 ドンを受け取るには 40 USD。市場レートなら 39.37 USD なので、手数料は 16,000 ドン（1.6%）
    await expect(sheet.getByTestId('rate-draft-1')).toContainText('₫1,000,000 を受け取るには $40.00 を支払う');
    await expect(sheet.getByTestId('rate-draft-1').getByTestId('fee-preview')).toContainText('₫16,000');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    // レートに入れた両替元は、持っている通貨にも足す
    await expect(page.getByTestId('fee-need-USD')).toContainText('$39.37');

    // 両替所 B: USD → VND（1 USD = 25,200 VND）
    await page.getByRole('button', { name: '両替所を追加' }).click();
    sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await fillDraft(0, 'USD', '25200');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();

    // 両替所は、いちばん小さい手数料の順。B（0.8%）が先、A（USD 1.6% < JPY 5.8%）が後
    const shops = page.getByTestId('fee-compare').locator('[data-testid^="fee-shop-"]');
    await expect(shops).toHaveCount(2);
    await expect(shops.first()).toHaveAttribute('data-testid', 'fee-shop-B');
    await expect(page.getByTestId('fee-shop-B').getByTestId('fee-best')).toHaveText('最良レート');
    await expect(page.getByTestId('fee-best')).toHaveCount(1);
    await expect(page.getByTestId('fee-shop-A').locator('.rate-row__pair')).toHaveText(['USD → VND', 'JPY → VND']);
    await expect(page.getByTestId('fee-shop-A')).toContainText('$40.00 を支払う');
    await expect(page.getByText('手数料は、市場レートで替えた場合との差。小さいほどお得です。')).toBeVisible();

    // カードの「通貨を追加」は、その両替所の画面を、空の通貨の欄を足して開く。同じ両替元は 2 つ作れない
    await page.getByRole('button', { name: '空港: 通貨を追加' }).click();
    sheet = page.getByRole('dialog', { name: '両替所を編集' });
    await expect(sheet.getByTestId('rate-draft-2')).toBeVisible();
    await fillDraft(2, 'USD', '25100');
    await expect(sheet.getByTestId('rate-draft-2').getByRole('alert')).toContainText('USD のレートがもうあります');
    await expect(sheet.getByRole('button', { name: '完了' })).toBeDisabled();
    // その欄を消し、USD → VND も消して保存すると、JPY → VND だけが残る
    const confirmDelete = async (n: number): Promise<void> => {
      await sheet.getByTestId(`rate-draft-${n}`).getByRole('button', { name: 'USD → VND を削除' }).click();
      const confirm = page.getByRole('dialog', { name: 'USD → VND のレートを削除しますか？' });
      await confirm.getByRole('button', { name: '削除', exact: true }).click();
      await expect(confirm).toBeHidden();
    };
    await confirmDelete(2);
    await confirmDelete(1);
    await sheet.getByRole('button', { name: '完了' }).click();
    await expect(page.getByTestId('fee-shop-A').locator('.rate-row__pair')).toHaveText(['JPY → VND']);
  });

  test('T-016: 一覧で左にスワイプして消すときも確かめる。何も入れていない欄は確かめずに消す', async ({ page }) => {
    await openFee(page);
    await page.getByRole('textbox', { name: /^受け取りたい額/ }).fill('100');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await sheet.getByRole('textbox', { name: /店頭のレート/ }).fill('165');
    // 空のまま足した欄は、−を押すとすぐ消える
    await sheet.getByTestId('shop-add-currency').click();
    await sheet.getByTestId('rate-draft-1').getByRole('button', { name: /を削除$/ }).click();
    await expect(page.getByRole('dialog', { name: /のレートを削除しますか/ })).toHaveCount(0);
    await expect(sheet.getByTestId('rate-draft-1')).toHaveCount(0);
    await sheet.getByRole('button', { name: '追加', exact: true }).click();

    // 左にスワイプして「削除」を押す → 確かめる
    const front = page.getByTestId('fee-shop-A').locator('.swipe__front');
    await front.scrollIntoViewIfNeeded(); // 画面の外では指で操作できない
    const box = (await front.boundingBox())!;
    await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 160, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.getByTestId('fee-shop-A').locator('.swipe__delete').click();
    const confirm = page.getByRole('dialog', { name: 'JPY → USD のレートを削除しますか？' });
    await expect(confirm).toContainText('両替所も一緒に消えます');
    await confirm.getByRole('button', { name: 'キャンセル' }).click();
    await expect(page.getByTestId('fee-shop-A')).toBeVisible();
    await page.getByTestId('fee-shop-A').locator('.swipe__delete').click();
    await page.getByRole('dialog', { name: 'JPY → USD のレートを削除しますか？' }).getByRole('button', { name: '削除', exact: true }).click();
    await expect(page.getByTestId('fee-shop-A')).toHaveCount(0);
  });

  test('T-017: 画面にカードが無ければ、ほかの両替先の記録があっても「両替所 A」から始める', async ({ page }) => {
    await openFee(page); // JPY → USD
    for (const v of ['165', '151']) {
      await page.getByRole('button', { name: /両替所のレートを入力|両替所を追加/ }).last().click();
      const sheet = page.getByRole('dialog', { name: '両替所を追加' });
      await sheet.getByRole('textbox', { name: /店頭のレート/ }).fill(v);
      await sheet.getByRole('button', { name: '追加', exact: true }).click();
      await expect(sheet).toBeHidden();
    }
    await expect(page.getByTestId('fee-shop-B')).toBeVisible();
    // 両替先を EUR に変えると、カードは無い。新しい両替所は A から
    await page.getByTestId('fee-to').click();
    await page.getByRole('dialog', { name: '両替先' }).getByRole('searchbox').fill('EUR');
    await page.getByRole('dialog', { name: '両替先' }).getByRole('button', { name: /^EUR/ }).first().click();
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await expect(sheet.getByRole('textbox', { name: '両替所の名前（省略可）' })).toHaveAttribute('placeholder', '両替所 A');
    await sheet.getByRole('textbox', { name: /店頭のレート/ }).fill('170');
    await sheet.getByRole('button', { name: '追加', exact: true }).click();
    await expect(page.getByTestId('fee-shop-A')).toContainText('両替所 A');
    // 開き直しても、記号は付け直さない（両替先が違う両替所どうしは重なってよい）
    await page.reload();
    await page.getByRole('button', { name: '両替', exact: true }).click();
    await expect(page.getByTestId('fee-shop-A')).toContainText('JPY → EUR');
  });

  test('T-015: 両替のタブの言葉をそろえる（両替元・両替先、買取・販売）', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '両替', exact: true }).click();
    await expect(page.getByRole('heading', { name: '受け取りたい通貨と額' })).toBeVisible();
    await expect(page.getByTestId('fee-to')).toContainText('両替先');
    await page.getByRole('button', { name: /両替所のレートを入力/ }).click();
    const sheet = page.getByRole('dialog', { name: '両替所を追加' });
    await expect(sheet).toContainText('両替元 → 両替先');
    await expect(sheet).toContainText('「販売（WE SELL）」'); // 日本で JPY → USD は、USD の販売レート
    await expect(sheet).toContainText('（1 USD = ○○ JPY の ○○）');
    await expect(sheet).not.toContainText('出す通貨');
  });

  test('グラフ: 値と期間の切り替え', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: 'チャート' }).click();
    await expect(page.getByTestId('chart-value')).not.toHaveText('―');
    await page.getByRole('button', { name: '5年' }).click();
    await expect(page.getByRole('button', { name: '5年' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.chart canvas')).toBeVisible();
  });

  test('AC-18: アクセシビリティの自動検査で、重大な違反が無い（全部のタブ）', async ({ page }) => {
    await page.goto(APP);
    for (const tab of ['換算', 'チャート', '両替', 'チップ', '電卓', '海外キャッシング']) {
      await openTab(page, tab);
      await page.waitForTimeout(200);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
      const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious, `${tab}: ${serious.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(',')}`).join('\n')}`).toEqual([]);
    }
  });

  test('AC-19: 外部への通信は自分のレートの入口と Frankfurter だけ', async ({ page }) => {
    const hosts = new Set<string>();
    page.on('request', (req) => hosts.add(new URL(req.url()).host));
    await page.goto(APP);
    for (const tab of ['チャート', '両替', 'チップ', '電卓', '海外キャッシング', '換算']) {
      await openTab(page, tab);
    }
    await page.waitForTimeout(500);
    expect([...hosts].sort()).toEqual(['api.frankfurter.dev', 'localhost:4173'].filter((h) => hosts.has(h)).sort());
    expect([...hosts].every((h) => h === 'localhost:4173' || h === 'api.frankfurter.dev')).toBe(true);
  });
});

test.describe('現在地からの提案（Chromium）', () => {
  test.use({ locale: 'ja-JP', geolocation: { latitude: 13.7563, longitude: 100.5018 }, permissions: ['geolocation'] });
  test.skip(({ browserName }) => browserName !== 'chromium', '位置のまねは Chromium で確かめる');

  test.beforeEach(async ({ context }) => {
    await mockNetwork(context);
  });

  test('AC-12: タイにいると、加えるかを尋ね、一番上に加えられる。チップのタブもタイになる', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('タイ');
    await expect(page.getByTestId('row-THB')).toHaveCount(0); // 答えるまで一覧は変えない
    await dialog.getByRole('button', { name: '一番上に追加' }).click();
    const first = page.locator('[data-testid^="row-"]').first();
    await expect(first).toHaveAttribute('data-testid', 'row-THB');
    await expect(page.getByTestId('row-THB')).toHaveCount(1);
    await page.getByRole('navigation').getByRole('button', { name: 'チップ' }).click();
    await expect(page.getByRole('button', { name: /国を選択: タイ/ })).toBeVisible();
  });

  test('T-010: タイにいると、海外キャッシングのガイドはタイを選んだ状態で開く', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '今はしない' }).click();
    await openTab(page, '海外キャッシング');
    await expect(page.getByRole('heading', { name: 'タイの ATM' })).toBeVisible();
    await expect(page.getByTestId('atm-region')).toContainText('バーツ');
  });

  test('AC-12a: 断った国では、開き直しても尋ねない', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '今はしない' }).click();
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('対照: 許可済みで断っていなければ、開き直したときに自動で尋ねる', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '一番下に追加' }).click();
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.getByRole('dialog').getByRole('button', { name: '一番上に移動' })).toBeVisible({ timeout: 5000 });
  });

  test('AC-12b: もう一覧にある通貨は「一番上に移すか」だけを尋ねる', async ({ page }) => {
    await page.goto(APP);
    await page.getByRole('button', { name: '通貨を追加' }).click();
    await page.getByRole('searchbox').fill('THB');
    await page.getByRole('dialog').getByRole('button', { name: /THB/ }).click();
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: '一番上に移動' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '一番上に追加' })).toHaveCount(0);
    await dialog.getByRole('button', { name: '一番上に移動' }).click();
    await expect(page.getByTestId('row-THB')).toHaveCount(1);
  });
});

test.describe('チップのデータが無い国（AC-17）', () => {
  test.use({ locale: 'ja-JP', geolocation: { latitude: 64.1466, longitude: -21.9426 }, permissions: ['geolocation'] });
  test.skip(({ browserName }) => browserName !== 'chromium', '位置のまねは Chromium で確かめる');

  test('アイスランドにいると「データが無い」と出て、割合を入れて計算できる', async ({ page, context }) => {
    await mockNetwork(context);
    await page.goto(APP);
    await page.getByRole('button', { name: '現在地の通貨を提案' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '今はしない' }).click();
    await page.getByRole('navigation').getByRole('button', { name: 'チップ' }).click();
    await expect(page.getByTestId('tip-nodata')).toBeVisible();
    await page.getByLabel(/お会計/).fill('1000');
    await expect(page.getByTestId('tip-per-person')).toContainText('1,100');
  });
});

test.describe('チップ（米国）', () => {
  test.use({ locale: 'en-US' });
  test('100 ドル、15%、3 人で 1 人 38.34 ドル', async ({ page, context }) => {
    await mockNetwork(context);
    await page.goto(APP);
    await page.getByRole('navigation').getByRole('button', { name: 'Tip' }).click();
    await expect(page.getByTestId('tip-custom')).toContainText('Expected');
    await page.getByLabel(/Bill/).fill('100');
    await page.getByRole('button', { name: '15%' }).click();
    await page.getByRole('button', { name: 'More people' }).click();
    await page.getByRole('button', { name: 'More people' }).click();
    await expect(page.getByTestId('tip-per-person')).toContainText('$38.34');
  });
});

test.describe('ドイツの地域（AC-13）', () => {
  test.use({ locale: 'de-DE' });
  test('キーパッドの小数点はカンマで、1,5 ユーロが換算される', async ({ page, context }) => {
    await mockNetwork(context);
    await page.goto(APP);
    await expect(page.getByTestId('row-EUR')).toBeVisible();
    await page.getByTestId('row-EUR').getByRole('button').click();
    await press(page, ['1', 'Decimal point', '5']);
    await expect(page.getByTestId('amount-EUR')).toContainText('1,5');
    await expect(page.getByTestId('amount-USD')).toHaveText('1,67');
  });
});

test.describe('英語（AC-14）', () => {
  test.use({ locale: 'en-US' });
  test('画面の文言が英語になり、日本語が混ざらない', async ({ page, context }) => {
    await mockNetwork(context);
    await page.goto(APP);
    await expect(page.getByRole('navigation').getByRole('button', { name: 'Convert' })).toBeVisible();
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/[぀-ヿ一-鿿]/);
  });
});

test.describe('レートの状態', () => {
  test.use({ locale: 'ja-JP' });

  test('AC-06: 25 時間前に取ったレートは「古い」と出る', async ({ page, context }) => {
    await mockNetwork(context, { fetchedAgoMs: 25 * 3600e3 });
    await page.goto(APP);
    await expect(page.getByTestId('rate-status')).toContainText('レートが古くなっています');
  });

  test('AC-04: 通信できずレートが一度も取れていなければ、圏外の理由が出て、電卓は使える', async ({ page, context }) => {
    await mockNetwork(context, { ratesUnreachable: true });
    await page.goto(APP);
    await expect(page.getByText('レートがまだありません')).toBeVisible();
    await expect(page.getByTestId('rate-status')).toHaveText('レートを読み込めていません');
    await openTab(page, '電卓');
    await press(page, ['2', '足す', '2']);
    await expect(page.getByTestId('calc-result')).toHaveText('4');
  });

  test('T-004: サーバーが失敗を返したら、圏外とは言わず「取得できない」と出し、もう一度試すと取れる', async ({ page, context }) => {
    let fail = true;
    await mockNetwork(context);
    await context.route('**/api/rates', async (route) => (fail ? route.fulfill({ status: 500, body: '' }) : route.fallback()));
    await page.goto(APP);
    await expect(page.getByTestId('rate-status')).toHaveText('レートを取得できませんでした');
    await expect(page.getByText('レートがまだありません')).toHaveCount(0);
    fail = false;
    await page.getByRole('button', { name: '再試行' }).click();
    await expect(page.getByTestId('rate-status')).toContainText('時点');
    await expect(page.getByRole('button', { name: '再試行' })).toHaveCount(0);
  });
});

test.describe('オフライン（AC-03・AC-18、Chromium）', () => {
  test.use({ locale: 'ja-JP' });
  test.skip(({ browserName }) => browserName !== 'chromium', 'オフライン用の仕組みは Chromium で確かめる');

  test('一度開いた後は、圏外でも開けて、換算でき、オフラインと出る', async ({ page, context }) => {
    await mockNetwork(context);
    await page.goto(APP);
    await expect(page.getByTestId('amount-USD')).not.toHaveText('―');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload(); // オフライン用の仕組みに制御させる
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await page.waitForTimeout(500);
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('row-JPY')).toBeVisible();
    await expect(page.getByTestId('rate-status')).toContainText('オフライン');
    await page.getByTestId('row-JPY').getByRole('button').click();
    await press(page, ['3', '0', '0']);
    await expect(page.getByTestId('amount-USD')).toHaveText('2.00');
    for (const tab of ['チャート', '両替', 'チップ', '電卓', '海外キャッシング']) {
      await openTab(page, tab);
      await expect(page.locator('h1')).toHaveText(tab);
    }
  });

  test('アプリの情報のファイル（manifest）に、名前・図柄・開始の住所・表示の形がある', async ({ request }) => {
    const res = await request.get('/app/manifest.webmanifest');
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe('/app/');
    expect(m.display).toBe('standalone');
    expect(m.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
  });
});

test.describe('インストールの案内（T-009）', () => {
  test.use({ locale: 'ja-JP' });

  test.beforeEach(async ({ context }) => {
    await mockNetwork(context, { installHints: true });
  });

  test('iPhone の Safari では、手順の小窓が出て、閉じたら開き直しても出ない。設定から開き直せる', async ({ page, userAgent }) => {
    test.skip(!/iPhone/.test(userAgent ?? ''), 'iPhone の端末設定で確かめる');
    await page.goto(APP);
    const guide = page.getByRole('dialog', { name: 'ホーム画面に追加' });
    await expect(guide).toBeVisible();
    await expect(guide.getByRole('listitem')).toHaveCount(4);
    await expect(guide).toContainText('共有ボタンを押す');
    await guide.getByRole('button', { name: 'わかった' }).click();
    await expect(guide).toBeHidden();
    await page.waitForTimeout(500); // 閉じた時刻の保存を待つ
    await page.reload();
    await expect(page.getByTestId('row-JPY')).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(guide).toBeHidden();
    await page.getByRole('button', { name: '設定' }).click();
    await page.getByRole('button', { name: 'ホーム画面に追加する方法' }).click();
    await expect(guide).toBeVisible();
  });

  test('Android でブラウザーがインストールを許すと、バーの「インストール」から小窓を出せる', async ({ page, userAgent }) => {
    test.skip(!/Android/.test(userAgent ?? ''), 'Android の端末設定で確かめる');
    await page.addInitScript(() => {
      window.addEventListener('load', () => {
        const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
        e.prompt = async () => {
          (window as unknown as { __prompted: boolean }).__prompted = true;
        };
        e.userChoice = Promise.resolve({ outcome: 'accepted' });
        window.dispatchEvent(e);
      });
    });
    await page.goto(APP);
    const bar = page.getByTestId('install-bar');
    await expect(bar).toContainText('アプリをインストールできます');
    await bar.getByRole('button', { name: 'インストール' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true);
    await expect(bar).toBeHidden();
  });

  test('Android でブラウザーの合図が来なければ、メニューからの手順をバーに出す。閉じたら開き直しても出ない', async ({ page, userAgent }) => {
    test.skip(!/Android/.test(userAgent ?? ''), 'Android の端末設定で確かめる');
    await page.goto(APP);
    const bar = page.getByTestId('install-bar');
    await expect(bar).toContainText('Chrome の右上のメニュー', { timeout: 6000 });
    await expect(bar.getByRole('button', { name: 'インストール' })).toHaveCount(0);
    await bar.getByRole('button', { name: '閉じる' }).click();
    await expect(bar).toBeHidden();
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.getByTestId('row-JPY')).toBeVisible();
    await page.waitForTimeout(3500);
    await expect(bar).toBeHidden();
  });
});
