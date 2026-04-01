/**
 * ClawHub Service
 * 技能市场管理服务，使用 ClawHub API 进行技能管理
 */
import fs from 'fs';
import path from 'path';
import { shell } from 'electron';
import https from 'https';
import { getOpenClawConfigDir, ensureDir } from '../utils/paths';
import { logger } from '../utils/logger';
import { spawn } from 'child_process';

const fsPromises = fs.promises;

// ClawHub API 配置
const CLAWHUB_REGISTRY = 'https://clawhub.ai';

// API Routes (from clawhub package)
const ApiRoutes = {
  search: '/api/v1/search',
  skills: '/api/v1/skills',
  download: '/api/v1/download',
  resolve: '/api/v1/resolve',
} as const;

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

// ClawHub API 响应类型
interface ClawHubSkillItem {
  slug: string;
  displayName?: string;
  summary?: string;
  version?: string;
  latestVersion?: { version: string };
  stats?: { downloads?: number };
}

interface ClawHubDownloadResponse {
  url: string;
  integrity?: string;
}

export class ClawHubService {
  private workDir: string;
  private skillsDir: string;
  private registry: string;

  constructor() {
    // Use the user's OpenClaw config directory (~/.mclaw-app) for skill management
    this.workDir = getOpenClawConfigDir();
    ensureDir(this.workDir);

    // Skills directory
    this.skillsDir = path.join(this.workDir, '.openclaw', 'skills');
    ensureDir(this.skillsDir);

    // Registry URL
    this.registry = process.env.CLAWHUB_REGISTRY || CLAWHUB_REGISTRY;

    logger.info(`ClawHub Service initialized (workDir=${this.workDir}, registry=${this.registry})`);
  }

  /**
   * HTTP GET request helper
   */
  private httpGet<T>(urlPath: string, params: Record<string, string | number> = {}): Promise<T> {
    return new Promise((resolve, reject) => {
      const query = new URLSearchParams(
        Object.fromEntries(
          Object.entries(params).map(([k, v]) => [k, String(v)])
        )
      ).toString();
      const url = `${this.registry}${urlPath}${query ? '?' + query : ''}`;

      logger.debug(`[ClawHub] GET ${url}`);

      const req = https.get(url, {
        headers: {
          'User-Agent': 'MClaw/1.0',
          'Accept': 'application/json',
        },
      }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }

        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve(parsed as T);
          } catch (err) {
            reject(new Error(`JSON parse error: ${body.slice(0, 200)}`));
          }
        });
      });

      req.on('error', reject);
      req.setTimeout(15000, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });
    });
  }

  /**
   * HTTP POST request helper
   */
  private httpPost<T>(urlPath: string, body: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      const url = `${this.registry}${urlPath}`;
      const bodyStr = JSON.stringify(body);

      logger.debug(`[ClawHub] POST ${url}`);

      const req = https.request(url, {
        method: 'POST',
        headers: {
          'User-Agent': 'MClaw/1.0',
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
        },
      }, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }

        let responseBody = '';
        res.on('data', (chunk) => { responseBody += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(responseBody);
            resolve(parsed as T);
          } catch (err) {
            reject(new Error(`JSON parse error: ${responseBody.slice(0, 200)}`));
          }
        });
      });

      req.on('error', reject);
      req.setTimeout(15000, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });
      req.write(bodyStr);
      req.end();
    });
  }

  /**
   * Download file helper
   */
  private async downloadFile(url: string, destPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const file = fs.createWriteStream(destPath);

      https.get(url, (res) => {
        if (res.statusCode === 302 || res.statusCode === 301) {
          // Follow redirect
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            file.close();
            fs.unlinkSync(destPath);
            this.downloadFile(redirectUrl, destPath).then(resolve).catch(reject);
            return;
          }
        }

        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }

        res.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve();
        });
      }).on('error', (err) => {
        file.close();
        fs.unlinkSync(destPath);
        reject(err);
      });
    });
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
      path: 'ClawHub API',
      installCommand: 'Not required (using API)',
      installCommandCliOnly: 'Not required (using API)',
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
    const hasChineseRegex = /[\u4e00-\u9fa5]/;
    if (!hasChineseRegex.test(text)) return text;

    const lines = text.split('\n');
    for (const line of lines) {
      if (hasChineseRegex.test(line) && line.trim().length > 10) {
        return line.trim();
      }
    }
    return text;
  }

  /**
   * Search for skills using ClawHub API
   */
  async search(params: ClawHubSearchParams): Promise<ClawHubSkillResult[]> {
    try {
      const limit = params.limit || 20;

      // If query is empty, use explore to show trending skills
      if (!params.query || params.query.trim() === '') {
        return this.explore({ limit });
      }

      // Use POST /api/v1/search for search
      const response = await this.httpPost<{ results: ClawHubSkillItem[] }>(ApiRoutes.search, {
        query: params.query,
        limit,
      });

      return (response.results || []).map((item) => ({
        slug: item.slug,
        name: item.displayName || item.slug,
        version: item.version || item.latestVersion?.version || 'latest',
        description: this.extractChineseDescription(item.summary || ''),
        downloads: item.stats?.downloads,
      }));
    } catch (error) {
      logger.error('ClawHub search error:', error);
      throw error;
    }
  }

  /**
   * Explore trending skills using ClawHub API
   */
  async explore(params: { limit?: number } = {}): Promise<ClawHubSkillResult[]> {
    try {
      const limit = params.limit || 20;

      // Use GET /api/v1/skills for listing
      const response = await this.httpGet<{ skills: ClawHubSkillItem[] }>(ApiRoutes.skills, {
        limit,
      });

      return (response.skills || []).map((item) => ({
        slug: item.slug,
        name: item.displayName || item.slug,
        version: item.latestVersion?.version || 'latest',
        description: this.extractChineseDescription(item.summary || ''),
        downloads: item.stats?.downloads,
      }));
    } catch (error) {
      logger.error('ClawHub explore error:', error);
      throw error;
    }
  }

  /**
   * Install a skill by downloading from ClawHub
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
      logger.info(`Removing existing directory for ${slug}`);
      await fsPromises.rm(targetDir, { recursive: true, force: true });
    }

    // Ensure target directory parent exists
    ensureDir(this.skillsDir);

    // Create temp directory for download
    const tempDir = path.join(this.workDir, '.temp', 'downloads');
    ensureDir(tempDir);
    const tempFile = path.join(tempDir, `${slug}-${Date.now()}.zip`);

    try {
      // Get download URL from ClawHub API
      logger.info(`Getting download URL for skill ${slug}...`);
      const downloadInfo = await this.httpGet<ClawHubDownloadResponse>(ApiRoutes.download, {
        slug,
        version: params.version || '',
      });

      if (!downloadInfo.url) {
        throw new Error('No download URL returned from ClawHub');
      }

      // Download archive
      logger.info(`Downloading skill ${slug} from ${downloadInfo.url}...`);
      await this.downloadFile(downloadInfo.url, tempFile);

      // Create target directory
      await fsPromises.mkdir(targetDir, { recursive: true });

      // Extract using system unzip/tar
      logger.info(`Extracting skill ${slug} to ${targetDir}...`);
      await this.extractArchive(tempFile, targetDir);

      // Clean up temp file
      try {
        await fsPromises.unlink(tempFile);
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
      // Clean up temp file
      try {
        if (fs.existsSync(tempFile)) {
          await fsPromises.unlink(tempFile);
        }
      } catch {
        // Ignore cleanup errors
      }
      throw error;
    }
  }

  /**
   * Extract archive using system tools
   */
  private async extractArchive(archivePath: string, destDir: string): Promise<void> {
    const isZip = archivePath.endsWith('.zip');
    const isTarGz = archivePath.endsWith('.tar.gz') || archivePath.endsWith('.tgz');

    if (!isZip && !isTarGz) {
      throw new Error(`Unsupported archive format: ${archivePath}`);
    }

    return new Promise((resolve, reject) => {
      let cmd: string;
      let args: string[];

      if (process.platform === 'win32') {
        if (isZip) {
          // Use PowerShell on Windows
          cmd = 'powershell';
          args = ['-Command', `Expand-Archive -Path "${archivePath}" -DestinationPath "${destDir}" -Force`];
        } else {
          // Use tar (available on Windows 10+)
          cmd = 'tar';
          args = ['-xzf', archivePath, '-C', destDir, '--strip-components', '1'];
        }
      } else {
        // macOS/Linux
        if (isZip) {
          cmd = 'unzip';
          args = ['-o', '-q', archivePath, '-d', destDir];
        } else {
          cmd = 'tar';
          args = ['-xzf', archivePath, '-C', destDir, '--strip-components', '1'];
        }
      }

      logger.debug(`Extracting: ${cmd} ${args.join(' ')}`);

      const child = spawn(cmd, args, { windowsHide: true });
      let stderr = '';

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Extract failed with code ${code}: ${stderr}`));
        }
      });

      child.on('error', (err) => {
        reject(err);
      });
    });
  }

  /**
   * Uninstall a skill
   */
  async uninstall(params: ClawHubUninstallParams): Promise<void> {
    const skillDir = path.join(this.skillsDir, params.slug);

    logger.info(`Uninstalling skill ${params.slug} from ${skillDir}`);

    if (fs.existsSync(skillDir)) {
      try {
        logger.info(`Deleting skill directory: ${skillDir}`);
        await fsPromises.rm(skillDir, { recursive: true, force: true });
        logger.info(`Successfully deleted skill directory: ${skillDir}`);
      } catch (error) {
        logger.error(`Failed to delete skill directory ${skillDir}:`, error);
        throw new Error(`Failed to delete skill directory: ${error instanceof Error ? error.message : String(error)}`);
      }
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