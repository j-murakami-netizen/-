# LTC Manager

療養型病棟向けの経営・人員配置シミュレーターです。診療報酬マスター、加算、人員基準、費用テンプレートはJSON/APIから取得し、ユーザー別の設定と月次実績はSupabase Auth + Supabase DBへ保存します。

## 概要

- Next.js + TypeScript + React + Tailwind CSS
- Supabase Authによるログイン、新規登録、ログアウト、パスワード再設定
- Supabase DBによるユーザー別設定保存、次回ログイン時の自動読み込み
- 月次実績保存、前月比較、3カ月比較、前年同月比較、任意期間比較
- 数字から読み取れるオートレビューとPDCA提案
- 予算期間設定: 月次、四半期、半期、年度、任意期間
- マスター情報はアプリ内に永続保存しない
- `localStorage` は入力シナリオのバックアップ読込のみに使用

## 起動方法

```bash
npm ci
npm run dev
```

ブラウザで開きます。

```text
http://localhost:3000
```

## 環境変数

`.env.example` を参考に `.env.local` を作成します。

```bash
NEXT_PUBLIC_MASTER_BASE_URL=/mock-master
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## Supabase連携

1. Supabaseプロジェクトを作成します。
2. AuthenticationのEmailログインを有効にします。
3. `supabase/schema.sql` をSupabase SQL Editorで実行します。
4. `.env.local` またはVercel環境変数に `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定します。
5. アプリで新規登録またはログインします。

RLSを有効化し、ログイン中ユーザー本人のデータのみ読み書きできる構成です。

## 保存対象

- 初回設定に相当する入力条件
- 基本条件
- 患者構成
- 人員配置
- 費用
- 加算
- 予算入力と予算期間
- 月次実績
- 月次実績に紐づく患者構成、人員配置、費用内訳、加算設定、メモ

## クラウドマスター連携

`NEXT_PUBLIC_MASTER_BASE_URL` を切り替えることで取得元を変更できます。

- `GET /fee-master.json`
- `GET /addon-master.json`
- `GET /staff-standard-master.json`
- `GET /cost-template-master.json`

取得処理は `lib/masterClient.ts` に集約しています。マスター情報はDBやlocalStorageへ保存しません。

## mock-master

ローカル確認では次を設定します。

```bash
NEXT_PUBLIC_MASTER_BASE_URL=/mock-master
```

`public/mock-master` の点数や加算はシミュレーション用サンプルです。医療制度上の正式値や算定可否としては扱わず、必ず厚生労働省資料、地方厚生局、施設届出状況を確認してください。

## 計算式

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
- 予算達成率 = 月間売上 ÷ 月間目標売上
- 予算不足額 = max(0, 月間目標売上 - 月間売上)

## 分析レビュー

「分析」では保存済み月次実績から、売上、費用、利益、利益率、予算達成率、稼働患者数、空床数、人件費率、患者単価を比較します。

オートレビューでは以下を表示します。

- 良い兆候
- 注意点
- 次の確認
- Plan
- Do
- Check
- Act

## 今後の拡張案

- 複数施設管理
- 施設別権限管理
- PDF/Excel出力との月次実績連携
- 厚生労働省マスター更新フロー
