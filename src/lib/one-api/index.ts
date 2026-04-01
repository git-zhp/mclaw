/**
 * One-API Service Module
 * Handles authentication, token management, and model list retrieval
 * for One-API integration
 *
 * NOTE: All network requests are proxied through the main process via IPC
 * to avoid CORS issues in the Electron renderer.
 */

// ==================== Types ====================

export interface OneAPIConfig {
  baseURL: string;
  sessionCookie?: string;
  userInfo?: OneAPIUser;
  activeToken?: string;
}

export interface OneAPIUser {
  id: number;
  username: string;
  display_name: string;
  role: number;
  status: number;
  quota?: number;
  used_quota?: number;
}

export interface OneAPIToken {
  id: number;
  user_id: number;
  key: string;
  name: string;
  created_time: number;
  accessed_time: number;
  expired_time: number;
  remain_quota: number;
  unlimited_quota: boolean;
  subnet?: string;
  models?: string[];
}

export interface OneAPIResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

export interface OpenAIModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
}

// ==================== Storage ====================

const STORAGE_KEY = 'one-api-config';

function loadConfig(): OneAPIConfig {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to load One-API config:', e);
  }
  return {
    baseURL: 'http://192.168.1.180:3001',
  };
}

function saveConfig(config: OneAPIConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to save One-API config:', e);
  }
}

// ==================== Service Class ====================

class OneAPIService {
  private config: OneAPIConfig;

  constructor() {
    this.config = loadConfig();
  }

  // ==================== Configuration ====================

  /**
   * Set the One-API server base URL
   */
  async setBaseURL(url: string): Promise<void> {
    // Remove trailing slash and /v1 suffix if present
    let cleanUrl = url.replace(/\/+$/, '').replace(/\/v1$/, '');
    this.config.baseURL = cleanUrl;
    saveConfig(this.config);
    // Sync to main process for IPC calls
    await window.electron.ipcRenderer.invoke('oneapi:setBaseURL', cleanUrl);
  }

  /**
   * Get the current configuration
   */
  getConfig(): OneAPIConfig {
    return { ...this.config };
  }

  /**
   * Get the base URL for API calls
   */
  getBaseURL(): string {
    return this.config.baseURL;
  }

  /**
   * Get the API base URL (with /v1 suffix)
   */
  getApiBaseURL(): string {
    return `${this.config.baseURL}/v1`;
  }

  // ==================== Authentication ====================

  /**
   * Login to One-API (via IPC to avoid CORS)
   */
  async login(username: string, password: string): Promise<OneAPIResponse<OneAPIUser>> {
    const result = await window.electron.ipcRenderer.invoke('oneapi:login', username, password) as OneAPIResponse<OneAPIUser>;

    if (result.success && result.data) {
      this.config.userInfo = result.data;
      saveConfig(this.config);
    }

    return result;
  }

  /**
   * Logout from One-API
   */
  async logout(): Promise<void> {
    try {
      await window.electron.ipcRenderer.invoke('oneapi:logout');
    } catch (e) {
      console.error('Logout error:', e);
    }

    this.config.sessionCookie = undefined;
    this.config.userInfo = undefined;
    this.config.activeToken = undefined;
    saveConfig(this.config);
  }

  /**
   * Get current logged-in user info
   */
  async getCurrentUser(): Promise<OneAPIResponse<OneAPIUser>> {
    const result = await window.electron.ipcRenderer.invoke('oneapi:getCurrentUser') as OneAPIResponse<OneAPIUser>;

    if (result.success && result.data) {
      this.config.userInfo = result.data;
      saveConfig(this.config);
    }

    return result;
  }

  /**
   * Check if user is logged in
   */
  isLoggedIn(): boolean {
    return !!this.config.userInfo;
  }

  /**
   * Get current user info from cache
   */
  getUser(): OneAPIUser | undefined {
    return this.config.userInfo;
  }

  // ==================== Token Management ====================

  /**
   * Get all tokens for the current user (via IPC)
   */
  async getTokens(): Promise<OneAPIToken[]> {
    const tokens = await window.electron.ipcRenderer.invoke('oneapi:getTokens') as OneAPIToken[] | undefined;
    return tokens ?? [];
  }

  /**
   * Create a new token (via IPC)
   */
  async createToken(
    name: string,
    _options?: {
      quota?: number;
      expiredTime?: number;
      unlimitedQuota?: boolean;
      models?: string[];
    }
  ): Promise<OneAPIToken> {
    const result = await window.electron.ipcRenderer.invoke('oneapi:createToken', name) as OneAPIToken | null;

    if (!result) {
      throw new Error('Failed to create token');
    }

    return result;
  }

  /**
   * Delete a token (via IPC)
   */
  async deleteToken(tokenId: number): Promise<boolean> {
    const result = await window.electron.ipcRenderer.invoke('oneapi:deleteToken', tokenId) as boolean;
    return result;
  }

  /**
   * Set the active token for API calls
   */
  setActiveToken(token: string): void {
    this.config.activeToken = token;
    saveConfig(this.config);
  }

  /**
   * Get the active token
   */
  getActiveToken(): string | undefined {
    return this.config.activeToken;
  }

  // ==================== Models ====================

  /**
   * Get available models for the current user (via IPC)
   */
  async getAvailableModels(): Promise<string[]> {
    const models = await window.electron.ipcRenderer.invoke('oneapi:getAvailableModels') as string[] | undefined;
    return models ?? [];
  }

  /**
   * Get all models from the OpenAI-compatible endpoint (requires token)
   */
  async listModels(token?: string): Promise<OpenAIModel[]> {
    const authToken = token || this.config.activeToken;
    if (!authToken) {
      throw new Error('No token available');
    }

    const response = await fetch(`${this.config.baseURL}/v1/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });

    const result = await response.json();
    return result.data ?? [];
  }

  // ==================== Chat Completion ====================

  /**
   * Create a chat completion (streaming)
   */
  async *chatCompletionStream(
    messages: Array<{ role: string; content: string }>,
    options?: {
      model?: string;
      token?: string;
      temperature?: number;
      maxTokens?: number;
    }
  ): AsyncGenerator<string, void, unknown> {
    const authToken = options?.token || this.config.activeToken;
    if (!authToken) {
      throw new Error('No token available');
    }

    const response = await fetch(`${this.config.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        model: options?.model || 'gpt-3.5-turbo',
        messages,
        stream: true,
        temperature: options?.temperature,
        max_tokens: options?.maxTokens,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Chat completion failed: ${error}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') return;
            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) yield content;
            } catch {
              // Ignore parsing errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Create a chat completion (non-streaming)
   */
  async chatCompletion(
    messages: Array<{ role: string; content: string }>,
    options?: {
      model?: string;
      token?: string;
      temperature?: number;
      maxTokens?: number;
    }
  ): Promise<string> {
    const authToken = options?.token || this.config.activeToken;
    if (!authToken) {
      throw new Error('No token available');
    }

    const response = await fetch(`${this.config.baseURL}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        model: options?.model || 'gpt-3.5-turbo',
        messages,
        stream: false,
        temperature: options?.temperature,
        max_tokens: options?.maxTokens,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Chat completion failed: ${error}`);
    }

    const result = await response.json();
    return result.choices?.[0]?.message?.content || '';
  }

  // ==================== Connection Test ====================

  /**
   * Test connection to One-API server (via IPC)
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    const result = await window.electron.ipcRenderer.invoke('oneapi:testConnection') as { success: boolean; message: string };
    return result;
  }

  /**
   * Validate an API token
   */
  async validateToken(token: string): Promise<{ valid: boolean; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseURL}/v1/models`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        return { valid: true };
      } else if (response.status === 401) {
        return { valid: false, error: 'Invalid API token' };
      } else {
        return { valid: false, error: `Server returned ${response.status}` };
      }
    } catch (e) {
      return { valid: false, error: `Validation failed: ${e}` };
    }
  }
}

// Export singleton instance
export const oneAPIService = new OneAPIService();