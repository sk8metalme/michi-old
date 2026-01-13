/**
 * Git Provider設定
 * GitHub Enterprise への移行を容易にするための集中管理
 */

/**
 * Git プロバイダー設定
 */
export interface GitProviderConfig {
  /** GitHubドメイン (例: github.com, github.enterprise.com) */
  domain: string;
  /** 組織名 (例: sk8metalme, your-org) */
  organization: string;
  /** プロトコル */
  protocol: 'https' | 'ssh';
  /** GitHub API エンドポイント (例: https://api.github.com) */
  apiEndpoint?: string;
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
