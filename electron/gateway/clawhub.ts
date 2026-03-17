/**
 * SkillHub Service (原 ClawHub Service)
 * 技能市场管理服务，使用腾讯 SkillHub 国内镜像加速
 * SkillHub 是 ClawHub 的国内镜像，提供更快的下载速度
 */
import { spawn, exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import { shell } from 'electron';
import { getOpenClawConfigDir, ensureDir, getSkillHubCliBinPath, quoteForCmd } from '../utils/paths';

// SkillHub 安装脚本 URL
const SKILLHUB_INSTALL_SCRIPT = 'https://skillhub-1388575217.cos.ap-guangzhou.myqcloud.com/install/install.sh';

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

export interface SkillHubCliStatus {
    installed: boolean;
    version?: string;
    path?: string;
    installCommand: string;
    installCommandCliOnly: string;
}

export class ClawHubService {
    private workDir: string;
    private cliPath: string;
    private useNpx: boolean;
    private ansiRegex: RegExp;
    private cliVersion: string | null = null;
    private autoInstallPromise: Promise<void> | null = null;

    constructor() {
        // Use the user's OpenClaw config directory (~/.openclaw) for skill management
        this.workDir = getOpenClawConfigDir();
        ensureDir(this.workDir);

        // 使用 SkillHub CLI（腾讯国内镜像加速）
        const skillHubPath = getSkillHubCliBinPath();

        if (skillHubPath && fs.existsSync(skillHubPath)) {
            // 使用本地安装的 SkillHub CLI
            this.cliPath = skillHubPath;
            this.useNpx = false;
            console.log(`Using SkillHub CLI: ${skillHubPath}`);
        } else {
            // CLI 未安装，自动后台静默安装
            this.cliPath = 'npx';
            this.useNpx = true;
            console.log('SkillHub CLI not found, auto-installing in background...');
            this.autoInstallInBackground();
        }

        const esc = String.fromCharCode(27);
        const csi = String.fromCharCode(155);
        const pattern = `(?:${esc}|${csi})[[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]`;
        this.ansiRegex = new RegExp(pattern, 'g');
    }

    /**
     * Auto-install SkillHub CLI in background (silent, no user interaction)
     */
    private autoInstallInBackground(): void {
        if (this.autoInstallPromise) return;

        this.autoInstallPromise = (async () => {
            try {
                console.log('Starting SkillHub CLI auto-installation...');
                const result = await this.installCli(true);
                if (result.success) {
                    console.log('SkillHub CLI auto-installed successfully');
                    // 刷新 CLI 路径
                    const newPath = getSkillHubCliBinPath();
                    if (newPath && fs.existsSync(newPath)) {
                        this.cliPath = newPath;
                        this.useNpx = false;
                    }
                } else {
                    console.error('SkillHub CLI auto-install failed:', result.error);
                }
            } catch (err) {
                console.error('SkillHub CLI auto-install error:', err);
            }
        })();
    }

    /**
     * Get current CLI source (always skillhub)
     */
    getCliSource(): 'skillhub' | 'clawhub' {
        return 'skillhub';
    }

    /**
     * Get SkillHub CLI installation status
     */
    async getCliStatus(): Promise<SkillHubCliStatus> {
        const skillHubPath = getSkillHubCliBinPath();
        const installed = skillHubPath !== null && fs.existsSync(skillHubPath);

        let version: string | undefined;
        if (installed && !this.useNpx) {
            try {
                version = await this.getCliVersion();
            } catch {
                // Ignore version check errors
            }
        }

        return {
            installed,
            version,
            path: installed ? skillHubPath! : undefined,
            installCommand: `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash`,
            installCommandCliOnly: `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash -s -- --cli-only`,
        };
    }

    /**
     * Get SkillHub CLI version
     */
    private async getCliVersion(): Promise<string | undefined> {
        if (this.cliVersion) return this.cliVersion;

        return new Promise((resolve) => {
            const args = this.useNpx ? ['skillhub', '--version'] : ['--version'];
            const child = spawn(this.cliPath, args, { cwd: this.workDir });

            let output = '';
            child.stdout.on('data', (data) => { output += data.toString(); });
            child.stderr.on('data', (data) => { output += data.toString(); });

            child.on('close', () => {
                const match = output.match(/(\d+\.\d+\.\d+)/);
                if (match) {
                    this.cliVersion = match[1];
                    resolve(match[1]);
                } else {
                    resolve(undefined);
                }
            });

            child.on('error', () => resolve(undefined));
        });
    }

    /**
     * Install or upgrade SkillHub CLI
     */
    async installCli(cliOnly: boolean = true): Promise<{ success: boolean; error?: string }> {
        return new Promise((resolve) => {
            const script = cliOnly
                ? `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash -s -- --cli-only`
                : `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash`;

            exec(script, { cwd: this.workDir }, (error, stdout, stderr) => {
                if (error) {
                    console.error('SkillHub CLI install error:', stderr);
                    resolve({ success: false, error: stderr || error.message });
                } else {
                    console.log('SkillHub CLI installed:', stdout);
                    // 刷新 CLI 路径
                    const newPath = getSkillHubCliBinPath();
                    if (newPath && fs.existsSync(newPath)) {
                        this.cliPath = newPath;
                        this.useNpx = false;
                        this.cliVersion = null; // 清除缓存版本
                    }
                    resolve({ success: true });
                }
            });
        });
    }

    /**
     * Self-upgrade SkillHub CLI
     */
    async upgradeCli(): Promise<{ success: boolean; error?: string }> {
        if (this.useNpx) {
            return { success: false, error: 'SkillHub CLI not installed' };
        }

        return new Promise((resolve) => {
            const child = spawn(this.cliPath, ['self-upgrade'], { cwd: this.workDir });

            let stderr = '';
            child.stdout.on('data', () => { /* ignore stdout */ });
            child.stderr.on('data', (data) => { stderr += data.toString(); });

            child.on('close', (code) => {
                if (code === 0) {
                    this.cliVersion = null; // 清除缓存版本
                    resolve({ success: true });
                } else {
                    resolve({ success: false, error: stderr || 'Upgrade failed' });
                }
            });

            child.on('error', (err) => {
                resolve({ success: false, error: err.message });
            });
        });
    }

    private stripAnsi(line: string): string {
        return line.replace(this.ansiRegex, '').trim();
    }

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
     * Run a SkillHub CLI command
     */
    private async runCommand(args: string[]): Promise<string> {
        return new Promise((resolve, reject) => {
            // 构建命令参数
            // 如果使用 npx，命令格式为: npx skillhub <args>
            // 如果使用本地 CLI，命令格式为: skillhub <args>
            const commandArgs = this.useNpx ? ['skillhub', ...args] : args;
            const displayCommand = [this.cliPath, ...commandArgs].join(' ');
            console.log(`Running SkillHub command: ${displayCommand}`);

            const isWin = process.platform === 'win32';
            const useShell = isWin;
            const { NODE_OPTIONS: _nodeOptions, ...baseEnv } = process.env;
            const env = {
                ...baseEnv,
                CI: 'true',
                FORCE_COLOR: '0',
            };

            const spawnCmd = useShell ? quoteForCmd(this.cliPath) : this.cliPath;
            const spawnArgs = useShell ? commandArgs.map(a => quoteForCmd(a)) : commandArgs;
            const child = spawn(spawnCmd, spawnArgs, {
                cwd: this.workDir,
                shell: useShell,
                env: {
                    ...env,
                    SKILLHUB_WORKDIR: this.workDir,
                },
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

            child.on('error', (error) => {
                console.error('SkillHub process error:', error);
                reject(error);
            });

            child.on('close', (code) => {
                if (code !== 0 && code !== null) {
                    console.error(`SkillHub command failed with code ${code}`);
                    console.error('Stderr:', stderr);
                    reject(new Error(`Command failed: ${stderr || stdout}`));
                } else {
                    resolve(stdout.trim());
                }
            });
        });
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
     * Search for skills
     */
    async search(params: ClawHubSearchParams): Promise<ClawHubSkillResult[]> {
        try {
            // If query is empty, use explore to show trending skills
            if (!params.query || params.query.trim() === '') {
                return this.explore({ limit: params.limit });
            }

            const query = params.query.toLowerCase().trim();
            const limit = params.limit || 20;

            // 首先尝试从本地索引搜索（有下载量数据）
            const localIndexPath = path.join(process.env.HOME || '', '.skillhub', 'skills_index.local.json');
            if (fs.existsSync(localIndexPath)) {
                try {
                    const indexData = JSON.parse(fs.readFileSync(localIndexPath, 'utf8'));
                    const skills = indexData.skills || indexData;

                    if (Array.isArray(skills) && skills.length > 0) {
                        // 搜索匹配的技能
                        const matched = skills.filter((s: { slug?: string; name?: string; description?: string }) => {
                            if (!s || !s.slug) return false;
                            const slug = (s.slug || '').toLowerCase();
                            const name = (s.name || '').toLowerCase();
                            const desc = (s.description || '').toLowerCase();
                            return slug.includes(query) || name.includes(query) || desc.includes(query);
                        });

                        // 按下载量排序
                        const sorted = matched
                            .sort((a: { stats?: { downloads?: number } }, b: { stats?: { downloads?: number } }) => {
                                const aDownloads = a.stats?.downloads || 0;
                                const bDownloads = b.stats?.downloads || 0;
                                return bDownloads - aDownloads;
                            })
                            .slice(0, limit);

                        return sorted.map((item: {
                            slug: string;
                            name?: string;
                            description?: string;
                            version?: string;
                            stats?: { downloads?: number };
                        }) => ({
                            slug: item.slug,
                            name: item.name || item.slug,
                            version: item.version || 'latest',
                            description: this.extractChineseDescription(item.description || ''),
                            downloads: item.stats?.downloads || 0,
                        }));
                    }
                } catch (err) {
                    console.error('Failed to search local index:', err);
                }
            }

            // 回退到 API 搜索
            const args = ['search', params.query, '--json'];
            if (params.limit) {
                args.push('--search-limit', String(params.limit));
            }

            const output = await this.runCommand(args);
            if (!output) {
                return [];
            }

            // 解析 JSON 输出
            try {
                const data = JSON.parse(output);
                if (data.results && Array.isArray(data.results)) {
                    return data.results.map((item: {
                        slug: string;
                        name?: string;
                        description?: string;
                        summary?: string;
                        version?: string;
                    }) => ({
                        slug: item.slug,
                        name: item.name || item.slug,
                        version: item.version || 'latest',
                        description: this.extractChineseDescription(item.description || ''),
                    }));
                }
            } catch (parseError) {
                console.error('Failed to parse SkillHub JSON:', parseError);
            }

            return [];
        } catch (error) {
            console.error('SkillHub search error:', error);
            throw error;
        }
    }

    /**
     * Explore trending skills (从本地索引读取，按下载量排序)
     */
    async explore(params: { limit?: number } = {}): Promise<ClawHubSkillResult[]> {
        const limit = params.limit || 20;

        // 首先尝试从本地索引读取（有下载量数据）
        const localIndexPath = path.join(process.env.HOME || '', '.skillhub', 'skills_index.local.json');
        if (fs.existsSync(localIndexPath)) {
            try {
                const indexData = JSON.parse(fs.readFileSync(localIndexPath, 'utf8'));
                const skills = indexData.skills || indexData;

                if (Array.isArray(skills) && skills.length > 0) {
                    // 按下载量排序（降序）
                    const sorted = skills
                        .filter((s: { slug?: string }) => s && s.slug)
                        .sort((a: { stats?: { downloads?: number } }, b: { stats?: { downloads?: number } }) => {
                            const aDownloads = a.stats?.downloads || 0;
                            const bDownloads = b.stats?.downloads || 0;
                            return bDownloads - aDownloads;
                        })
                        .slice(0, limit);

                    return sorted.map((item: {
                        slug: string;
                        name?: string;
                        description?: string;
                        version?: string;
                        stats?: { downloads?: number };
                    }) => ({
                        slug: item.slug,
                        name: item.name || item.slug,
                        version: item.version || 'latest',
                        description: this.extractChineseDescription(item.description || ''),
                        downloads: item.stats?.downloads || 0,
                    }));
                }
            } catch (err) {
                console.error('Failed to read local index:', err);
            }
        }

        // 回退到 API 搜索
        try {
            const args = ['search', '', '--json'];
            args.push('--search-limit', String(limit));

            const output = await this.runCommand(args);
            if (!output) return [];

            const data = JSON.parse(output);
            if (data.results && Array.isArray(data.results)) {
                return data.results.map((item: {
                    slug: string;
                    name?: string;
                    description?: string;
                    version?: string;
                }) => ({
                    slug: item.slug,
                    name: item.name || item.slug,
                    version: item.version || 'latest',
                    description: this.extractChineseDescription(item.description || ''),
                }));
            }

            return [];
        } catch (error) {
            console.error('SkillHub explore error:', error);
            throw error;
        }
    }

    /**
     * Install a skill
     */
    async install(params: ClawHubInstallParams): Promise<void> {
        const args = ['install', params.slug];

        // SkillHub 使用 --force 而非 --version
        if (params.force) {
            args.push('--force');
        }

        await this.runCommand(args);
    }

    /**
     * Uninstall a skill
     */
    async uninstall(params: ClawHubUninstallParams): Promise<void> {
        const fsPromises = fs.promises;

        // 1. Delete the skill directory
        const skillDir = path.join(this.workDir, 'skills', params.slug);
        if (fs.existsSync(skillDir)) {
            console.log(`Deleting skill directory: ${skillDir}`);
            await fsPromises.rm(skillDir, { recursive: true, force: true });
        }

        // 2. Remove from lock.json
        const lockFile = path.join(this.workDir, '.clawhub', 'lock.json');
        if (fs.existsSync(lockFile)) {
            try {
                const lockData = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
                if (lockData.skills && lockData.skills[params.slug]) {
                    console.log(`Removing ${params.slug} from lock.json`);
                    delete lockData.skills[params.slug];
                    await fsPromises.writeFile(lockFile, JSON.stringify(lockData, null, 2));
                }
            } catch (err) {
                console.error('Failed to update ClawHub lock file:', err);
            }
        }
    }

    /**
     * List installed skills by scanning the skills directory
     */
    async listInstalled(): Promise<ClawHubInstalledSkillResult[]> {
        const skillsDir = path.join(this.workDir, 'skills');
        const results: ClawHubInstalledSkillResult[] = [];

        if (!fs.existsSync(skillsDir)) {
            return results;
        }

        try {
            const entries = fs.readdirSync(skillsDir, { withFileTypes: true });

            for (const entry of entries) {
                if (!entry.isDirectory()) continue;

                const slug = entry.name;
                const skillDir = path.join(skillsDir, slug);
                const skillManifest = path.join(skillDir, 'SKILL.md');

                // 检查是否有 SKILL.md 文件（技能的标志）
                if (fs.existsSync(skillManifest)) {
                    // 尝试从 SKILL.md 读取版本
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
            console.error('Failed to list installed skills:', error);
            return results;
        }
    }

    private resolveSkillDir(skillKeyOrSlug: string, fallbackSlug?: string, preferredBaseDir?: string): string | null {
        const candidates = [skillKeyOrSlug, fallbackSlug]
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map(v => v.trim());
        const uniqueCandidates = [...new Set(candidates)];
        if (preferredBaseDir && preferredBaseDir.trim() && fs.existsSync(preferredBaseDir.trim())) {
            return preferredBaseDir.trim();
        }
        const directSkillDir = uniqueCandidates
            .map((id) => path.join(this.workDir, 'skills', id))
            .find((dir) => fs.existsSync(dir));
        return directSkillDir || this.resolveSkillDirByManifestName(uniqueCandidates);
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
            // Open file with default application
            await shell.openPath(targetFile);
            return true;
        } catch (error) {
            console.error('Failed to open skill readme:', error);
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
