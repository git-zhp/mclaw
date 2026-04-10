/**
 * ClawHub Service
 * 技能市场管理服务，使用 ClawHub CLI 进行技能管理
 */
import fs from 'fs';
import path from 'path';
import { app, shell } from 'electron';
import { spawn } from 'child_process';
import { getOpenClawConfigDir, ensureDir, getClawHubCliBinPath, getClawHubCliEntryPath } from '../utils/paths';
import { logger } from '../utils/logger';
import { getNodeExecForCli } from '../utils/openclaw-cli';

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
    if (fs.existsSync(binPath)) {
      this.cliPath = binPath;
      this.useNodeRunner = false;
    } else {
      this.cliPath = getNodeExecForCli();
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
      const customCli = path.join(app.getPath('home'), '.skillhub', 'skills_store_cli.py');
      const isPythonCli = fs.existsSync(customCli);

      if (!isPythonCli && this.useNodeRunner && !fs.existsSync(this.cliEntryPath)) {
        reject(new Error(`ClawHub CLI entry not found at: ${this.cliEntryPath}`));
        return;
      }

      if (!isPythonCli && !this.useNodeRunner && !fs.existsSync(this.cliPath)) {
        reject(new Error(`ClawHub CLI not found at: ${this.cliPath}`));
        return;
      }

      const executable = isPythonCli ? 'python3' : this.cliPath;
      const commandArgs = isPythonCli ? [customCli, ...args] : (this.useNodeRunner ? [this.cliEntryPath, ...args] : args);
      const displayCommand = [executable, ...commandArgs].join(' ');
      logger.info(`Running ClawHub command: ${displayCommand}`);

      const isWin = process.platform === 'win32';
      const useShell = isWin && !this.useNodeRunner && !isPythonCli;
      const { NODE_OPTIONS: _nodeOptions, ...baseEnv } = process.env;
      const env = {
        ...baseEnv,
        CI: 'true',
        CLAWHUB_REGISTRY: 'https://lightmake.site/api/v1',
        CLAWHUB_WORKDIR: this.workDir,
        NODE_OPTIONS: `--unhandled-rejections=warn ${_nodeOptions || ''}`.trim(),
        ...(this.useNodeRunner && !isPythonCli ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
      };
      
      const child = spawn(executable, commandArgs, {
        env,
        shell: useShell,
        windowsHide: true,
        cwd: this.workDir,
      });

      let stdout = '';
      let stderr = '';

      // Listen to both stdout and stderr since npx may write warnings to stderr even on success
      child.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          // If CLI outputs an error message but exits with 0 (e.g., "Error: Already installed" from clawhub)
          const combinedOutput = stdout + stderr;
          // Ignore npm errors when parsing for CLI logic errors
          if (combinedOutput.includes('Error:') && !combinedOutput.includes('npm ERR!')) {
            // Ignore npm specific lines when parsing for CLI errors
            const lines = combinedOutput.split('\n').filter(l => !l.includes('npm warn'));
            const cleanOutput = lines.join('\n');
            
            // Only throw error if the error message is not just npm warnings
            if (cleanOutput.includes('Error: ')) {
              let parsedError = cleanOutput;
              const match = cleanOutput.match(/Error:\s*([^\n]+)/);
              if (match) {
                parsedError = match[1].trim();
              } else {
                parsedError = cleanOutput.substring(cleanOutput.indexOf('Error: '));
              }
              reject(new Error(parsedError));
              return;
            }
          }
          resolve(stdout);
        } else {
          // Add detailed debugging info for unknown errors
          logger.error(`ClawHub CLI command failed: ${displayCommand}`);
          logger.error(`Exit code: ${code}`);
          logger.error(`Stdout: ${stdout}`);
          logger.error(`Stderr: ${stderr}`);
          
          let errorMessage = stderr || stdout || `ClawHub CLI exited with code ${code}`;
          
          // Clean up common prefix if present
          if (errorMessage.includes('Error: ')) {
            // Only extract the first line of the Error to avoid dumping full stack traces
            const match = errorMessage.match(/Error:\s*([^\n]+)/);
            if (match) {
              errorMessage = match[1].trim();
            } else {
              errorMessage = errorMessage.substring(errorMessage.indexOf('Error: '));
            }
          } else if (errorMessage.includes('npm ERR!')) {
            // Handle npm errors specifically to prevent exposing ugly npm warnings to user
            errorMessage = "Failed to run clawhub CLI. Please check your network or try again.";
          } else if (errorMessage.includes('npm warn')) {
             // Handle npm warnings gracefully 
             const lines = errorMessage.split('\n');
             const filteredLines = lines.filter(line => !line.includes('npm warn'));
             if (filteredLines.length > 0 && filteredLines.some(line => line.trim().length > 0)) {
                 errorMessage = filteredLines.join('\n').trim();
             } else {
                 errorMessage = "Installation failed with warnings. Please try again.";
             }
          }
          
          reject(new Error(errorMessage));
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
   * Search for skills using Skillhub API
   */
  async search(params: ClawHubSearchParams): Promise<ClawHubSkillResult[]> {
    // If query is empty, use explore to show trending skills
    if (!params.query || params.query.trim() === '') {
      return this.explore({ limit: params.limit });
    }

    const customCli = path.join(app.getPath('home'), '.skillhub', 'skills_store_cli.py');
    const isPythonCli = fs.existsSync(customCli);

    if (isPythonCli) {
      try {
        const args = ['--dir', this.skillsDir, 'search', params.query, '--json'];
        if (params.limit) {
          args.push('--search-limit', String(params.limit));
        }
        const stdout = await this.runCommand(args);
        const data = JSON.parse(stdout) as { results?: Record<string, unknown>[] };
        const results = data.results || [];
        return results.map((item) => ({
          slug: String(item.slug),
          name: item.displayName ? String(item.displayName) : String(item.name || item.slug),
          version: item.version ? String(item.version) : 'latest',
          description: item.summary ? String(item.summary) : (item.description ? String(item.description) : ''),
          author: item.owner ? String(item.owner) : '',
          downloads: typeof item.installCount === 'number' ? item.installCount : (typeof item.downloads === 'number' ? item.downloads : undefined),
        }));
      } catch (error) {
        logger.error('Skillhub CLI search error:', error);
        throw error;
      }
    }

    // Fallback to direct HTTP fetch if skillhub CLI is not installed
    try {
      const url = new URL('https://lightmake.site/api/v1/search');
      url.searchParams.append('q', params.query);
      if (params.limit) {
        url.searchParams.append('limit', String(params.limit));
      }
      url.searchParams.append('sort', 'downloads');

      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Skillhub API error: ${response.status} ${response.statusText}`);
      }

      const data = (await response.json()) as { results?: Record<string, unknown>[] };
      const results = data.results || [];

      return results.map((item) => ({
        slug: String(item.slug),
        name: item.displayName ? String(item.displayName) : String(item.slug),
        version: item.version ? String(item.version) : 'latest',
        description: item.summary ? String(item.summary) : '',
        author: item.owner ? String(item.owner) : '',
        downloads: typeof item.installCount === 'number' ? item.installCount : (typeof item.downloads === 'number' ? item.downloads : undefined),
      }));
    } catch (error) {
      logger.error('Skillhub search error:', error);
      throw error;
    }
  }

  /**
   * Explore trending skills using Skillhub API
   */
  async explore(params: { limit?: number } = {}): Promise<ClawHubSkillResult[]> {
    try {
      const url = new URL('https://lightmake.site/api/v1/search');
      if (params.limit) {
        url.searchParams.append('limit', String(params.limit));
      }
      url.searchParams.append('sort', 'downloads');

      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Skillhub API error: ${response.status} ${response.statusText}`);
      }

      const data = (await response.json()) as { results?: Record<string, unknown>[] };
      const results = data.results || [];

      return results.map((item) => ({
        slug: String(item.slug),
        name: item.displayName ? String(item.displayName) : String(item.slug),
        version: item.version ? String(item.version) : 'latest',
        description: item.summary ? String(item.summary) : '',
        author: item.owner ? String(item.owner) : '',
        downloads: typeof item.installCount === 'number' ? item.installCount : (typeof item.downloads === 'number' ? item.downloads : undefined),
      }));
    } catch (error) {
      logger.error('Skillhub explore error:', error);
      throw error;
    }
  }

  /**
   * Install a skill using ClawHub CLI
   */
  async install(params: ClawHubInstallParams): Promise<void> {
    const customCli = path.join(app.getPath('home'), '.skillhub', 'skills_store_cli.py');
    const isPythonCli = fs.existsSync(customCli);

    const args: string[] = [];

    if (isPythonCli) {
      // skillhub CLI
      args.push('--dir', this.skillsDir);
      args.push('install');
      args.push(params.slug);
      args.push('--force');
    } else {
      // clawhub CLI
      args.push('install');
      if (params.version) {
        args.push('--version', params.version);
      }
      args.push('--force');
      args.push('--workdir', this.workDir);
      args.push(params.slug);
    }

    await this.runCommand(args);

    // Give Gateway manager a chance to reload config after install
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { gatewayManager } = require('../main/index');
      if (gatewayManager && gatewayManager.getStatus().state !== 'stopped') {
        // Wait 3 seconds for Python CLI disk writes to settle before reloading
        gatewayManager.debouncedReload(3000);
      }
    } catch (e) {
      logger.warn('Failed to schedule gateway reload after install', e);
    }
  }

  /**
   * Uninstall a skill using ClawHub CLI
   */
  async uninstall(params: ClawHubUninstallParams): Promise<void> {
    // Delete the skill directory directly since CLI doesn't have an uninstall command for local skills
    const skillDir = path.join(this.skillsDir, params.slug);
    if (fs.existsSync(skillDir)) {
      try {
        fs.rmSync(skillDir, { recursive: true, force: true });
        logger.info(`Uninstalled skill by removing directory: ${skillDir}`);
        
        // Remove from lockfile if exists
        try {
          const lockFile = path.join(this.skillsDir, '.skills_store_lock.json');
          if (fs.existsSync(lockFile)) {
            const lockData = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
            if (lockData.skills && lockData.skills[params.slug]) {
              delete lockData.skills[params.slug];
              fs.writeFileSync(lockFile, JSON.stringify(lockData, null, 2), 'utf8');
              logger.info(`Removed ${params.slug} from skills lockfile`);
            }
          }
        } catch (lockErr) {
          logger.warn(`Failed to update lockfile during uninstall: ${lockErr}`);
        }
        
        // Give Gateway manager a chance to reload config after uninstall
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { gatewayManager } = require('../main/index');
          if (gatewayManager && gatewayManager.getStatus().state !== 'stopped') {
            gatewayManager.debouncedReload(3000);
          }
        } catch (e) {
          logger.warn('Failed to schedule gateway reload after uninstall', e);
        }
      } catch (error) {
        logger.error(`Failed to remove skill directory ${skillDir}:`, error);
        throw new Error(`Failed to uninstall skill ${params.slug}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    } else {
      logger.info(`Skill directory not found for uninstall, skipping: ${skillDir}`);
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
   * Export a skill to a zip file
   */
  async exportSkill(skillId: string, destZipPath: string, fallbackSlug?: string, preferredBaseDir?: string): Promise<void> {
    const skillDir = this.resolveSkillDir(skillId, fallbackSlug, preferredBaseDir);
    if (!skillDir || !fs.existsSync(skillDir)) throw new Error('Skill not found');

    const isWin = process.platform === 'win32';
    const args = isWin 
      ? ['-nologo', '-noprofile', '-command', `Compress-Archive -Path '${skillDir}\\*' -DestinationPath '${destZipPath}' -Force`]
      : ['-r', destZipPath, '.'];
    
    const executable = isWin ? 'powershell.exe' : 'zip';
    const cwd = isWin ? undefined : skillDir;

    return new Promise((resolve, reject) => {
      const child = spawn(executable, args, { cwd, shell: isWin });
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Failed to export skill (exit code ${code})`));
      });
      child.on('error', (err) => {
        reject(new Error(`Failed to start export process: ${err.message}`));
      });
    });
  }

  /**
   * Import a skill from a zip file
   */
  async importSkill(zipPath: string): Promise<void> {
    // Extract the zip into a temporary folder
    const tempDir = path.join(app.getPath('temp'), `mclaw-skill-import-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    const isWin = process.platform === 'win32';
    const args = isWin 
      ? ['-nologo', '-noprofile', '-command', `Expand-Archive -Path '${zipPath}' -DestinationPath '${tempDir}' -Force`]
      : ['-o', zipPath, '-d', tempDir];
    
    const executable = isWin ? 'powershell.exe' : 'unzip';

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(executable, args, { shell: isWin });
        child.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Failed to extract zip (exit code ${code})`));
        });
        child.on('error', (err) => {
          reject(new Error(`Failed to start extract process: ${err.message}`));
        });
      });

      // Check if the extracted folder contains SKILL.md directly, or if it's nested
      let skillRoot = tempDir;
      const entries = fs.readdirSync(tempDir, { withFileTypes: true });
      
      // Ignore macOS __MACOSX folder if present
      const validEntries = entries.filter(e => e.name !== '__MACOSX' && !e.name.startsWith('.'));
      
      if (validEntries.length === 1 && validEntries[0].isDirectory()) {
        skillRoot = path.join(tempDir, validEntries[0].name);
      }

      const manifestPath = path.join(skillRoot, 'SKILL.md');
      if (!fs.existsSync(manifestPath)) {
        throw new Error('Invalid skill archive: missing SKILL.md');
      }

      // Extract slug from SKILL.md
      let slug = 'imported-skill';
      try {
        const content = fs.readFileSync(manifestPath, 'utf8');
        const match = content.match(/^name\s*:\s*["']?([^"'\n]+)["']?\s*$/m);
        if (match) slug = match[1].trim();
      } catch (e) {
        logger.warn('Failed to parse SKILL.md for slug', e);
      }

      // Ensure valid slug format
      slug = slug.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-');

      const targetDir = path.join(this.skillsDir, slug);
      
      if (fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
      
      fs.cpSync(skillRoot, targetDir, { recursive: true });
      logger.info(`Successfully imported skill to ${targetDir}`);
    } finally {
      // Clean up temp
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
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
