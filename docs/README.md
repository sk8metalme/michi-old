# Michi (道)

**M**anaged **I**ntelligent **C**omprehensive **H**ub for **I**ntegration

AI駆動開発ワークフロー自動化プラットフォーム

[![npm version](https://badge.fury.io/js/@sk8metal%2Fmichi-cli.svg?icon=si%3Anpm)](https://badge.fury.io/js/@sk8metal%2Fmichi-cli)
[![CI](https://github.com/sk8metalme/michi/actions/workflows/ci.yml/badge.svg)](https://github.com/sk8metalme/michi/actions/workflows/ci.yml)
[![Test Setup](https://github.com/sk8metalme/michi/actions/workflows/test-setup.yml/badge.svg)](https://github.com/sk8metalme/michi/actions/workflows/test-setup.yml)
[![Security](https://github.com/sk8metalme/michi/actions/workflows/security.yml/badge.svg)](https://github.com/sk8metalme/michi/actions/workflows/security.yml)
[![codecov](https://codecov.io/gh/sk8metalme/michi/branch/main/graph/badge.svg)](https://codecov.io/gh/sk8metalme/michi)

## 概要

Michiは、開発フロー全体（要件定義→設計→タスク分割→実装→テスト→リリース）をAIで自動化するプラットフォームです。

**Powered by [cc-sdd](https://github.com/gotalab/cc-sdd)**

### はじめに

- [5分で始めるMichi](getting-started/quick-start.md) - クイックスタートガイド
- [インストール](getting-started/installation.md) - インストール方法
- [環境設定](getting-started/configuration.md) - 環境変数とMCP設定

### ガイド

- [ワークフロー](guides/workflow.md) - 開発ワークフローガイド
- [Multi-Repo](guides/multi-repo.md) - 複数リポジトリ管理
- [Atlassian連携](guides/atlassian-integration.md) - JIRA/Confluence連携
- [GitHub Enterprise移行](guides/github-enterprise-migration.md) - GitHub Enterprise対応ガイド

### リファレンス

- [CLIコマンドリファレンス](reference/cli.md) - 全CLIコマンドの詳細
- [環境変数](reference/environment-variables.md) - 環境変数一覧

### 設計ドキュメント（開発者向け）

- [アーキテクチャ](architecture.md) - システム全体のアーキテクチャ
- [Git Provider設定](design/git-provider-configuration.md) - GitHub Enterprise対応の設計仕様

## 対象読者

このドキュメントは、Michiを利用してプロジェクト開発を行う**ユーザー向け**です。

Michi自体の開発に貢献する場合は、[CONTRIBUTING.md](../CONTRIBUTING.md) を参照してください。
