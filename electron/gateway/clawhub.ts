/**
 * ClawHub Service
 * 技能市场管理服务，使用 OpenClaw 内置 ClawHub API
 */
import fs from 'fs';
import path from 'path';
import { shell } from 'electron';
import {
  searchClawHubSkills,
  downloadClawHubSkillArchive,
  listClawHubSkills,
  resolveClawHubBaseUrl,
  resolveClawHubAuthToken,
  extractArchive,
  type ClawHubSkillSearchResult,
  type ClawHubSkillListResponse,
  type ClawHubDownloadResult,
} from 'openclaw';
import { getOpenClawConfigDir, ensureDir } from '../utils/paths';
import { logger } from '../utils/logger';

const fsPromises = fs.promises;

export interface ClawHubSearchParams {
  query: string;
  limit?: number;
}

export interface ClawHubInstallParams {
  slug: string;
  version?: string;
  force?: boolean;
}

export interface ClawHubUninstallParams {
  slug: string;
}

export interface ClawHubSkillResult {
  slug: string;
  name: string;
  description: string;
  version: string;
  author?: string;
  downloads?: number;
  stars?: number;
}

export interface ClawHubInstalledSkillResult {
  slug: string;
  version: string;
  source?: string;
  baseDir?: string;
}

export class ClawHubService {
  private workDir: string;
  private skillsDir: string;
  private baseUrl: string;
  private token: string | undefined;

  constructor() {
    // Use the user's OpenClaw config directory (~/.mclaw-app) for skill management
    this.workDir = getOpenClawConfigDir();
    ensureDir(this.workDir);

    // Skills directory
    this.skillsDir = path.join(this.workDir, '.openclaw', 'skills');
    ensureDir(this.skillsDir);

    // Resolve ClawHub base URL and auth token
    this.baseUrl = resolveClawHubBaseUrl();
    this.token = undefined; // Will be resolved lazily

    logger.info(`ClawHub Service initialized (workDir=${this.workDir}, baseUrl=${this.baseUrl})`);
  }

  /**
   * Get auth token lazily
   */
  private async getAuthToken(): Promise<string | undefined> {
    if (this.token === undefined) {
      this.token = await resolveClawHubAuthToken();
    }
    return this.token;
  }

  /**
   * Get current CLI source (always clawhub now)
   */
  getCliSource(): 'skillhub' | 'clawhub' {
    return 'clawhub';
  }

  /**
   * Get ClawHub status (always available since we use API directly)
   */
  async getCliStatus(): Promise<{
    installed: boolean;
    version?: string;
    path?: string;
    installCommand: string;
    installCommandCliOnly: string;
  }> {
    return {
      installed: true,
      version: 'api',
      path: 'OpenClaw Built-in API',
      installCommand: 'Not required (using built-in API)',
      installCommandCliOnly: 'Not required (using built-in API)',
    };
  }

  /**
   * Install CLI (no-op since we use API directly)
   */
  async installCli(_cliOnly: boolean = true): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }

  /**
   * Upgrade CLI (no-op since we use API directly)
   */
  async upgradeCli(): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }

  /**
   * Extract Chinese description from mixed Chinese/English text
   */
  private extractChineseDescription(text: string): string {
    if (!text) return '';
    // 检查是否包含中文
    const hasChineseRegex = /[\u4e00-\u9fa5]/;
    if (!hasChineseRegex.test(text)) return text;

    // 尝试按换行符分割，取中文部分
    const lines = text.split('\n');
    for (const line of lines) {
      if (hasChineseRegex.test(line) && line.trim().length > 10) {
        return line.trim();
      }
    }
    return text;
  }

  /**
   * Search for skills using OpenClaw ClawHub API
   */
  async search(params: ClawHubSearchParams): Promise<ClawHubSkillResult[]> {
    try {
      const limit = params.limit || 20;

      // If query is empty, use list to show trending skills
      if (!params.query || params.query.trim() === '') {
        return this.explore({ limit });
      }

      const token = await this.getAuthToken();
      const results = await searchClawHubSkills({
        query: params.query,
        baseUrl: this.baseUrl,
        token,
        limit,
        timeoutMs: 15000,
      });

      return results.map((item: ClawHubSkillSearchResult) => ({
        slug: item.slug,
        name: item.displayName || item.slug,
        version: item.version || 'latest',
        description: this.extractChineseDescription(item.summary || ''),
      }));
    } catch (error) {
      logger.error('ClawHub search error:', error);
      throw error;
    }
  }

  /**
   * Explore trending skills using OpenClaw ClawHub API
   */
  async explore(params: { limit?: number } = {}): Promise<ClawHubSkillResult[]> {
    try {
      const limit = params.limit || 20;
      const token = await this.getAuthToken();

      const response = await listClawHubSkills({
        baseUrl: this.baseUrl,
        token,
        limit,
        timeoutMs: 15000,
      });

      return response.items.map((item) => ({
        slug: item.slug,
        name: item.displayName || item.slug,
        version: item.latestVersion?.version || 'latest',
        description: this.extractChineseDescription(item.summary || ''),
      }));
    } catch (error) {
      logger.error('ClawHub explore error:', error);
      throw error;
    }
  }

  /**
   * Install a skill using OpenClaw ClawHub API
   */
  async install(params: ClawHubInstallParams): Promise<void> {
    const slug = params.slug;
    const targetDir = path.join(this.skillsDir, slug);
    const skillManifest = path.join(targetDir, 'SKILL.md');

    // Check if already installed with valid manifest
    if (!params.force && fs.existsSync(skillManifest)) {
      logger.info(`Skill ${slug} already installed, skipping`);
      return;
    }

    // If force or directory exists without manifest, remove it first
    if (fs.existsSync(targetDir)) {
      logger.info(`Removing existing directory for ${slug} (force=${params.force}, hasManifest=${fs.existsSync(skillManifest)})`);
      await fsPromises.rm(targetDir, { recursive: true, force: true });
    }

    // Ensure target directory parent exists
    ensureDir(this.skillsDir);

    try {
      const token = await this.getAuthToken();

      // Download skill archive
      logger.info(`Downloading skill ${slug} from ClawHub...`);
      const downloadResult: ClawHubDownloadResult = await downloadClawHubSkillArchive({
        slug,
        version: params.version,
        baseUrl: this.baseUrl,
        token,
        timeoutMs: 60000,
      });

      // Create target directory
      await fsPromises.mkdir(targetDir, { recursive: true });

      // Extract archive to target directory
      logger.info(`Extracting skill ${slug} to ${targetDir}...`);
      await extractArchive({
        archivePath: downloadResult.archivePath,
        destDir: targetDir,
        timeoutMs: 60000,
        stripComponents: 1, // Remove top-level directory from archive
      });

      // Clean up downloaded archive
      try {
        await fsPromises.unlink(downloadResult.archivePath);
      } catch {
        // Ignore cleanup errors
      }

      logger.info(`Skill ${slug} installed successfully`);
    } catch (error) {
      logger.error(`Failed to install skill ${slug}:`, error);
      // Clean up partial installation on failure
      if (fs.existsSync(targetDir)) {
        try {
          await fsPromises.rm(targetDir, { recursive: true, force: true });
        } catch {
          // Ignore cleanup errors
        }
      }
      throw error;
    }
  }

  /**
   * Uninstall a skill
   */
  async uninstall(params: ClawHubUninstallParams): Promise<void> {
    const skillDir = path.join(this.skillsDir, params.slug);

    if (fs.existsSync(skillDir)) {
      logger.info(`Deleting skill directory: ${skillDir}`);
      await fsPromises.rm(skillDir, { recursive: true, force: true });
    } else {
      logger.warn(`Skill directory not found: ${skillDir}`);
    }

    // Remove from lock.json if exists
    const lockFile = path.join(this.workDir, '.clawhub', 'lock.json');
    if (fs.existsSync(lockFile)) {
      try {
        const lockData = JSON.parse(await fsPromises.readFile(lockFile, 'utf8'));
        if (lockData.skills && lockData.skills[params.slug]) {
          logger.info(`Removing ${params.slug} from lock.json`);
          delete lockData.skills[params.slug];
          await fsPromises.writeFile(lockFile, JSON.stringify(lockData, null, 2));
        }
      } catch (err) {
        logger.warn('Failed to update ClawHub lock file:', err);
      }
    }
  }

  /**
   * List installed skills by scanning the skills directory
   */
  async listInstalled(): Promise<ClawHubInstalledSkillResult[]> {
    const results: ClawHubInstalledSkillResult[] = [];

    if (!fs.existsSync(this.skillsDir)) {
      return results;
    }

    try {
      const entries = fs.readdirSync(this.skillsDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const slug = entry.name;
        const skillDir = path.join(this.skillsDir, slug);
        const skillManifest = path.join(skillDir, 'SKILL.md');

        // Check for SKILL.md file (skill marker)
        if (fs.existsSync(skillManifest)) {
          // Try to read version from SKILL.md
          let version = '1.0.0';
          try {
            const manifestContent = fs.readFileSync(skillManifest, 'utf8');
            const versionMatch = manifestContent.match(/^version\s*:\s*["']?([^"'\n]+)["']?\s*$/m);
            if (versionMatch) {
              version = versionMatch[1].trim();
            }
          } catch {
            // Ignore version read errors
          }

          results.push({
            slug,
            version,
            source: 'openclaw-managed',
            baseDir: skillDir,
          });
        }
      }

      return results;
    } catch (error) {
      logger.error('Failed to list installed skills:', error);
      return results;
    }
  }

  /**
   * Resolve skill directory by key or slug
   */
  private resolveSkillDir(skillKeyOrSlug: string, fallbackSlug?: string, preferredBaseDir?: string): string | null {
    const candidates = [skillKeyOrSlug, fallbackSlug]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map(v => v.trim());
    const uniqueCandidates = [...new Set(candidates)];

    if (preferredBaseDir && preferredBaseDir.trim() && fs.existsSync(preferredBaseDir.trim())) {
      return preferredBaseDir.trim();
    }

    for (const id of uniqueCandidates) {
      const dir = path.join(this.skillsDir, id);
      if (fs.existsSync(dir)) {
        return dir;
      }
    }

    return null;
  }

  /**
   * Open skill README/manual in default editor
   */
  async openSkillReadme(skillKeyOrSlug: string, fallbackSlug?: string, preferredBaseDir?: string): Promise<boolean> {
    const skillDir = this.resolveSkillDir(skillKeyOrSlug, fallbackSlug, preferredBaseDir);

    // Try to find documentation file
    const possibleFiles = ['SKILL.md', 'README.md', 'skill.md', 'readme.md'];
    let targetFile = '';

    if (skillDir) {
      for (const file of possibleFiles) {
        const filePath = path.join(skillDir, file);
        if (fs.existsSync(filePath)) {
          targetFile = filePath;
          break;
        }
      }
    }

    if (!targetFile) {
      // If no md file, just open the directory
      if (skillDir) {
        targetFile = skillDir;
      } else {
        throw new Error('Skill directory not found');
      }
    }

    try {
      await shell.openPath(targetFile);
      return true;
    } catch (error) {
      logger.error('Failed to open skill readme:', error);
      throw error;
    }
  }

  /**
   * Open skill path in file explorer
   */
  async openSkillPath(skillKeyOrSlug: string, fallbackSlug?: string, preferredBaseDir?: string): Promise<boolean> {
    const skillDir = this.resolveSkillDir(skillKeyOrSlug, fallbackSlug, preferredBaseDir);
    if (!skillDir) {
      throw new Error('Skill directory not found');
    }
    const openResult = await shell.openPath(skillDir);
    if (openResult) {
      throw new Error(openResult);
    }
    return true;
  }
}