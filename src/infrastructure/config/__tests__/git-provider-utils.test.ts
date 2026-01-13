import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getGitProviderConfig,
  extractDomainFromUrl,
  buildRepositoryUrl,
  createGitHubUrlPattern,
  validateRepositoryUrl,
  extractRepositoryInfo,
} from '../git-provider-utils.js';
import type { AppConfig, GitProviderConfig } from '../schema.js';

describe('git-provider-utils', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('getGitProviderConfig', () => {
    it('デフォルト値を返す（設定・環境変数なし）', () => {
      const config = getGitProviderConfig();
      expect(config.domain).toBe('github.com');
      expect(config.organization).toBe('sk8metalme');
      expect(config.protocol).toBe('https');
      expect(config.apiEndpoint).toBe('https://api.github.com');
    });

    it('環境変数から設定を読み込む', () => {
      process.env.GIT_PROVIDER_DOMAIN = 'github.enterprise.com';
      process.env.GIT_PROVIDER_ORGANIZATION = 'myorg';
      process.env.GIT_PROVIDER_PROTOCOL = 'ssh';
      process.env.GIT_PROVIDER_API_ENDPOINT = 'https://github.enterprise.com/api/v3';

      const config = getGitProviderConfig();
      expect(config.domain).toBe('github.enterprise.com');
      expect(config.organization).toBe('myorg');
      expect(config.protocol).toBe('ssh');
      expect(config.apiEndpoint).toBe('https://github.enterprise.com/api/v3');
    });

    it('プロジェクトレベル設定が環境変数より優先される', () => {
      process.env.GIT_PROVIDER_DOMAIN = 'env.github.com';

      const appConfig: AppConfig = {
        gitProvider: {
          domain: 'project.github.com',
          organization: 'projectorg',
          protocol: 'https',
        },
      };

      const config = getGitProviderConfig(appConfig);
      expect(config.domain).toBe('project.github.com');
      expect(config.organization).toBe('projectorg');
    });

    it('リポジトリレベル設定が最優先される', () => {
      const appConfig: AppConfig = {
        gitProvider: {
          domain: 'app.github.com',
          organization: 'apporg',
          protocol: 'https',
        },
      };

      const repoOverride: GitProviderConfig = {
        domain: 'repo.github.com',
        organization: 'repoorg',
        protocol: 'ssh',
      };

      const config = getGitProviderConfig(appConfig, repoOverride);
      expect(config.domain).toBe('repo.github.com');
      expect(config.organization).toBe('repoorg');
      expect(config.protocol).toBe('ssh');
    });

    it('部分的な設定（domainのみ指定）', () => {
      const appConfig: AppConfig = {
        gitProvider: {
          domain: 'custom.github.com',
          organization: 'sk8metalme',
          protocol: 'https',
        },
      };

      const config = getGitProviderConfig(appConfig);
      expect(config.domain).toBe('custom.github.com');
      expect(config.organization).toBe('sk8metalme'); // デフォルトではなく設定値
      expect(config.protocol).toBe('https');
    });
  });

  describe('extractDomainFromUrl', () => {
    it('HTTPS URLからドメインを抽出', () => {
      const domain = extractDomainFromUrl('https://github.enterprise.com/owner/repo');
      expect(domain).toBe('github.enterprise.com');
    });

    it('HTTP URLからドメインを抽出', () => {
      const domain = extractDomainFromUrl('http://github.com/owner/repo');
      expect(domain).toBe('github.com');
    });

    it('末尾スラッシュなしのURLでもドメインを抽出', () => {
      const domain = extractDomainFromUrl('https://github.com/owner');
      expect(domain).toBe('github.com');
    });

    it('SSH URLからドメインを抽出', () => {
      const domain = extractDomainFromUrl('git@github.com:owner/repo.git');
      expect(domain).toBe('github.com');
    });

    it('SSH URL（GitHub Enterprise）からドメインを抽出', () => {
      const domain = extractDomainFromUrl('git@github.enterprise.com:owner/repo.git');
      expect(domain).toBe('github.enterprise.com');
    });

    it('無効なURL（ドメインなし）', () => {
      const domain = extractDomainFromUrl('not-a-url');
      expect(domain).toBeNull();
    });

    it('スキームなしのURL', () => {
      const domain = extractDomainFromUrl('github.com/owner/repo');
      expect(domain).toBeNull();
    });
  });

  describe('buildRepositoryUrl', () => {
    it('HTTPS URLを生成（デフォルト設定）', () => {
      const url = buildRepositoryUrl('myorg', 'myrepo');
      expect(url).toBe('https://github.com/myorg/myrepo');
    });

    it('HTTPS URLを生成（カスタム設定）', () => {
      const config: GitProviderConfig = {
        domain: 'github.enterprise.com',
        organization: 'mycompany',
        protocol: 'https',
      };
      const url = buildRepositoryUrl('myorg', 'myrepo', config);
      expect(url).toBe('https://github.enterprise.com/myorg/myrepo');
    });

    it('SSH URLを生成', () => {
      const config: GitProviderConfig = {
        domain: 'github.com',
        organization: 'myorg',
        protocol: 'ssh',
      };
      const url = buildRepositoryUrl('myorg', 'myrepo', config);
      expect(url).toBe('git@github.com:myorg/myrepo.git');
    });

    it('SSH URLを生成（GitHub Enterprise）', () => {
      const config: GitProviderConfig = {
        domain: 'github.enterprise.com',
        organization: 'mycompany',
        protocol: 'ssh',
      };
      const url = buildRepositoryUrl('myorg', 'myrepo', config);
      expect(url).toBe('git@github.enterprise.com:myorg/myrepo.git');
    });
  });

  describe('createGitHubUrlPattern', () => {
    it('GitHub.com用の正規表現を生成', () => {
      const pattern = createGitHubUrlPattern('github.com');
      expect(pattern.test('https://github.com/owner/repo')).toBe(true);
      expect(pattern.test('https://github.enterprise.com/owner/repo')).toBe(false);
    });

    it('GitHub Enterprise用の正規表現を生成', () => {
      const pattern = createGitHubUrlPattern('github.enterprise.com');
      expect(pattern.test('https://github.enterprise.com/owner/repo')).toBe(true);
      expect(pattern.test('https://github.com/owner/repo')).toBe(false);
    });

    it('デフォルトドメイン（github.com）', () => {
      const pattern = createGitHubUrlPattern();
      expect(pattern.test('https://github.com/owner/repo')).toBe(true);
    });

    it('ドット（.）を含むドメインを正しくエスケープ', () => {
      const pattern = createGitHubUrlPattern('my.custom.github.com');
      expect(pattern.test('https://my.custom.github.com/owner/repo')).toBe(true);
      expect(pattern.test('https://myXcustomXgithubXcom/owner/repo')).toBe(false); // . が任意文字にならない
    });
  });

  describe('validateRepositoryUrl', () => {
    it('有効なHTTPS URLを許可（github.com）', () => {
      const result = validateRepositoryUrl('https://github.com/owner/repo');
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('有効なHTTPS URLを許可（GitHub Enterprise）', () => {
      const result = validateRepositoryUrl(
        'https://github.enterprise.com/owner/repo',
        'github.enterprise.com'
      );
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('HTTP URLを拒否（セキュリティ）', () => {
      const result = validateRepositoryUrl('http://github.com/owner/repo');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('悪意あるスキームを拒否', () => {
      const result = validateRepositoryUrl('javascript:alert("xss")');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('不正なURL形式を拒否（ownerなし）', () => {
      const result = validateRepositoryUrl('https://github.com/repo');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('must match format');
    });

    it('不正なURL形式を拒否（repoなし）', () => {
      const result = validateRepositoryUrl('https://github.com/owner/');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('must match format');
    });

    it('パストラバーサルを拒否', () => {
      const result = validateRepositoryUrl('https://github.com/../etc/passwd');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('dangerous');
    });

    it('ドメイン不一致を検出', () => {
      const result = validateRepositoryUrl(
        'https://github.com/owner/repo',
        'github.enterprise.com'
      );
      expect(result.valid).toBe(false);
      expect(result.error).toContain('github.enterprise.com');
    });
  });

  describe('extractRepositoryInfo', () => {
    it('HTTPS URLから owner/repo を抽出', () => {
      const info = extractRepositoryInfo('https://github.com/myorg/myrepo.git');
      expect(info).toBe('myorg/myrepo');
    });

    it('HTTPS URL（.gitなし）から owner/repo を抽出', () => {
      const info = extractRepositoryInfo('https://github.com/myorg/myrepo');
      expect(info).toBe('myorg/myrepo');
    });

    it('SSH URLから owner/repo を抽出', () => {
      const info = extractRepositoryInfo('git@github.com:myorg/myrepo.git');
      expect(info).toBe('myorg/myrepo');
    });

    it('GitHub Enterprise URLから owner/repo を抽出', () => {
      const info = extractRepositoryInfo(
        'https://github.enterprise.com/myorg/myrepo.git',
        'github.enterprise.com'
      );
      expect(info).toBe('myorg/myrepo');
    });

    it('リポジトリ名にドット（.）を含む場合', () => {
      const info = extractRepositoryInfo('https://github.com/myorg/my.repo.name.git');
      expect(info).toBe('myorg/my.repo.name');
    });

    it('リポジトリ名にハイフン（-）を含む場合', () => {
      const info = extractRepositoryInfo('https://github.com/my-org/my-repo.git');
      expect(info).toBe('my-org/my-repo');
    });

    it('無効なURL（ドメイン不一致）', () => {
      const info = extractRepositoryInfo(
        'https://github.com/myorg/myrepo.git',
        'github.enterprise.com'
      );
      expect(info).toBeNull();
    });

    it('無効なURL（GitHub URLでない）', () => {
      const info = extractRepositoryInfo('https://gitlab.com/myorg/myrepo.git');
      expect(info).toBeNull();
    });

    it('デフォルトドメイン（github.com）で抽出', () => {
      const info = extractRepositoryInfo('https://github.com/owner/repo');
      expect(info).toBe('owner/repo');
    });
  });

  describe('統合テスト: 設定の階層的優先順位', () => {
    it('環境変数 → プロジェクト設定 → リポジトリ設定の優先順位', () => {
      // 1. 環境変数設定
      process.env.GIT_PROVIDER_DOMAIN = 'env.github.com';
      process.env.GIT_PROVIDER_ORGANIZATION = 'envorg';

      // 2. プロジェクト設定
      const appConfig: AppConfig = {
        gitProvider: {
          domain: 'project.github.com',
          organization: 'projectorg',
          protocol: 'https',
        },
      };

      // 3. リポジトリ設定
      const repoConfig: GitProviderConfig = {
        domain: 'repo.github.com',
        organization: 'repoorg',
        protocol: 'ssh',
      };

      // リポジトリ設定が最優先
      const config1 = getGitProviderConfig(appConfig, repoConfig);
      expect(config1.domain).toBe('repo.github.com');

      // プロジェクト設定が環境変数より優先
      const config2 = getGitProviderConfig(appConfig);
      expect(config2.domain).toBe('project.github.com');

      // 環境変数がデフォルトより優先
      const config3 = getGitProviderConfig();
      expect(config3.domain).toBe('env.github.com');
    });
  });
});
