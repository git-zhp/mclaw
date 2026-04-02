/**
 * ClawHub Service
 * 技能市场管理服务，使用 ClawHub CLI 进行技能管理
 */
import fs from 'fs';
import path from 'path';
import { app, shell } from 'electron';
import { getOpenClawConfigDir, ensureDir, getClawHubCliBinPath, getClawHubCliEntryPath } from '../utils/paths';
import { logger } from '../utils/logger';
import { spawn } from 'child_process';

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
  private cliPath: string;
  private cliEntryPath: string;
  private useNodeRunner: boolean;
  private ansiRegex: RegExp;

  constructor() {
    // Use the user's OpenClaw config directory (~/.mclaw-app) for skill management
    this.workDir = getOpenClawConfigDir();
    ensureDir(this.workDir);

    // Skills directory
    this.skillsDir = path.join(this.workDir, '.openclaw', 'skills');
    ensureDir(this.skillsDir);

    // ClawHub CLI paths
    const binPath = getClawHubCliBinPath();
    const entryPath = getClawHubCliEntryPath();

    this.cliEntryPath = entryPath;
    if (!app.isPackaged && fs.existsSync(binPath)) {
      this.cliPath = binPath;
      this.useNodeRunner = false;
    } else {
      this.cliPath = process.execPath;
      this.useNodeRunner = true;
    }

    // ANSI escape sequence regex for stripping colors from CLI output
    const esc = String.fromCharCode(27);
    const csi = String.fromCharCode(155);
    const pattern = `(?:${esc}|${csi})[[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]`;
    this.ansiRegex = new RegExp(pattern, 'g');

    logger.info(`ClawHub Service initialized (workDir=${this.workDir}, cliPath=${this.cliPath}, useNodeRunner=${this.useNodeRunner})`);
  }

  /**
   * Strip ANSI escape sequences from CLI output
   */
  private stripAnsi(line: string): string {
    return line.replace(this.ansiRegex, '').trim();
  }

  /**
   * Extract skill name from SKILL.md frontmatter
   */
  private extractFrontmatterName(skillManifestPath: string): string | null {
    try {
      const raw = fs.readFileSync(skillManifestPath, 'utf8');
      // Match the first frontmatter block and read `name: ...`
      const frontmatterMatch = raw.match(/^---\s*\n([\s\S]*?)\n---/);
      if (!frontmatterMatch) return null;
      const body = frontmatterMatch[1];
      const nameMatch = body.match(/^\s*name\s*:\s*["']?([^"'\n]+)["']?\s*$/m);
      if (!nameMatch) return null;
      const name = nameMatch[1].trim();
      return name || null;
    } catch {
      return null;
    }
  }

  /**
   * Resolve skill directory by manifest name
   */
  private resolveSkillDirByManifestName(candidates: string[]): string | null {
    const skillsRoot = path.join(this.workDir, 'skills');
    if (!fs.existsSync(skillsRoot)) return null;

    const wanted = new Set(
      candidates
        .map((v) => v.trim().toLowerCase())
        .filter((v) => v.length > 0),
    );
    if (wanted.size === 0) return null;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(skillsRoot, { withFileTypes: true });
    } catch {
      return null;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillDir = path.join(skillsRoot, entry.name);
      const skillManifestPath = path.join(skillDir, 'SKILL.md');
      if (!fs.existsSync(skillManifestPath)) continue;

      const frontmatterName = this.extractFrontmatterName(skillManifestPath);
      if (!frontmatterName) continue;
      if (wanted.has(frontmatterName.toLowerCase())) {
        return skillDir;
      }
    }
    return null;
  }

  /**
   * Run a ClawHub CLI command
   */
  private async runCommand(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.useNodeRunner && !fs.existsSync(this.cliEntryPath)) {
        reject(new Error(`ClawHub CLI entry not found at: ${this.cliEntryPath}`));
        return;
      }

      if (!this.useNodeRunner && !fs.existsSync(this.cliPath)) {
        reject(new Error(`ClawHub CLI not found at: ${this.cliPath}`));
        return;
      }

      const commandArgs = this.useNodeRunner ? [this.cliEntryPath, ...args] : args;
      const displayCommand = [this.cliPath, ...commandArgs].join(' ');
      logger.info(`Running ClawHub command: ${displayCommand}`);

      const isWin = process.platform === 'win32';
      const useShell = isWin && !this.useNodeRunner;
      const { NODE_OPTIONS: _nodeOptions, ...baseEnv } = process.env;
      const env = {
        ...baseEnv,
        CI: 'true',
      };

      const child = spawn(this.cliPath, commandArgs, {
        env,
        shell: useShell,
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve(stdout);
        } else {
          logger.error(`ClawHub CLI error: ${stderr || 'Unknown error'}`);
          reject(new Error(stderr || `ClawHub CLI exited with code ${code}`));
        }
      });

      child.on('error', (err) => {
        logger.error(`ClawHub CLI spawn error: ${err.message}`);
        reject(err);
      });
    });
  }

  /**
   * Get current CLI source
   */
  getCliSource(): 'skillhub' | 'clawhub' {
    return 'clawhub';
  }

  /**
   * Get ClawHub CLI status
   */
  async getCliStatus(): Promise<{
    installed: boolean;
    version?: string;
    path?: string;
    installCommand: string;
    installCommandCliOnly: string;
  }> {
    try {
      const output = await this.runCommand(['--version']);
      return {
        installed: true,
        version: this.stripAnsi(output).trim(),
        path: this.cliPath,
        installCommand: 'npx clawhub@latest',
        installCommandCliOnly: 'npx clawhub@latest',
      };
    } catch {
      return {
        installed: false,
        installCommand: 'npx clawhub@latest',
        installCommandCliOnly: 'npx clawhub@latest',
      };
    }
  }

  /**
   * Install ClawHub CLI
   */
  async installCli(_cliOnly: boolean = true): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }

  /**
   * Upgrade ClawHub CLI
   */
  async upgradeCli(): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }

  /**
   * Search for skills using ClawHub CLI
   */
  async search(params: ClawHubSearchParams): Promise<ClawHubSkillResult[]> {
    try {
      // If query is empty, use explore to show trending skills
      if (!params.query || params.query.trim() === '') {
        return this.explore({ limit: params.limit });
      }

      const args = ['search', params.query];
      if (params.limit) {
        args.push('--limit', String(params.limit));
      }

      const output = await this.runCommand(args);
      if (!output || output.includes('No skills found')) {
        return [];
      }

      const lines = output.split('\n').filter((l) => l.trim());
      return lines.map((line) => {
        const cleanLine = this.stripAnsi(line);

        // Format could be: slug vversion description (score)
        // Or sometimes: slug  vversion  description
        let match = cleanLine.match(/^(\S+)\s+v?(\d+\.\S+)\s+(.+)$/);
        if (match) {
          const slug = match[1];
          const version = match[2];
          let description = match[3];

          // Clean up score if present at the end
          description = description.replace(/\(\d+\.\d+\)$/, '').trim();

          return {
            slug,
            name: slug,
            version,
            description,
          };
        }

        // Fallback: if no match, treat the whole line as a slug
        if (cleanLine && !cleanLine.includes(' ')) {
          return {
            slug: cleanLine,
            name: cleanLine,
            version: 'latest',
            description: '',
          };
        }

        return null;
      }).filter((s): s is ClawHubSkillResult => s !== null);
    } catch (error) {
      logger.error('ClawHub search error:', error);
      throw error;
    }
  }

  /**
   * Explore trending skills using ClawHub CLI
   */
  async explore(params: { limit?: number } = {}): Promise<ClawHubSkillResult[]> {
    try {
      const args = ['explore'];
      if (params.limit) {
        args.push('--limit', String(params.limit));
      }

      const output = await this.runCommand(args);
      if (!output) return [];

      const lines = output.split('\n').filter((l) => l.trim());
      return lines.map((line) => {
        const cleanLine = this.stripAnsi(line);

        // Format: slug vversion time description
        // Example: my-skill v1.0.0 2 hours ago A great skill
        const match = cleanLine.match(/^(\S+)\s+v?(\d+\.\S+)\s+(.+? ago|just now|yesterday)\s+(.+)$/i);
        if (match) {
          return {
            slug: match[1],
            name: match[1],
            version: match[2],
            description: match[4],
          };
        }
        return null;
      }).filter((s): s is ClawHubSkillResult => s !== null);
    } catch (error) {
      logger.error('ClawHub explore error:', error);
      throw error;
    }
  }

  /**
   * Install a skill using ClawHub CLI
   */
  async install(params: ClawHubInstallParams): Promise<void> {
    const args = ['install', params.slug];

    if (params.version) {
      args.push('--version', params.version);
    }

    if (params.force) {
      args.push('--force');
    }

    await this.runCommand(args);
  }

  /**
   * Uninstall a skill using ClawHub CLI
   */
  async uninstall(params: ClawHubUninstallParams): Promise<void> {
    const args = ['uninstall', params.slug];
    await this.runCommand(args);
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
      .map((v) => v.trim());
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
