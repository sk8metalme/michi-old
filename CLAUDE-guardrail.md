# Guardrail - 学習済みルール

このファイルは、会話履歴から自動的に学習した内容を蓄積します。

## プロジェクト仕様

- **2026-01-13** Git Provider 設定は階層的優先順位で管理する
  - リポジトリレベル > プロジェクトレベル > グローバルレベル > 環境変数 > デフォルト値
  - Multi-Repo 機能ではリポジトリごとに異なるドメインを設定可能
  - 後方互換性のため、デフォルト値は必ず設定する（例: `github.com`）

- **2026-01-13** Onion Architecture の依存方向を厳密に守る
  - Presentation → Infrastructure → Application → Domain
  - Infrastructure 層でセキュリティ検証を実装（URL injection, path traversal, HTTPS enforcement）
  - Domain 層は外部ライブラリ依存禁止

- **2026-01-13** TDD（Test-Driven Development）を基本とする
  - Red-Green-Refactor サイクルを遵守
  - 新機能は必ずテストから書く
  - Phase ごとにコミットを分割（Phase 1: Infrastructure, Phase 2: Core Logic, Phase 3: Commands, Phase 4: Documentation）

## エラー対応

- **2026-01-13** Zod の `refine()` で複雑なバリデーションを行うと型エラーが発生する
  - 症状: `Argument of type '(val: any) => { message: string; }' is not assignable...`
  - 解決策: `superRefine()` を使用して `ctx.addIssue()` でエラーを追加
  - 例: `superRefine((url, ctx) => { if (!result.valid) { ctx.addIssue({ code: z.ZodIssueCode.custom, message: result.error }); } })`

- **2026-01-13** GitHub PAT トークンの長さ検証に注意
  - GitHub PAT は prefix（`ghp_`, `github_pat_` 等）の後に最低36文字必要
  - テストで短いトークンを使うとバリデーションエラーになる
  - 例: `ghp_1234567890abcdefghijklmnopqrstuvwxyz1234`（36文字以上）

- **2026-01-13** テンプレートリテラル内の正規表現でエスケープ不要
  - ESLint エラー: `Unnecessary escape character: \/`
  - 原因: テンプレートリテラル内では `/` のエスケープ（`\\/`）は不要
  - 修正: ``const pattern = new RegExp(`${domain}[:/]...`);``

- **2026-01-13** SSH URL からのドメイン抽出に対応が必要
  - `extractDomainFromUrl()` は当初 HTTPS URL のみ対応
  - SSH URL（`git@github.com:owner/repo.git`）からもドメインを抽出する必要がある
  - 解決策: SSH パターン `/^git@([^:]+):/` を追加

## コーディング規約

- **2026-01-13** 大規模な機能追加は Phase ごとにコミットを分割する
  - Phase 1: Infrastructure Setup（基盤構築）
  - Phase 2: Core Logic Migration（既存コードの置き換え）
  - Phase 3: Commands Migration（コマンド層の更新）
  - Phase 4: Documentation Update（ドキュメント更新）
  - 各 Phase 完了後に必ず全テスト・型チェック・Lint・アーキテクチャテストを実行

- **2026-01-13** コミットメッセージに詳細な情報を含める
  - 変更内容（Before/After で明示）
  - 影響範囲
  - テスト結果
  - 次のフェーズへの情報
  - Co-Authored-By タグを含める

- **2026-01-13** 後方互換性を常に維持する
  - デフォルト値を設定することで既存の動作を保証
  - 既存テストが全て通ることを確認
  - 新機能はオプショナルにする

## Tips

- **2026-01-13** Zod で動的な検証が必要な場合は `superRefine` を使う
  - `refine()` よりも柔軟なエラーハンドリングが可能
  - `ctx.addIssue()` で複数のエラーを追加できる
  - カスタムエラーコード（`z.ZodIssueCode.custom`）を使用可能

- **2026-01-13** GitHub Enterprise 対応では環境変数とデフォルト値の両方を提供する
  - 環境変数: `GIT_PROVIDER_DOMAIN`, `GIT_PROVIDER_ORGANIZATION`, etc.
  - デフォルト値: `github.com`, `yourorg`（後方互換性のため）
  - Multi-Repo ではリポジトリレベルの設定が最優先される

- **2026-01-13** セキュリティ検証は Infrastructure 層で実装する
  - URL injection 対策: 危険なスキーム（`javascript:`, `file:`, `data:` 等）を拒否
  - Path traversal 対策: `../` や `..\\` を検出
  - HTTPS 強制: `http://` を拒否
  - 機密情報マスキング: ログ出力時に Bearer トークン、GitHub PAT、API キー等をマスク

- **2026-01-13** SSH URL と HTTPS URL の両方に対応する場合
  - ドメイン抽出: HTTPS パターン `/^https?:\/\/([^/]+)\//` と SSH パターン `/^git@([^:]+):/` の両方を実装
  - URL 検証: プロトコルごとに異なる検証ロジックを用意
  - スキーマ定義: SSH URL も受け入れるように正規表現を調整

---

最終更新: 2026-01-13
このファイルは `/guardrail-builder` スキルにより自動更新されます。
