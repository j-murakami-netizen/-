# 療養型病棟 経営・人員配置シミュレーター

このプロジェクトは、療養型病棟向けの経営・人員配置シミュレーターです。診療報酬マスターや加算、人員基準、費用テンプレートはクラウドマスターから取得し、入力変更に応じて即時計算します。

## 概要

- Next.js + TypeScript + React + Tailwind CSS
- マスター情報はアプリ内に永続保存しない
- `localStorage`は入力シナリオ保存のみに使用
- `npm run build` が成功する構成

## 起動方法

1. 依存関係をインストール

```bash
npm install
```

2. 開発サーバーを起動

```bash
npm run dev
```

3. ブラウザでアクセス

```text
http://localhost:3000
```

## 環境変数

`.env.example` を参考にして `.env` を作成してください。

- `NEXT_PUBLIC_MASTER_BASE_URL`: マスター取得先のベースURL

例:

```bash
NEXT_PUBLIC_MASTER_BASE_URL=https://example.com/master
```

## クラウドマスター連携方法

アプリは次のエンドポイントに対して `GET` リクエストを送信します。

- `/fee-master.json`
- `/addon-master.json`
- `/staff-standard-master.json`
- `/cost-template-master.json`

`NEXT_PUBLIC_MASTER_BASE_URL` を切り替えることで、ローカルモックと本番マスターを選択できます。

## mock-masterの使い方

`public/mock-master` にサンプルマスターを配置済みです。ローカル動作確認には `.env` を次のように設定してください。

```bash
NEXT_PUBLIC_MASTER_BASE_URL=/mock-master
```

その後、`npm run dev` でブラウザにアクセスすると、モックマスターで動作します。

## 計算式一覧

- 稼働患者数 = 病床数 × 稼働率
- 区分別患者数 = 稼働患者数 × 患者区分割合
- 区分別月間売上 = 区分別患者数 × 1日点数 × 10円 × 月日数
- 総売上 = 区分別月間売上の合計 + 加算合計
- 必要人数 = 稼働患者数 ÷ 配置基準
- 人件費 = 必要人数 × 月額単価
- 総費用 = 人件費 + 固定費
- 利益 = 総売上 - 総費用
- 利益率 = 利益 ÷ 総売上
- 満床時売上 = 病床数 × 平均1日単価 × 月日数
- 損益分岐稼働率 = 総費用 ÷ 満床時売上

## 今後の拡張案

- 患者構成の区分を動的に追加／削除可能にする
- マスター取得結果を画面で編集保存せずに一時保持する
- CSV出力やPDFレポート出力
- イベント履歴やシナリオ比較機能
- 本番クラウドAPIとの認証連携
