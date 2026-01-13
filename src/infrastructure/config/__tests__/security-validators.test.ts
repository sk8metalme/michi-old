import { describe, it, expect } from 'vitest';
import {
  validateSecureUrl,
  maskSensitiveInfo,
  createSafeErrorMessage,
} from '../security-validators.js';

describe('security-validators', () => {
  describe('validateSecureUrl', () => {
    it('有効なHTTPS URLを許可', () => {
      expect(validateSecureUrl('https://github.com/owner/repo')).toBe(true);
      expect(validateSecureUrl('https://github.enterprise.com/owner/repo')).toBe(true);
    });

    it('悪意あるスキームを拒否', () => {
      expect(validateSecureUrl('javascript:alert("xss")')).toBe(false);
      expect(validateSecureUrl('file:///etc/passwd')).toBe(false);
      expect(validateSecureUrl('data:text/html,<script>alert("xss")</script>')).toBe(false);
      expect(validateSecureUrl('vbscript:msgbox("xss")')).toBe(false);
      expect(validateSecureUrl('about:blank')).toBe(false);
    });

    it('HTTP URLを拒否（HTTPS強制）', () => {
      expect(validateSecureUrl('http://github.com/owner/repo')).toBe(false);
      expect(validateSecureUrl('HTTP://github.com/owner/repo')).toBe(false); // 大文字小文字無視
    });

    it('パストラバーサルを拒否', () => {
      expect(validateSecureUrl('https://github.com/../../../etc/passwd')).toBe(false);
      expect(validateSecureUrl('https://github.com/..\\..\\..\\windows\\system32')).toBe(false);
    });

    it('NULL文字を拒否', () => {
      expect(validateSecureUrl('https://github.com/owner/repo\0.git')).toBe(false);
    });

    it('大文字小文字を区別しない（スキーム検証）', () => {
      expect(validateSecureUrl('JAVASCRIPT:alert("xss")')).toBe(false);
      expect(validateSecureUrl('File:///etc/passwd')).toBe(false);
    });
  });

  describe('maskSensitiveInfo', () => {
    it('Bearer トークンをマスキング', () => {
      const masked = maskSensitiveInfo('Authorization: Bearer ghp_1234567890abcdef');
      expect(masked).toContain('Bearer ****');
      expect(masked).not.toContain('ghp_');
    });

    it('GitHub PATをマスキング（ghp_プレフィックス）', () => {
      const masked = maskSensitiveInfo('Token: ghp_1234567890abcdefghijklmnopqrstuvwxyz1234');
      expect(masked).toContain('****');
      expect(masked).not.toContain('ghp_');
    });

    it('GitHub PATをマスキング（gho_プレフィックス）', () => {
      const masked = maskSensitiveInfo('OAuth token: gho_16C7e42F292c6912E7710c838347Ae178B4a');
      expect(masked).toContain('****');
      expect(masked).not.toContain('gho_');
    });

    it('URL内の認証情報をマスキング', () => {
      const masked = maskSensitiveInfo('https://user:password@github.com/repo');
      expect(masked).toBe('https://****:****@github.com/repo');
    });

    it('JSON内のトークンをマスキング', () => {
      const json = '{"apiToken": "secret123", "Token": "secret456", "password": "pass789"}';
      const masked = maskSensitiveInfo(json);
      expect(masked).toContain('"apiToken": "****"');
      expect(masked).toContain('"Token": "****"');
      expect(masked).toContain('"password": "****"');
      expect(masked).not.toContain('secret123');
      expect(masked).not.toContain('secret456');
      expect(masked).not.toContain('pass789');
    });

    it('複数の機密情報を同時にマスキング', () => {
      const message = 'Bearer ghp_token123, URL: https://user:pass@github.com, token: "secret"';
      const masked = maskSensitiveInfo(message);
      expect(masked).not.toContain('ghp_token123');
      expect(masked).not.toContain('user:pass');
      expect(masked).toContain('****');
    });
  });

  describe('createSafeErrorMessage', () => {
    it('機密情報をマスキングしたエラーメッセージを生成', () => {
      const message = createSafeErrorMessage(
        'apiToken',
        'ghp_1234567890abcdefghijklmnopqrstuvwxyz1234',
        'Invalid token format'
      );
      expect(message).toContain('Invalid apiToken');
      expect(message).toContain('Invalid token format');
      expect(message).toContain('Suggested fix');
      expect(message).not.toContain('ghp_');
      expect(message).toContain('****');
    });

    it('非文字列の値も処理可能', () => {
      const message = createSafeErrorMessage(
        'port',
        12345,
        'Port out of range'
      );
      expect(message).toContain('Invalid port');
      expect(message).toContain('12345');
      expect(message).toContain('Port out of range');
    });

    it('ドキュメントへのリンクを含む', () => {
      const message = createSafeErrorMessage(
        'domain',
        'invalid',
        'Invalid domain format'
      );
      expect(message).toContain('https://github.com/sk8metalme/michi#configuration');
    });
  });
});
