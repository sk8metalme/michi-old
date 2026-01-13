# Git Provider Configuration - 設計仕様書

**バージョン**: 1.0.0
**作成日**: 2026-01-13
**ステータス**: Draft
**対象バージョン**: michi v0.23.0+

---

## 📋 目次

- [1. 概要](#1-概要)
- [2. 背景・目的](#2-背景目的)
- [3. 要件定義](#3-要件定義)
- [4. アーキテクチャ設計](#4-アーキテクチャ設計)
- [5. 主要コンポーネント](#5-主要コンポーネント)
- [6. データ構造・スキーマ](#6-データ構造スキーマ)
- [7. セキュリティ設計](#7-セキュリティ設計)
- [8. エラーハンドリング](#8-エラーハンドリング)
- [9. テスト戦略](#9-テスト戦略)
- [10. 移行計画](#10-移行計画)
- [11. リスク管理](#11-リスク管理)
- [12. 参考資料](#12-参考資料)

---

## 1. 概要

### 1.1 設計の目的

GitHub.comからGitHub Enterpriseへの移行を容易にするため、ハードコードされた値（`github.com`, `sk8metalme`）を設定管理可能にする。

### 1.2 スコープ

- **影響範囲**: 45ファイル（github.com）、17ファイル（sk8metalme）
- **対象レイヤー**: Core Logic, Commands, Config, CI/CD, Docs, Tests
- **リポジトリ構造**: src/, plugins/, docs/, .github/, scripts/

### 1.3 主要な設計方針

| 方針 | 内容 |
|------|------|
| **後方互換性** | デフォルト値で従来通り動作（github.com, sk8metalme） |
| **階層的設定** | リポジトリ > プロジェクト > グローバル > 環境変数 > デフォルト |
| **セキュリティ優先** | URLインジェクション対策、機密情報マスキング、HTTPS強制 |
| **環境変数推奨** | 12 Factor App準拠、IaC/CI/CDとの親和性 |
| **Fail Fast** | 無効な設定値は起動時にエラーで停止 |
| **自動検出** | リポジトリURLからdomainを自動抽出 |

---

## 2. 背景・目的

### 2.1 背景

現在のmichiは、GitHub関連の値がソースコード全体にハードコードされている：

- **GitHub Domain**: `github.com` が45ファイルで使用
- **Organization**: `sk8metalme` が17ファイルで使用

これにより、以下の問題が発生：

1. **移行困難**: GitHub Enterpriseへの移行時、全ファイルを手動で変更する必要がある
2. **Multi-Repo制限**: 複数のGitHub Enterpriseドメインを扱う際、リポジトリごとの切り替えができない
3. **保守性低下**: 組織名変更時に大規模な修正が必要
4. **テスタビリティ低下**: テスト時にモックが困難

### 2.2 目的

1. **設定の集中管理**: Git Provider関連の設定を一箇所に集約
2. **柔軟な切り替え**: プロジェクト/リポジトリごとに異なるGitHub Enterpriseを使用可能
3. **セキュリティ強化**: URLインジェクション対策、機密情報保護
4. **保守性向上**: マジックナンバーを排除、変更箇所を最小化

---

## 3. 要件定義

### 3.1 機能要件

| ID | 要件 | 優先度 |
|----|------|--------|
| FR-1 | リポジトリレベルでGitHub Enterpriseドメインを切り替え可能 | 🔴 P0 |
| FR-2 | 環境変数（.env）による設定をサポート | 🔴 P0 |
| FR-3 | 設定ファイル（config.json）による設定をサポート | 🔴 P0 |
| FR-4 | リポジトリURLからdomainを自動検出 | 🟡 P1 |
| FR-5 | API Endpoint設定（GitHub API連携用） | 🟡 P1 |
| FR-6 | SSH/HTTPS プロトコル選択 | 🟢 P2 |
| FR-7 | デフォルト値による後方互換性 | 🔴 P0 |

### 3.2 非機能要件

| ID | 要件 | 指標 |
|----|------|------|
| NFR-1 | セキュリティ: URLインジェクション対策 | 悪意あるスキーム（javascript:等）を100%検出・拒否 |
| NFR-2 | セキュリティ: 機密情報保護 | ログ出力時にトークンを100%マスキング |
| NFR-3 | パフォーマンス: 設定読み込み | 起動時のオーバーヘッド < 50ms |
| NFR-4 | 保守性: テストカバレッジ | 新規コードのカバレッジ ≥ 80% |
| NFR-5 | 保守性: アーキテクチャ遵守 | Onion Architecture違反ゼロ |
| NFR-6 | 可用性: エラーメッセージ | 修正方法を含む明確なガイダンス提供 |

### 3.3 制約条件

- **既存機能を破壊しない**: 全テストが通ること
- **TDD遵守**: Red-Green-Refactorサイクルで実装
- **カバレッジ維持**: 既存の49%以上を維持
- **Onion Architecture**: 依存方向を遵守（外→内）

---

## 4. アーキテクチャ設計

### 4.1 設定の階層構造

```
┌─────────────────────────────────────────┐
│ 1. リポジトリレベル                        │ ← Multi-Repo機能
│    repository.gitProvider                │    （最優先）
└─────────────────────────────────────────┘
              ↓ (なければ)
┌─────────────────────────────────────────┐
│ 2. プロジェクトレベル                      │
│    .michi/config.json の gitProvider     │
└─────────────────────────────────────────┘
              ↓ (なければ)
┌─────────────────────────────────────────┐
│ 3. グローバルレベル                        │
│    ~/.michi/config.json の gitProvider   │
└─────────────────────────────────────────┘
              ↓ (なければ)
┌─────────────────────────────────────────┐
│ 4. 環境変数                               │ ← 推奨方法
│    GIT_PROVIDER_DOMAIN,                  │    （12 Factor App）
│    GIT_PROVIDER_ORGANIZATION, etc.       │
└─────────────────────────────────────────┘
              ↓ (なければ)
┌─────────────────────────────────────────┐
│ 5. デフォルト値                            │
│    github.com, sk8metalme                │ ← 後方互換性
└─────────────────────────────────────────┘
```

### 4.2 コンポーネント構成（Onion Architecture）

```
┌─────────────────────────────────────────────────┐
│ Presentation Layer (CLI)                         │
│  - multi-repo/add-repo.ts (URLから自動検出)        │
│  - init/setup.ts (URL生成ロジック統一)             │
└─────────────────────────────────────────────────┘
              ↓ 依存
┌─────────────────────────────────────────────────┐
│ Infrastructure Layer (External APIs)             │
│  - config/git-provider-utils.ts (主要ロジック)     │
│  - config/security-validators.ts (バリデーション)  │
│  - filesystem/project-meta.ts (リポジトリ抽出)     │
└─────────────────────────────────────────────────┘
              ↓ 依存
┌─────────────────────────────────────────────────┐
│ Domain Layer (Pure Logic)                        │
│  - config/git-providers.ts (定数・型定義)          │
│  - config/schema.ts (Zodスキーマ)                 │
└─────────────────────────────────────────────────┘
```

**依存方向**: Presentation → Infrastructure → Domain（内側は外側に依存しない）

---

## 5. 主要コンポーネント

### 5.1 git-providers.ts（定数・型定義）

**責務**: Git Provider関連の定数と型を定義

```typescript
/**
 * Git プロバイダー設定
 */
export interface GitProviderConfig {
  domain: string;            // 例: github.com, github.enterprise.com
  organization: string;      // 例: sk8metalme, your-org
  protocol: 'https' | 'ssh';
  apiEndpoint?: string;      // 例: https://api.github.com
}

/**
 * デフォルト設定（後方互換性）
 */
export const DEFAULT_GIT_PROVIDER: GitProviderConfig = {
  domain: 'github.com',
  organization: 'sk8metalme',
  protocol: 'https',
  apiEndpoint: 'https://api.github.com',
};

/**
 * 環境変数キー
 */
export const GIT_PROVIDER_ENV_KEYS = {
  DOMAIN: 'GIT_PROVIDER_DOMAIN',
  ORGANIZATION: 'GIT_PROVIDER_ORGANIZATION',
  PROTOCOL: 'GIT_PROVIDER_PROTOCOL',
  API_ENDPOINT: 'GIT_PROVIDER_API_ENDPOINT',
} as const;
```

**配置**: `src/infrastructure/config/git-providers.ts`
**依存**: なし（Pure TypeScript）

---

### 5.2 git-provider-utils.ts（ユーティリティ関数）

**責務**: Git Provider設定の取得、URL生成・検証・抽出

#### 5.2.1 設定取得（階層的優先順位）

```typescript
/**
 * Git Provider設定を取得（優先順位: リポジトリ > プロジェクト > グローバル > 環境変数 > デフォルト）
 */
export function getGitProviderConfig(
  appConfig?: AppConfig,
  repositoryOverride?: GitProviderConfig
): GitProviderConfig {
  return {
    domain:
      repositoryOverride?.domain ??
      appConfig?.gitProvider?.domain ??
      process.env[GIT_PROVIDER_ENV_KEYS.DOMAIN] ??
      DEFAULT_GIT_PROVIDER.domain,

    organization:
      repositoryOverride?.organization ??
      appConfig?.gitProvider?.organization ??
      process.env[GIT_PROVIDER_ENV_KEYS.ORGANIZATION] ??
      DEFAULT_GIT_PROVIDER.organization,

    protocol:
      (repositoryOverride?.protocol ??
      appConfig?.gitProvider?.protocol ??
      process.env[GIT_PROVIDER_ENV_KEYS.PROTOCOL] ??
      DEFAULT_GIT_PROVIDER.protocol) as 'https' | 'ssh',

    apiEndpoint:
      repositoryOverride?.apiEndpoint ??
      appConfig?.gitProvider?.apiEndpoint ??
      process.env[GIT_PROVIDER_ENV_KEYS.API_ENDPOINT] ??
      DEFAULT_GIT_PROVIDER.apiEndpoint,
  };
}
```

#### 5.2.2 URLからドメイン自動抽出

```typescript
/**
 * リポジトリURLからドメインを抽出
 * @example extractDomainFromUrl('https://github.enterprise.com/owner/repo') → 'github.enterprise.com'
 */
export function extractDomainFromUrl(url: string): string | null {
  const match = url.match(/^https?:\/\/([^/]+)\//);
  return match ? match[1] : null;
}
```

#### 5.2.3 リポジトリURL生成

```typescript
/**
 * リポジトリURLを生成
 * @example buildRepositoryUrl('myorg', 'myrepo') → 'https://github.com/myorg/myrepo'
 */
export function buildRepositoryUrl(
  owner: string,
  repo: string,
  config?: GitProviderConfig
): string {
  const { domain, protocol } = config ?? getGitProviderConfig();

  if (protocol === 'ssh') {
    return `git@${domain}:${owner}/${repo}.git`;
  }
  return `https://${domain}/${owner}/${repo}`;
}
```

#### 5.2.4 URL検証（セキュリティ強化版）

```typescript
/**
 * GitHub URL検証用の正規表現を動的生成
 */
export function createGitHubUrlPattern(domain: string = 'github.com'): RegExp {
  const escapedDomain = domain.replace(/\./g, '\\.');
  return new RegExp(`^https:\\/\\/${escapedDomain}\\/[^/]+\\/[^/]+$`);
}

/**
 * リポジトリURLの検証（セキュリティ + フォーマット）
 */
export function validateRepositoryUrl(
  url: string,
  domain?: string
): { valid: boolean; error?: string } {
  // セキュリティバリデーション
  if (!validateSecureUrl(url)) {
    return {
      valid: false,
      error: 'URL contains dangerous schemes or patterns (javascript:, file:, ../, etc.)',
    };
  }

  // フォーマット検証
  const config = getGitProviderConfig();
  const targetDomain = domain ?? config.domain;
  const pattern = createGitHubUrlPattern(targetDomain);

  if (!pattern.test(url)) {
    return {
      valid: false,
      error: `URL must match format: https://${targetDomain}/{owner}/{repo}`,
    };
  }

  return { valid: true };
}
```

#### 5.2.5 リポジトリ情報の抽出

```typescript
/**
 * リポジトリ情報の抽出（owner/repo形式）
 * @example extractRepositoryInfo('https://github.com/owner/repo.git') → 'owner/repo'
 */
export function extractRepositoryInfo(
  repoUrl: string,
  domain: string = 'github.com'
): string | null {
  const escapedDomain = domain.replace(/\./g, '\\.');
  const pattern = new RegExp(`${escapedDomain}[:/]([\\w.-]+\\/[\\w.-]+?)(\.git)?$`);
  const match = repoUrl.match(pattern);
  return match ? match[1].replace(/\.git$/, '') : null;
}
```

**配置**: `src/infrastructure/config/git-provider-utils.ts`
**依存**: `git-providers.ts`, `security-validators.ts`, `schema.ts`

---

### 5.3 security-validators.ts（セキュリティバリデーション）

**責務**: URLのセキュリティ検証、機密情報のマスキング

#### 5.3.1 URLインジェクション対策

```typescript
/**
 * URLセキュリティ検証
 * 悪意あるスキーム、パストラバーサル、不正な文字を検出
 */
export function validateSecureUrl(url: string): boolean {
  // 1. 悪意あるスキームを拒否
  const dangerousSchemes = [
    'javascript:',
    'file:',
    'data:',
    'vbscript:',
    'about:',
  ];
  if (dangerousSchemes.some(scheme => url.toLowerCase().startsWith(scheme))) {
    return false;
  }

  // 2. HTTPS強制（http:// は拒否）
  if (url.toLowerCase().startsWith('http://')) {
    return false;
  }

  // 3. パストラバーサル対策（../, ..\\ を含まない）
  if (url.includes('../') || url.includes('..\\')) {
    return false;
  }

  // 4. NULL文字対策
  if (url.includes('\0')) {
    return false;
  }

  return true;
}
```

#### 5.3.2 機密情報マスキング

```typescript
/**
 * 機密情報マスキング（ログ出力時）
 * トークン、パスワード、APIキー等を****に置換
 */
export function maskSensitiveInfo(message: string): string {
  let masked = message;

  // 1. Bearer トークンをマスキング
  masked = masked.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1****');

  // 2. GitHub Personal Access Token (ghp_, gho_, ghu_, ghs_, ghr_ プレフィックス)
  masked = masked.replace(/\b(gh[pousr]_[A-Za-z0-9]{36,255})\b/g, '****');

  // 3. URL内の認証情報 (https://user:pass@domain.com)
  masked = masked.replace(/(https?:\/\/)([^:]+):([^@]+)@/g, '$1****:****@');

  // 4. apiToken, token, password等のキーの値
  masked = masked.replace(/("(?:api)?[Tt]oken"|"password")\s*:\s*"[^"]+"/g, '$1: "****"');

  return masked;
}
```

#### 5.3.3 安全なエラーメッセージ生成

```typescript
/**
 * エラーメッセージの安全な生成
 * 機密情報を含まず、明確な修正ガイドを提供
 */
export function createSafeErrorMessage(
  field: string,
  value: unknown,
  issue: string
): string {
  const maskedValue = typeof value === 'string'
    ? maskSensitiveInfo(value)
    : String(value);

  return `Invalid ${field}: ${maskedValue}. ${issue}

Suggested fix:
- Ensure the value follows the correct format
- Check for typos in the configuration
- Refer to documentation: https://github.com/sk8metalme/michi#configuration`;
}
```

**配置**: `src/infrastructure/config/security-validators.ts`
**依存**: なし（Pure TypeScript）

---

## 6. データ構造・スキーマ

### 6.1 Zodスキーマ定義

#### 6.1.1 GitProviderConfigSchema

```typescript
// src/infrastructure/config/schema.ts

import { z } from 'zod';

/**
 * Git プロバイダー設定スキーマ
 */
export const GitProviderConfigSchema = z.object({
  domain: z.string().default('github.com'),
  organization: z.string().default('sk8metalme'),
  protocol: z.enum(['https', 'ssh']).default('https'),
  apiEndpoint: z.string().url().optional(),
});

export type GitProviderConfig = z.infer<typeof GitProviderConfigSchema>;
```

#### 6.1.2 RepositorySchema（拡張）

```typescript
/**
 * Multi-Repo リポジトリスキーマ（gitProvider追加）
 */
export const RepositorySchema = z.object({
  name: z.string().min(1),
  url: z
    .string()
    .url()
    .refine(
      (url) => {
        const result = validateRepositoryUrl(url);
        return result.valid;
      },
      (val) => {
        const result = validateRepositoryUrl(val);
        return {
          message: result.error ?? 'Invalid GitHub repository URL',
        };
      }
    ),
  branch: z.string().default('main'),
  localPath: z
    .string()
    .optional()
    .refine(/* 既存のlocalPathバリデーション */),
  gitProvider: GitProviderConfigSchema.optional(), // ← 新規追加
});

export type Repository = z.infer<typeof RepositorySchema>;
```

#### 6.1.3 AppConfigSchema（拡張）

```typescript
/**
 * 全体設定スキーマ（gitProvider追加）
 */
export const AppConfigSchema = z.object({
  confluence: ConfluenceConfigSchema.optional(),
  jira: JiraConfigSchema.optional(),
  workflow: WorkflowConfigSchema.optional(),
  validation: ValidationConfigSchema.optional(),
  atlassian: AtlassianConfigSchema.optional(),
  project: ProjectMetaSchema.optional(),
  multiRepoProjects: z.array(MultiRepoProjectSchema).default([]),
  gitProvider: GitProviderConfigSchema.optional(), // ← 新規追加
});

export type AppConfig = z.infer<typeof AppConfigSchema>;
```

### 6.2 設定ファイル例

#### 6.2.1 環境変数（.env）- 推奨

```bash
# ~/.michi/.env または プロジェクトルート/.env

# GitHub Enterprise設定
GIT_PROVIDER_DOMAIN=github.enterprise.com
GIT_PROVIDER_ORGANIZATION=mycompany
GIT_PROVIDER_PROTOCOL=https
GIT_PROVIDER_API_ENDPOINT=https://github.enterprise.com/api/v3
```

#### 6.2.2 設定ファイル（config.json）

```json
// ~/.michi/config.json または .michi/config.json
{
  "gitProvider": {
    "domain": "github.enterprise.com",
    "organization": "mycompany",
    "protocol": "https",
    "apiEndpoint": "https://github.enterprise.com/api/v3"
  }
}
```

#### 6.2.3 Multi-Repo（リポジトリごとの設定）

```json
// .michi/config.json
{
  "multiRepoProjects": [
    {
      "name": "my-project",
      "jiraKey": "PROJ",
      "confluenceSpace": "TEAM",
      "createdAt": "2026-01-13T00:00:00Z",
      "repositories": [
        {
          "name": "repo1",
          "url": "https://github.com/owner/repo1",
          "branch": "main",
          "gitProvider": {
            "domain": "github.com",
            "organization": "owner"
          }
        },
        {
          "name": "repo2",
          "url": "https://github.enterprise.com/mycompany/repo2",
          "branch": "main",
          "gitProvider": {
            "domain": "github.enterprise.com",
            "organization": "mycompany",
            "apiEndpoint": "https://github.enterprise.com/api/v3"
          }
        }
      ]
    }
  ]
}
```

---

## 7. セキュリティ設計

### 7.1 セキュリティ要件

| 脅威 | 対策 | 実装箇所 |
|------|------|---------|
| **URLインジェクション** | 悪意あるスキーム（javascript:, file:, data:）の検出・拒否 | `validateSecureUrl()` |
| **パストラバーサル** | `../`, `..\` を含むURLの拒否 | `validateSecureUrl()` |
| **NULL文字攻撃** | `\0` を含むURLの拒否 | `validateSecureUrl()` |
| **HTTP通信** | HTTPS強制、http:// URLの拒否 | `validateSecureUrl()` |
| **機密情報漏洩** | ログ出力時にトークン・パスワードをマスキング | `maskSensitiveInfo()` |
| **設定改ざん** | Zodスキーマによる厳格なバリデーション | `GitProviderConfigSchema` |

### 7.2 セキュリティチェックリスト

実装時に以下を確認：

- [ ] すべてのユーザー入力URLに対して`validateSecureUrl()`を実行
- [ ] エラーメッセージに機密情報を含まない（`maskSensitiveInfo()`使用）
- [ ] API Endpointは設定に含むが、トークンは環境変数で別管理
- [ ] ログ出力時は必ず`maskSensitiveInfo()`を通す
- [ ] Zodスキーマのrefineで追加のセキュリティ検証を実施
- [ ] テストコードでセキュリティ境界をテスト（悪意ある入力を試す）

---

## 8. エラーハンドリング

### 8.1 エラー戦略: Fail Fast

**方針**: 無効な設定値を検出時、即座にエラーで停止し、明確な修正ガイドを提供

### 8.2 エラーメッセージ例

#### 8.2.1 無効なURL（http://）

```bash
Error: Invalid URL: http://github.com/owner/repo
Reason: HTTPS is required. HTTP URLs are not allowed for security reasons.

Suggested fix:
- Change to HTTPS: https://github.com/owner/repo
- Check your Git remote configuration

Documentation: https://github.com/sk8metalme/michi/docs/guides/github-enterprise-migration.md
```

#### 8.2.2 悪意あるスキーム

```bash
Error: Invalid URL: javascript:****
Reason: URL contains dangerous schemes (javascript:, file:, data:, etc.)

Suggested fix:
- Ensure the URL is a valid HTTPS GitHub repository URL
- Format: https://{domain}/{owner}/{repo}

Documentation: https://github.com/sk8metalme/michi/docs/guides/github-enterprise-migration.md
```

#### 8.2.3 ドメイン形式不正

```bash
Error: Invalid gitProvider.domain: "github..enterprise.com"
Reason: Domain contains consecutive dots or invalid characters.

Suggested fix:
- Use a valid domain name (e.g., github.enterprise.com)
- Check for typos in your configuration
- Ensure no trailing/leading dots

Current configuration:
- File: ~/.michi/config.json
- Field: gitProvider.domain

Documentation: https://github.com/sk8metalme/michi/docs/reference/environment-variables.md
```

### 8.3 バリデーション実行タイミング

**起動時（設定ファイル読み込み時）に実行**

```typescript
// src/infrastructure/config/config-loader.ts

export function loadConfig(configPath: string): AppConfig {
  const rawConfig = JSON.parse(readFileSync(configPath, 'utf-8'));

  try {
    // Zodスキーマでバリデーション（起動時に検証）
    const validatedConfig = AppConfigSchema.parse(rawConfig);
    return validatedConfig;
  } catch (error) {
    if (error instanceof z.ZodError) {
      // エラーメッセージを整形して表示
      console.error('Configuration validation failed:');
      error.errors.forEach(err => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`);
      });
      process.exit(1); // Fail Fast
    }
    throw error;
  }
}
```

---

## 9. テスト戦略

### 9.1 テストレベル

| レベル | 対象 | カバレッジ目標 |
|-------|------|--------------|
| **単体テスト** | 各関数の動作確認 | 80%以上 |
| **統合テスト** | コンポーネント間の連携 | 主要フロー100% |
| **アーキテクチャテスト** | Onion Architecture遵守 | 違反ゼロ |
| **セキュリティテスト** | 悪意ある入力への耐性 | 全攻撃パターン |

### 9.2 単体テスト（Vitest）

#### 9.2.1 git-provider-utils.test.ts

```typescript
describe('git-provider-utils', () => {
  describe('getGitProviderConfig', () => {
    it('デフォルト値を返す（設定・環境変数なし）', () => {
      const config = getGitProviderConfig();
      expect(config.domain).toBe('github.com');
      expect(config.organization).toBe('sk8metalme');
    });

    it('環境変数から設定を読み込む', () => {
      process.env.GIT_PROVIDER_DOMAIN = 'github.enterprise.com';
      const config = getGitProviderConfig();
      expect(config.domain).toBe('github.enterprise.com');
    });

    it('リポジトリレベル設定が最優先', () => {
      const repo = { domain: 'repo.github.com', organization: 'repo-org', protocol: 'https' as const };
      const app = { gitProvider: { domain: 'app.github.com', organization: 'app-org', protocol: 'https' as const } };

      const config = getGitProviderConfig(app, repo);
      expect(config.domain).toBe('repo.github.com');
    });
  });

  describe('buildRepositoryUrl', () => {
    it('HTTPS URLを生成', () => {
      const url = buildRepositoryUrl('owner', 'repo');
      expect(url).toBe('https://github.com/owner/repo');
    });

    it('SSH URLを生成', () => {
      const config = { domain: 'github.com', organization: 'org', protocol: 'ssh' as const };
      const url = buildRepositoryUrl('owner', 'repo', config);
      expect(url).toBe('git@github.com:owner/repo.git');
    });
  });

  describe('validateRepositoryUrl', () => {
    it('有効なHTTPS URLを許可', () => {
      const result = validateRepositoryUrl('https://github.com/owner/repo');
      expect(result.valid).toBe(true);
    });

    it('HTTP URLを拒否', () => {
      const result = validateRepositoryUrl('http://github.com/owner/repo');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('dangerous');
    });
  });
});
```

#### 9.2.2 security-validators.test.ts

```typescript
describe('security-validators', () => {
  describe('validateSecureUrl', () => {
    it('有効なHTTPS URLを許可', () => {
      expect(validateSecureUrl('https://github.com/owner/repo')).toBe(true);
    });

    it('悪意あるスキームを拒否', () => {
      expect(validateSecureUrl('javascript:alert("xss")')).toBe(false);
      expect(validateSecureUrl('file:///etc/passwd')).toBe(false);
      expect(validateSecureUrl('data:text/html,<script>alert("xss")</script>')).toBe(false);
    });

    it('パストラバーサルを拒否', () => {
      expect(validateSecureUrl('https://github.com/../../../etc/passwd')).toBe(false);
    });

    it('NULL文字を拒否', () => {
      expect(validateSecureUrl('https://github.com/owner/repo\0.git')).toBe(false);
    });
  });

  describe('maskSensitiveInfo', () => {
    it('Bearer トークンをマスキング', () => {
      const masked = maskSensitiveInfo('Authorization: Bearer ghp_1234567890abcdef');
      expect(masked).toContain('Bearer ****');
      expect(masked).not.toContain('ghp_');
    });

    it('GitHub PATをマスキング', () => {
      const masked = maskSensitiveInfo('Token: ghp_1234567890abcdefghijklmnopqrstuvwxyz1234');
      expect(masked).toContain('****');
      expect(masked).not.toContain('ghp_');
    });

    it('URL内の認証情報をマスキング', () => {
      const masked = maskSensitiveInfo('https://user:password@github.com/repo');
      expect(masked).toBe('https://****:****@github.com/repo');
    });
  });
});
```

### 9.3 統合テスト

#### 9.3.1 Multi-Repo機能との統合

```typescript
describe('Multi-Repo integration with gitProvider', () => {
  it('URLからdomainを自動検出してリポジトリを追加', async () => {
    const result = await multiRepoAddRepo(
      'my-project',
      'repo1',
      'https://github.enterprise.com/owner/repo1'
    );

    expect(result.gitProvider?.domain).toBe('github.enterprise.com');
    expect(result.url).toBe('https://github.enterprise.com/owner/repo1');
  });

  it('異なるドメインのリポジトリを同一プロジェクトに追加', async () => {
    await multiRepoAddRepo('my-project', 'repo1', 'https://github.com/owner/repo1');
    await multiRepoAddRepo('my-project', 'repo2', 'https://github.enterprise.com/owner/repo2');

    const project = loadMultiRepoProject('my-project');
    expect(project.repositories[0].gitProvider?.domain).toBe('github.com');
    expect(project.repositories[1].gitProvider?.domain).toBe('github.enterprise.com');
  });
});
```

### 9.4 アーキテクチャテスト

```bash
npm run test:arch
```

- Onion Architecture違反を検出（外→内の依存方向）
- 循環依存を検出

### 9.5 セキュリティテスト

```typescript
describe('Security boundary tests', () => {
  const attackPatterns = [
    'javascript:alert("xss")',
    'file:///etc/passwd',
    'data:text/html,<script>alert("xss")</script>',
    'https://github.com/../../../etc/passwd',
    'https://github.com/owner/repo\0.git',
    'http://github.com/owner/repo', // HTTP強制
  ];

  attackPatterns.forEach(attack => {
    it(`should reject attack pattern: ${attack}`, () => {
      const result = validateRepositoryUrl(attack);
      expect(result.valid).toBe(false);
    });
  });
});
```

---

## 10. 移行計画

### 10.1 フェーズ別スケジュール

```
Phase 0: 準備 ✅        (完了)
  ├─ 洗い出し
  ├─ 影響範囲分析
  ├─ 設計案作成
  └─ 深掘り・要件定義

Phase 1: 基盤整備      (2-3日)
  ├─ TDD Red: テスト作成
  ├─ TDD Green: 最小実装
  │   ├─ git-providers.ts
  │   ├─ git-provider-utils.ts
  │   └─ security-validators.ts
  ├─ スキーマ拡張
  │   ├─ GitProviderConfigSchema
  │   └─ RepositorySchema に gitProvider 追加
  └─ 単体テスト（カバレッジ80%以上）

Phase 2: Core Logic移行 (3-4日)
  ├─ schema.ts - URL検証ロジック変更
  ├─ project-meta.ts - リポジトリ抽出ロジック変更
  ├─ 統合テスト作成
  └─ アーキテクチャテスト確認

Phase 3: Commands移行  (2-3日)
  ├─ multi-repo/add-repo.ts - URL自動検出
  ├─ setup.ts - URL生成ロジック統一
  ├─ migrate.ts - URL生成ロジック統一
  ├─ issue-builder.ts - JIRA連携のURL埋め込み
  └─ E2Eテスト追加

Phase 4: 検証・調整    (2-3日)
  ├─ テストカバレッジ確認（49%以上維持）
  ├─ 既存機能の回帰テスト
  ├─ パフォーマンステスト
  └─ セキュリティテスト

Phase 5: ドキュメント・オプション対応 (1-2日)
  ├─ ユーザー向けガイド作成
  ├─ マイグレーションガイド作成
  ├─ package.json等のメタデータ更新（手動）
  └─ CI/CD ワークフロー変数化（オプション）
```

### 10.2 移行対象ファイルの優先順位

| 優先度 | カテゴリ | ファイル | 作業内容 |
|-------|---------|---------|---------|
| **P0** | Core Logic | `schema.ts` | URL検証ロジックを動的化 |
| **P0** | Core Logic | `project-meta.ts` | リポジトリ抽出ロジックを動的化 |
| **P0** | Core Logic | `git-provider-utils.ts` (新規) | ユーティリティ関数作成 |
| **P0** | Core Logic | `security-validators.ts` (新規) | セキュリティバリデーション作成 |
| **P1** | Commands | `multi-repo/add-repo.ts` | URL自動検出 |
| **P1** | Commands | `setup.ts` | URL生成ロジック統一 |
| **P1** | Commands | `migrate.ts` | URL生成ロジック統一 |
| **P1** | External API | `issue-builder.ts` | JIRA連携のURL埋め込み |
| **P2** | Config | `package.json` | メタデータ更新（手動） |
| **P2** | Config | `plugin.json` | メタデータ更新（手動） |
| **P2** | CI/CD | `.github/workflows/*.yml` | ワークフロー変数化 |
| **P3** | Docs | `README.md`, `*.md` | ドキュメント更新 |
| **P3** | Tests | `**/*.test.ts` | テストデータ更新 |

### 10.3 TDDワークフロー（Phase 1例）

#### Step 1: Red（失敗するテストを書く）

```bash
# テストファイルを作成
touch src/infrastructure/config/__tests__/git-provider-utils.test.ts

# テストを実行（失敗することを確認）
npm run test -- git-provider-utils.test.ts
# → FAIL（実装がないため）
```

#### Step 2: Green（テストが通る最小実装）

```bash
# 実装ファイルを作成
touch src/infrastructure/config/git-providers.ts
touch src/infrastructure/config/git-provider-utils.ts

# 最小実装を記述
# ...

# テストを実行（成功することを確認）
npm run test -- git-provider-utils.test.ts
# → PASS
```

#### Step 3: Refactor（リファクタリング）

```bash
# コードを改善（テストが通る状態を維持）
# - 重複排除
# - 可読性向上
# - パフォーマンス最適化

# テストを実行（引き続き成功することを確認）
npm run test
# → PASS
```

---

## 11. リスク管理

### 11.1 リスク一覧

| リスク | 影響度 | 発生確率 | 対策 |
|-------|--------|---------|------|
| **既存機能の破壊** | 🔴 HIGH | 🟡 MEDIUM | TDDで既存テストを維持、カバレッジ49%以上維持、統合テスト強化 |
| **設定の複雑化** | 🟡 MEDIUM | 🟢 LOW | デフォルト値で後方互換性確保、ドキュメント整備、エラーメッセージ充実 |
| **パフォーマンス劣化** | 🟢 LOW | 🟢 LOW | 設定読み込みをシングルトンパターンでキャッシュ、正規表現を事前コンパイル |
| **セキュリティ脆弱性** | 🔴 HIGH | 🟢 LOW | セキュリティテスト追加、外部レビュー実施、OWASPチェックリスト確認 |
| **テストの増加** | 🟡 MEDIUM | 🔴 HIGH | 既存テストの流用、パラメトライズドテスト活用、テストヘルパー関数作成 |
| **ドキュメント更新漏れ** | 🟡 MEDIUM | 🟡 MEDIUM | Phase 5で一括更新、チェックリスト作成、レビュープロセス確立 |
| **移行時のダウンタイム** | 🟡 MEDIUM | 🟢 LOW | 後方互換性でゼロダウンタイム、段階的ロールアウト、ロールバック計画 |

### 11.2 ロールバック計画

万が一問題が発生した場合：

1. **Git revert** で変更を巻き戻し
   ```bash
   git revert <commit-hash>
   ```

2. **デフォルト値の確実な後方互換性** → 何も設定しなければ従来通り動作

3. **Feature Flag** パターン（将来的に導入検討）
   ```typescript
   const USE_GIT_PROVIDER_CONFIG = process.env.ENABLE_GIT_PROVIDER_CONFIG === 'true';

   if (USE_GIT_PROVIDER_CONFIG) {
     // 新しいロジック
   } else {
     // 従来のロジック
   }
   ```

---

## 12. 参考資料

### 12.1 関連ドキュメント

- [Multi-Repo Guide](../guides/multi-repo.md) - Multi-Repo機能の概要
- [Environment Variables](../reference/environment-variables.md) - 環境変数リファレンス
- [Configuration Guide](../getting-started/configuration.md) - 設定ガイド
- [Architecture](../architecture.md) - michiのアーキテクチャ全体像

### 12.2 外部リファレンス

- [GitHub Enterprise API](https://docs.github.com/en/enterprise-server/rest) - GitHub Enterprise API仕様
- [12 Factor App](https://12factor.net/) - 設定管理のベストプラクティス
- [OWASP Top 10](https://owasp.org/www-project-top-ten/) - セキュリティリスク
- [Zod Documentation](https://zod.dev/) - Zodスキーマライブラリ

### 12.3 Issue Tracking

- **GitHub Issue**: [#XXX] GitHub Enterprise Migration Support
- **JIRA Epic**: MICHI-XXX - Git Provider Configuration

---

## 変更履歴

| バージョン | 日付 | 変更内容 | 作成者 |
|-----------|------|---------|--------|
| 1.0.0 | 2026-01-13 | 初版作成（深掘り完了後） | Claude Code |

---

**レビュアー**: （実装前にレビュー実施）
**承認者**: （実装前に承認）

---

## 次のステップ

1. ✅ このドキュメントをレビュー
2. ⬜ ユーザー向けガイド作成（`docs/guides/github-enterprise-migration.md`）
3. ⬜ Phase 1実装開始（TDD Red-Green-Refactor）
