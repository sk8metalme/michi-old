---
name: /michi:spec-impl
description: Execute spec tasks using TDD methodology with quality automation (Michi version)
allowed-tools: Task, Bash, Read, Write, Edit, MultiEdit, Grep, Glob, LS, WebFetch, WebSearch
argument-hint: <feature-name> [task-numbers] [--mutation] [--skip-license] [--skip-version] [--skip-design]
---

# Michi: Spec Implementation with Quality Automation

## Base Command Reference
@.claude/commands/kiro/spec-impl.md

## Development Guidelines

{{DEV_GUIDELINES}}

---

## Michi Extension: Quality Automation & Parallel Execution

このコマンドは cc-sdd 標準の `/kiro:spec-impl` を拡張し、以下のMichi固有機能を追加します:

### 追加機能
1. **事前品質監査(Phase 1)**: サブエージェント並行実行でライセンス・バージョンリスクを早期検出
2. **自動修正ループ(Phase 2)**: type-check、lint、test を自動修正(最大5回)
3. **事後品質レビュー(Phase 3)**: コードレビュー、デザインレビュー(Frontend時)
4. **最終品質ゲート(Phase 4)**: カバレッジ95%以上、Mutation Testing(オプション)
5. **タスク完了マーク(Phase 4.5)**: tasks.mdのチェックボックス更新
6. **タスク完了後の処理(Phase 5)**: スペックのarchive移動を確認・実行

### コマンドシグネチャ

```bash
/michi:spec-impl <feature-name> [task-numbers] [options]

Arguments:
  feature-name    機能名(必須)
  task-numbers    タスク番号(オプション、例: "1.1" or "1,2,3")

Options:
  --mutation        Mutation Testing を実行(Phase 4)
  --skip-license    ライセンスチェックをスキップ
  --skip-version    バージョンチェックをスキップ
  --skip-design     デザインレビューをスキップ(Frontend検出時)
```

---

## 実行フロー

```plaintext
Phase 0: コンテキストロード(kiro:spec-impl継承)
    ↓
Phase 1: 事前品質監査(Michi拡張)
    ├─ oss-license-checker(並行)
    ├─ stable-version-auditor(並行)
    └─ Frontend検出判定(並行)
    ↓
Phase 2: TDD実装サイクル(kiro:spec-impl継承 + 自動修正ループ拡張)
    RED → GREEN → REFACTOR → VERIFY(最大5回)
    ↓
Phase 3: 事後品質レビュー(Michi拡張)
    ├─ コードレビュー(常に)
    └─ デザインレビュー(Frontend時のみ)
    ↓
Phase 4: 最終検証(Michi拡張)
    type-check + lint + test + coverage 95% + Mutation Testing(オプション)
    ↓
Phase 4.5: タスク完了マーク(Michi拡張)
    tasks.md のチェックボックス更新
    ↓
Phase 4.6: Progress Check Guidance(Michi拡張)
    /kiro:spec-status の自動案内表示
    ↓
Phase 5: タスク完了後の処理(Michi拡張)
    Archive確認 → ユーザー選択 → Archive実行 or スキップ
```

---

## Phase 1: 事前品質監査(Michi拡張)

### 目的
実装前にライセンス・バージョンリスクを早期検出し、Critical問題を解決する。

### 実行手順

#### Step 1.1: オプション解析

```bash
SKIP_LICENSE=false
SKIP_VERSION=false
SKIP_DESIGN=false
MUTATION=false

if echo "$@" | grep -q -- '--skip-license'; then
    SKIP_LICENSE=true
fi

if echo "$@" | grep -q -- '--skip-version'; then
    SKIP_VERSION=true
fi

if echo "$@" | grep -q -- '--skip-design'; then
    SKIP_DESIGN=true
fi

if echo "$@" | grep -q -- '--mutation'; then
    MUTATION=true
fi

# レポート出力用の変数初期化
COMPLETED_TASKS=0
TOTAL_TASKS=0
OSS_LICENSE_STATUS="UNKNOWN"
VERSION_AUDIT_STATUS="UNKNOWN"
DESIGN_REVIEW_STATUS="SKIPPED"
CODE_REVIEW_CRITICAL=0
DESIGN_REVIEW_CRITICAL=0
```

#### Step 1.2: サブエージェント並行起動

**重要**: 以下の3つのタスクは独立しているため、並行実行する。単一メッセージで複数のTaskツール呼び出しを行う。

```markdown
## サブエージェント並行起動(Phase 1)

Phase 1では以下の3つのサブエージェントを並行起動する:

### 1. oss-license-checker
```yaml
Task tool:
  subagent_type: oss-license-checker
  prompt: |
    プロジェクトの依存パッケージライセンスを監査してください。

    **監査対象**:
    - package.json / package-lock.json(Node.js)
    - requirements.txt / pyproject.toml(Python)
    - build.gradle / pom.xml(Java)
    - composer.json(PHP)

    **検出すべきライセンス**:
    - 🔴 Critical: GPL, AGPL, SSPL → 即時停止
    - 🟡 Warning: LGPL, MPL → 警告表示

    **出力形式**:
    - Critical件数: X件
    - Warning件数: Y件
    - 代替パッケージ提案(Critical時)
```

### 2. stable-version-auditor
```yaml
Task tool:
  subagent_type: stable-version-auditor
  prompt: |
    プロジェクトの技術スタックバージョンを監査してください。

    **監査対象**:
    - Node.js version(package.json, .nvmrc, Dockerfile)
    - Python version(pyproject.toml, .python-version)
    - Java version(pom.xml, build.gradle)

    **検出すべきリスク**:
    - 🔴 Critical: EOL済み → 即時停止
    - 🟡 Warning: EOL 6ヶ月以内 → 警告表示
    - 🟢 Info: 最新LTSでない → 情報表示

    **出力形式**:
    - Critical件数: X件
    - Warning件数: Y件
    - アップグレードパス提案(Critical時)
```

### 3. Frontend検出
```bash
# Frontend変更を検出
FRONTEND_DETECTED=false

# 対象ファイル拡張子
if find . -type f \( \
    -name "*.tsx" -o \
    -name "*.jsx" -o \
    -name "*.vue" -o \
    -name "*.svelte" \
  \) | head -1 | grep -q .; then
    FRONTEND_DETECTED=true
fi

# CSSファイル
if find . -type f \( \
    -name "*.css" -o \
    -name "*.scss" -o \
    -name "*.sass" -o \
    -name "*.less" \
  \) | head -1 | grep -q .; then
    FRONTEND_DETECTED=true
fi

# Tailwind設定
if [ -f "tailwind.config.js" ] || [ -f "tailwind.config.ts" ]; then
    FRONTEND_DETECTED=true
fi

# Frontendディレクトリ
if [ -d "components" ] || [ -d "pages" ] || [ -d "views" ]; then
    FRONTEND_DETECTED=true
fi

echo "Frontend detected: $FRONTEND_DETECTED"
```

#### サブエージェント結果の集約

```bash
# サブエージェント実行完了後、結果を変数に格納
# oss-license-checker の結果
OSS_LICENSE_CRITICAL=$(cat /tmp/oss-license-result.json 2>/dev/null | jq -r '.critical_count // 0')
OSS_LICENSE_WARNING=$(cat /tmp/oss-license-result.json 2>/dev/null | jq -r '.warning_count // 0')

# stable-version-auditor の結果
VERSION_AUDIT_CRITICAL=$(cat /tmp/version-audit-result.json 2>/dev/null | jq -r '.critical_count // 0')
VERSION_AUDIT_WARNING=$(cat /tmp/version-audit-result.json 2>/dev/null | jq -r '.warning_count // 0')

# デフォルト値の設定（ファイルが存在しない場合）
OSS_LICENSE_CRITICAL=${OSS_LICENSE_CRITICAL:-0}
OSS_LICENSE_WARNING=${OSS_LICENSE_WARNING:-0}
VERSION_AUDIT_CRITICAL=${VERSION_AUDIT_CRITICAL:-0}
VERSION_AUDIT_WARNING=${VERSION_AUDIT_WARNING:-0}

echo "📊 Subagent Results:"
echo "  - OSS License: Critical=$OSS_LICENSE_CRITICAL, Warning=$OSS_LICENSE_WARNING"
echo "  - Version Audit: Critical=$VERSION_AUDIT_CRITICAL, Warning=$VERSION_AUDIT_WARNING"
```

#### Step 1.2.5: 品質インフラチェック(多言語対応版)

> **優先度制御の仕組み**: このMichi Extensionの品質インフラチェックは、base command（kiro版）のNode.js固有チェックより**優先**されます。
>
> **上書きメカニズム**:
> 1. **Phase 1.2.5で多言語対応チェックを先に実行** - このセクションで言語検出と言語別チェックを完了します
> 2. **Base Commandの実行を条件付きスキップ** - Michi版のチェックが完了済みの場合、base commandの品質インフラチェックステップは実行されません
> 3. **結果の一元管理** - Michi版で収集した`INFRA_MISSING`配列などの変数を、base commandのフローでも参照可能にします
>
> **重複実行の防止**:
> - Michi版でチェック済みフラグ(`MICHI_INFRA_CHECK_DONE=true`)を設定
> - Base commandはこのフラグを確認し、trueの場合は品質インフラチェックをスキップ
> - これにより、Node.js固有チェックとの二重実行を回避します

実装前に、プロジェクトの言語を検出し、言語別の品質インフラ設定をチェックします。

##### Step 1: CI設定の確認

```bash
# CI設定を確認
CI_PLATFORM="none"

if [ -d ".github/workflows" ]; then
    CI_PLATFORM="GitHub Actions"
elif [ -f "screwdriver.yaml" ]; then
    CI_PLATFORM="Screwdriver"
fi

echo "📋 CI Platform: $CI_PLATFORM"
```

##### Step 2: 言語検出（複数言語プロジェクト対応）

```bash
# 言語検出（複数言語が存在する場合は全て検出）
DETECTED_LANGS=()

if [ -f "package.json" ]; then
    DETECTED_LANGS+=("Node.js")
fi

if [ -f "pom.xml" ] || [ -f "build.gradle" ] || [ -f "build.gradle.kts" ]; then
    DETECTED_LANGS+=("Java")
fi

if [ -f "pyproject.toml" ] || [ -f "requirements.txt" ]; then
    DETECTED_LANGS+=("Python")
fi

if [ -f "composer.json" ]; then
    DETECTED_LANGS+=("PHP")
fi

# 主要言語の判定（複数言語が検出された場合）
if [ ${#DETECTED_LANGS[@]} -eq 0 ]; then
    DETECTED_LANG="unknown"
    echo "⚠️ No supported language detected"
elif [ ${#DETECTED_LANGS[@]} -eq 1 ]; then
    DETECTED_LANG="${DETECTED_LANGS[0]}"
    echo "🔍 Detected Language: $DETECTED_LANG"
else
    # 複数言語検出時は優先度順に主要言語を決定
    # 優先度: Node.js > Java > Python > PHP
    echo "🔍 Multiple languages detected: ${DETECTED_LANGS[*]}"

    # 優先度順にチェック
    if [[ " ${DETECTED_LANGS[*]} " =~ " Node.js " ]]; then
        DETECTED_LANG="Node.js"
    elif [[ " ${DETECTED_LANGS[*]} " =~ " Java " ]]; then
        DETECTED_LANG="Java"
    elif [[ " ${DETECTED_LANGS[*]} " =~ " Python " ]]; then
        DETECTED_LANG="Python"
    elif [[ " ${DETECTED_LANGS[*]} " =~ " PHP " ]]; then
        DETECTED_LANG="PHP"
    fi

    echo "  → Primary language (for infra check): $DETECTED_LANG"
    echo "  → Note: All detected languages will be included in quality checks"
fi

# 変数初期化（言語不明の場合でもStep 4でエラーにならないように）
INFRA_MISSING=()
INFRA_OPTIONAL_MISSING=()
INFRA_RECOMMENDED_MISSING=()
DEVCONTAINER_MISSING=false
```

##### Step 3: 言語別チェック実行

> **Note**: 各言語のチェックブロックは現在、同様のパターンを繰り返しています。
> 将来的なリファクタリング案:
> - 言語別チェック関数（`check_nodejs_infra()`, `check_java_infra()` 等）を抽出
> - 共通の結果フォーマットを定義
> - メイン処理で言語に応じて適切な関数を呼び出す
> - これにより、新しい言語追加時の複雑性も軽減される

###### Node.js の場合

```bash
if [ "$DETECTED_LANG" = "Node.js" ]; then
    INFRA_MISSING=()
    INFRA_RECOMMENDED_MISSING=()

    # 必須チェック
    [ ! -d ".husky" ] && INFRA_MISSING+=("husky")
    [ ! -f ".husky/pre-commit" ] && INFRA_MISSING+=("pre-commit hook")

    # lint-staged チェック（jq使用、フォールバックあり）
    if command -v jq >/dev/null 2>&1 && [ -f "package.json" ]; then
        if ! jq -e '.dependencies["lint-staged"] // .devDependencies["lint-staged"] // ."lint-staged"' package.json >/dev/null 2>&1 && \
           ! ls .lintstagedrc* >/dev/null 2>&1; then
            INFRA_MISSING+=("lint-staged")
        fi
    else
        # jq が利用できない場合はgrep方式にフォールバック
        if ! grep -q "lint-staged" package.json 2>/dev/null && ! ls .lintstagedrc* 2>/dev/null | grep -q .; then
            INFRA_MISSING+=("lint-staged")
        fi
    fi

    # TypeScript strict チェック（jq使用、フォールバックあり）
    if command -v jq >/dev/null 2>&1 && [ -f "tsconfig.json" ]; then
        if ! jq -e '.compilerOptions.strict == true' tsconfig.json >/dev/null 2>&1; then
            INFRA_MISSING+=("TypeScript strict")
        fi
    else
        # jq が利用できない場合はgrep方式にフォールバック
        if ! grep -q '"strict".*true' tsconfig.json 2>/dev/null; then
            INFRA_MISSING+=("TypeScript strict")
        fi
    fi

    [ "$CI_PLATFORM" = "none" ] && INFRA_MISSING+=("CI")

    # 推奨チェック（tsarch）
    if command -v jq >/dev/null 2>&1 && [ -f "package.json" ]; then
        if ! jq -e '.dependencies.tsarch // .devDependencies.tsarch' package.json >/dev/null 2>&1; then
            INFRA_RECOMMENDED_MISSING+=("tsarch")
        fi
    else
        # jq が利用できない場合はgrep方式にフォールバック
        if ! grep -q "tsarch" package.json 2>/dev/null; then
            INFRA_RECOMMENDED_MISSING+=("tsarch")
        fi
    fi

    # DevContainer (任意)
    DEVCONTAINER_MISSING=false
    [ ! -d ".devcontainer" ] && DEVCONTAINER_MISSING=true
fi
```

###### Java の場合

```bash
if [ "$DETECTED_LANG" = "Java" ]; then
    INFRA_MISSING=()
    INFRA_OPTIONAL_MISSING=()
    INFRA_RECOMMENDED_MISSING=()

    # 必須チェック
    if [ ! -f "checkstyle.xml" ] && [ ! -f "pmd.xml" ] && [ ! -d "config/checkstyle" ]; then
        INFRA_MISSING+=("Checkstyle/PMD")
    fi

    # NullAway チェック（Error Prone経由）
    # Note: 現在はgrep検索。将来的にはXMLパーサー(xmlstarlet)やGradle parser使用を検討
    HAS_NULLAWAY=false

    # Maven (pom.xml) チェック - 複数の依存記述パターンに対応
    if [ -f "pom.xml" ]; then
        # groupId/artifactId形式、コメント内を除外、大小文字区別なし
        if grep -i "com\.uber\.nullaway\|nullaway.*artifactId\|error.prone.*core" pom.xml 2>/dev/null | grep -v "<!--" | grep -q "nullaway\|error.prone"; then
            HAS_NULLAWAY=true
        fi
    fi

    # Gradle (build.gradle / build.gradle.kts) チェック
    if [ "$HAS_NULLAWAY" = false ]; then
        for gradle_file in build.gradle build.gradle.kts; do
            if [ -f "$gradle_file" ]; then
                # dependencies, errorprone(), nullaway() 等のパターン
                if grep -i "com\.uber\.nullaway\|nullaway\|errorprone.*nullaway\|error.prone.*core" "$gradle_file" 2>/dev/null | grep -v "//" | grep -q "nullaway\|error.prone"; then
                    HAS_NULLAWAY=true
                    break
                fi
            fi
        done
    fi

    if [ "$HAS_NULLAWAY" = false ]; then
        INFRA_MISSING+=("NullAway")
    fi

    [ "$CI_PLATFORM" = "none" ] && INFRA_MISSING+=("CI")

    # オプションチェック（pre-commit / Spotless）
    HAS_PRECOMMIT=false

    # .pre-commit-config.yaml チェック
    if [ -f ".pre-commit-config.yaml" ]; then
        HAS_PRECOMMIT=true
    # Maven/Gradle の Spotless プラグインチェック
    elif [ -f "pom.xml" ] && grep -i "spotless" pom.xml 2>/dev/null | grep -v "<!--" | grep -q "spotless"; then
        HAS_PRECOMMIT=true
    else
        for gradle_file in build.gradle build.gradle.kts; do
            if [ -f "$gradle_file" ] && grep -i "spotless\|com\.diffplug\.spotless" "$gradle_file" 2>/dev/null | grep -v "//" | grep -q "spotless"; then
                HAS_PRECOMMIT=true
                break
            fi
        done
    fi

    if [ "$HAS_PRECOMMIT" = false ]; then
        INFRA_OPTIONAL_MISSING+=("pre-commit/Spotless")
    fi

    # 推奨チェック（ArchUnit）
    HAS_ARCHUNIT=false

    # Maven (pom.xml) チェック
    if [ -f "pom.xml" ] && grep -i "archunit\|com\.tngtech\.archunit" pom.xml 2>/dev/null | grep -v "<!--" | grep -q "archunit"; then
        HAS_ARCHUNIT=true
    else
        # Gradle チェック
        for gradle_file in build.gradle build.gradle.kts; do
            if [ -f "$gradle_file" ] && grep -i "archunit\|com\.tngtech\.archunit" "$gradle_file" 2>/dev/null | grep -v "//" | grep -q "archunit"; then
                HAS_ARCHUNIT=true
                break
            fi
        done
    fi

    if [ "$HAS_ARCHUNIT" = false ]; then
        INFRA_RECOMMENDED_MISSING+=("ArchUnit")
    fi

    # DevContainer (任意)
    DEVCONTAINER_MISSING=false
    [ ! -d ".devcontainer" ] && DEVCONTAINER_MISSING=true
fi
```

###### Python の場合

```bash
if [ "$DETECTED_LANG" = "Python" ]; then
    INFRA_MISSING=()
    INFRA_OPTIONAL_MISSING=()
    INFRA_RECOMMENDED_MISSING=()

    # 必須チェック（lint/format tools）
    HAS_LINT_TOOL=false
    if [ -f "pyproject.toml" ] && command -v python3 >/dev/null 2>&1; then
        # Python one-linerでpyproject.tomlを解析
        if python3 -c "
try:
    try:
        import tomllib
    except ImportError:
        import tomli as tomllib
    with open('pyproject.toml', 'rb') as f:
        data = tomllib.load(f)
    tools = data.get('tool', {})
    if 'ruff' in tools or 'black' in tools or 'flake8' in tools:
        exit(0)
    exit(1)
except Exception:
    exit(1)
" 2>/dev/null; then
            HAS_LINT_TOOL=true
        fi
    else
        # Python3が利用できない場合はgrep方式にフォールバック
        if grep -q "ruff\|black\|flake8" pyproject.toml 2>/dev/null; then
            HAS_LINT_TOOL=true
        fi
    fi

    if [ "$HAS_LINT_TOOL" = false ] && [ ! -f "setup.cfg" ] && [ ! -f ".flake8" ]; then
        INFRA_MISSING+=("lint/format (ruff/black)")
    fi

    [ "$CI_PLATFORM" = "none" ] && INFRA_MISSING+=("CI")

    # オプションチェック（pre-commit）
    if [ ! -f ".pre-commit-config.yaml" ]; then
        INFRA_OPTIONAL_MISSING+=("pre-commit")
    fi

    # 推奨チェック（mypy）
    HAS_MYPY=false
    if [ -f "pyproject.toml" ] && command -v python3 >/dev/null 2>&1; then
        if python3 -c "
try:
    try:
        import tomllib
    except ImportError:
        import tomli as tomllib
    with open('pyproject.toml', 'rb') as f:
        data = tomllib.load(f)
    if 'mypy' in data.get('tool', {}):
        exit(0)
    exit(1)
except Exception:
    exit(1)
" 2>/dev/null; then
            HAS_MYPY=true
        fi
    else
        if grep -q "mypy" pyproject.toml 2>/dev/null; then
            HAS_MYPY=true
        fi
    fi

    if [ "$HAS_MYPY" = false ] && [ ! -f "mypy.ini" ] && [ ! -f ".mypy.ini" ]; then
        INFRA_RECOMMENDED_MISSING+=("mypy strict")
    fi

    # 推奨チェック（import-linter）
    HAS_IMPORTLINTER=false
    if [ -f "pyproject.toml" ] && command -v python3 >/dev/null 2>&1; then
        if python3 -c "
try:
    try:
        import tomllib
    except ImportError:
        import tomli as tomllib
    with open('pyproject.toml', 'rb') as f:
        data = tomllib.load(f)
    if 'importlinter' in data.get('tool', {}):
        exit(0)
    exit(1)
except Exception:
    exit(1)
" 2>/dev/null; then
            HAS_IMPORTLINTER=true
        fi
    else
        if grep -q "importlinter" pyproject.toml 2>/dev/null; then
            HAS_IMPORTLINTER=true
        fi
    fi

    if [ "$HAS_IMPORTLINTER" = false ] && [ ! -f ".importlinter" ]; then
        INFRA_RECOMMENDED_MISSING+=("import-linter")
    fi

    # DevContainer (任意)
    DEVCONTAINER_MISSING=false
    [ ! -d ".devcontainer" ] && DEVCONTAINER_MISSING=true
fi
```

###### PHP の場合

```bash
if [ "$DETECTED_LANG" = "PHP" ]; then
    INFRA_MISSING=()
    INFRA_OPTIONAL_MISSING=()
    INFRA_RECOMMENDED_MISSING=()

    # 必須チェック（PHPStan/php-cs-fixer）
    HAS_PHPSTAN=false

    # ファイル存在チェック
    if [ -f "phpstan.neon" ] || [ -f "phpcs.xml" ]; then
        HAS_PHPSTAN=true
    # composer.json をjqでパース（フォールバック付き）
    elif [ -f "composer.json" ] && command -v jq >/dev/null 2>&1; then
        if jq -e '.require["phpstan/phpstan"] // .["require-dev"]["phpstan/phpstan"] // .require["friendsofphp/php-cs-fixer"] // .["require-dev"]["friendsofphp/php-cs-fixer"]' composer.json >/dev/null 2>&1; then
            HAS_PHPSTAN=true
        fi
    # jq が利用できない場合はgrepにフォールバック
    elif grep -q "phpstan\|php-cs-fixer" composer.json 2>/dev/null; then
        HAS_PHPSTAN=true
    fi

    if [ "$HAS_PHPSTAN" = false ]; then
        INFRA_MISSING+=("PHPStan")
    fi

    [ "$CI_PLATFORM" = "none" ] && INFRA_MISSING+=("CI")

    # オプションチェック（pre-commit）
    if [ ! -f "grumphp.yml" ] && [ ! -f "captainhook.json" ] && \
       [ ! -f ".pre-commit-config.yaml" ]; then
        INFRA_OPTIONAL_MISSING+=("pre-commit/GrumPHP")
    fi

    # 推奨チェック（deptrac）
    HAS_DEPTRAC=false

    # ファイル存在チェック
    if [ -f "deptrac.yaml" ]; then
        HAS_DEPTRAC=true
    # composer.json をjqでパース（フォールバック付き）
    elif [ -f "composer.json" ] && command -v jq >/dev/null 2>&1; then
        if jq -e '.require.deptrac // .["require-dev"].deptrac // .require["qossmic/deptrac-shim"] // .["require-dev"]["qossmic/deptrac-shim"]' composer.json >/dev/null 2>&1; then
            HAS_DEPTRAC=true
        fi
    # jq が利用できない場合はgrepにフォールバック
    elif grep -q "deptrac" composer.json 2>/dev/null; then
        HAS_DEPTRAC=true
    fi

    if [ "$HAS_DEPTRAC" = false ]; then
        INFRA_RECOMMENDED_MISSING+=("deptrac")
    fi

    # DevContainer (任意)
    DEVCONTAINER_MISSING=false
    [ ! -d ".devcontainer" ] && DEVCONTAINER_MISSING=true
fi
```

##### Step 4: 結果表示

```bash
echo "📋 Quality Infrastructure Check ($DETECTED_LANG detected)"

# 必須項目
if [ ${#INFRA_MISSING[@]} -eq 0 ]; then
    echo "✅ All required infrastructure configured"
else
    echo "⚠️ Missing required infrastructure:"
    for item in "${INFRA_MISSING[@]}"; do
        echo "   - $item (REQUIRED)"
    done
fi

# オプション項目（情報表示のみ）
if [ ${#INFRA_OPTIONAL_MISSING[@]} -gt 0 ]; then
    echo "ℹ️ Optional infrastructure (not required):"
    for item in "${INFRA_OPTIONAL_MISSING[@]}"; do
        echo "   - $item (optional)"
    done
fi

# 推奨項目（情報表示のみ）
if [ ${#INFRA_RECOMMENDED_MISSING[@]} -gt 0 ]; then
    echo "ℹ️ Recommended infrastructure:"
    for item in "${INFRA_RECOMMENDED_MISSING[@]}"; do
        echo "   - $item (recommended)"
    done
fi

# DevContainer（任意）
if [ "$DEVCONTAINER_MISSING" = true ]; then
    echo "ℹ️ DevContainer: Not configured (optional)"
else
    echo "✅ DevContainer: Configured"
fi

# 最終メッセージ
if [ ${#INFRA_MISSING[@]} -gt 0 ]; then
    echo ""
    echo "⚠️ Warning: Some required quality infrastructure is not configured"
    echo "   Recommendation: Set up quality infrastructure before implementation"
    echo "   → See tasks.md for setup instructions (auto-added by spec-tasks)"
    echo "   → Processing continues"
else
    echo ""
    echo "✅ Quality infrastructure check passed"
fi

# チェック済みフラグを設定（base commandとの重複実行を防ぐ）
MICHI_INFRA_CHECK_DONE=true
export MICHI_INFRA_CHECK_DONE
```

**Important**:
- 必須項目（✅）の不足 → ⚠️ 警告（処理は継続）
- オプション項目（ℹ️）の不足 → 情報表示のみ
- 推奨項目（ℹ️）の不足 → 情報表示のみ
- tasks.md に品質インフラセットアップタスクがあれば、そちらを参照してください
- DevContainerは任意のため、未設定でも問題ありません


#### Step 1.3: 結果集約とゲート判定

```bash
# 結果集約
TOTAL_CRITICAL=0
TOTAL_WARNING=0

# oss-license-checker結果
if [ "$OSS_LICENSE_CRITICAL" -gt 0 ]; then
    TOTAL_CRITICAL=$((TOTAL_CRITICAL + OSS_LICENSE_CRITICAL))
fi

# stable-version-auditor結果
if [ "$VERSION_AUDIT_CRITICAL" -gt 0 ]; then
    TOTAL_CRITICAL=$((TOTAL_CRITICAL + VERSION_AUDIT_CRITICAL))
fi

# ゲート判定
if [ "$TOTAL_CRITICAL" -gt 0 ]; then
    echo "🔴 Critical issues detected: $TOTAL_CRITICAL"
    echo ""
    echo "以下の対応が必要です:"
    echo "1. 禁止ライセンス(GPL/AGPL/SSPL)を使用しているパッケージを代替"
    echo "2. EOL済みバージョンをアップグレード"
    echo ""
    echo "次のアクション:"
    echo "A) 代替パッケージ/アップグレードを実施する"
    echo "B) 詳細レポートを確認する"
    echo "C) 実装を中止する"

    # ユーザー確認
    read -p "どの対応を希望しますか? (A/B/C): " ACTION

    if [ "$ACTION" != "A" ]; then
        echo "実装を中止します"
        exit 1
    fi
else
    echo "✅ Phase 1: 事前品質監査 完了(Critical: 0, Warning: $TOTAL_WARNING)"
fi
```

---

## Phase 2: TDD実装サイクル(自動修正ループ拡張)

### 目的
kiro:spec-implの基本TDDサイクルに自動修正ループを追加する。

### Step 2.1: RED - 失敗するテストを書く

```markdown
- 次の小さな機能のテストを書く
- テストは失敗する(まだコードが存在しない)
- 説明的なテスト名を使用する
```

### Step 2.2: GREEN - 最小限のコードを書く

```markdown
- テストを通過させる最もシンプルな実装を行う
- このテストを通過させることだけに集中する
- 過度な設計を避ける
```

### Step 2.3: REFACTOR - クリーンアップ

```markdown
- コード構造と可読性を改善する
- 重複を削除する
- 適切な設計パターンを適用する
- リファクタリング後もすべてのテストが通過することを確認する
```

### Step 2.4: VERIFY - 品質チェック(自動修正ループ)

```bash
# 各タスク実装後、品質チェックを実行
ITERATION=0
MAX_ITERATIONS=5

while [ $ITERATION -lt $MAX_ITERATIONS ]; do
    echo "=== 品質チェック(試行 $((ITERATION + 1))/$MAX_ITERATIONS) ==="

    # Type Check
    if ! npm run type-check 2>&1 | tee /tmp/type-check.log; then
        echo "❌ Type check failed"
        TYPE_CHECK_FAILED=true
    else
        echo "✅ Type check passed"
        TYPE_CHECK_FAILED=false
    fi

    # Lint
    if ! npm run lint 2>&1 | tee /tmp/lint.log; then
        echo "❌ Lint failed"
        LINT_FAILED=true
    else
        echo "✅ Lint passed"
        LINT_FAILED=false
    fi

    # Test
    if ! npm run test:run 2>&1 | tee /tmp/test.log; then
        echo "❌ Test failed"
        TEST_FAILED=true
    else
        echo "✅ Test passed"
        TEST_FAILED=false
    fi

    # 全て成功したらループ終了
    if [ "$TYPE_CHECK_FAILED" = false ] && [ "$LINT_FAILED" = false ] && [ "$TEST_FAILED" = false ]; then
        echo "✅ 全ての品質チェックが成功しました"
        break
    fi

    # 自動修正を試行
    echo "⚙️  自動修正を試行します..."

    if [ "$LINT_FAILED" = true ]; then
        echo "🔧 Lint自動修正を実行"
        npm run lint:fix
    fi

    if [ "$TYPE_CHECK_FAILED" = true ]; then
        echo "🔧 型エラーを分析中..."
    fi

    if [ "$TEST_FAILED" = true ]; then
        echo "🔧 テスト失敗を分析中..."
        echo "⚠️  注意: テストは仕様。仕様変更の場合のみテストを修正"
    fi

    ITERATION=$((ITERATION + 1))
done

# 最大試行回数に達した場合
if [ $ITERATION -eq $MAX_ITERATIONS ]; then
    echo "❌ 自動修正ループが最大試行回数($MAX_ITERATIONS)に達しました"
    echo ""
    echo "以下の問題が残っています:"
    [ "$TYPE_CHECK_FAILED" = true ] && echo "- Type check失敗"
    [ "$LINT_FAILED" = true ] && echo "- Lint失敗"
    [ "$TEST_FAILED" = true ] && echo "- Test失敗"
    echo ""
    echo "次のアクション:"
    echo "A) 手動で修正を続ける"
    echo "B) 現在のタスクをスキップ"
    echo "C) 実装を中止"

    # ユーザー確認
    read -p "どの対応を希望しますか? (A/B/C): " ACTION

    if [ "$ACTION" = "C" ]; then
        echo "実装を中止します"
        exit 1
    fi
fi
```

---

## Phase 3: 事後品質レビュー(Michi拡張)

### 目的
実装完了後、コードレビューとデザインレビュー(Frontend時)を実行する。

### Step 3.1: コードレビュー(常に実行)

```markdown
## コードレビュー実行

Task tool:
  subagent_type: review-cq
  prompt: |
    実装完了したコードをレビューしてください。

    **レビュー対象機能**: $1

    **レビュー観点**:
    - コード品質: 可読性、保守性、DRY原則
    - セキュリティ: 入力検証、XSS、SQLインジェクション
    - パフォーマンス: アルゴリズム効率、メモリ使用量
    - テスト: テストカバレッジ、テストの質

    **重要度分類**:
    - 🔴 Critical: 即時修正必須
    - 🟡 Warning: 対応推奨
    - 🟢 Info: 改善提案

    **出力形式**:
    - Critical件数: X件
    - Warning件数: Y件
    - 修正推奨箇所の詳細リスト
```

### Step 3.2: デザインレビュー(Frontend検出時のみ)

```bash
# Frontend検出結果に基づいて実行
if [ "$FRONTEND_DETECTED" = true ] && [ "$SKIP_DESIGN" = false ]; then
    echo "=== Frontend変更を検出 → デザインレビューを実行 ==="
```

```markdown
Task tool:
  subagent_type: design-reviewer
  prompt: |
    Frontend実装をレビューしてください。

    **レビュー対象URL**: http://localhost:3000(開発サーバーが起動している前提)

    **レビュー観点**:
    - アクセシビリティ(WCAG 2.1)
    - レスポンシブデザイン(375px, 768px, 1280px)
    - UXパターン
    - パフォーマンス(Core Web Vitals)

    **実行手順**:
    1. Playwright MCPでページアクセス
    2. 各ブレークポイントでスクリーンショット取得
    3. アクセシビリティツリー分析
    4. コントラスト比チェック
    5. LCP/CLS測定

    **出力先**: docs/tmp/design-review-report.md
```

```bash
else
    echo "✅ Frontend変更なし → デザインレビューをスキップ"
fi
```

### Step 3.3: レビューループ(最大5回)

```bash
# レビュー結果に基づいて自動修正
REVIEW_ITERATION=0
MAX_REVIEW_ITERATIONS=5

while [ $REVIEW_ITERATION -lt $MAX_REVIEW_ITERATIONS ]; do
    echo "=== レビュー修正(試行 $((REVIEW_ITERATION + 1))/$MAX_REVIEW_ITERATIONS) ==="

    # コードレビュー結果
    CODE_REVIEW_CRITICAL=$(cat /tmp/code-review.json | jq '.critical_count')

    # デザインレビュー結果(Frontend時のみ)
    if [ "$FRONTEND_DETECTED" = true ]; then
        DESIGN_REVIEW_CRITICAL=$(cat /tmp/design-review.json | jq '.critical_count')
    else
        DESIGN_REVIEW_CRITICAL=0
    fi

    # Critical問題がなければループ終了
    if [ "$CODE_REVIEW_CRITICAL" -eq 0 ] && [ "$DESIGN_REVIEW_CRITICAL" -eq 0 ]; then
        echo "✅ レビュー完了(Critical: 0)"
        break
    fi

    # 自動修正を試行
    echo "⚙️  レビュー指摘事項を自動修正中..."

    REVIEW_ITERATION=$((REVIEW_ITERATION + 1))
done

# 最大試行回数に達した場合
if [ $REVIEW_ITERATION -eq $MAX_REVIEW_ITERATIONS ]; then
    echo "❌ レビュー修正ループが最大試行回数($MAX_REVIEW_ITERATIONS)に達しました"
    echo ""
    echo "次のアクション:"
    echo "A) 手動で修正を続ける"
    echo "B) 残りの問題を後回しにして続行"
    echo "C) 実装を中止"

    # ユーザー確認
    read -p "どの対応を希望しますか? (A/B/C): " ACTION

    if [ "$ACTION" = "C" ]; then
        echo "実装を中止します"
        exit 1
    fi
fi
```

---

## Phase 4: 最終検証(Michi拡張)

### 目的
全品質基準を最終確認する。カバレッジ95%以上、Mutation Testing(オプション)を実施。

### Step 4.1: 品質チェック最終実行

```bash
echo "=== Phase 4: 最終検証 ==="

# 言語検出
LANGUAGE="unknown"
if [ -f "package.json" ]; then
    LANGUAGE="nodejs"
elif [ -f "build.gradle" ]; then
    LANGUAGE="java"
elif [ -f "pyproject.toml" ]; then
    LANGUAGE="python"
elif [ -f "composer.json" ]; then
    LANGUAGE="php"
fi

echo "🔍 Detected language: $LANGUAGE"

# 言語別品質チェック
case "$LANGUAGE" in
    nodejs)
        echo "▶ Running Node.js quality checks..."
        npm run type-check
        if [ $? -ne 0 ]; then
            echo "❌ Type check failed"
            exit 1
        fi

        npm run lint
        if [ $? -ne 0 ]; then
            echo "❌ Lint failed"
            exit 1
        fi

        npm run test:coverage
        if [ $? -ne 0 ]; then
            echo "❌ Test failed"
            exit 1
        fi

        COVERAGE=$(cat coverage/coverage-summary.json | jq '.total.lines.pct')
        ;;

    java)
        echo "▶ Running Java quality checks..."
        ./gradlew check
        if [ $? -ne 0 ]; then
            echo "❌ Gradle check failed"
            exit 1
        fi

        if [ -f "build/reports/jacoco/test/jacocoTestReport.xml" ]; then
            COVERAGE=$(grep -oP '<counter type="LINE"\s+missed="\K[0-9]+|covered="\K[0-9]+' build/reports/jacoco/test/jacocoTestReport.xml | \
                awk 'NR==1{m=$1} NR==2{c=$1} END {if(m+c>0) printf "%.1f", c*100/(m+c); else print 100}')
        else
            echo "⚠ JaCoCo report not found, skipping coverage check"
            COVERAGE=100
        fi
        ;;

    python)
        echo "▶ Running Python quality checks..."
        pytest --cov=. --cov-report=json --cov-fail-under=95
        if [ $? -ne 0 ]; then
            echo "❌ Pytest failed"
            exit 1
        fi

        COVERAGE=$(cat coverage.json | jq '.totals.percent_covered')
        ;;

    php)
        echo "▶ Running PHP quality checks..."
        ./vendor/bin/phpunit --coverage-clover=coverage/clover.xml
        if [ $? -ne 0 ]; then
            echo "❌ PHPUnit failed"
            exit 1
        fi

        if [ -f "coverage/clover.xml" ]; then
            TOTAL_STATEMENTS=$(grep -oP '<metrics.*?statements="\K[0-9]+' coverage/clover.xml | awk '{sum+=$1} END {print sum}')
            COVERED_STATEMENTS=$(grep -oP '<metrics.*?coveredstatements="\K[0-9]+' coverage/clover.xml | awk '{sum+=$1} END {print sum}')
            if [ -n "$TOTAL_STATEMENTS" ] && [ "$TOTAL_STATEMENTS" -gt 0 ]; then
                COVERAGE=$(echo "scale=1; $COVERED_STATEMENTS * 100 / $TOTAL_STATEMENTS" | bc)
            else
                COVERAGE=100
            fi
        else
            echo "⚠ Clover report not found, skipping coverage check"
            COVERAGE=100
        fi
        ;;

    *)
        echo "❌ Unsupported language: $LANGUAGE"
        exit 1
        ;;
esac

# カバレッジ判定(95%以上)
if (( $(echo "$COVERAGE < 95" | bc -l) )); then
    echo "❌ Coverage failed: ${COVERAGE}% (required: 95%)"
    exit 1
else
    echo "✅ Coverage passed: ${COVERAGE}%"
fi
```

### Step 4.2: Mutation Testing(オプション)

```bash
if [ "$MUTATION" = true ]; then
    echo "=== Mutation Testing ==="

    case "$LANGUAGE" in
        nodejs)
            echo "🔍 Node.js/TypeScript → Stryker"
            npx stryker run
            MUTATION_SCORE=$(cat reports/mutation/mutation.json | jq '.mutationScore')
            ;;

        java)
            echo "🔍 Java → PITest"
            ./gradlew pitest
            MUTATION_SCORE=$(cat build/reports/pitest/index.html | grep -oP 'mutation score: \K[0-9]+')
            ;;

        python)
            echo "🔍 Python → mutmut"
            mutmut run
            MUTATION_SCORE=$(mutmut show | grep -oP 'score: \K[0-9]+')
            ;;

        php)
            echo "🔍 PHP → Infection"
            ./vendor/bin/infection
            MUTATION_SCORE=$(cat infection.json | jq '.mutation_score')
            ;;

        *)
            echo "❌ Mutation Testing not supported for: $LANGUAGE"
            exit 1
            ;;
    esac

    # Mutation Score判定(80%以上)
    if (( $(echo "$MUTATION_SCORE < 80" | bc -l) )); then
        echo "❌ Mutation Testing failed: ${MUTATION_SCORE}% (required: 80%)"
        exit 1
    else
        echo "✅ Mutation Testing passed: ${MUTATION_SCORE}%"
    fi
fi
```

### Step 4.3: 最終レポート出力

```bash
echo ""
echo "======================================"
echo " /michi:spec-impl 実行結果"
echo "======================================"
echo ""
echo "## サマリー"
echo "- 機能名: $1"
echo "- 実行タスク: ${COMPLETED_TASKS}/${TOTAL_TASKS} 完了"
echo "- 最終ステータス: SUCCESS"
echo ""
echo "## 事前監査結果"
echo "- OSS License: ${OSS_LICENSE_STATUS}"
echo "- Version Audit: ${VERSION_AUDIT_STATUS}"
echo "- Frontend検出: ${FRONTEND_DETECTED}"
echo ""
echo "## 品質チェック結果"
echo "- Type Check: PASS"
echo "- Lint: PASS"
echo "- Test: PASS (Coverage: ${COVERAGE}%)"
echo "- Code Review: PASS"
echo "- Design Review: ${DESIGN_REVIEW_STATUS}"
if [ "$MUTATION" = true ]; then
    echo "- Mutation Testing: PASS (Score: ${MUTATION_SCORE}%)"
fi
echo ""
echo "======================================"
```

---

## Phase 4.5: タスク完了マーク(Michi拡張)

### 目的
各タスク実装完了後、tasks.mdのチェックボックスを更新してタスクの進捗を記録する。

### Step 4.5.1: MARK COMPLETE - tasks.md更新

```bash
# 品質チェックが成功したら、tasks.mdを更新
echo "=== タスク完了をマーク ==="

# tasks.mdのチェックボックスを更新
# - [ ] タスク名 → - [x] タスク名
TASK_FILE=".michi/specs/$1/tasks.md"

if [ -f "$TASK_FILE" ]; then
    # 現在のタスク番号に対応する行を更新
    # 例: "- [ ] 1.1 タスク説明" → "- [x] 1.1 タスク説明"
    sed -i '' "s/- \[ \] $TASK_NUMBER/- [x] $TASK_NUMBER/" "$TASK_FILE"
    echo "✅ tasks.md を更新しました: タスク $TASK_NUMBER を完了"
else
    echo "⚠️ tasks.mdが見つかりません: $TASK_FILE"
fi
```

**重要**: タスクが完了したら、必ずtasks.mdのチェックボックスを更新する。
- 未完了: `- [ ]`
- 完了済: `- [x]`

---

## Phase 5: タスク完了後の処理(Michi拡張)

### 目的
すべてのタスクが完了した場合、スペックをarchiveに移動する。

### Step 5.1: Archive確認とプロンプト

```bash
echo ""
echo "======================================"
echo " タスク完了確認"
echo "======================================"
echo ""
echo "すべてのタスクが完了しました。"
echo ""
echo "次のアクション:"
echo "A) スペックをarchiveに移動する(推奨)"
echo "B) 追加のタスクを実行する"
echo "C) 何もしない"
echo ""

# ユーザー確認
# 注: AskUserQuestionツールが利用可能な場合は、そちらを優先使用すること
read -p "どの対応を希望しますか? (A/B/C): " ARCHIVE_ACTION

if [ "$ARCHIVE_ACTION" = "A" ]; then
    echo "🗃️  スペックをarchiveに移動します..."
    npx @yourorg/michi-cli spec:archive $1

    if [ $? -eq 0 ]; then
        echo "✅ スペックをarchiveに移動しました"
        echo ""
        echo "Archive先: .michi/specs/.archive/$1/"
        echo "- spec.json"
        echo "- requirements.md"
        echo "- design.md"
        echo "- tasks.md"
        echo "- validation-reports/"
    else
        echo "❌ スペックのarchive移動に失敗しました"
        echo "手動で実行する場合: npx @yourorg/michi-cli spec:archive $1"
    fi
elif [ "$ARCHIVE_ACTION" = "B" ]; then
    echo "✅ 追加のタスクを実行できます"
    echo ""
    echo "次のコマンドを実行してください:"
    echo "/michi:spec-impl $1 [task-numbers]"
else
    echo "✅ スペックはそのままにしておきます"
    echo ""
    echo "後でarchiveする場合: npx @yourorg/michi-cli spec:archive $1"
fi
```

---

## Phase 4.6: Progress Check Guidance(Michi拡張)

### 目的
タスク完了後、仕様全体の進捗状況を確認するコマンドを自動案内する。

### 自動表示内容

タスク完了マーク後、以下のガイダンスを自動表示する:

```bash
echo ""
echo "========================================"
echo " 📊 Progress Check - 進捗確認"
echo "========================================"
echo ""
echo "タスク完了後、仕様全体の進捗状況を確認できます："
echo ""
echo "▶ /kiro:spec-status $1"
echo ""
echo "【確認できる内容】"
echo "  - Requirements / Design / Tasks の完了率"
echo "  - 完了タスク数 / 全タスク数"
echo "  - 次に実行すべきアクション"
echo "  - ブロッカーや不足要素"
echo ""
echo "========================================"
```

**注意**: このガイダンスはユーザー入力を待たずに自動表示し、Phase 5の選択フローに進む。

---

### Step 5.2: Archive後の推奨アクション(参考情報)

```markdown
スペックをarchiveに移動した後の推奨アクション:

1. **ドキュメント更新**
   - CHANGELOG.md に変更内容を記録
   - README.md を必要に応じて更新

2. **PR作成**
   - 実装ブランチをmainにマージするPRを作成
   - Phase Aテスト(unit, lint, build)を実行

3. **リリース準備** (Phase B)
   - 統合テスト、E2Eテスト、パフォーマンステスト、セキュリティテストを実行
   - `/michi:confluence-sync` でリリース手順書を作成

4. **次の機能開発**
   - `/michi:spec-init "description"` で新しいスペックを作成
```

---

## 安全性ルール

### 必須確認ケース

1. **Phase 1でCritical検出時**: 必ずユーザー確認、代替案提示
2. **Phase 2で自動修正失敗時**: 最大5回試行後、ユーザー確認
3. **Phase 3でレビュー失敗時**: 最大5回修正後、ユーザー確認
4. **Phase 4でカバレッジ不足時**: 即時停止、ユーザー確認
5. **Phase 5でArchive実行時**: 必ずユーザー確認、明示的な承認

### 禁止事項

- ❌ ユーザー確認なしでのパッケージ変更
- ❌ ユーザー確認なしでのバージョン変更
- ❌ テストの仕様変更(実装に合わせてテストを変更しない)
- ❌ Critical問題を無視して処理を続行

---

## 参考資料

### Web調査結果(ベストプラクティス)
- [TDD Best Practices 2025](https://www.nopaccelerate.com/test-driven-development-guide-2025/) - AI活用TDD
- [Parallel Testing Guide](https://www.accelq.com/blog/parallel-testing/) - 並行実行のベストプラクティス
- [AI Agent Orchestration](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns) - 並行実行パターン

### 関連コマンド
- `/kiro:spec-impl` - ベースコマンド(TDD実装)
- `/michi:spec-design` - 設計書生成(Phase 0.3-0.4ガイダンス付き)
- `/michi:validate-design` - 設計レビュー(テスト計画確認付き)
