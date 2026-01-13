/**
 * セキュリティバリデーション
 * URLインジェクション対策、機密情報保護
 */

/**
 * URLセキュリティ検証
 * 悪意あるスキーム、パストラバーサル、不正な文字を検出
 *
 * @param url - 検証するURL
 * @returns 安全な場合true、危険な場合false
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

/**
 * 機密情報マスキング（ログ出力時）
 * トークン、パスワード、APIキー等を****に置換
 *
 * @param message - マスキング対象のメッセージ
 * @returns マスキング済みメッセージ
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
  masked = masked.replace(
    /("(?:api)?[Tt]oken"|"password")\s*:\s*"[^"]+"/g,
    '$1: "****"'
  );

  return masked;
}

/**
 * エラーメッセージの安全な生成
 * 機密情報を含まず、明確な修正ガイドを提供
 *
 * @param field - エラーが発生したフィールド名
 * @param value - エラーが発生した値
 * @param issue - 問題の説明
 * @returns 安全なエラーメッセージ
 */
export function createSafeErrorMessage(
  field: string,
  value: unknown,
  issue: string
): string {
  const maskedValue =
    typeof value === 'string' ? maskSensitiveInfo(value) : String(value);

  return `Invalid ${field}: ${maskedValue}. ${issue}

Suggested fix:
- Ensure the value follows the correct format
- Check for typos in the configuration
- Refer to documentation: https://github.com/sk8metalme/michi#configuration`;
}
