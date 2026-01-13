# GitHub Enterprise 移行ガイド

GitHub.comからGitHub Enterpriseへの移行、または複数のGitHub Enterpriseインスタンスを使用する際の設定方法を説明します。

---

## 📋 目次

- [概要](#概要)
- [クイックスタート](#クイックスタート)
- [設定方法](#設定方法)
- [使用例](#使用例)
- [トラブルシューティング](#トラブルシューティング)
- [FAQ](#faq)

---

## 概要

michi v0.23.0以降では、GitHub Enterpriseへの移行や複数ドメインの使用が可能になりました。

### 主な機能

✅ **複数のGitHub Enterpriseドメイン対応** - プロジェクトやリポジトリごとに異なるドメインを使用可能
✅ **柔軟な設定方法** - 環境変数または設定ファイルで管理
✅ **自動検出** - リポジトリURLからドメインを自動抽出
✅ **後方互換性** - デフォルトでGitHub.comを使用（既存プロジェクトは変更不要）

---

## クイックスタート

### GitHub.com（デフォルト）

何も設定しない場合、従来通りGitHub.comを使用します。

```bash
michi init
# → https://github.com/{organization}/{project} を使用
```

### GitHub Enterprise（単一ドメイン）

環境変数で設定します。

```bash
# ~/.michi/.env に追加
echo "GIT_PROVIDER_DOMAIN=github.enterprise.com" >> ~/.michi/.env
echo "GIT_PROVIDER_ORGANIZATION=mycompany" >> ~/.michi/.env

michi init
# → https://github.enterprise.com/mycompany/{project} を使用
```

### Multi-Repo（リポジトリごとに異なるドメイン）

リポジトリ追加時、URLから自動的にドメインを検出します。

```bash
# GitHub.comのリポジトリを追加
michi multi-repo add-repo my-project repo1 https://github.com/owner/repo1

# GitHub Enterpriseのリポジトリを追加
michi multi-repo add-repo my-project repo2 https://github.enterprise.com/mycompany/repo2

# 自動的に異なるドメインとして認識される
```

---

## 設定方法

### 1. 環境変数（推奨）

**推奨理由**:
- 12 Factor App準拠
- CI/CD環境との親和性が高い
- 機密情報を含まない設定値の管理に最適

#### グローバル設定（全プロジェクト共通）

```bash
# ~/.michi/.env
GIT_PROVIDER_DOMAIN=github.enterprise.com
GIT_PROVIDER_ORGANIZATION=mycompany
GIT_PROVIDER_PROTOCOL=https
GIT_PROVIDER_API_ENDPOINT=https://github.enterprise.com/api/v3
```

#### プロジェクト固有設定

```bash
# プロジェクトルート/.env
GIT_PROVIDER_DOMAIN=github.team.enterprise.com
GIT_PROVIDER_ORGANIZATION=team-a
```

#### 利用可能な環境変数

| 変数名 | 説明 | デフォルト値 | 例 |
|-------|------|------------|---|
| `GIT_PROVIDER_DOMAIN` | GitHubドメイン | `github.com` | `github.enterprise.com` |
| `GIT_PROVIDER_ORGANIZATION` | 組織名 | `sk8metalme` | `mycompany` |
| `GIT_PROVIDER_PROTOCOL` | プロトコル（https/ssh） | `https` | `ssh` |
| `GIT_PROVIDER_API_ENDPOINT` | GitHub API エンドポイント | `https://api.github.com` | `https://github.enterprise.com/api/v3` |

---

### 2. 設定ファイル

#### グローバル設定（全プロジェクト共通）

```json
// ~/.michi/config.json
{
  "gitProvider": {
    "domain": "github.enterprise.com",
    "organization": "mycompany",
    "protocol": "https",
    "apiEndpoint": "https://github.enterprise.com/api/v3"
  }
}
```

#### プロジェクト設定

```json
// .michi/config.json
{
  "gitProvider": {
    "domain": "github.team.enterprise.com",
    "organization": "team-a"
  }
}
```

---

### 3. 設定の優先順位

設定は以下の順序で適用されます（上が優先）：

```
1. リポジトリレベル (Multi-Repo機能のrepository.gitProvider)
   ↓
2. プロジェクトレベル (.michi/config.json)
   ↓
3. グローバルレベル (~/.michi/config.json)
   ↓
4. 環境変数 (.env)
   ↓
5. デフォルト値 (github.com, sk8metalme)
```

**例**: プロジェクトAはGitHub Enterprise A、プロジェクトBはGitHub.comを使う場合

```bash
# グローバル設定（デフォルト: GitHub.com）
# ~/.michi/config.json
# 空 or デフォルト

# プロジェクトA設定
# /path/to/projectA/.michi/config.json
{
  "gitProvider": {
    "domain": "github.enterprise-a.com",
    "organization": "company-a"
  }
}

# プロジェクトB設定
# /path/to/projectB/.michi/config.json
# 空（デフォルトのGitHub.comを使用）
```

---

## 使用例

### ケース1: 単一GitHub Enterprise（全社共通）

**シナリオ**: 社内の全プロジェクトが1つのGitHub Enterpriseインスタンスを使用

```bash
# 1. グローバル環境変数を設定
cat > ~/.michi/.env <<EOF
GIT_PROVIDER_DOMAIN=github.mycompany.com
GIT_PROVIDER_ORGANIZATION=mycompany
GIT_PROVIDER_API_ENDPOINT=https://github.mycompany.com/api/v3
EOF

# 2. 新規プロジェクト作成（自動的にGitHub Enterpriseを使用）
michi init

# 3. 確認
cat .michi/project.json | grep repository
# → "repository": "https://github.mycompany.com/mycompany/my-project"
```

---

### ケース2: 部門ごとに異なるGitHub Enterprise

**シナリオ**: 部門Aと部門Bで異なるGitHub Enterpriseインスタンスを使用

```bash
# 部門Aのプロジェクト
cd /path/to/dept-a-project
echo "GIT_PROVIDER_DOMAIN=github.dept-a.com" > .env
echo "GIT_PROVIDER_ORGANIZATION=dept-a" >> .env
michi init

# 部門Bのプロジェクト
cd /path/to/dept-b-project
echo "GIT_PROVIDER_DOMAIN=github.dept-b.com" > .env
echo "GIT_PROVIDER_ORGANIZATION=dept-b" >> .env
michi init
```

---

### ケース3: Multi-Repo（複数リポジトリが異なるGitHub Enterprise）

**シナリオ**: マイクロサービスプロジェクトで、各サービスが異なるGitHub Enterpriseに配置されている

```bash
# 1. Multi-Repoプロジェクト作成
michi multi-repo init "Microservices Project" PROJ TEAM

# 2. 異なるドメインのリポジトリを追加（URLから自動検出）
michi multi-repo add-repo microservices frontend https://github.com/public-org/frontend
michi multi-repo add-repo microservices backend https://github.enterprise-a.com/team-a/backend
michi multi-repo add-repo microservices database https://github.enterprise-b.com/team-b/database

# 3. 確認
michi multi-repo list microservices
# → frontend: github.com
# → backend: github.enterprise-a.com
# → database: github.enterprise-b.com
```

---

### ケース4: SSH プロトコルの使用

**シナリオ**: SSH鍵認証でGitHub Enterpriseにアクセス

```bash
# 環境変数で設定
export GIT_PROVIDER_DOMAIN=github.enterprise.com
export GIT_PROVIDER_PROTOCOL=ssh

# または設定ファイル
cat > ~/.michi/config.json <<EOF
{
  "gitProvider": {
    "domain": "github.enterprise.com",
    "protocol": "ssh"
  }
}
EOF

# URL生成時にSSH形式になる
# → git@github.enterprise.com:owner/repo.git
```

---

## トラブルシューティング

### エラー: `HTTPS is required`

**原因**: `http://` URLが使用されている

**解決方法**: `https://` に変更

```bash
# NG
michi multi-repo add-repo proj repo1 http://github.enterprise.com/owner/repo

# OK
michi multi-repo add-repo proj repo1 https://github.enterprise.com/owner/repo
```

---

### エラー: `Invalid GitHub repository URL`

**原因**: URL形式が不正

**解決方法**: 正しい形式を使用

```bash
# 正しい形式
https://{domain}/{owner}/{repo}

# 例
https://github.enterprise.com/mycompany/myrepo
```

---

### エラー: `URL contains dangerous schemes`

**原因**: セキュリティ上危険なスキームが使用されている

**解決方法**: HTTPS URLを使用

```bash
# NG
javascript:alert('xss')
file:///etc/passwd

# OK
https://github.enterprise.com/owner/repo
```

---

### 設定が反映されない

**原因**: 設定の優先順位を確認

**解決方法**: 優先度の高い設定を確認

```bash
# 1. リポジトリレベル設定を確認
cat .michi/config.json | jq '.multiRepoProjects[].repositories[].gitProvider'

# 2. プロジェクトレベル設定を確認
cat .michi/config.json | jq '.gitProvider'

# 3. グローバルレベル設定を確認
cat ~/.michi/config.json | jq '.gitProvider'

# 4. 環境変数を確認
env | grep GIT_PROVIDER
```

---

### API Endpointが見つからない

**原因**: GitHub EnterpriseのAPI Endpointが不正

**解決方法**: 正しいエンドポイントを設定

```bash
# GitHub.com
GIT_PROVIDER_API_ENDPOINT=https://api.github.com

# GitHub Enterprise（バージョンによる）
# v3 API
GIT_PROVIDER_API_ENDPOINT=https://{your-domain}/api/v3

# v4 API (GraphQL)
GIT_PROVIDER_API_ENDPOINT=https://{your-domain}/api/graphql
```

**確認方法**:

```bash
curl -H "Authorization: token YOUR_TOKEN" https://github.enterprise.com/api/v3/user
```

---

## FAQ

### Q1. 既存のプロジェクトは影響を受けますか？

**A**: いいえ、影響ありません。デフォルト値（github.com, sk8metalme）が使用されるため、既存プロジェクトは従来通り動作します。

---

### Q2. GitHub.comとGitHub Enterpriseを併用できますか？

**A**: はい、可能です。Multi-Repo機能を使用すれば、リポジトリごとに異なるドメインを設定できます。

---

### Q3. 環境変数と設定ファイル、どちらを使うべきですか？

**A**: 環境変数を推奨します。理由：
- 12 Factor App準拠
- CI/CD環境との親和性
- 機密情報（トークン）との分離が容易

ただし、複雑な設定や複数環境の管理には設定ファイルも有効です。

---

### Q4. API Endpointは必須ですか？

**A**: いいえ、オプションです。省略した場合は以下のデフォルト値が使用されます：
- GitHub.com: `https://api.github.com`
- その他: 自動検出を試みます

---

### Q5. 認証トークンはどこに保存しますか？

**A**: 認証トークンは`gitProvider`設定には含めず、以下で管理します：
- **環境変数**: `GITHUB_TOKEN`, `ATLASSIAN_API_TOKEN`
- **既存の設定**: `atlassian.apiToken`

これにより、機密情報を分離して安全に管理できます。

---

### Q6. SSH URLは自動生成されますか？

**A**: はい、`protocol: ssh` を設定すれば自動生成されます。

```json
{
  "gitProvider": {
    "domain": "github.enterprise.com",
    "protocol": "ssh"
  }
}
```

生成されるURL: `git@github.enterprise.com:owner/repo.git`

---

### Q7. リポジトリURLから自動検出される情報は？

**A**: 以下が自動検出されます：
- **domain**: URLから抽出（例: `github.enterprise.com`）
- **owner**: URLから抽出（例: `mycompany`）

これにより、Multi-Repo機能でリポジトリを追加する際、手動設定が不要です。

---

## 関連ドキュメント

- [設計仕様書（開発者向け）](../design/git-provider-configuration.md) - 詳細な技術仕様
- [Multi-Repoガイド](./multi-repo.md) - Multi-Repo機能の概要
- [環境変数リファレンス](../reference/environment-variables.md) - 全環境変数の一覧
- [設定ガイド](../getting-started/configuration.md) - 設定の基本

---

## サポート

問題が解決しない場合は、以下をご利用ください：

- **GitHub Issues**: https://github.com/sk8metalme/michi/issues
- **Discussions**: https://github.com/sk8metalme/michi/discussions
- **ドキュメント**: https://github.com/sk8metalme/michi/docs

---

**最終更新**: 2026-01-13
**対象バージョン**: michi v0.23.0+
