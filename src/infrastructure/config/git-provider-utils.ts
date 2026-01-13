/**
 * Git Provider ユーティリティ関数
 * 設定取得、URL生成・検証・抽出
 */

import type { AppConfig, GitProviderConfig } from './schema.js';
import { DEFAULT_GIT_PROVIDER, GIT_PROVIDER_ENV_KEYS } from './git-providers.js';
import { validateSecureUrl } from './security-validators.js';

/**
 * Git Provider設定を取得（階層的優先順位）
 * 優先順位: リポジトリ > プロジェクト > グローバル > 環境変数 > デフォルト
 *
 * @param appConfig - アプリケーション設定（プロジェクト/グローバルレベル）
 * @param repositoryOverride - リポジトリレベルの設定（最優先）
 * @returns Git Provider設定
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

/**
 * リポジトリURLからドメインを抽出
 *
 * @param url - リポジトリURL（HTTPS または SSH）
 * @returns ドメイン（抽出失敗時はnull）
 * @example extractDomainFromUrl('https://github.enterprise.com/owner/repo') → 'github.enterprise.com'
 * @example extractDomainFromUrl('git@github.com:owner/repo.git') → 'github.com'
 */
export function extractDomainFromUrl(url: string): string | null {
  // HTTPS URL: https://domain.com/...
  const httpsMatch = url.match(/^https?:\/\/([^/]+)\//);
  if (httpsMatch) {
    return httpsMatch[1];
  }

  // SSH URL: git@domain.com:...
  const sshMatch = url.match(/^git@([^:]+):/);
  if (sshMatch) {
    return sshMatch[1];
  }

  return null;
}

/**
 * リポジトリURLを生成
 *
 * @param owner - オーナー名
 * @param repo - リポジトリ名
 * @param config - Git Provider設定（省略時はデフォルト）
 * @returns リポジトリURL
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

/**
 * GitHub URL検証用の正規表現を動的生成
 *
 * @param domain - GitHubドメイン
 * @returns 正規表現パターン
 */
export function createGitHubUrlPattern(domain: string = 'github.com'): RegExp {
  const escapedDomain = domain.replace(/\./g, '\\.');
  return new RegExp(`^https:\\/\\/${escapedDomain}\\/[^/]+\\/[^/]+$`);
}

/**
 * リポジトリURLの検証（セキュリティ + フォーマット）
 *
 * @param url - 検証するURL
 * @param domain - GitHubドメイン（省略時は設定から取得）
 * @returns 検証結果（valid: true/false, error: エラーメッセージ）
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

/**
 * リポジトリ情報の抽出（owner/repo形式）
 *
 * @param repoUrl - リポジトリURL
 * @param domain - GitHubドメイン
 * @returns owner/repo形式の文字列（抽出失敗時はnull）
 * @example extractRepositoryInfo('https://github.com/owner/repo.git') → 'owner/repo'
 */
export function extractRepositoryInfo(
  repoUrl: string,
  domain: string = 'github.com'
): string | null {
  const escapedDomain = domain.replace(/\./g, '\\.');
  const pattern = new RegExp(`${escapedDomain}[:/]([\\w.-]+/[\\w.-]+?)(\\.git)?$`);
  const match = repoUrl.match(pattern);
  return match ? match[1].replace(/\.git$/, '') : null;
}
