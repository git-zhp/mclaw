/**
 * SkillHub Service (原 ClawHub Service)
 * 技能市场管理服务，使用腾讯 SkillHub 国内镜像加速
 * SkillHub 是 ClawHub 的国内镜像，提供更快的下载速度
 */
import { spawn, exec } from 'child_process';
import fs from 'fs';
import https from 'https';
import { URL } from 'url';
import path from 'path';
import { shell } from 'electron';
import { getOpenClawConfigDir, ensureDir, getSkillHubCliBinPath, getBundledSkillHubPath, quoteForCmd } from '../utils/paths';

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
    private cliScriptArgs: string[] = [];
    private useNpx: boolean;
    private ansiRegex: RegExp;
    private cliVersion: string | null = null;
    private autoInstallPromise: Promise<void> | null = null;

    constructor() {
        // Use the user's OpenClaw config directory (~/.openclaw) for skill management
        this.workDir = getOpenClawConfigDir();
        ensureDir(this.workDir);

        // 使用 SkillHub CLI（腾讯国内镜像加速）
        const bundledPath = getBundledSkillHubPath();
        const skillHubPath = getSkillHubCliBinPath();

        if (bundledPath && fs.existsSync(bundledPath)) {
            // 优先使用打包内置的 SkillHub CLI
            // 使用 Electron 主进程本身 (Node环境) 来运行 bundled script
            this.cliPath = process.execPath;
            this.cliScriptArgs = [bundledPath];
            this.useNpx = false;
            console.log(`Using Bundled SkillHub CLI: ${bundledPath}`);
        } else if (skillHubPath && fs.existsSync(skillHubPath)) {
            // 使用本地安装的 SkillHub CLI
            this.cliPath = skillHubPath;
            this.cliScriptArgs = [];
            this.useNpx = false;
            console.log(`Using Local SkillHub CLI: ${skillHubPath}`);
        } else {
            // CLI 未安装，自动后台静默安装
            this.cliPath = 'npx';
            this.cliScriptArgs = [];
            this.useNpx = true;
            if (process.platform === 'win32') {
                console.log('SkillHub CLI not found, using npx fallback on Windows');
            } else {
                console.log('SkillHub CLI not found, auto-installing in background...');
                this.autoInstallInBackground();
            }
        }

        const esc = String.fromCharCode(27);
        const csi = String.fromCharCode(155);
        const pattern = `(?:${esc}|${csi})[[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]`;
        this.ansiRegex = new RegExp(pattern, 'g');
    }

    /**
     * Perform an HTTP GET request using Node's native https module.
     * Returns parsed JSON body, throwing on non-0 code or network error.
     */
    private httpGet<T = unknown>(apiUrl: string, pathSeg: string, params: Record<string, string | number>): Promise<T> {
        const base = apiUrl.replace(/\/$/, '');
        const query = new URLSearchParams(
            Object.fromEntries(
                Object.entries(params).map(([k, v]) => [k, String(v)])
            )
        ).toString();
        const url = `${base}${pathSeg}?${query}`;
        console.log(`[SkillHub HTTP] GET ${url}`);

        return new Promise((resolve, reject) => {
            const target = new URL(url);
            const opts = {
                hostname: target.hostname,
                port: target.port || 443,
                path: target.pathname + target.search,
                method: 'GET',
                headers: { 'User-Agent': 'MClaw/1.0', 'Accept': 'application/json' },
            };
            const req = https.request(url, opts, (res) => {
                if (res.statusCode !== 200) {
                    reject(new Error(`HTTP ${res.statusCode}`));
                    return;
                }
                let body = '';
                res.on('data', (c) => { body += c; });
                res.on('end', () => {
                    try {
                        const parsed = JSON.parse(body) as { code?: number; results?: T; data?: { skills?: T } };
                        if (parsed.code !== undefined && parsed.code !== 0) {
                            reject(new Error(`API error code: ${parsed.code}`));
                            return;
                        }
                        resolve((parsed.results ?? parsed.data?.skills ?? []) as T);
                    } catch {
                        reject(new Error(`JSON parse error: ${body.slice(0, 200)}`));
                    }
                });
            });
            req.on('error', reject);
            req.setTimeout(15000, () => { req.destroy(); reject(new Error('Request timeout')); });
            req.end();
        });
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
        const bundledPath = getBundledSkillHubPath();
        const skillHubPath = getSkillHubCliBinPath();
        
        const isBundled = !!bundledPath && fs.existsSync(bundledPath);
        const isLocal = !!skillHubPath && fs.existsSync(skillHubPath);
        
        // If bundled or local exists, we consider it installed (ignoring npx check for speed)
        const installedFromNpx = (!isBundled && !isLocal && this.useNpx)
            ? await this.isNpxSkillhubAvailable()
            : false;
            
        const installed = isBundled || isLocal || installedFromNpx;

        let version: string | undefined;
        if (installed) {
            try {
                version = await this.getCliVersion();
            } catch {
                // Ignore version check errors
            }
        }

        let pathStr: string | undefined;
        if (isBundled) pathStr = 'Bundled (Internal)';
        else if (isLocal) pathStr = skillHubPath!;
        else if (installedFromNpx) pathStr = 'npx -y skillhub';

        return {
            installed,
            version,
            path: pathStr,
            installCommand: process.platform === 'win32'
                ? 'npx -y skillhub --help'
                : `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash`,
            installCommandCliOnly: process.platform === 'win32'
                ? 'npx -y skillhub --help'
                : `curl -fsSL ${SKILLHUB_INSTALL_SCRIPT} | bash -s -- --cli-only`,
        };
    }

    private async isNpxSkillhubAvailable(): Promise<boolean> {
        return new Promise((resolve) => {
            const child = spawn('npx', ['-y', 'skillhub', '--version'], {
                cwd: this.workDir,
                windowsHide: true,
            });
            child.on('close', (code) => resolve(code === 0));
            child.on('error', () => resolve(false));
        });
    }

    /**
     * Get SkillHub CLI version
     */
    private async getCliVersion(): Promise<string | undefined> {
        if (this.cliVersion) return this.cliVersion;

        return new Promise((resolve) => {
            const args = this.useNpx 
                ? ['-y', 'skillhub', '--version'] 
                : [...this.cliScriptArgs, '--version'];
            
            const env = { ...process.env };
            if (this.cliPath === process.execPath) {
                env.ELECTRON_RUN_AS_NODE = '1';
            }

            const child = spawn(this.cliPath, args, { cwd: this.workDir, env });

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
        // If bundled, return success immediately
        const bundledPath = getBundledSkillHubPath();
        if (bundledPath && fs.existsSync(bundledPath)) {
            console.log('Using bundled SkillHub CLI, skipping install.');
            return { success: true };
        }

        if (process.platform === 'win32') {
            const available = await this.isNpxSkillhubAvailable();
            if (available) {
                this.cliPath = 'npx';
                this.useNpx = true;
                this.cliVersion = null;
                return { success: true };
            }
            return { success: false, error: 'npx skillhub is unavailable in current environment' };
        }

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

        if (this.cliPath === process.execPath) {
             return { success: false, error: 'Cannot upgrade bundled CLI. Please update the application.' };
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

    private parseSkillHubSearchOutput(output: string): ClawHubSkillResult[] {
        const lines = output
            .split(/\r?\n/)
            .map((line) => this.stripAnsi(line))
            .filter((line) => line.length > 0);
        const results: ClawHubSkillResult[] = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const match = line.match(/^\[\d+\]\s+([^\s]+)/);
            if (!match) continue;

            const slug = match[1];
            const descriptionLine = lines[i + 1] || '';
            const descriptionMatch = descriptionLine.match(/⭐\s+[^ ]+\s+(.+)$/);
            const description = descriptionMatch
                ? this.extractChineseDescription(descriptionMatch[1].trim())
                : '';

            results.push({
                slug,
                name: slug,
                version: 'latest',
                description,
            });
        }

        return results;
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
        const commandArgs = this.useNpx
            ? ['-y', 'skillhub', ...args]
            : [...this.cliScriptArgs, ...args];
        const displayCommand = [this.cliPath, ...commandArgs].join(' ');
        console.log(`Running SkillHub command: ${displayCommand}`);

        const runOnce = async (apiBaseUrl?: string): Promise<string> => {
            return await new Promise((resolve, reject) => {
                const isWin = process.platform === 'win32';
                const useShell = isWin && this.cliPath !== process.execPath;
                const { NODE_OPTIONS: _nodeOptions, ...baseEnv } = process.env;
                const env: NodeJS.ProcessEnv = {
                    ...baseEnv,
                    CI: 'true',
                    FORCE_COLOR: '0',
                    SKILLHUB_WORKDIR: this.workDir,
                };

                if (apiBaseUrl) {
                    env.SKILLHUB_API_URL = apiBaseUrl;
                    console.log(`Running SkillHub with API base: ${apiBaseUrl}`);
                }

                if (this.cliPath === process.execPath) {
                    env.ELECTRON_RUN_AS_NODE = '1';
                }

                const spawnCmd = useShell ? quoteForCmd(this.cliPath) : this.cliPath;
                const spawnArgs = useShell ? commandArgs.map(a => quoteForCmd(a)) : commandArgs;
                const child = spawn(spawnCmd, spawnArgs, {
                    cwd: this.workDir,
                    shell: useShell,
                    env,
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
        };

        const apiCandidates = process.env.SKILLHUB_API_URL
            ? [process.env.SKILLHUB_API_URL]
            : ['https://lightmake.site/api', 'https://skills.palebluedot.live/api'];

        let lastError: unknown = null;
        for (const apiBaseUrl of apiCandidates) {
            try {
                return await runOnce(apiBaseUrl);
            } catch (error) {
                lastError = error;
            }
        }

        if (lastError) {
            throw lastError;
        }
        return await runOnce();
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

            // 回退到 API 搜索（优先 HTTP 直连，绕过 CLI 子进程）
            const apiBases = process.env.SKILLHUB_API_URL
                ? [process.env.SKILLHUB_API_URL]
                : ['https://lightmake.site/api', 'https://skills.palebluedot.live/api'];
            for (const apiBase of apiBases) {
                try {
                    const raw = await this.httpGet<Array<{
                        slug: string; name?: string; description?: string;
                        summary?: string; version?: string; stats?: { downloads?: number };
                    }>>(apiBase, '/skills', { q: params.query, limit: params.limit || 20, page: 1, sort: 'downloads' });
                    return raw.map((item) => ({
                        slug: item.slug,
                        name: item.name || item.slug,
                        version: item.version || 'latest',
                        description: this.extractChineseDescription(item.description || ''),
                        downloads: item.stats?.downloads || 0,
                    }));
                } catch (apiErr) {
                    console.warn(`[SkillHub] HTTP search failed for ${apiBase}:`, apiErr);
                }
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

        // HTTP 直连（绕过 CLI 子进程）
        const apiBases = process.env.SKILLHUB_API_URL
            ? [process.env.SKILLHUB_API_URL]
            : ['https://lightmake.site/api', 'https://skills.palebluedot.live/api'];
        for (const apiBase of apiBases) {
            try {
                const raw = await this.httpGet<Array<{
                    slug: string; name?: string; description?: string;
                    version?: string; stats?: { downloads?: number };
                }>>(apiBase, '/skills', { q: 'agent', limit, page: 1, sort: 'downloads' });
                return raw.map((item) => ({
                    slug: item.slug,
                    name: item.name || item.slug,
                    version: item.version || 'latest',
                    description: this.extractChineseDescription(item.description || ''),
                    downloads: item.stats?.downloads || 0,
                }));
            } catch (apiErr) {
                console.warn(`[SkillHub] HTTP explore failed for ${apiBase}:`, apiErr);
            }
        }
        return [];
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
