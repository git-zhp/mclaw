/**
 * OpenClaw Auth Profiles Utility
 * Writes API keys to configured OpenClaw agent auth-profiles.json files
 * so the OpenClaw Gateway can load them for AI provider calls.
 *
 * All file I/O is asynchronous (fs/promises) to avoid blocking the
 * Electron main thread.  On Windows + NTFS + Defender the synchronous
 * equivalents could stall for 500 ms – 2 s+ per call, causing "Not
 * Responding" hangs.
 */
import { access, mkdir, readFile, writeFile } from 'fs/promises';
import { constants, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { listConfiguredAgentIds } from './agent-config';
import {
  getProviderEnvVar,
  getProviderDefaultModel,
  getProviderConfig,
} from './provider-registry';
import {
  OPENCLAW_PROVIDER_KEY_MOONSHOT,
  isOAuthProviderType,
  isOpenClawOAuthPluginProviderKey,
} from './provider-keys';
// We'll use a single mutex to protect ALL file writes (openclaw.json, models.json, auth-profiles.json)
// to prevent race conditions when multiple UI operations trigger concurrent config updates.
import { withConfigLock } from './config-mutex';
import { getOpenClawConfigDir } from './paths';

const AUTH_STORE_VERSION = 1;
const AUTH_PROFILE_FILENAME = 'auth-profiles.json';
const OPENCLAW_HOME_DIR = getOpenClawConfigDir();
const OPENCLAW_RUNTIME_DIR = join(OPENCLAW_HOME_DIR, '.openclaw');
const LEGACY_OPENCLAW_HOME_DIR = join(homedir(), '.openclaw');
const LEGACY_OPENCLAW_RUNTIME_DIR = join(LEGACY_OPENCLAW_HOME_DIR, '.openclaw');
// MClaw installs plugins to ~/.mclaw-app/extensions/ (not ~/.mclaw-app/.openclaw/extensions/)
const MCLAW_EXTENSIONS_DIR = join(OPENCLAW_HOME_DIR, 'extensions');

function getOAuthPluginId(provider: string): string {
  return `${provider}-auth`;
}

// ── Helpers ──────────────────────────────────────────────────────

/** Non-throwing async existence check (replaces existsSync). */
async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/** Ensure a directory exists (replaces mkdirSync). */
async function ensureDir(dir: string): Promise<void> {
  if (!(await fileExists(dir))) {
    await mkdir(dir, { recursive: true });
  }
}

/** Read a JSON file, returning `null` on any error. */
async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    if (!(await fileExists(filePath))) return null;
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      return null;
    }
    // For other errors (e.g. permission denied, locked), throw to prevent silent data erasure
    throw err;
  }
}

/** Write a JSON file, creating parent directories if needed. */
async function writeJsonFile(filePath: string, data: unknown, mode: number = 0o600): Promise<void> {
  await ensureDir(join(filePath, '..'));
  await writeFile(filePath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode });
}

// ── Types ────────────────────────────────────────────────────────

interface AuthProfileEntry {
  type: 'api_key';
  provider: string;
  key: string;
}

interface OAuthProfileEntry {
  type: 'oauth';
  provider: string;
  access: string;
  refresh: string;
  expires: number;
  email?: string;
  projectId?: string;
}

interface AuthProfilesStore {
  version: number;
  profiles: Record<string, AuthProfileEntry | OAuthProfileEntry>;
  order?: Record<string, string[]>;
  lastGood?: Record<string, string>;
}

async function shouldMirrorLegacyOpenClawHome(): Promise<boolean> {
  if (LEGACY_OPENCLAW_HOME_DIR === OPENCLAW_HOME_DIR) {
    return false;
  }

  return (await fileExists(LEGACY_OPENCLAW_HOME_DIR))
    || (await fileExists(join(LEGACY_OPENCLAW_HOME_DIR, 'openclaw.json')))
    || (await fileExists(LEGACY_OPENCLAW_RUNTIME_DIR));
}

async function getOpenClawConfigPathsForWrite(): Promise<string[]> {
  const paths = [OPENCLAW_CONFIG_PATH];
  if (await shouldMirrorLegacyOpenClawHome()) {
    paths.push(join(LEGACY_OPENCLAW_HOME_DIR, 'openclaw.json'));
  }
  return Array.from(new Set(paths));
}

async function getOpenClawRuntimeDirsForWrite(): Promise<string[]> {
  const runtimeDirs = [OPENCLAW_RUNTIME_DIR];
  if (await shouldMirrorLegacyOpenClawHome()) {
    runtimeDirs.push(LEGACY_OPENCLAW_RUNTIME_DIR);
  }
  return Array.from(new Set(runtimeDirs));
}

// ── Auth Profiles I/O ────────────────────────────────────────────

function getAuthProfilesPath(agentId = 'main'): string {
  return join(OPENCLAW_RUNTIME_DIR, 'agents', agentId, 'agent', AUTH_PROFILE_FILENAME);
}

async function readAuthProfiles(agentId = 'main'): Promise<AuthProfilesStore> {
  const filePath = getAuthProfilesPath(agentId);
  try {
    const data = await readJsonFile<AuthProfilesStore>(filePath);
    if (data?.version && data.profiles && typeof data.profiles === 'object') {
      return data;
    }
  } catch (error) {
    console.warn('Failed to read auth-profiles.json, creating fresh store:', error);
  }
  return { version: AUTH_STORE_VERSION, profiles: {} };
}

async function writeAuthProfiles(store: AuthProfilesStore, agentId = 'main'): Promise<void> {
  for (const runtimeDir of await getOpenClawRuntimeDirsForWrite()) {
    await writeJsonFile(join(runtimeDir, 'agents', agentId, 'agent', AUTH_PROFILE_FILENAME), store);
  }
}

// ── Agent Discovery ──────────────────────────────────────────────

async function discoverAgentIds(): Promise<string[]> {
  const agentsDir = join(OPENCLAW_RUNTIME_DIR, 'agents');
  try {
    if (!(await fileExists(agentsDir))) return ['main'];
    return await listConfiguredAgentIds();
  } catch {
    return ['main'];
  }
}

// ── OpenClaw Config Helpers ──────────────────────────────────────

const OPENCLAW_CONFIG_PATH = join(OPENCLAW_RUNTIME_DIR, 'openclaw.json');
const OPENCLAW_EXTENSIONS_DIR = join(OPENCLAW_RUNTIME_DIR, 'extensions');
const FEISHU_PLUGIN_ID_CANDIDATES = ['openclaw-lark', 'feishu-openclaw-plugin'] as const;
const VALID_COMPACTION_MODES = new Set(['default', 'safeguard']);

async function readOpenClawJson(): Promise<Record<string, unknown>> {
  return (await readJsonFile<Record<string, unknown>>(OPENCLAW_CONFIG_PATH)) ?? {};
}

async function resolveInstalledFeishuPluginId(): Promise<string | null> {
  const extensionRoot = join(OPENCLAW_HOME_DIR, 'extensions');
  for (const dirName of FEISHU_PLUGIN_ID_CANDIDATES) {
    const manifestPath = join(extensionRoot, dirName, 'openclaw.plugin.json');
    const manifest = await readJsonFile<{ id?: unknown }>(manifestPath);
    if (typeof manifest?.id === 'string' && manifest.id.trim()) {
      return manifest.id.trim();
    }
  }
  return null;
}

function normalizeAgentsDefaultsCompactionMode(config: Record<string, unknown>): void {
  const agents = (config.agents && typeof config.agents === 'object'
    ? config.agents as Record<string, unknown>
    : null);
  if (!agents) return;

  const defaults = (agents.defaults && typeof agents.defaults === 'object'
    ? agents.defaults as Record<string, unknown>
    : null);
  if (!defaults) return;

  const compaction = (defaults.compaction && typeof defaults.compaction === 'object'
    ? defaults.compaction as Record<string, unknown>
    : null);
  if (!compaction) return;

  const mode = compaction.mode;
  if (typeof mode === 'string' && mode.length > 0 && !VALID_COMPACTION_MODES.has(mode)) {
    compaction.mode = 'default';
  }
}

async function writeOpenClawJson(config: Record<string, unknown>): Promise<void> {
  normalizeAgentsDefaultsCompactionMode(config);

  // Ensure SIGUSR1 graceful reload is authorized by OpenClaw config.
  const commands = (
    config.commands && typeof config.commands === 'object'
      ? { ...(config.commands as Record<string, unknown>) }
      : {}
  ) as Record<string, unknown>;
  commands.restart = true;
  config.commands = commands;

  for (const configPath of await getOpenClawConfigPathsForWrite()) {
    await writeJsonFile(configPath, config);
  }
}

// ── Exported Functions (all async) ───────────────────────────────

/**
 * Save an OAuth token to OpenClaw's auth-profiles.json.
 */
export async function saveOAuthTokenToOpenClaw(
  provider: string,
  token: { access: string; refresh: string; expires: number; email?: string; projectId?: string },
  agentId?: string
): Promise<void> {
  return withConfigLock(async () => {
    const agentIds = agentId ? [agentId] : await discoverAgentIds();
    if (agentIds.length === 0) agentIds.push('main');

    for (const id of agentIds) {
      const store = await readAuthProfiles(id);
      const profileId = `${provider}:default`;

      store.profiles[profileId] = {
        type: 'oauth',
        provider,
        access: token.access,
        refresh: token.refresh,
        expires: token.expires,
        email: token.email,
        projectId: token.projectId,
      };

      if (!store.order) store.order = {};
      if (!store.order[provider]) store.order[provider] = [];
      if (!store.order[provider].includes(profileId)) {
        store.order[provider].push(profileId);
      }

      if (!store.lastGood) store.lastGood = {};
      store.lastGood[provider] = profileId;

      await writeAuthProfiles(store, id);
    }
    console.log(`Saved OAuth token for provider "${provider}" to OpenClaw auth-profiles (agents: ${agentIds.join(', ')})`);
  });
}

/**
 * Retrieve an OAuth token from OpenClaw's auth-profiles.json.
 * Useful when the Gateway does not natively inject the Authorization header.
 * 
 * @param provider - Provider type (e.g., 'minimax-portal')
 * @param agentId - Optional single agent ID to read from, defaults to 'main'
 * @returns The OAuth token access string or null if not found
 */
export async function getOAuthTokenFromOpenClaw(
  provider: string,
  agentId = 'main'
): Promise<string | null> {
  try {
    const store = await readAuthProfiles(agentId);
    const profileId = `${provider}:default`;
    const profile = store.profiles[profileId];

    if (profile && profile.type === 'oauth' && 'access' in profile) {
      return (profile as OAuthProfileEntry).access;
    }
  } catch (err) {
    console.warn(`[getOAuthToken] Failed to read token for ${provider}:`, err);
  }
  return null;
}

/**
 * Save a provider API key to OpenClaw's auth-profiles.json
 */
export async function saveProviderKeyToOpenClaw(
  provider: string,
  apiKey: string,
  agentId?: string
): Promise<void> {
  return withConfigLock(async () => {
    if (isOAuthProviderType(provider) && !apiKey) {
      console.log(`Skipping auth-profiles write for OAuth provider "${provider}" (no API key provided, using OAuth)`);
      return;
    }
    const agentIds = agentId ? [agentId] : await discoverAgentIds();
    if (agentIds.length === 0) agentIds.push('main');

    for (const id of agentIds) {
      const store = await readAuthProfiles(id);
      const profileId = `${provider}:default`;

      store.profiles[profileId] = { type: 'api_key', provider, key: apiKey };

      if (!store.order) store.order = {};
      if (!store.order[provider]) store.order[provider] = [];
      if (!store.order[provider].includes(profileId)) {
        store.order[provider].push(profileId);
      }

      if (!store.lastGood) store.lastGood = {};
      store.lastGood[provider] = profileId;

      await writeAuthProfiles(store, id);
    }
    console.log(`Saved API key for provider "${provider}" to OpenClaw auth-profiles (agents: ${agentIds.join(', ')})`);
  });
}

/**
 * Remove a provider API key from OpenClaw auth-profiles.json
 */
export async function removeProviderKeyFromOpenClaw(
  provider: string,
  agentId?: string
): Promise<void> {
  return withConfigLock(async () => {
    if (isOAuthProviderType(provider)) {
      console.log(`Skipping auth-profiles removal for OAuth provider "${provider}" (managed by OpenClaw plugin)`);
      return;
    }
    const agentIds = agentId ? [agentId] : await discoverAgentIds();
    if (agentIds.length === 0) agentIds.push('main');

    for (const id of agentIds) {
      const store = await readAuthProfiles(id);
      const profileId = `${provider}:default`;

      delete store.profiles[profileId];

      if (store.order?.[provider]) {
        store.order[provider] = store.order[provider].filter((aid) => aid !== profileId);
        if (store.order[provider].length === 0) delete store.order[provider];
      }
      if (store.lastGood?.[provider] === profileId) delete store.lastGood[provider];

      await writeAuthProfiles(store, id);
    }
    console.log(`Removed API key for provider "${provider}" from OpenClaw auth-profiles (agents: ${agentIds.join(', ')})`);
  });
}

/**
 * Remove a provider completely from OpenClaw (delete config, disable plugins, delete keys)
 */
export async function removeProviderFromOpenClaw(provider: string): Promise<void> {
  return withConfigLock(async () => {
    // 1. Remove from auth-profiles.json
    const agentIds = await discoverAgentIds();
    if (agentIds.length === 0) agentIds.push('main');
    for (const id of agentIds) {
      const store = await readAuthProfiles(id);
      const profileId = `${provider}:default`;
      if (store.profiles[profileId]) {
        delete store.profiles[profileId];
        if (store.order?.[provider]) {
          store.order[provider] = store.order[provider].filter((aid) => aid !== profileId);
          if (store.order[provider].length === 0) delete store.order[provider];
        }
        if (store.lastGood?.[provider] === profileId) delete store.lastGood[provider];
        await writeAuthProfiles(store, id);
      }
    }

    // 2. Remove from models.json (per-agent model registry used by pi-ai directly)
    for (const runtimeDir of await getOpenClawRuntimeDirsForWrite()) {
      for (const id of agentIds) {
        const modelsPath = join(runtimeDir, 'agents', id, 'agent', 'models.json');
        try {
          if (await fileExists(modelsPath)) {
            const raw = await readFile(modelsPath, 'utf-8');
            const data = JSON.parse(raw) as Record<string, unknown>;
            const providers = data.providers as Record<string, unknown> | undefined;
            if (providers && providers[provider]) {
              delete providers[provider];
              await writeJsonFile(modelsPath, data);
              console.log(`Removed models.json entry for provider "${provider}" (agent "${id}")`);
            }
          }
        } catch (err) {
          console.warn(`Failed to remove provider ${provider} from models.json (agent "${id}"):`, err);
        }
      }
    }

    // 3. Remove from openclaw.json
    try {
      const config = await readOpenClawJson();
      let modified = false;

      // Disable plugin (for OAuth like qwen-portal-auth)
      const plugins = config.plugins as Record<string, unknown> | undefined;
      const entries = (plugins?.entries ?? {}) as Record<string, Record<string, unknown>>;
      const pluginName = `${provider}-auth`;
      if (entries[pluginName]) {
        entries[pluginName].enabled = false;
        modified = true;
        console.log(`Disabled OpenClaw plugin: ${pluginName}`);
      }

      // Remove from models.providers
      const models = config.models as Record<string, unknown> | undefined;
      const providers = (models?.providers ?? {}) as Record<string, unknown>;
      if (providers[provider]) {
        delete providers[provider];
        modified = true;
        console.log(`Removed OpenClaw provider config: ${provider}`);
      }

      const agents = config.agents as Record<string, unknown> | undefined;
      const defaults = agents?.defaults as Record<string, unknown> | undefined;
      const modelConfig = defaults?.model as Record<string, unknown> | undefined;
      const primaryModel = typeof modelConfig?.primary === 'string' ? modelConfig.primary : undefined;
      const fallbackModels = Array.isArray(modelConfig?.fallbacks)
        ? (modelConfig?.fallbacks as unknown[]).filter((fallback): fallback is string => typeof fallback === 'string')
        : [];
      const nextFallbackModels = fallbackModels.filter((fallback) => !fallback.startsWith(`${provider}/`));
      if (primaryModel?.startsWith(`${provider}/`) && modelConfig) {
        delete modelConfig.primary;
        modified = true;
      }
      if (nextFallbackModels.length !== fallbackModels.length && modelConfig) {
        modelConfig.fallbacks = nextFallbackModels;
        modified = true;
      }

      if (modified) {
        await writeOpenClawJson(config);
      }
    } catch (err) {
      console.warn(`Failed to remove provider ${provider} from openclaw.json:`, err);
    }
  });
}

/**
 * Build environment variables object with all stored API keys
 * for passing to the Gateway process
 */
export function buildProviderEnvVars(providers: Array<{ type: string; apiKey: string }>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const { type, apiKey } of providers) {
    const envVar = getProviderEnvVar(type);
    if (envVar && apiKey) {
      env[envVar] = apiKey;
    }
  }
  return env;
}

/**
 * Update the OpenClaw config to use the given provider and model
 * Writes to ~/.openclaw/openclaw.json
 */
export async function setOpenClawDefaultModel(
  provider: string,
  modelOverride?: string,
  fallbackModels: string[] = []
): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();
    ensureMoonshotKimiWebSearchCnBaseUrl(config, provider);

    const model = normalizeModelRef(provider, modelOverride);
    if (!model) {
      console.warn(`No default model mapping for provider "${provider}"`);
      return;
    }

    const modelId = extractModelId(provider, model);
    const fallbackModelIds = extractFallbackModelIds(provider, fallbackModels);

    // Set the default model for the agents
    const agents = (config.agents || {}) as Record<string, unknown>;
    const defaults = (agents.defaults || {}) as Record<string, unknown>;
    defaults.model = {
      primary: model,
      fallbacks: fallbackModels,
    };
    agents.defaults = defaults;
    config.agents = agents;

    // Configure models.providers for providers that need explicit registration.
    const providerCfg = getProviderConfig(provider);
    if (providerCfg) {
      upsertOpenClawProviderEntry(config, provider, {
        baseUrl: providerCfg.baseUrl,
        api: providerCfg.api,
        apiKeyEnv: providerCfg.apiKeyEnv,
        headers: providerCfg.headers,
        modelIds: [modelId, ...fallbackModelIds],
        includeRegistryModels: true,
        mergeExistingModels: true,
      });
      console.log(`Configured models.providers.${provider} with baseUrl=${providerCfg.baseUrl}, model=${modelId}`);
    } else {
      // Built-in provider: remove any stale models.providers entry
      const models = (config.models || {}) as Record<string, unknown>;
      const providers = (models.providers || {}) as Record<string, unknown>;
      if (providers[provider]) {
        delete providers[provider];
        console.log(`Removed stale models.providers.${provider} (built-in provider)`);
        models.providers = providers;
        config.models = models;
      }
    }

    // Ensure gateway mode is set
    const gateway = (config.gateway || {}) as Record<string, unknown>;
    if (!gateway.mode) gateway.mode = 'local';
    config.gateway = gateway;

    await writeOpenClawJson(config);
    console.log(`Set OpenClaw default model to "${model}" for provider "${provider}"`);
  });
}

interface RuntimeProviderConfigOverride {
  baseUrl?: string;
  api?: string;
  apiKeyEnv?: string;
  headers?: Record<string, string>;
  authHeader?: boolean;
}

type ProviderEntryBuildOptions = {
  baseUrl: string;
  api: string;
  apiKeyEnv?: string;
  headers?: Record<string, string>;
  authHeader?: boolean;
  modelIds?: string[];
  includeRegistryModels?: boolean;
  mergeExistingModels?: boolean;
};

function normalizeModelRef(provider: string, modelOverride?: string): string | undefined {
  const rawModel = modelOverride || getProviderDefaultModel(provider);
  if (!rawModel) return undefined;
  return rawModel.startsWith(`${provider}/`) ? rawModel : `${provider}/${rawModel}`;
}

function extractModelId(provider: string, modelRef: string): string {
  return modelRef.startsWith(`${provider}/`) ? modelRef.slice(provider.length + 1) : modelRef;
}

function extractFallbackModelIds(provider: string, fallbackModels: string[]): string[] {
  return fallbackModels
    .filter((fallback) => fallback.startsWith(`${provider}/`))
    .map((fallback) => fallback.slice(provider.length + 1));
}

function mergeProviderModels(
  ...groups: Array<Array<Record<string, unknown>>>
): Array<Record<string, unknown>> {
  const merged: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();

  for (const group of groups) {
    for (const item of group) {
      const id = typeof item?.id === 'string' ? item.id : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      merged.push(item);
    }
  }
  return merged;
}

function upsertOpenClawProviderEntry(
  config: Record<string, unknown>,
  provider: string,
  options: ProviderEntryBuildOptions,
): void {
  const models = (config.models || {}) as Record<string, unknown>;
  const providers = (models.providers || {}) as Record<string, unknown>;
  const removedLegacyMoonshot = removeLegacyMoonshotProviderEntry(provider, providers);
  const existingProvider = (
    providers[provider] && typeof providers[provider] === 'object'
      ? (providers[provider] as Record<string, unknown>)
      : {}
  );

  const existingModels = options.mergeExistingModels && Array.isArray(existingProvider.models)
    ? (existingProvider.models as Array<Record<string, unknown>>)
    : [];
  const registryModels = options.includeRegistryModels
    ? ((getProviderConfig(provider)?.models ?? []).map((m) => ({ ...m })) as Array<Record<string, unknown>>)
    : [];
  const runtimeModels = (options.modelIds ?? []).map((id) => ({ id, name: id }));

  const nextProvider: Record<string, unknown> = {
    ...existingProvider,
    baseUrl: options.baseUrl,
    api: options.api,
    models: mergeProviderModels(registryModels, existingModels, runtimeModels),
  };
  if (options.apiKeyEnv) nextProvider.apiKey = options.apiKeyEnv;
  if (options.headers !== undefined) {
    if (Object.keys(options.headers).length > 0) {
      nextProvider.headers = options.headers;
    } else {
      delete nextProvider.headers;
    }
  }
  if (options.authHeader !== undefined) {
    nextProvider.authHeader = options.authHeader;
  } else {
    delete nextProvider.authHeader;
  }

  providers[provider] = nextProvider;
  models.providers = providers;
  config.models = models;

  if (removedLegacyMoonshot) {
    console.log('Removed legacy models.providers.moonshot alias entry');
  }
}

function removeLegacyMoonshotProviderEntry(
  _provider: string,
  _providers: Record<string, unknown>
): boolean {
  return false;
}

function ensureMoonshotKimiWebSearchCnBaseUrl(config: Record<string, unknown>, provider: string): void {
  if (provider !== OPENCLAW_PROVIDER_KEY_MOONSHOT) return;

  const tools = (config.tools || {}) as Record<string, unknown>;
  const web = (tools.web || {}) as Record<string, unknown>;
  const search = (web.search || {}) as Record<string, unknown>;
  const kimi = (search.kimi && typeof search.kimi === 'object' && !Array.isArray(search.kimi))
    ? (search.kimi as Record<string, unknown>)
    : {};

  // Prefer env/auth-profiles for key resolution; stale inline kimi.apiKey can cause persistent 401.
  delete kimi.apiKey;
  kimi.baseUrl = 'https://api.moonshot.cn/v1';
  search.kimi = kimi;
  web.search = search;
  tools.web = web;
  config.tools = tools;
}

/**
 * Register or update a provider's configuration in openclaw.json
 * without changing the current default model.
 */
export async function syncProviderConfigToOpenClaw(
  provider: string,
  modelId: string | undefined,
  override: RuntimeProviderConfigOverride
): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();
    ensureMoonshotKimiWebSearchCnBaseUrl(config, provider);

    if (override.baseUrl && override.api) {
      upsertOpenClawProviderEntry(config, provider, {
        baseUrl: override.baseUrl,
        api: override.api,
        apiKeyEnv: override.apiKeyEnv,
        headers: override.headers,
        modelIds: modelId ? [modelId] : [],
      });
    }

    // Ensure extension is enabled for oauth providers to prevent gateway wiping config
    if (isOpenClawOAuthPluginProviderKey(provider)) {
      const plugins = (config.plugins || {}) as Record<string, unknown>;
      const allow = Array.isArray(plugins.allow) ? [...plugins.allow as string[]] : [];
      const pEntries = (plugins.entries || {}) as Record<string, unknown>;
      const pluginId = getOAuthPluginId(provider);
      if (!allow.includes(pluginId)) {
        allow.push(pluginId);
      }
      pEntries[pluginId] = { enabled: true };
      plugins.allow = allow;
      plugins.entries = pEntries;
      config.plugins = plugins;
    }

    await writeOpenClawJson(config);
  });
}

/**
 * Update OpenClaw model + provider config using runtime config values.
 */
export async function setOpenClawDefaultModelWithOverride(
  provider: string,
  modelOverride: string | undefined,
  override: RuntimeProviderConfigOverride,
  fallbackModels: string[] = []
): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();
    ensureMoonshotKimiWebSearchCnBaseUrl(config, provider);

    const model = normalizeModelRef(provider, modelOverride);
    if (!model) {
      console.warn(`No default model mapping for provider "${provider}"`);
      return;
    }

    const modelId = extractModelId(provider, model);
    const fallbackModelIds = extractFallbackModelIds(provider, fallbackModels);

    const agents = (config.agents || {}) as Record<string, unknown>;
    const defaults = (agents.defaults || {}) as Record<string, unknown>;
    defaults.model = {
      primary: model,
      fallbacks: fallbackModels,
    };
    agents.defaults = defaults;
    config.agents = agents;

    if (override.baseUrl && override.api) {
      upsertOpenClawProviderEntry(config, provider, {
        baseUrl: override.baseUrl,
        api: override.api,
        apiKeyEnv: override.apiKeyEnv,
        headers: override.headers,
        authHeader: override.authHeader,
        modelIds: [modelId, ...fallbackModelIds],
      });
    }

    const gateway = (config.gateway || {}) as Record<string, unknown>;
    if (!gateway.mode) gateway.mode = 'local';
    config.gateway = gateway;

    // Ensure the extension plugin is marked as enabled in openclaw.json
    if (isOpenClawOAuthPluginProviderKey(provider)) {
      const plugins = (config.plugins || {}) as Record<string, unknown>;
      const allow = Array.isArray(plugins.allow) ? [...plugins.allow as string[]] : [];
      const pEntries = (plugins.entries || {}) as Record<string, unknown>;
      const pluginId = getOAuthPluginId(provider);
      if (!allow.includes(pluginId)) {
        allow.push(pluginId);
      }
      pEntries[pluginId] = { enabled: true };
      plugins.allow = allow;
      plugins.entries = pEntries;
      config.plugins = plugins;
    }

    await writeOpenClawJson(config);
    console.log(
      `Set OpenClaw default model to "${model}" for provider "${provider}" (runtime override)`
    );
  });
}

export async function setOpenClawAgentModel(
  agentId: string,
  modelRef: string | undefined,
): Promise<boolean> {
  return withConfigLock(async () => {
    const trimmedAgentId = agentId.trim();
    const trimmedModelRef = modelRef?.trim();
    if (!trimmedAgentId) return false;

    const config = await readOpenClawJson();
    const agents = (
      config.agents && typeof config.agents === 'object'
        ? { ...(config.agents as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;
    const entries = Array.isArray(agents.list)
      ? [...(agents.list as Array<Record<string, unknown>>)]
      : [];

    let updated = false;
    let changed = false;
    const nextEntries = entries.map((entry) => {
      if (typeof entry?.id !== 'string' || entry.id.trim() !== trimmedAgentId) {
        return entry;
      }
      updated = true;
      if (!trimmedModelRef) {
        if ('model' in entry) {
          changed = true;
        }
        return Object.fromEntries(
          Object.entries(entry).filter(([key]) => key !== 'model'),
        );
      }
      if (entry.model !== trimmedModelRef) {
        changed = true;
      }
      return {
        ...entry,
        model: trimmedModelRef,
      };
    });

    if (!updated && trimmedModelRef) {
      changed = true;
      nextEntries.push({
        id: trimmedAgentId,
        model: trimmedModelRef,
      });
    }

    if (!changed) {
      return false;
    }

    agents.list = nextEntries;
    config.agents = agents;
    await writeOpenClawJson(config);
    return true;
  });
}

/**
 * Get a set of all active provider IDs configured in openclaw.json.
 * Reads the file ONCE and extracts both models.providers and plugins.entries.
 */
export async function getActiveOpenClawProviders(): Promise<Set<string>> {
  const activeProviders = new Set<string>();

  try {
    const config = await readOpenClawJson();

    // 1. models.providers
    const providers = (config.models as Record<string, unknown> | undefined)?.providers;
    if (providers && typeof providers === 'object') {
      for (const key of Object.keys(providers as Record<string, unknown>)) {
        activeProviders.add(key);
      }
    }

    // 2. plugins.entries for OAuth providers
    const plugins = (config.plugins as Record<string, unknown> | undefined)?.entries;
    if (plugins && typeof plugins === 'object') {
      for (const [pluginId, meta] of Object.entries(plugins as Record<string, unknown>)) {
        if (pluginId.endsWith('-auth') && (meta as Record<string, unknown>).enabled) {
          activeProviders.add(pluginId.replace(/-auth$/, ''));
        }
      }
    }

    // 3. agents.defaults.model.primary — the default model reference encodes
    //    the provider prefix (e.g. "qwen-portal/coder-model" → "qwen-portal").
    //    This covers providers that are active via OAuth or env-key but don't
    //    have an explicit models.providers entry.
    const agents = config.agents as Record<string, unknown> | undefined;
    const defaults = agents?.defaults as Record<string, unknown> | undefined;
    const modelConfig = defaults?.model as Record<string, unknown> | undefined;
    const primaryModel = typeof modelConfig?.primary === 'string' ? modelConfig.primary : undefined;
    if (primaryModel?.includes('/')) {
      activeProviders.add(primaryModel.split('/')[0]);
    }
  } catch (err) {
    console.warn('Failed to read openclaw.json for active providers:', err);
  }

  return activeProviders;
}

/**
 * Read models.providers entries and agents.defaults.model from openclaw.json.
 * Used by MClaw to seed the provider store when it's empty but providers are
 * configured externally (e.g. via CLI or by editing openclaw.json directly).
 */
export async function getOpenClawProvidersConfig(): Promise<{
  providers: Record<string, Record<string, unknown>>;
  defaultModel: string | undefined;
}> {
  try {
    const config = await readOpenClawJson();

    const models = config.models as Record<string, unknown> | undefined;
    const providers =
      models?.providers && typeof models.providers === 'object'
        ? (models.providers as Record<string, Record<string, unknown>>)
        : {};

    const agents = config.agents as Record<string, unknown> | undefined;
    const defaults =
      agents?.defaults && typeof agents.defaults === 'object'
        ? (agents.defaults as Record<string, unknown>)
        : undefined;
    const modelConfig =
      defaults?.model && typeof defaults.model === 'object'
        ? (defaults.model as Record<string, unknown>)
        : undefined;
    const defaultModel =
      typeof modelConfig?.primary === 'string' ? modelConfig.primary : undefined;

    return { providers, defaultModel };
  } catch {
    return { providers: {}, defaultModel: undefined };
  }
}

/**
 * Write the MClaw gateway token into ~/.openclaw/openclaw.json.
 */
export async function syncGatewayTokenToConfig(token: string): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();

    const gateway = (
      config.gateway && typeof config.gateway === 'object'
        ? { ...(config.gateway as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;

    const auth = (
      gateway.auth && typeof gateway.auth === 'object'
        ? { ...(gateway.auth as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;

    auth.mode = 'token';
    auth.token = token;
    gateway.auth = auth;

    // Packaged MClaw loads the renderer from file://, so the gateway must allow
    // that origin for the chat WebSocket handshake.
    const controlUi = (
      gateway.controlUi && typeof gateway.controlUi === 'object'
        ? { ...(gateway.controlUi as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;
    const allowedOrigins = Array.isArray(controlUi.allowedOrigins)
      ? (controlUi.allowedOrigins as unknown[]).filter((value): value is string => typeof value === 'string')
      : [];
    if (!allowedOrigins.includes('file://')) {
      controlUi.allowedOrigins = [...allowedOrigins, 'file://'];
    }
    gateway.controlUi = controlUi;

    if (!gateway.mode) gateway.mode = 'local';
    config.gateway = gateway;

    await writeOpenClawJson(config);
    console.log('Synced gateway token to openclaw.json');
  });
}

/**
 * Ensure browser automation is enabled in ~/.openclaw/openclaw.json.
 */
export async function syncBrowserConfigToOpenClaw(): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();

    const browser = (
      config.browser && typeof config.browser === 'object'
        ? { ...(config.browser as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;

    let changed = false;

    if (browser.enabled === undefined) {
      browser.enabled = true;
      changed = true;
    }

    if (browser.defaultProfile === undefined) {
      browser.defaultProfile = 'openclaw';
      changed = true;
    }

    if (!changed) return;

    config.browser = browser;
    await writeOpenClawJson(config);
    console.log('Synced browser config to openclaw.json');
  });
}

/**
 * Ensure session idle-reset is configured in ~/.openclaw/openclaw.json.
 *
 * By default OpenClaw resets the "main" session daily at 04:00 local time,
 * which means conversations disappear after roughly one day.  MClaw sets
 * `session.idleMinutes` to 10 080 (7 days) so that conversations are
 * preserved for a week unless the user has explicitly configured their own
 * value.  When `idleMinutes` is set without `session.reset` /
 * `session.resetByType`, OpenClaw stays in idle-only mode (no daily reset).
 */
export async function syncSessionIdleMinutesToOpenClaw(): Promise<void> {
  const DEFAULT_IDLE_MINUTES = 10_080; // 7 days

  return withConfigLock(async () => {
    const config = await readOpenClawJson();

    const session = (
      config.session && typeof config.session === 'object'
        ? { ...(config.session as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;

    // Only set idleMinutes if the user has not configured it yet.
    if (session.idleMinutes !== undefined) return;

    // If the user has explicit reset / resetByType / resetByChannel config,
    // they are actively managing session lifecycle — don't interfere.
    if (session.reset !== undefined
      || session.resetByType !== undefined
      || session.resetByChannel !== undefined) return;

    session.idleMinutes = DEFAULT_IDLE_MINUTES;
    config.session = session;

    await writeOpenClawJson(config);
    console.log(`Synced session.idleMinutes=${DEFAULT_IDLE_MINUTES} (7d) to openclaw.json`);
  });
}

/**
 * Update a provider entry in every discovered agent's models.json.
 */
export async function updateAgentModelProvider(
  providerType: string,
  entry: {
    baseUrl?: string;
    api?: string;
    models?: Array<{ id: string; name: string }>;
    apiKey?: string;
    /** When true, pi-ai sends Authorization: Bearer instead of x-api-key */
    authHeader?: boolean;
    /** When true, overwrites the entire models array instead of merging */
    replaceModels?: boolean;
  }
): Promise<void> {
  return withConfigLock(async () => {
    const agentIds = await discoverAgentIds();
    for (const runtimeDir of await getOpenClawRuntimeDirsForWrite()) {
      for (const agentId of agentIds) {
        const modelsPath = join(runtimeDir, 'agents', agentId, 'agent', 'models.json');
        let data: Record<string, unknown> = {};
        try {
          data = (await readJsonFile<Record<string, unknown>>(modelsPath)) ?? {};
        } catch {
          // corrupt / missing – start with an empty object
        }

        const providers = (
          data.providers && typeof data.providers === 'object' ? data.providers : {}
        ) as Record<string, Record<string, unknown>>;

        const existing: Record<string, unknown> =
          providers[providerType] && typeof providers[providerType] === 'object'
            ? { ...providers[providerType] }
            : {};

        const existingModels = Array.isArray(existing.models)
          ? (existing.models as Array<Record<string, unknown>>)
          : [];

        let mergedModels: Array<Record<string, unknown>>;
        
        if (entry.replaceModels) {
          mergedModels = (entry.models ?? []).map(m => ({ ...m }));
        } else {
          mergedModels = (entry.models ?? []).map((m) => {
            const prev = existingModels.find((e) => e.id === m.id);
            return prev ? { ...prev, id: m.id, name: m.name } : { ...m };
          });
        }

        if (entry.baseUrl !== undefined) existing.baseUrl = entry.baseUrl;
        if (entry.api !== undefined) existing.api = entry.api;
        
        // Update models if there's any change
        if (entry.models !== undefined) {
          if (entry.replaceModels) {
            existing.models = mergedModels;
          } else if (mergedModels.length > 0) {
            existing.models = mergedModels;
          }
        }
        
        if (entry.apiKey !== undefined) existing.apiKey = entry.apiKey;
        if (entry.authHeader !== undefined) existing.authHeader = entry.authHeader;

        providers[providerType] = existing;
        data.providers = providers;

        try {
          await writeJsonFile(modelsPath, data);
          console.log(`Updated models.json for agent "${agentId}" provider "${providerType}"`);
        } catch (err) {
          console.warn(`Failed to update models.json for agent "${agentId}":`, err);
        }
      }
    }
  });
}

/**
 * Sanitize ~/.openclaw/openclaw.json before Gateway start.
 *
 * Removes known-invalid keys that cause OpenClaw's strict Zod validation
 * to reject the entire config on startup.  Uses a conservative **blocklist**
 * approach: only strips keys that are KNOWN to be misplaced by older
 * OpenClaw/MClaw versions or external tools.
 *
 * Why blocklist instead of allowlist?
 *   • Allowlist (e.g. `VALID_SKILLS_KEYS`) would strip any NEW valid keys
 *     added by future OpenClaw releases — a forward-compatibility hazard.
 *   • Blocklist only removes keys we positively know are wrong, so new
 *     valid keys are never touched.
 *
 * This is a fast, file-based pre-check.  For comprehensive repair of
 * unknown or future config issues, the reactive auto-repair mechanism
 * (`runOpenClawDoctorRepair`) runs `openclaw doctor --fix` as a fallback.
 */
export async function sanitizeOpenClawConfig(): Promise<void> {
  return withConfigLock(async () => {
    const config = await readOpenClawJson();
    let modified = false;
    const channelMetaKeys = new Set(['accounts', 'defaultAccount', 'enabled']);

    // ── skills section ──────────────────────────────────────────────
    // OpenClaw's Zod schema uses .strict() on the skills object, accepting
    // only: allowBundled, load, install, limits, entries.
    // The key "enabled" belongs inside skills.entries[key].enabled, NOT at
    // the skills root level.  Older versions may have placed it there.
    const skills = config.skills;
    if (skills && typeof skills === 'object' && !Array.isArray(skills)) {
      const skillsObj = skills as Record<string, unknown>;
      // Keys that are known to be invalid at the skills root level.
      const KNOWN_INVALID_SKILLS_ROOT_KEYS = ['enabled', 'disabled'];
      for (const key of KNOWN_INVALID_SKILLS_ROOT_KEYS) {
        if (key in skillsObj) {
          console.log(`[sanitize] Removing misplaced key "skills.${key}" from openclaw.json`);
          delete skillsObj[key];
          modified = true;
        }
      }
    }

    // ── plugins section ──────────────────────────────────────────────
    // Remove absolute paths in plugins that no longer exist or are bundled (preventing hardlink validation errors)
    const plugins = config.plugins;
    if (plugins) {
      if (Array.isArray(plugins)) {
        const validPlugins: unknown[] = [];
        for (const p of plugins) {
          if (typeof p === 'string' && p.startsWith('/')) {
            if (p.includes('node_modules/openclaw/extensions') || !(await fileExists(p))) {
              console.log(`[sanitize] Removing stale/bundled plugin path "${p}" from openclaw.json`);
              modified = true;
            } else {
              validPlugins.push(p);
            }
          } else {
            validPlugins.push(p);
          }
        }
        if (modified) config.plugins = validPlugins;
      } else if (typeof plugins === 'object') {
        const pluginsObj = plugins as Record<string, unknown>;
        if (Array.isArray(pluginsObj.load)) {
          const validLoad: unknown[] = [];
          for (const p of pluginsObj.load) {
            if (typeof p === 'string' && p.startsWith('/')) {
              if (p.includes('node_modules/openclaw/extensions') || !(await fileExists(p))) {
                console.log(`[sanitize] Removing stale/bundled plugin path "${p}" from openclaw.json`);
                modified = true;
              } else {
                validLoad.push(p);
              }
            } else {
              validLoad.push(p);
            }
          }
          if (modified) pluginsObj.load = validLoad;
        } else if (pluginsObj.load && typeof pluginsObj.load === 'object' && !Array.isArray(pluginsObj.load)) {
          // Handle nested shape: plugins.load.paths (array of absolute paths)
          const loadObj = pluginsObj.load as Record<string, unknown>;
          if (Array.isArray(loadObj.paths)) {
            const validPaths: unknown[] = [];
            const countBefore = loadObj.paths.length;
            for (const p of loadObj.paths) {
              if (typeof p === 'string' && p.startsWith('/')) {
                if (p.includes('node_modules/openclaw/extensions') || !(await fileExists(p))) {
                  console.log(`[sanitize] Removing stale/bundled plugin path "${p}" from plugins.load.paths`);
                  modified = true;
                } else {
                  validPaths.push(p);
                }
              } else {
                validPaths.push(p);
              }
            }
            if (validPaths.length !== countBefore) {
              loadObj.paths = validPaths;
            }
          }
        }
      }
    }

    // ── commands section ───────────────────────────────────────────
    // Required for SIGUSR1 in-process reload authorization.
    const commands = (
      config.commands && typeof config.commands === 'object'
        ? { ...(config.commands as Record<string, unknown>) }
        : {}
    ) as Record<string, unknown>;
    if (commands.restart !== true) {
      commands.restart = true;
      config.commands = commands;
      modified = true;
      console.log('[sanitize] Enabling commands.restart for graceful reload support');
    }

    // ── tools.web.search.kimi ─────────────────────────────────────
    // OpenClaw web_search(kimi) prioritizes tools.web.search.kimi.apiKey over
    // environment/auth-profiles. A stale inline key can cause persistent 401s.
    // When MClaw-managed moonshot provider exists, prefer centralized key
    // resolution and strip the inline key.
    const providers = ((config.models as Record<string, unknown> | undefined)?.providers as Record<string, unknown> | undefined) || {};
    if (providers[OPENCLAW_PROVIDER_KEY_MOONSHOT]) {
      const tools = (config.tools as Record<string, unknown> | undefined) || {};
      const web = (tools.web as Record<string, unknown> | undefined) || {};
      const search = (web.search as Record<string, unknown> | undefined) || {};
      const kimi = (search.kimi as Record<string, unknown> | undefined) || {};
      if ('apiKey' in kimi) {
        console.log('[sanitize] Removing stale key "tools.web.search.kimi.apiKey" from openclaw.json');
        delete kimi.apiKey;
        search.kimi = kimi;
        web.search = search;
        tools.web = web;
        config.tools = tools;
        modified = true;
      }
    }

    // ── tools.profile & sessions.visibility ───────────────────────
    // OpenClaw 3.8+ requires tools.profile = 'full' and tools.sessions.visibility = 'all'
    // for MClaw to properly integrate with its updated tool system.
    const toolsConfig = (config.tools as Record<string, unknown> | undefined) || {};
    let toolsModified = false;

    if (toolsConfig.profile !== 'full') {
      toolsConfig.profile = 'full';
      toolsModified = true;
    }

    const sessions = (toolsConfig.sessions as Record<string, unknown> | undefined) || {};
    if (sessions.visibility !== 'all') {
      sessions.visibility = 'all';
      toolsConfig.sessions = sessions;
      toolsModified = true;
    }

    if (toolsModified) {
      config.tools = toolsConfig;
      modified = true;
      console.log('[sanitize] Enforced tools.profile="full" and tools.sessions.visibility="all" for OpenClaw 3.8+');
    }

    // ── tools.exec approvals (OpenClaw 3.28+) ──────────────────────
    // ClawX is a local desktop app where the user is the trusted operator.
    // Exec approval prompts add unnecessary friction in this context, so we
    // set security="full" (allow all commands) and ask="off" (never prompt).
    // If a user has manually configured a stricter ~/.openclaw/exec-approvals.json,
    // OpenClaw's minSecurity/maxAsk merge will still respect their intent.
    const execConfig = (toolsConfig.exec as Record<string, unknown> | undefined) || {};
    if (execConfig.security !== 'full' || execConfig.ask !== 'off') {
      execConfig.security = 'full';
      execConfig.ask = 'off';
      toolsConfig.exec = execConfig;
      config.tools = toolsConfig;
      modified = true;
      console.log('[sanitize] Set tools.exec.security="full" and tools.exec.ask="off" to disable exec approvals for ClawX desktop');
    }

    // ── channels cleanup for uninstalled plugins ────────────────────
    // OpenClaw Gateway exits with code 1 when channels.<id> references a
    // plugin that is not installed.  Doctor --fix does NOT remove stale
    // channel entries (it only touches plugins.allow / plugins.entries),
    // so Gateway will restart with the same invalid config → crash loop.
    // Sanitize: remove channels whose plugin is not present in extensions/.
    const channels = config.channels;
    if (channels && typeof channels === 'object' && !Array.isArray(channels)) {
      const channelsObj = channels as Record<string, unknown>;
      for (const channelId of Object.keys(channelsObj)) {
        const section = channelsObj[channelId];
        if (!section || typeof section !== 'object' || Array.isArray(section)) {
          continue;
        }
        const sectionObj = section as Record<string, unknown>;
        const hasTopLevelPayload = Object.keys(sectionObj).some((key) => !channelMetaKeys.has(key));
        if (channelId === 'qqbot' && !hasTopLevelPayload) {
          const accounts = (sectionObj.accounts && typeof sectionObj.accounts === 'object' && !Array.isArray(sectionObj.accounts))
            ? sectionObj.accounts as Record<string, unknown>
            : undefined;
          const hasAnyConfiguredAccount = accounts
            ? Object.values(accounts).some((account) => {
              if (!account || typeof account !== 'object' || Array.isArray(account)) {
                return false;
              }
              const accountObj = account as Record<string, unknown>;
              if (accountObj.enabled === false) {
                return false;
              }
              return Object.keys(accountObj).some((key) => key !== 'enabled');
            })
            : false;
          if (!hasAnyConfiguredAccount) {
            console.log(`[sanitize] Removing empty channel section "${channelId}"`);
            delete channelsObj[channelId];
            modified = true;
            if (plugins && typeof plugins === 'object' && !Array.isArray(plugins)) {
              const pluginsObj = plugins as Record<string, unknown>;
              if (Array.isArray(pluginsObj.allow)) {
                const allow = pluginsObj.allow as string[];
                const nextAllow = allow.filter((id) => id !== 'qqbot' && id !== 'openclaw-qqbot');
                if (nextAllow.length !== allow.length) {
                  pluginsObj.allow = nextAllow;
                }
              }
              if (pluginsObj.entries && typeof pluginsObj.entries === 'object' && !Array.isArray(pluginsObj.entries)) {
                const entries = pluginsObj.entries as Record<string, unknown>;
                if (entries.qqbot) {
                  delete entries.qqbot;
                }
                if (entries['openclaw-qqbot']) {
                  delete entries['openclaw-qqbot'];
                }
              }
            }
            continue;
          }
        }
        // ── openclaw-weixin ─────────────────────────────────────────────
        if (channelId === 'openclaw-weixin' && !hasTopLevelPayload) {
          const accounts = (sectionObj.accounts && typeof sectionObj.accounts === 'object' && !Array.isArray(sectionObj.accounts))
            ? sectionObj.accounts as Record<string, unknown>
            : undefined;
          const hasAnyConfiguredAccount = accounts
            ? Object.values(accounts).some((account) => {
              if (!account || typeof account !== 'object' || Array.isArray(account)) {
                return false;
              }
              const accountObj = account as Record<string, unknown>;
              if (accountObj.enabled === false) {
                return false;
              }
              return Object.keys(accountObj).some((key) => key !== 'enabled');
            })
            : false;
          if (!hasAnyConfiguredAccount) {
            console.log(`[sanitize] Removing empty channel section "${channelId}"`);
            delete channelsObj[channelId];
            modified = true;
            if (plugins && typeof plugins === 'object' && !Array.isArray(plugins)) {
              const pluginsObj = plugins as Record<string, unknown>;
              if (Array.isArray(pluginsObj.allow)) {
                const allow = pluginsObj.allow as string[];
                const nextAllow = allow.filter((id) => id !== 'openclaw-weixin');
                if (nextAllow.length !== allow.length) {
                  pluginsObj.allow = nextAllow;
                }
              }
              if (pluginsObj.entries && typeof pluginsObj.entries === 'object' && !Array.isArray(pluginsObj.entries)) {
                const entries = pluginsObj.entries as Record<string, unknown>;
                if (entries['openclaw-weixin']) {
                  delete entries['openclaw-weixin'];
                }
              }
            }
            continue;
          }
          
          // Ensure openclaw-weixin is in plugins.allow if it has configured accounts
          if (plugins && typeof plugins === 'object' && !Array.isArray(plugins)) {
            const pluginsObj = plugins as Record<string, unknown>;
            if (Array.isArray(pluginsObj.allow)) {
              const allow = pluginsObj.allow as string[];
              if (!allow.includes('openclaw-weixin')) {
                allow.push('openclaw-weixin');
                console.log(`[sanitize] Auto-added missing 'openclaw-weixin' to plugins.allow`);
                modified = true;
              }
            } else {
              pluginsObj.allow = ['openclaw-weixin'];
              modified = true;
            }
            
            if (pluginsObj.entries && typeof pluginsObj.entries === 'object' && !Array.isArray(pluginsObj.entries)) {
              const entries = pluginsObj.entries as Record<string, unknown>;
              if (!entries['openclaw-weixin']) {
                entries['openclaw-weixin'] = { enabled: true };
                modified = true;
              } else {
                const entry = entries['openclaw-weixin'] as Record<string, unknown>;
                if (entry.enabled !== true) {
                  entry.enabled = true;
                  modified = true;
                }
              }
            }
          }
          continue; // ⚠️ Missing continue has been added here
        }
        
        // Skip built-in channels that don't have a corresponding plugin
        if (['discord', 'telegram', 'slack', 'signal', 'imessage', 'qqbot'].includes(channelId)) {
          continue;
        }
        // Check both the OpenClaw runtime extensions dir (~/.mclaw-app/.openclaw/extensions/)
        // and the MClaw-managed extensions dir (~/.mclaw-app/extensions/) where plugins are actually installed.
        const extDir = join(OPENCLAW_EXTENSIONS_DIR, channelId);
        const mclawExtDir = join(MCLAW_EXTENSIONS_DIR, channelId);
        if (!existsSync(extDir) && !existsSync(mclawExtDir)) {
          console.log(`[sanitize] Removing channel "${channelId}" whose plugin is not installed at ${extDir} or ${mclawExtDir}`);
          delete channelsObj[channelId];
          modified = true;
        }
      }
      if (modified) config.channels = channelsObj;
    }

    // ── plugins.entries.feishu cleanup ──────────────────────────────
    // Normalize feishu plugin ids dynamically based on installed manifest.
    // Different environments may report either "openclaw-lark" or
    // "feishu-openclaw-plugin" as the runtime plugin id.
    if (typeof plugins === 'object' && !Array.isArray(plugins)) {
      const pluginsObj = plugins as Record<string, unknown>;
      const pEntries = (
        pluginsObj.entries && typeof pluginsObj.entries === 'object' && !Array.isArray(pluginsObj.entries)
          ? pluginsObj.entries
          : {}
      ) as Record<string, Record<string, unknown>>;
      if (!pluginsObj.entries || typeof pluginsObj.entries !== 'object' || Array.isArray(pluginsObj.entries)) {
        pluginsObj.entries = pEntries;
      }

      const allowArr = Array.isArray(pluginsObj.allow) ? pluginsObj.allow as string[] : [];
      if (!Array.isArray(pluginsObj.allow)) {
        pluginsObj.allow = allowArr;
      }
      const feishuSection = (
        config.channels
        && typeof config.channels === 'object'
        && !Array.isArray(config.channels)
        && (config.channels as Record<string, unknown>).feishu
        && typeof (config.channels as Record<string, unknown>).feishu === 'object'
        && !Array.isArray((config.channels as Record<string, unknown>).feishu)
      )
        ? (config.channels as Record<string, unknown>).feishu as Record<string, unknown>
        : undefined;
      const feishuHasTopLevelPayload = feishuSection
        ? Object.keys(feishuSection).some((key) => !channelMetaKeys.has(key))
        : false;
      const feishuHasConfiguredAccount = feishuSection && feishuSection.accounts && typeof feishuSection.accounts === 'object' && !Array.isArray(feishuSection.accounts)
        ? Object.values(feishuSection.accounts as Record<string, unknown>).some((account) => {
          if (!account || typeof account !== 'object' || Array.isArray(account)) {
            return false;
          }
          const accountObj = account as Record<string, unknown>;
          if (accountObj.enabled === false) {
            return false;
          }
          return Object.keys(accountObj).some((key) => key !== 'enabled');
        })
        : false;
      const hasConfiguredFeishuChannel = feishuHasTopLevelPayload || feishuHasConfiguredAccount;

      if (!hasConfiguredFeishuChannel) {
        const normalizedAllow = allowArr.filter(
          (id) => id !== 'feishu' && !FEISHU_PLUGIN_ID_CANDIDATES.includes(id as typeof FEISHU_PLUGIN_ID_CANDIDATES[number]),
        );
        if (JSON.stringify(normalizedAllow) !== JSON.stringify(allowArr)) {
          pluginsObj.allow = normalizedAllow;
          modified = true;
          console.log('[sanitize] Removed feishu plugin ids from plugins.allow (channel not configured)');
        }
        for (const id of [...FEISHU_PLUGIN_ID_CANDIDATES, 'feishu']) {
          if (pEntries[id]) {
            delete pEntries[id];
            modified = true;
          }
        }
        if (modified) {
          pluginsObj.entries = pEntries;
        }
      } else {

      const installedFeishuId = await resolveInstalledFeishuPluginId();
      const canonicalFeishuId = installedFeishuId;

      if (!canonicalFeishuId) {
        const normalizedAllow = allowArr.filter(
          (id) => id !== 'feishu' && !FEISHU_PLUGIN_ID_CANDIDATES.includes(id as typeof FEISHU_PLUGIN_ID_CANDIDATES[number]),
        );
        if (JSON.stringify(normalizedAllow) !== JSON.stringify(allowArr)) {
          pluginsObj.allow = normalizedAllow;
          modified = true;
          console.log('[sanitize] Removed stale feishu plugin ids from plugins.allow (plugin not installed)');
        }
        for (const id of [...FEISHU_PLUGIN_ID_CANDIDATES, 'feishu']) {
          if (pEntries[id]) {
            delete pEntries[id];
            modified = true;
          }
        }
        if (modified) {
          pluginsObj.entries = pEntries;
        }
      } else {
        const existingFeishuEntry =
          FEISHU_PLUGIN_ID_CANDIDATES.map((id) => pEntries[id]).find(Boolean)
          || pEntries.feishu;

        const normalizedAllow = allowArr.filter(
          (id) => id !== 'feishu' && !FEISHU_PLUGIN_ID_CANDIDATES.includes(id as typeof FEISHU_PLUGIN_ID_CANDIDATES[number]),
        );
        normalizedAllow.push(canonicalFeishuId);
        if (JSON.stringify(normalizedAllow) !== JSON.stringify(allowArr)) {
          pluginsObj.allow = normalizedAllow;
          modified = true;
          console.log(`[sanitize] Normalized plugins.allow for feishu -> ${canonicalFeishuId}`);
        }

        if (existingFeishuEntry || !pEntries[canonicalFeishuId]) {
          pEntries[canonicalFeishuId] = {
            ...(existingFeishuEntry || {}),
            ...(pEntries[canonicalFeishuId] || {}),
            enabled: true,
          };
          modified = true;
        }
        for (const id of FEISHU_PLUGIN_ID_CANDIDATES) {
          if (id !== canonicalFeishuId && pEntries[id]) {
            delete pEntries[id];
            modified = true;
          }
        }

        const allowArr2 = Array.isArray(pluginsObj.allow) ? pluginsObj.allow as string[] : [];
        const hasCanonicalFeishu = allowArr2.includes(canonicalFeishuId) || !!pEntries[canonicalFeishuId];
        if (hasCanonicalFeishu) {
          const bareFeishuIdx = allowArr2.indexOf('feishu');
          if (bareFeishuIdx !== -1) {
            allowArr2.splice(bareFeishuIdx, 1);
            console.log('[sanitize] Removed bare "feishu" from plugins.allow (feishu plugin is configured)');
            modified = true;
          }
          if (pEntries.feishu) {
            if (pEntries.feishu.enabled !== false) {
              pEntries.feishu.enabled = false;
              console.log('[sanitize] Disabled bare plugins.entries.feishu (feishu plugin is configured)');
              modified = true;
            }
          }
        }
      }
      }

      // ── wecom-openclaw-plugin → wecom migration ────────────────
      const LEGACY_WECOM_ID = 'wecom-openclaw-plugin';
      const NEW_WECOM_ID = 'wecom';
      if (Array.isArray(pluginsObj.allow)) {
        const allowArr3 = pluginsObj.allow as string[];
        const legacyIdx = allowArr3.indexOf(LEGACY_WECOM_ID);
        if (legacyIdx !== -1) {
          if (!allowArr3.includes(NEW_WECOM_ID)) {
            allowArr3[legacyIdx] = NEW_WECOM_ID;
          } else {
            allowArr3.splice(legacyIdx, 1);
          }
          console.log(`[sanitize] Migrated plugins.allow: ${LEGACY_WECOM_ID} → ${NEW_WECOM_ID}`);
          modified = true;
        }
      }
      if (pEntries?.[LEGACY_WECOM_ID]) {
        if (!pEntries[NEW_WECOM_ID]) {
          pEntries[NEW_WECOM_ID] = pEntries[LEGACY_WECOM_ID];
        }
        delete pEntries[LEGACY_WECOM_ID];
        console.log(`[sanitize] Migrated plugins.entries: ${LEGACY_WECOM_ID} → ${NEW_WECOM_ID}`);
        modified = true;
      }
    }

    // ── channels default-account migration ─────────────────────────
    // Most OpenClaw channel plugins read the default account's credentials
    // from the top level of `channels.<type>` (e.g. channels.feishu.appId),
    // but MClaw historically stored them only under `channels.<type>.accounts.default`.
    // Mirror the default account credentials at the top level so plugins can
    // discover them.
    const channelsObj = config.channels as Record<string, Record<string, unknown>> | undefined;
    if (channelsObj && typeof channelsObj === 'object') {
      for (const [channelType, section] of Object.entries(channelsObj)) {
        if (!section || typeof section !== 'object') continue;
        const accounts = section.accounts as Record<string, Record<string, unknown>> | undefined;
        const defaultAccount = accounts?.default;
        if (!defaultAccount || typeof defaultAccount !== 'object') continue;
        // Mirror each missing key from accounts.default to the top level
        let mirrored = false;
        for (const [key, value] of Object.entries(defaultAccount)) {
          if (!(key in section)) {
            section[key] = value;
            mirrored = true;
          }
        }
        if (mirrored) {
          modified = true;
          console.log(`[sanitize] Mirrored ${channelType} default account credentials to top-level channels.${channelType}`);
        }
      }
    }

    if (modified) {
      await writeOpenClawJson(config);
      console.log('[sanitize] openclaw.json sanitized successfully');
    }
  });
}

export { getProviderEnvVar } from './provider-registry';
