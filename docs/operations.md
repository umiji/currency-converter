# 運用の手順

想定読者: このアプリを Vercel に置いて動かす人（作者）。

## 1. 初めて置くとき

1. GitHub にリポジトリを作り、このフォルダを押し上げる（非公開でよい）。
2. Vercel で、そのリポジトリから新しいプロジェクトを作る。設定は `vercel.json` に書いてあるので、変える必要は無い。
3. Vercel のプロジェクトの環境変数に、次を**本番（Production）だけ**に設定する。プレビュー（Preview）には設定しない（公開された試験用の住所から、回数を使われないように）。
   - `OXR_APP_ID`: Open Exchange Rates のアクセス用のキー。無ければ Frankfurter だけで動く（更新は 1 日に数回）。
   - 名前を `VITE_` で始めない（始めると、画面のファイルに埋め込まれて公開される）。
4. （任意、推奨）Vercel の連携の機能（Marketplace → Upstash）で Redis を作り、プロジェクトにつなぐ。`KV_REST_API_URL` と `KV_REST_API_TOKEN` が自動で入る。これで、地域をまたいでも Open Exchange Rates への問い合わせが 1 時間に 1 回に抑えられる（設計書 DD-04）。
5. GitHub のリポジトリの Settings → Variables に、次を設定する。
   - `RATES_URL`: `https://<プロジェクト名>.vercel.app/api/rates`
   - `EXPECT_OXR`: `OXR_APP_ID` を設定したなら `true`
6. GitHub の Actions のタブで、`rates-monitor` を手で 1 回動かし、成功することを確かめる。
7. Upstash を設定したら、`.github/workflows/rates-monitor.yml` の cron を `'17 * * * *'` に変える。

## 2. 確かめ方

- `curl https://<プロジェクト名>.vercel.app/api/rates` で、`"source":"oxr"` と `fetchedAt` が返る。
- `curl "https://<プロジェクト名>.vercel.app/api/rates?x=1"` が 400 を返す（取っておいた結果の迂回を防いでいる）。
- 取得の記録（Upstash を使う場合）: Upstash の画面で `LRANGE rates:log 0 20`。

## 3. 壊れた版を配ってしまったとき（オフライン用の仕組みを消す）

端末に取っておかれた壊れた版は、次の版を配るまで残る。急いで消すときは、次の手順をとる。

1. `vite.config.ts` の `VitePWA` の設定を一時的に `selfDestroying: true` にして組み立て、配る。これは、自分を消して取っておいたファイルを消すオフライン用の仕組みを出す、vite-plugin-pwa の機能。
2. 利用者が一度開けば、古い仕組みが消える。直した版を配ったら、`selfDestroying` を外す。

## 4. 費用と上限（2026-11-28 時点）

| サービス | 無料の上限 | 超えたら |
|---|---|---|
| Open Exchange Rates | 月 1,000 回 | その月は Frankfurter の値になる（アプリは止まらない。見張りが知らせる） |
| Vercel Hobby | 処理の実行 月 100 万回など | 30 日止まる |
| Upstash Redis | 月 50 万回の命令 | 止まる（共有の保存先無しの動きに戻る） |

Vercel の無料プランは、規約で商用の利用ができない。広告か Pro を入れる前に、Cloudflare に移るか有料プランにする（要件定義書 D-12）。
