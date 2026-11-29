// 海外キャッシング・ATM での引き出しのガイド（T-010）。
// 手順と損しやすい点はどの国でもほぼ同じなので 1 つにまとめ、現地の手数料・上限・使える ATM の見分け方が
// 特殊な国（と地域）だけ、別に選べるようにする。手数料と上限は変わりやすいので、目安と確認日と出典を必ず出す。

export interface Text {
  ja: string;
  en: string;
}

export const ATM_GUIDE_CHECKED = '2026-11-29';

export interface GuideSource {
  title: string;
  url: string;
}

export const ATM_SOURCES = {
  visa: { title: 'Visa — 海外ATMでの引き出し方', url: 'https://jp.review.visa.com/content_library/modal/atm-guide03-a.html' },
  jcb: { title: 'JCB — 海外のATMの使い方', url: 'https://www.jcb.co.jp/cashing/use/cd-atm/how-to-use/atm-abroad.html' },
  saison: { title: 'セゾンカード — 海外キャッシングの使い方', url: 'https://www.saisoncard.co.jp/credictionary/travel/kaigai-cash-use.html' },
  th: { title: 'Thai Budget Planner — Thailand ATM fees 2026', url: 'https://thaibudgetplanner.com/news/2026-08-04-thailand-atm-fees-guide' },
  us: { title: 'Bankrate — ATM fees hit record high (2025)', url: 'https://www.bankrate.com/press-releases/atm-fees-hit-record-high-for-third-consecutive-year/' },
  kr: { title: 'Lacha — Korean ATMs with foreign cards (2026)', url: 'https://lacha.co.kr/korea-guide/en/atm-cash-withdrawal-foreign-card-korea/' },
  cn: { title: 'Trip.com — Withdraw cash in China with a foreign card (2026)', url: 'https://www.trip.com/guide/payments/withdraw-cash-in-china-foreign-card.html' },
  vn: { title: 'Vietnam Tourism — Using ATMs in Vietnam', url: 'https://www.vietnamtourism.com/en/using-atms-in-vietnam-fees-withdrawal-limits-and-the-banks' },
  ph: { title: 'YouTrip — Philippines ATM withdrawal guide (2026)', url: 'https://www.you.co/sg/blog/philippines-atm-withdrawal-guide/' },
  in: { title: 'YouTrip — India ATM withdrawal guide (2026)', url: 'https://www.you.co/sg/blog/india-atm-withdrawal-guide/' },
  eu: { title: 'Wise — Guide to Euronet ATMs', url: 'https://wise.com/gb/blog/euronet-atms' },
} satisfies Record<string, GuideSource>;

export type SourceId = keyof typeof ATM_SOURCES;

/** 強調の強さ。danger = 損をしやすい、warn = 失敗しやすい */
export type Emphasis = 'danger' | 'warn';

export interface GuideItem {
  title: Text;
  body?: Text;
  emphasis?: Emphasis;
}

/** 海外キャッシングとは */
export const ATM_ABOUT: GuideItem[] = [
  {
    title: { ja: 'クレジットカードで現地のお金を借りる仕組み', en: 'Borrowing local cash on your credit card' },
    body: {
      ja: 'カードの「キャッシング枠」を使い、現地の ATM から現地通貨を引き出します。両替所を探さずに、必要な分だけ手に入ります。後からカード会社に返す借入れなので、返すまで利息がかかります。',
      en: "A cash advance uses your card's cash limit to take local currency out of an ATM abroad. You get just what you need without finding an exchange. It is a loan, so interest runs until you pay it back.",
    },
  },
  {
    title: { ja: 'デビットカード・国際キャッシュカードも操作は同じ', en: 'Debit and international cash cards work the same way' },
    body: {
      ja: '自分の口座から引き出すので利息はかかりません（代わりに海外の事務手数料などがかかります）。ATM の操作は、口座の選び方以外ほぼ同じです。',
      en: 'They draw from your own account, so there is no interest (there are foreign transaction fees instead). The ATM steps are the same apart from the account you choose.',
    },
  },
];

/** かかるお金 */
export const ATM_COSTS: GuideItem[] = [
  {
    title: { ja: '利息（日割り）', en: 'Interest (charged daily)' },
    body: {
      ja: '年 15〜18% 前後が多く、返すまでの日数で増えます。帰国後すぐに繰上げ返済すれば数日分で済みます。',
      en: 'Often around 15–18% a year, and it grows with every day until you repay. Paying it off as soon as you are home keeps it to a few days.',
    },
  },
  {
    title: { ja: 'カード会社の ATM 利用料', en: "Your card issuer's ATM fee" },
    body: { ja: '1 回ごとにかかります。金額はカード会社によります。', en: 'Charged per withdrawal. The amount depends on your issuer.' },
  },
  {
    title: { ja: '現地の ATM の手数料', en: "The local ATM owner's fee" },
    body: {
      ja: 'ATM の持ち主が 1 回ごとに取ります。無料の国もあれば、1 回数百円以上の国もあります。引き出す前に画面に出ます。',
      en: 'Charged by the ATM owner on every withdrawal. It is free in some countries and several dollars in others. The screen shows it before you confirm.',
    },
    emphasis: 'warn',
  },
  {
    title: { ja: '円への換算レート', en: 'The conversion rate' },
    body: {
      ja: '現地通貨で引き出すと、カード会社の決めたレートで円に換算されます。ATM が「円で精算」を勧めてきたら断ります（下の手順の 8）。',
      en: 'If you withdraw in local currency, your card network converts it at its rate. If the ATM offers to charge you in your home currency, decline (step 8 below).',
    },
  },
];

/** 出発前の準備 */
export const ATM_PREP: Text[] = [
  { ja: 'カードにキャッシング枠があるか（無ければ申込み。審査に日数がかかります）', en: 'Your card has a cash advance limit (if not, apply — approval takes days)' },
  { ja: '4 桁の暗証番号を覚えているか（忘れると再登録に時間がかかります）', en: "You know your 4-digit PIN (resetting it takes time)" },
  { ja: '繰上げ返済のやり方（電話・アプリ・ATM など）', en: 'How to repay early (phone, app, ATM, and so on)' },
  { ja: '紛失したときの連絡先（カード裏面の電話番号）を控える', en: "Note the lost-card phone number on the back of your card" },
  { ja: '国際ブランドの違うカードを 2 枚以上持つ（使えない ATM に備える）', en: 'Carry two or more cards on different networks, in case an ATM refuses one' },
];

/** ATM での手順 */
export const ATM_STEPS: GuideItem[] = [
  {
    title: { ja: 'ATM を選ぶ', en: 'Choose an ATM' },
    body: {
      ja: '銀行の建物の中や空港の ATM が安心です。カードの国際ブランド（Visa・Mastercard・JCB など）のマークがあるかを確かめます。',
      en: 'ATMs inside banks or at the airport are safest. Check that it shows your card network (Visa, Mastercard, JCB, …).',
    },
  },
  {
    title: { ja: 'カードを入れ、言語を「English」にする', en: 'Insert your card and choose English' },
    body: { ja: 'カードを入れてすぐ抜く方式の ATM もあります。', en: 'Some ATMs ask you to insert and remove the card straight away.' },
  },
  {
    title: { ja: '暗証番号（PIN）を入れる', en: 'Enter your PIN' },
    body: {
      ja: '4 桁です。6 桁の欄が出ても、4 桁を入れて ENTER で進めることが多いです。何度も間違えると、カードが止まったり戻らなかったりします。',
      en: 'Use your 4 digits. If the screen shows 6 boxes, entering 4 and pressing ENTER usually works. Several wrong tries can block or keep your card.',
    },
    emphasis: 'warn',
  },
  { title: { ja: '「WITHDRAWAL（引き出し）」を選ぶ', en: 'Choose WITHDRAWAL' } },
  {
    title: { ja: '口座を選ぶ: クレジットカードは「CREDIT」', en: 'Choose the account: CREDIT for a credit card' },
    body: {
      ja: 'デビットカード・国際キャッシュカードは「SAVINGS」（または CHECKING）。違う口座を選ぶとエラーになります。',
      en: 'For a debit or cash card choose SAVINGS (or CHECKING). The wrong account gives an error.',
    },
    emphasis: 'warn',
  },
  {
    title: { ja: '金額を選ぶ', en: 'Choose the amount' },
    body: {
      ja: '現地の手数料は 1 回ごとにかかるので、必要な額をまとめて引き出すほうが得です。',
      en: 'The local fee is per withdrawal, so taking what you need in one go costs less.',
    },
  },
  {
    title: { ja: '手数料の画面で金額を確かめる', en: 'Check the fee screen' },
    body: {
      ja: '現地の ATM の手数料が出ます。高すぎると思ったら「CANCEL」で中止し、別の銀行の ATM を探します。',
      en: 'The local ATM fee appears here. If it is too high, press CANCEL and find another bank ATM.',
    },
    emphasis: 'danger',
  },
  {
    title: { ja: '「円で精算」を聞かれたら断る', en: 'Decline being charged in your home currency' },
    body: {
      ja: '「Without conversion」「Decline」、または現地通貨を選びます。円を選ぶと ATM 側のレートが使われ、数%〜10% 以上割高になることがあります。',
      en: 'Choose "Without conversion", "Decline" or the local currency. Choosing your home currency uses the ATM\'s own rate, which can cost several percent to over 10% more.',
    },
    emphasis: 'danger',
  },
  {
    title: { ja: '現金・カード・明細を受け取る', en: 'Take your cash, card and receipt' },
    body: { ja: 'カードが現金より後に出てくる機種もあります。カードの取り忘れに注意します。', en: 'Some machines return the card after the cash. Make sure you take it.' },
    emphasis: 'warn',
  },
  {
    title: { ja: '初期画面に戻るまで離れない', en: 'Stay until the start screen returns' },
    body: {
      ja: '続けて操作できる機種があります。「別の取引をするか」には「NO」、最後に「FINISH」「END」を押す機種もあります。',
      en: 'Some machines stay signed in. Answer NO to "another transaction", and press FINISH or END if the machine asks.',
    },
  },
];

/** 損しやすいポイント */
export const ATM_PITFALLS: GuideItem[] = [
  {
    title: { ja: '「円で精算」を選ぶ', en: 'Accepting your home currency' },
    body: { ja: 'ATM 側のレートで、数%〜10% 以上割高になることがあります。必ず現地通貨で。', en: "The ATM's rate can cost several percent to over 10% more. Always choose the local currency." },
    emphasis: 'danger',
  },
  {
    title: { ja: '少しずつ何度も引き出す', en: 'Many small withdrawals' },
    body: { ja: '現地の手数料とカード会社の利用料が、回数分かかります。', en: 'The local fee and your issuer fee are charged every time.' },
    emphasis: 'danger',
  },
  {
    title: { ja: '請求日まで返済を待つ', en: 'Waiting for the statement to repay' },
    body: { ja: '利息は日割りで増えます。帰国後すぐ、カード会社に繰上げ返済を申し込みます。', en: 'Interest grows daily. Ask your issuer to repay early as soon as you are home.' },
    emphasis: 'danger',
  },
  {
    title: { ja: '観光地の路上にある銀行以外の ATM', en: 'Non-bank ATMs in tourist spots' },
    body: { ja: '手数料が高く、「円で精算」を強く勧めてくることが多いです。銀行の ATM を探します。', en: 'They often charge high fees and push home-currency conversion. Look for a bank ATM.' },
    emphasis: 'warn',
  },
  {
    title: { ja: '人の少ない ATM・声をかけてくる人', en: 'Quiet ATMs and helpful strangers' },
    body: {
      ja: 'スキミングやのぞき見の被害があります。暗証番号は手で隠し、手伝いを申し出る人には頼りません。',
      en: 'Skimming and shoulder-surfing happen. Cover the keypad and do not accept help from strangers.',
    },
    emphasis: 'warn',
  },
];

/** 利息の例に使う年利（%） */
export const EXAMPLE_APR = 18;
/** 利息の例の返済までの日数 */
export const EXAMPLE_DAYS = [5, 30, 60] as const;

/** 日割りの利息（利用額 × 年利 × 日数 ÷ 365） */
export function cashAdvanceInterest(amount: number, aprPercent: number, days: number): number {
  return (amount * aprPercent * days) / 36500;
}

export interface SpecialFact {
  label: Text;
  value: Text;
}

export interface SpecialRegion {
  id: string;
  /** 国旗と名前に使う国（ヨーロッパは EU） */
  flag: string;
  /** 国の名前を Intl から引けない地域の名前 */
  name?: Text;
  /** 現在地からこの地域を選ぶための国の一覧 */
  countries: string[];
  facts: SpecialFact[];
  tips: GuideItem[];
  src: SourceId;
}

const EUROPE = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'NO', 'IS', 'GB'];

const FEE: Text = { ja: '現地の ATM の手数料', en: 'Local ATM fee' };
const LIMIT: Text = { ja: '1 回に引き出せる額', en: 'Per withdrawal' };

export const SPECIAL_REGIONS: SpecialRegion[] = [
  {
    id: 'TH',
    flag: 'TH',
    countries: ['TH'],
    src: 'th',
    facts: [
      { label: FEE, value: { ja: '1 回 250 バーツ前後（Mastercard は 350 バーツの銀行も）', en: 'About ฿250 per withdrawal (some banks charge ฿350 on Mastercard)' } },
      { label: LIMIT, value: { ja: '多くは 20,000 バーツまで（25,000〜30,000 の機械も）', en: 'Usually up to ฿20,000 (some allow ฿25,000–30,000)' } },
    ],
    tips: [
      {
        title: { ja: '手数料が高いので、まとめて引き出す', en: 'Fees are high — withdraw in one go' },
        body: { ja: '金額に関係なく 1 回ごとにかかります。古い情報では 220 バーツとされていますが、2026 年に値上げした銀行があります。', en: 'The fee is the same whatever the amount. Older guides say ฿220, but several banks raised it in 2026.' },
        emphasis: 'danger',
      },
    ],
  },
  {
    id: 'US',
    flag: 'US',
    countries: ['US'],
    src: 'us',
    facts: [
      { label: FEE, value: { ja: 'ATM の持ち主の手数料は平均 約 3 ドル（2025 年の調査で 3.22 ドル）', en: 'Owner surcharge averages about $3 ($3.22 in a 2025 survey)' } },
      { label: { ja: '高くなりやすい場所', en: 'Pricier locations' }, value: { ja: '空港・ホテル・コンビニ・観光地の独立系 ATM', en: 'Airports, hotels, convenience stores and non-bank ATMs' } },
    ],
    tips: [
      { title: { ja: '大手銀行の ATM を使う', en: 'Use a major bank ATM' }, body: { ja: '支店の中の ATM が安心です。', en: 'ATMs inside a branch are safest.' } },
      { title: { ja: '口座は「CREDIT」', en: 'Choose the CREDIT account' }, body: { ja: '「CHECKING」を選ぶとエラーになります（デビットカードは逆）。', en: 'CHECKING gives an error (the opposite for debit cards).' }, emphasis: 'warn' },
    ],
  },
  {
    id: 'KR',
    flag: 'KR',
    countries: ['KR'],
    src: 'kr',
    facts: [
      { label: { ja: '使える ATM', en: 'Which ATMs' }, value: { ja: '「Global ATM」の表示がある ATM。普通の ATM は海外のカードを読めないことが多い', en: 'Look for a "Global ATM" sign — regular ATMs often reject foreign cards' } },
      { label: FEE, value: { ja: '1 回 3,000〜4,500 ウォン程度', en: 'About ₩3,000–4,500 per withdrawal' } },
      { label: LIMIT, value: { ja: '30 万〜100 万ウォン（機械による）', en: '₩300,000–1,000,000 depending on the machine' } },
    ],
    tips: [
      { title: { ja: '暗証番号は 4 桁＋ENTER', en: 'Enter 4 digits, then ENTER' }, body: { ja: '6 桁の欄が出ても、4 桁を入れて ENTER で進めることが多いです。', en: 'If 6 boxes appear, 4 digits and ENTER usually works.' }, emphasis: 'warn' },
    ],
  },
  {
    id: 'CN',
    flag: 'CN',
    countries: ['CN'],
    src: 'cn',
    facts: [
      { label: { ja: '使える ATM', en: 'Which ATMs' }, value: { ja: '中国銀行・中国工商銀行・中国建設銀行など大手銀行の ATM。スーパーや駅の ATM は銀聯（UnionPay）専用が多い', en: 'Major banks such as Bank of China, ICBC and CCB. Supermarket and metro ATMs are often UnionPay-only' } },
      { label: FEE, value: { ja: '1 回 20〜30 元程度', en: 'About ¥20–30 per withdrawal' } },
      { label: LIMIT, value: { ja: '2,500〜3,000 元程度（5,000 元の銀行も）', en: 'About ¥2,500–3,000 (some banks allow ¥5,000)' } },
    ],
    tips: [
      {
        title: { ja: '現金よりスマホ決済が中心', en: 'Mobile payments come first' },
        body: { ja: 'Alipay・WeChat Pay は海外のカードを登録して使えます。現金は少額にとどめ、念のためだけに持ちます。', en: 'Alipay and WeChat Pay accept foreign cards. Keep cash small, as a backup.' },
      },
      { title: { ja: '暗証番号は 4 桁＋ENTER', en: 'Enter 4 digits, then ENTER' }, body: { ja: '6 桁の欄が出ても、4 桁を入れて ENTER で進めることが多いです。', en: 'If 6 boxes appear, 4 digits and ENTER usually works.' }, emphasis: 'warn' },
    ],
  },
  {
    id: 'VN',
    flag: 'VN',
    countries: ['VN'],
    src: 'vn',
    facts: [
      { label: FEE, value: { ja: '銀行によって大きく違う（定額 2 万〜6.6 万ドン、または金額の 3〜5%）', en: 'Varies widely by bank (₫20,000–66,000 flat, or 3–5% of the amount)' } },
      { label: LIMIT, value: { ja: '200 万〜1,000 万ドン（銀行・機械による）', en: '₫2–10 million depending on bank and machine' } },
    ],
    tips: [
      {
        title: { ja: '% で取る銀行に注意', en: 'Watch for percentage fees' },
        body: { ja: '大きな額を引き出すと、% の手数料はかなりの額になります。画面の手数料を必ず確かめます。', en: 'On a large withdrawal a percentage fee adds up. Always check the fee on screen.' },
        emphasis: 'danger',
      },
      { title: { ja: '桁を確かめる', en: 'Count the zeros' }, body: { ja: '金額の桁が多いので、0 の数を打ち間違えやすいです。', en: 'Amounts have many zeros, so it is easy to mistype.' }, emphasis: 'warn' },
    ],
  },
  {
    id: 'PH',
    flag: 'PH',
    countries: ['PH'],
    src: 'ph',
    facts: [
      { label: FEE, value: { ja: '1 回 250 ペソ前後（300 ペソの銀行も）', en: 'About ₱250 per withdrawal (some banks ₱300)' } },
      { label: LIMIT, value: { ja: '1 万〜2 万ペソ', en: '₱10,000–20,000' } },
    ],
    tips: [
      {
        title: { ja: '上限が低く、手数料は回数ごと', en: 'Low limit, fee every time' },
        body: { ja: '多めに必要なときは回数が増え、手数料がかさみます。HSBC は手数料なし・上限高めとの情報が多いですが、店舗はマニラ・セブなどに限られます。', en: 'Needing more means more withdrawals and more fees. HSBC is reported to charge nothing with a higher limit, but has few branches (mostly Manila and Cebu).' },
        emphasis: 'danger',
      },
    ],
  },
  {
    id: 'IN',
    flag: 'IN',
    countries: ['IN'],
    src: 'in',
    facts: [
      { label: LIMIT, value: { ja: '多くは 1 万ルピーまで（2 万ルピーの銀行も）', en: 'Usually up to ₹10,000 (some banks ₹20,000)' } },
      { label: FEE, value: { ja: '銀行によって無料〜数百ルピー', en: 'Free to a few hundred rupees depending on the bank' } },
    ],
    tips: [
      { title: { ja: '現金が切れている ATM がある', en: 'Some ATMs run out of cash' }, body: { ja: '必要になる前に、余裕を持って引き出します。', en: 'Withdraw before you run low.' }, emphasis: 'warn' },
    ],
  },
  {
    id: 'EU',
    flag: 'EU',
    name: { ja: 'ヨーロッパ（観光地）', en: 'Europe (tourist areas)' },
    countries: EUROPE,
    src: 'eu',
    facts: [
      { label: { ja: '避けたい ATM', en: 'ATMs to avoid' }, value: { ja: 'Euronet など、銀行以外が置く ATM（観光地に多い）', en: 'Non-bank ATMs such as Euronet, common in tourist areas' } },
      { label: FEE, value: { ja: '銀行以外の ATM は 1 回 1.95〜4.99 ユーロ程度、さらに円で精算すると最大 13% ほど上乗せ', en: 'Non-bank ATMs charge about €1.95–4.99, and home-currency conversion can add up to about 13%' } },
    ],
    tips: [
      {
        title: { ja: '「円で精算」を強く勧めてくる', en: 'They push home-currency conversion' },
        body: { ja: '画面の選択肢がわかりにくいことがあります。「Without conversion」「Decline」を選びます。', en: 'The options can be confusing. Choose "Without conversion" or "Decline".' },
        emphasis: 'danger',
      },
      { title: { ja: '銀行の支店の ATM を使う', en: 'Use an ATM at a bank branch' }, body: { ja: '手数料が無料か安いことが多いです。', en: 'They are often free or cheaper.' } },
    ],
  },
];

/** 現在地の国から、特殊な地域を探す（無ければ一般） */
export function regionForCountry(country: string | undefined): SpecialRegion | undefined {
  if (!country) return undefined;
  return SPECIAL_REGIONS.find((r) => r.countries.includes(country));
}
