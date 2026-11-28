# Webサービス管理を使う

## 見本のページを開く

`web-services.html?preview=1` で見本データを表示できます。ローカルで開いたHTMLのアドレス末尾にも `?preview=1` を付けられます。実データはHTMLに含まれていません。

サービス名を押すと、ユーザID・PID・メール・電話番号・登録日付・詳細まで確認できます。PIDは詳細画面で「表示する」を押すと表示されます。

## Supabaseを設定する

1. 既存のポータルと同じSupabaseプロジェクトの **SQL Editor** で `web-services-setup.sql` を実行します。
2. **Authentication → Users** で、一覧を利用する既存ユーザーのUUIDを確認します。
3. **Edge Functions → Secrets** に次の2つを登録します。

   | 名前 | 設定する値 |
   | --- | --- |
   | `WEB_SERVICE_OWNER_ID` | 手順2のSupabaseユーザーUUID |
   | `AIRTABLE_WEB_SERVICES_TOKEN` | 指定されたAirtableベースを対象とし、`data.records:read` スコープを付けた個人アクセストークン |

   接続先のAirtableはベース `app4kSt3GvCAmGnyA`、テーブル `tblcIpXPCYDDhi42d`、ビュー `viw6QVIXhfPVeTyvJ` に設定済みです。トークンをHTMLやGitHubのファイルに記載する必要はありません。

4. `supabase/functions/sync-web-services/index.ts` を、同じプロジェクトの関数 `sync-web-services` としてデプロイします。

   ```sh
   supabase functions deploy sync-web-services --project-ref YOUR_PROJECT_REF --no-verify-jwt
   ```

   Supabaseの関数内で毎回Auth APIへユーザーを照会し、許可したUUIDと照合します。この実装では、その照合で認証するため、ゲートウェイのJWT検証を無効にしています。Dashboardから作成する場合も同名の関数を作り、上記ファイルの内容を貼り付け、JWT検証を無効にします。

   関数は既存の固定資産連携と同じ `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY` の組み込み環境変数を使います。

## ポータルに追加する

1. GitHubリポジトリのルートへ `web-services.html` を追加します。
2. 同梱の更新済み `index.html` を反映すると、「アプリ」に「Webサービス管理」が追加されます。
3. 既存の `config.js` と `vendor/supabase.js` を使い、ポータルのログインを共有します。
4. ログイン後、Webサービス管理の **データ読み込み** を押します。Airtableの指定ビューを全ページ取得し、Supabaseへの保存が完了してから一覧を更新します。次回は保存済みの一覧を表示します。

一覧では検索、種類・重要度による絞り込み、並べ替えができます。PCでは表、スマホでは横スクロール不要のカード形式です。Airtable側の変更は「データ読み込み」で取り込みます。指定ビューから外れたレコードは、次の正常な読み込みで保存済み一覧からも外れます。途中で取得・保存に失敗した場合は、前回の一覧を表示します。

ユーザIDやPIDを含むデータは、Supabaseの所有者限定テーブルに保存します。PIDの表示切り替えは画面上の目隠しであり、暗号化を追加する機能ではありません。変更は詳細画面の「Airtableで開く」から行えます。

配信元を変更する場合は、Secretsの `WEB_SERVICE_APP_ORIGIN` に `https://example.com` のようなオリジンを設定します。初期値は `https://yugawamonkey.github.io` です。

## 参考

- [AirtableのWeb API](https://support.airtable.com/articles/6292134965-getting-started-with-airtable-s-web-api)
- [SupabaseのEdge Functions](https://supabase.com/docs/guides/functions)
- [Supabaseの関数の認証](https://supabase.com/docs/guides/functions/auth)
