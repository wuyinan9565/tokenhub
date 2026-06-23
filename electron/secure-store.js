import { safeStorage } from 'electron';

const STORAGE_UNAVAILABLE_MESSAGE = '当前系统无法使用安全加密存储，请检查 Windows 凭据服务后重试。API Key 未保存。';

function assertAvailable() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error(STORAGE_UNAVAILABLE_MESSAGE);
  }
}

export function maskApiKey(apiKey) {
  const value = String(apiKey ?? '').trim();
  if (value.length < 8) return '****';
  const prefix = value.startsWith('sk-') ? 'sk-' : value.slice(0, 3);
  return `${prefix}****${value.slice(-4)}`;
}

export function encryptApiKey(apiKey) {
  const value = String(apiKey ?? '').trim();
  if (!value) return null;
  assertAvailable();
  return safeStorage.encryptString(value).toString('base64');
}

export function decryptApiKey(encryptedValue) {
  if (!encryptedValue) return null;
  assertAvailable();
  try {
    return safeStorage.decryptString(Buffer.from(encryptedValue, 'base64'));
  } catch {
    throw new Error('无法解密本机保存的 API Key，请重新填写该平台密钥。');
  }
}

export function getSecureStorageStatus() {
  return {
    available: safeStorage.isEncryptionAvailable(),
    message: safeStorage.isEncryptionAvailable() ? 'Windows 本机加密可用' : STORAGE_UNAVAILABLE_MESSAGE,
  };
}
