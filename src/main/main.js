const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const https = require('https');
const { pipeline } = require('stream/promises');
const { createWriteStream } = require('fs');
const { createClient } = require('@supabase/supabase-js');
const { autoUpdater } = require('electron-updater');
const WebSocket = require('ws');
const http = require('http');
const crypto = require('crypto');

// Chave publishable: pode estar no aplicativo quando o RLS estiver configurado.
// Nunca coloque aqui a Secret key/service_role.
const SUPABASE_URL = 'https://wnljexozjqoellagscwb.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Y7O2kWhRhPs9fWf4jEHN0w_-SrS36j3';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
    realtime: { transport: WebSocket }
});
let supabaseUser = null;
let supabaseWorkspaceId = null;
let mainWindow = null;
let mobileServer = null;
let mobilePairCode = null;
let mobilePairExpiresAt = 0;
const mobileTokenHashes = new Map();
const MOBILE_TRUST_DAYS = 30;
const MOBILE_PORT = 3219;
const MOBILE_TRUST_FILE = path.join(app.getPath('userData'), 'mobile-trusted-devices.json');
const MOBILE_ROOT = path.join(__dirname, '..', 'mobile');


// ============================================
// SUIT TECH AI — provisionamento local automático do Ollama
// O runtime é baixado do canal oficial, a assinatura Authenticode é validada
// e o modelo é baixado uma única vez. O servidor permanece em 127.0.0.1.
// ============================================
const SUIT_FINANCE_OLLAMA_URL = 'http://127.0.0.1:11434/api/chat';
const SUIT_OLLAMA_BASE = 'http://127.0.0.1:11434';
const SUIT_FINANCE_MODEL = 'qwen2.5:7b';
const OLLAMA_SETUP_URL = 'https://ollama.com/download/OllamaSetup.exe';
let ollamaSetupPromise = null;
let ollamaModelPromise = null;
let ollamaState = { phase: 'checking', message: 'Verificando a inteligência artificial local…', progress: null, error: null };

function setOllamaState(phase, message, progress = null, error = null) {
    ollamaState = { phase, message, progress, error };
}
function powershell(command, args = []) {
    return new Promise((resolve, reject) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command, ...args], { windowsHide: true, timeout: 120000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => error ? reject(new Error(String(stderr || error.message).trim())) : resolve(String(stdout || '').trim())));
}
function baixarHttps(url, destino, redirects = 0) {
    return new Promise((resolve, reject) => {
        if (redirects > 5) return reject(new Error('Muitos redirecionamentos ao baixar o Ollama.'));
        const request = https.get(url, { headers: { 'User-Agent': 'SUIT-TECH-AI-Setup' } }, response => {
            if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
                response.resume(); return resolve(baixarHttps(new URL(response.headers.location, url).toString(), destino, redirects + 1));
            }
            if (response.statusCode !== 200) { response.resume(); return reject(new Error(`Download do Ollama falhou (HTTP ${response.statusCode}).`)); }
            const file = createWriteStream(destino);
            pipeline(response, file).then(resolve).catch(reject);
        });
        request.setTimeout(120000, () => request.destroy(new Error('Tempo limite ao baixar o instalador do Ollama.')));
        request.on('error', reject);
    });
}
function execFileAsync(file, args, options = {}) {
    return new Promise((resolve, reject) => execFile(file, args, { windowsHide: true, timeout: 15 * 60 * 1000, ...options }, (error, stdout, stderr) => error ? reject(new Error(String(stderr || error.message).trim())) : resolve(String(stdout || '').trim())));
}
async function localizarOllama() {
    const base = process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local');
    const candidatos = [
        path.join(base, 'Programs', 'Ollama', 'ollama.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Ollama', 'ollama.exe'),
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Ollama', 'ollama.exe')
    ];
    for (const candidato of candidatos) if (fs.existsSync(candidato)) return candidato;
    if (process.platform === 'win32') {
        try { const achado = await execFileAsync('where.exe', ['ollama.exe'], { timeout: 10000 }); const primeiro = achado.split(/\r?\n/).find(Boolean); if (primeiro && fs.existsSync(primeiro)) return primeiro; } catch (_) {}
    }
    return null;
}
async function ollamaOnline(timeoutMs = 1800) {
    try { const r = await fetch(`${SUIT_OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) }); return r.ok; } catch (_) { return false; }
}
async function aguardarOllama(limiteMs = 45000) {
    const fim = Date.now() + limiteMs;
    while (Date.now() < fim) { if (await ollamaOnline()) return true; await new Promise(resolve => setTimeout(resolve, 1000)); }
    return false;
}
async function instalarOllamaOficial() {
    if (process.platform !== 'win32') throw new Error('A instalação automática do Ollama está configurada para Windows.');
    const pasta = path.join(app.getPath('temp'), 'suit-tech-ollama');
    fs.mkdirSync(pasta, { recursive: true });
    const instalador = path.join(pasta, 'OllamaSetup.exe');
    setOllamaState('downloading-runtime', 'Baixando o Ollama oficial…');
    await baixarHttps(OLLAMA_SETUP_URL, instalador);
    setOllamaState('verifying-runtime', 'Verificando a assinatura digital do instalador…');
    // Não executa binário baixado sem assinatura válida do fornecedor Ollama.
    const verify = '$s=Get-AuthenticodeSignature -LiteralPath $args[0]; if ($s.Status -ne "Valid" -or $s.SignerCertificate.Subject -notmatch "(^|, )O=Ollama Inc\.(,|$)") { exit 21 }; Write-Output $s.SignerCertificate.Subject';
    await powershell(verify, [instalador]);
    setOllamaState('installing-runtime', 'Instalando o Ollama em segundo plano…');
    await execFileAsync(instalador, ['/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES'], { timeout: 20 * 60 * 1000 });
    try { fs.unlinkSync(instalador); } catch (_) {}
}
async function iniciarServidorOllama() {
    if (await ollamaOnline()) return true;
    const executable = await localizarOllama();
    if (!executable) {
        if (process.platform !== 'win32') throw new Error('Ollama não encontrado. A instalação automática está disponível no Windows.');
        await instalarOllamaOficial();
    }
    if (await ollamaOnline()) return true;
    const exe = await localizarOllama();
    if (!exe) throw new Error('O instalador terminou, mas não encontrei o executável do Ollama.');
    setOllamaState('starting-runtime', 'Iniciando o serviço local do Ollama…');
    // O servidor é filho destacado e não abre janela de terminal.
    const child = spawn(exe, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', error => console.warn('[SUIT TECH AI] Não foi possível iniciar o Ollama:', error.message));
    child.unref();
    if (!(await aguardarOllama(60000))) throw new Error('O Ollama foi instalado, mas o serviço local não iniciou. Reinicie o SUIT TECH e tente novamente.');
    return true;
}
async function garantirModeloOllama() {
    const r = await fetch(`${SUIT_OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('Não foi possível consultar os modelos instalados.');
    const data = await r.json();
    const models = Array.isArray(data.models) ? data.models.map(x => x.name) : [];
    if (models.some(name => name === SUIT_FINANCE_MODEL || name.startsWith(SUIT_FINANCE_MODEL + ':'))) return true;
    if (ollamaModelPromise) return ollamaModelPromise;
    ollamaModelPromise = (async () => {
        setOllamaState('downloading-model', `Baixando o modelo avançado ${SUIT_FINANCE_MODEL}. Isso pode levar algum tempo…`, 0);
        const response = await fetch(`${SUIT_OLLAMA_BASE}/api/pull`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: SUIT_FINANCE_MODEL, stream: true })
        });
        if (!response.ok || !response.body) throw new Error(`Não foi possível baixar o modelo (${response.status}).`);
        const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const linhas = buffer.split('\n'); buffer = linhas.pop() || '';
            for (const linha of linhas) if (linha.trim()) {
                let item; try { item = JSON.parse(linha); } catch (_) { continue; }
                if (item.error) throw new Error(item.error);
                const pct = item.total ? Math.max(0, Math.min(100, Math.round((item.completed || 0) / item.total * 100))) : null;
                setOllamaState('downloading-model', item.status || `Baixando ${SUIT_FINANCE_MODEL}…`, pct);
            }
        }
        setOllamaState('ready', `SUIT TECH AI pronta • ${SUIT_FINANCE_MODEL}`, 100);
        return true;
    })().catch(error => { setOllamaState('error', 'Não foi possível preparar o modelo de IA.', null, error.message); throw error; }).finally(() => { ollamaModelPromise = null; });
    return ollamaModelPromise;
}
async function prepararOllamaLocal() {
    if (process.platform !== 'win32') return;
    if (ollamaSetupPromise) return ollamaSetupPromise;
    ollamaSetupPromise = (async () => {
        try {
            await iniciarServidorOllama();
            await garantirModeloOllama();
            setOllamaState('ready', `SUIT TECH AI pronta • ${SUIT_FINANCE_MODEL}`, 100);
        } catch (error) {
            setOllamaState('error', 'A preparação automática da IA não foi concluída.', null, error.message);
            console.error('[SUIT TECH AI]', error.message);
        }
    })().finally(() => { ollamaSetupPromise = null; });
    return ollamaSetupPromise;
}

ipcMain.handle('suit-finance-ai-status', async () => {
    const online = await ollamaOnline();
    if (!online && process.platform === 'win32') void prepararOllamaLocal();
    let modelInstalled = false;
    if (online) {
        try { const r = await fetch(`${SUIT_OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(2500) }); const p = await r.json(); modelInstalled = Array.isArray(p.models) && p.models.some(x => x.name === SUIT_FINANCE_MODEL || x.name.startsWith(SUIT_FINANCE_MODEL + ':')); } catch (_) {}
        if (!modelInstalled) void prepararOllamaLocal();
    }
    return { online, model: SUIT_FINANCE_MODEL, modelInstalled, phase: ollamaState.phase, message: ollamaState.message, progress: ollamaState.progress, error: ollamaState.error };
});

ipcMain.handle('suit-finance-ai-interpret', async (event, message) => {
    try {
        if (typeof message !== 'string' || !message.trim() || message.length > 1200) return { sucesso: false, erro: 'Mensagem vazia ou muito longa (limite de 1.200 caracteres).' };
        if (!(await ollamaOnline())) await iniciarServidorOllama();
        const systemPrompt = `Você é o interpretador do SUIT FINANCE AI, assistente financeiro brasileiro. Sua função é APENAS transformar a mensagem em dados estruturados. Não invente valores, datas, contas ou categorias. Responda somente JSON válido, sem markdown, com estas chaves: intent (expense|income|question|unknown), description (string), amount (number ou null), category (string), scope (business|personal|unknown), date (YYYY-MM-DD ou null), paid (boolean ou null), question (string). Regras: valores em reais devem ser números decimais; se não houver valor, amount=null; se não ficar claro se é entrada ou despesa, intent=unknown; se não ficar claro se é pessoal ou empresarial, scope=unknown; use a data de hoje somente quando a mensagem indicar hoje/agora ou não indicar data e for um lançamento; hoje é ${new Date().toISOString().slice(0,10)}. Despesas da loja são business; alimentação/lazer/casa pessoal são personal, mas não presuma quando houver ambiguidade. Perguntas sobre saldo, gastos, faturamento ou relatórios são intent=question. Nunca confirme que algo foi salvo.`;
        const response = await fetch(SUIT_FINANCE_OLLAMA_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: SUIT_FINANCE_MODEL, stream: false, format: 'json', messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: message.trim() }], options: { temperature: 0.1, num_predict: 320 } }), signal: AbortSignal.timeout(120000) });
        if (!response.ok) throw new Error(`Ollama retornou HTTP ${response.status}.`);
        const payload = await response.json(); const content = payload?.message?.content;
        if (!content) throw new Error('A IA não retornou uma interpretação.');
        let parsed; try { parsed = JSON.parse(content); } catch (_) { throw new Error('A resposta da IA não veio em formato válido. Tente reformular a mensagem.'); }
        if (!['expense', 'income', 'question', 'unknown'].includes(parsed.intent)) parsed.intent = 'unknown';
        if (parsed.amount !== null && parsed.amount !== undefined) { const amount = Number(parsed.amount); parsed.amount = Number.isFinite(amount) && amount > 0 && amount <= 100000000 ? Math.round(amount * 100) / 100 : null; } else parsed.amount = null;
        if (!['business', 'personal'].includes(parsed.scope)) parsed.scope = 'unknown';
        if (typeof parsed.description !== 'string') parsed.description = ''; if (typeof parsed.category !== 'string') parsed.category = ''; if (typeof parsed.question !== 'string') parsed.question = '';
        if (typeof parsed.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) parsed.date = null;
        if (typeof parsed.paid !== 'boolean') parsed.paid = true;
        return { sucesso: true, interpretacao: parsed };
    } catch (error) {
        const indisponivel = /fetch failed|ECONNREFUSED|timed out|aborted/i.test(error.message);
        return { sucesso: false, erro: indisponivel ? 'O serviço local de IA ainda está sendo preparado. Aguarde alguns instantes e tente novamente.' : error.message };
    }
});

// ============================================
// SUIT TECH MOBILE — gateway privado via Tailscale Serve
// O servidor escuta SOMENTE em 127.0.0.1. Nunca expõe Ollama ou chave Supabase.
// ============================================
function gerarCodigoPareamento() {
    mobilePairCode = String(crypto.randomInt(100000, 1000000));
    mobilePairExpiresAt = Date.now() + 10 * 60 * 1000;
}
function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function enviarJson(res, status, body) {
    const raw = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(raw);
}
function lerJson(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 16384) { reject(new Error('Requisição muito grande.')); req.destroy(); } });
        req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (_) { reject(new Error('JSON inválido.')); } });
        req.on('error', reject);
    });
}
function carregarDispositivosConfiaveis() {
    try {
        if (!fs.existsSync(MOBILE_TRUST_FILE)) return;
        const registros = JSON.parse(fs.readFileSync(MOBILE_TRUST_FILE, 'utf8'));
        const agora = Date.now();
        for (const item of Array.isArray(registros) ? registros : []) {
            if (item && typeof item.hash === 'string' && Number(item.expiraEm) > agora && item.userId && item.workspaceId) {
                mobileTokenHashes.set(item.hash, item);
            }
        }
    } catch (error) { console.error('[SUIT MOBILE] Não foi possível ler dispositivos confiáveis:', error.message); }
}
function salvarDispositivosConfiaveis() {
    try {
        const agora = Date.now();
        for (const [hash, item] of mobileTokenHashes) if (!item || item.expiraEm <= agora) mobileTokenHashes.delete(hash);
        fs.mkdirSync(path.dirname(MOBILE_TRUST_FILE), { recursive: true });
        const temporario = MOBILE_TRUST_FILE + '.tmp';
        fs.writeFileSync(temporario, JSON.stringify([...mobileTokenHashes.values()], null, 2), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(temporario, MOBILE_TRUST_FILE);
    } catch (error) { console.error('[SUIT MOBILE] Não foi possível salvar dispositivos confiáveis:', error.message); }
}
function mobileAutorizado(req) {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return null;
    const hash = hashToken(token);
    const dispositivo = mobileTokenHashes.get(hash);
    if (!dispositivo || Date.now() > dispositivo.expiraEm || !supabaseUser || !supabaseWorkspaceId || dispositivo.userId !== supabaseUser.id || dispositivo.workspaceId !== supabaseWorkspaceId) {
        if (dispositivo && Date.now() > dispositivo.expiraEm) { mobileTokenHashes.delete(hash); salvarDispositivosConfiaveis(); }
        return null;
    }
    return dispositivo;
}
function servirArquivoMobile(req, res, pathname) {
    const mapa = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/manifest.webmanifest': 'manifest.webmanifest', '/sw.js': 'sw.js', '/icon.svg': 'icon.svg' };
    const nome = mapa[pathname];
    if (!nome) return false;
    const arquivo = path.join(MOBILE_ROOT, nome);
    fs.readFile(arquivo, (erro, dados) => {
        if (erro) { res.writeHead(404); res.end('Não encontrado'); return; }
        const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
        res.writeHead(200, { 'Content-Type': tipos[path.extname(arquivo)] || 'application/octet-stream', 'Cache-Control': nome === 'sw.js' ? 'no-cache' : 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" });
        res.end(dados);
    });
    return true;
}
async function tratarMobile(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;
    if (req.method === 'GET' && servirArquivoMobile(req, res, pathname)) return;
    if (req.method === 'GET' && pathname === '/api/mobile/health') return enviarJson(res, 200, { sucesso: true, gateway: 'SUIT TECH Mobile' });
    if (req.method === 'POST' && pathname === '/api/mobile/pair') {
        const ip = req.socket.remoteAddress || 'local';
        const now = Date.now();
        const tentativas = mobilePairAttempts.get(ip) || { count: 0, until: now + 60000 };
        if (now > tentativas.until) { tentativas.count = 0; tentativas.until = now + 60000; }
        if (tentativas.count >= 5) return enviarJson(res, 429, { sucesso: false, erro: 'Muitas tentativas. Aguarde um minuto.' });
        tentativas.count++; mobilePairAttempts.set(ip, tentativas);
        const body = await lerJson(req);
        if (!mobilePairCode || Date.now() > mobilePairExpiresAt || String(body.codigo || '') !== mobilePairCode) return enviarJson(res, 401, { sucesso: false, erro: 'Código incorreto ou expirado. Gere outro código no computador.' });
        if (!supabaseUser || !supabaseWorkspaceId) return enviarJson(res, 503, { sucesso: false, erro: 'Faça login no SUIT-TECH do computador primeiro.' });
        const token = crypto.randomBytes(32).toString('base64url');
        // Compatibilidade: versões antigas do app mobile não enviavam deviceId.
        // Se o navegador enviar um ID ausente ou fora do formato, criamos um ID aleatório
        // no servidor para concluir o pareamento sem reduzir a segurança do token.
        const deviceIdRecebido = String(body.deviceId || '').trim();
        const deviceId = /^[a-zA-Z0-9_-]{12,80}$/.test(deviceIdRecebido)
            ? deviceIdRecebido
            : crypto.randomBytes(16).toString('hex');
        const deviceName = String(body.deviceName || 'Dispositivo móvel').slice(0, 100);
        // Um novo pareamento no mesmo celular substitui a autorização anterior desse aparelho.
        for (const [hash, item] of mobileTokenHashes) {
            if (item.deviceId === deviceId && item.userId === supabaseUser.id && item.workspaceId === supabaseWorkspaceId) mobileTokenHashes.delete(hash);
        }
        const expiraEm = Date.now() + MOBILE_TRUST_DAYS * 24 * 60 * 60 * 1000;
        mobileTokenHashes.set(hashToken(token), { hash: hashToken(token), deviceId, deviceName, userId: supabaseUser.id, workspaceId: supabaseWorkspaceId, criadoEm: Date.now(), expiraEm });
        while (mobileTokenHashes.size > 5) {
            const maisAntigo = [...mobileTokenHashes.entries()].sort((a,b) => a[1].criadoEm - b[1].criadoEm)[0];
            if (maisAntigo) mobileTokenHashes.delete(maisAntigo[0]); else break;
        }
        salvarDispositivosConfiaveis();
        mobilePairCode = null; mobilePairExpiresAt = 0;
        return enviarJson(res, 200, { sucesso: true, token, expiraEm, dispositivo: deviceName, usuario: supabaseUser.email || 'SUIT TECH' });
    }
    if (pathname.startsWith('/api/mobile/')) {
        const dispositivoAutorizado = mobileAutorizado(req);
        if (!dispositivoAutorizado) return enviarJson(res, 401, { sucesso: false, erro: 'Dispositivo não autorizado ou autorização expirada. Faça o pareamento novamente.' });
        if (!supabaseUser || !supabaseWorkspaceId) return enviarJson(res, 503, { sucesso: false, erro: 'O SUIT-TECH do computador está desconectado do Supabase.' });
        if (req.method === 'GET' && pathname === '/api/mobile/status') return enviarJson(res, 200, { sucesso: true, conectado: true, usuario: supabaseUser.email || '', expiraEm: dispositivoAutorizado.expiraEm, dispositivo: dispositivoAutorizado.deviceName });
        if (req.method === 'POST' && pathname === '/api/mobile/logout') {
            const token = String(req.headers.authorization || '').slice(7);
            mobileTokenHashes.delete(hashToken(token));
            salvarDispositivosConfiaveis();
            return enviarJson(res, 200, { sucesso: true });
        }
        // SUIT FINANCE AI no celular: interpretação local no computador e gravação somente após confirmação.
        if (req.method === 'POST' && pathname === '/api/mobile/finance/interpret') {
            const body = await lerJson(req);
            const mensagem = String(body.mensagem || '').trim();
            if (!mensagem || mensagem.length > 1200) return enviarJson(res, 400, { sucesso: false, erro: 'Digite uma mensagem de até 1.200 caracteres.' });
            try {
                const response = await fetch(SUIT_FINANCE_OLLAMA_URL, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        model: SUIT_FINANCE_MODEL, stream: false, format: 'json',
                        messages: [
                            { role: 'system', content: `Você é o interpretador do SUIT FINANCE AI, assistente financeiro brasileiro. Transforme a mensagem em JSON válido, sem markdown, com as chaves intent (expense|income|question|unknown), description (string), amount (number ou null), category (string), scope (business|personal|unknown), date (YYYY-MM-DD ou null), paid (boolean ou null), question (string). Não invente valores, datas ou categorias. Se não ficar claro se é entrada ou despesa, use unknown. Se não ficar claro se é pessoal ou empresarial, use unknown. Despesas da loja são business; alimentação/lazer/casa pessoal são personal, mas não presuma em caso de dúvida. Perguntas sobre saldo, gastos, faturamento ou relatórios são question. Hoje é ${new Date().toISOString().slice(0,10)}.` },
                            { role: 'user', content: mensagem }
                        ], options: { temperature: 0.1, num_predict: 260 }
                    }), signal: AbortSignal.timeout(180000)
                });
                if (!response.ok) throw new Error(`Ollama retornou HTTP ${response.status}.`);
                const payload = await response.json();
                const parsed = JSON.parse(payload?.message?.content || '{}');
                if (!['expense','income','question','unknown'].includes(parsed.intent)) parsed.intent = 'unknown';
                const amount = Number(parsed.amount);
                parsed.amount = Number.isFinite(amount) && amount > 0 && amount <= 100000000 ? Math.round(amount * 100) / 100 : null;
                if (!['business','personal'].includes(parsed.scope)) parsed.scope = 'unknown';
                if (typeof parsed.description !== 'string') parsed.description = '';
                if (typeof parsed.category !== 'string') parsed.category = '';
                if (typeof parsed.question !== 'string') parsed.question = '';
                if (typeof parsed.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) parsed.date = new Date().toISOString().slice(0,10);
                if (typeof parsed.paid !== 'boolean') parsed.paid = true;
                return enviarJson(res, 200, { sucesso: true, interpretacao: parsed, modelo: SUIT_FINANCE_MODEL });
            } catch (error) {
                const indisponivel = /fetch failed|ECONNREFUSED|timed out|aborted/i.test(error.message);
                return enviarJson(res, 503, { sucesso: false, erro: indisponivel ? 'A IA do computador está indisponível. Verifique se o O serviço local de IA está preparado e o modelo qwen2.5:7b está instalado.' : `Não consegui interpretar a mensagem: ${error.message}` });
            }
        }
        if (req.method === 'GET' && pathname === '/api/mobile/finance/summary') {
            const [saidas, entradas, pessoais] = await Promise.all([
                remoteBuscar('caixa_saida'), remoteBuscar('caixa_entrada'), remoteBuscar('finance_personal_transactions')
            ]);
            const now = new Date();
            const inicio = new Date(now.getFullYear(), now.getMonth(), 1);
            const fim = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            const dentro = item => {
                const raw = String(item.data || '');
                const d = /^\d{4}-\d{2}-\d{2}/.test(raw) ? new Date(raw.slice(0,10) + 'T00:00:00') : new Date(raw);
                return !isNaN(d) && d >= inicio && d <= fim;
            };
            const s = (saidas || []).filter(dentro), e = (entradas || []).filter(dentro), pe = (pessoais || []).filter(dentro);
            const soma = arr => arr.reduce((acc, item) => acc + Number(item.valor ?? item.venda ?? 0), 0);
            const saidasTotal = soma(s), entradasTotal = soma(e);
            const saidasEmpresariais = soma(s.filter(x => x.tipo_saida !== 'pessoal'));
            const saidasPessoais = soma(s.filter(x => x.tipo_saida === 'pessoal'));
            const entradasPessoais = soma(pe.filter(x => x.tipo === 'income'));
            return enviarJson(res, 200, { sucesso: true, periodo: `${inicio.toLocaleDateString('pt-BR')} a ${fim.toLocaleDateString('pt-BR')}`, totais: {
                entradasEmpresariais: entradasTotal, despesasEmpresariais: saidasEmpresariais, despesasPessoais: saidasPessoais,
                entradasPessoais, despesasTotais: saidasTotal, saldoOperacional: entradasTotal - saidasEmpresariais,
                quantidadeDespesas: s.length, quantidadeEntradas: e.length, quantidadePessoais: pe.length
            } });
        }
        if (req.method === 'POST' && pathname === '/api/mobile/finance/confirm') {
            const body = await lerJson(req);
            const descricao = String(body.description || '').trim().slice(0,140);
            const valor = Number(body.amount);
            const data = String(body.date || '');
            const intent = body.intent;
            const scope = body.scope;
            const categoria = String(body.category || '').trim().slice(0,70);
            const pago = body.paid === true;
            if (!descricao || !Number.isFinite(valor) || valor <= 0 || valor > 100000000 || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !['expense','income'].includes(intent) || !['business','personal'].includes(scope)) {
                return enviarJson(res, 400, { sucesso: false, erro: 'Revise descrição, valor, data, tipo e classificação antes de confirmar.' });
            }
            const id = `ai_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
            const valorSeguro = Math.round(valor * 100) / 100;
            let colecao, registro;
            if (intent === 'expense') {
                colecao = 'caixa_saida';
                registro = { _id:id, data, descricao, valor:valorSeguro, pago, status:pago?'pago':'pendente', tipo_saida:scope,
                    categoria:categoria || 'Outras despesas', forma_pagamento:'', fornecedor:'', observacao:'Lançamento criado pelo SUIT FINANCE AI Mobile',
                    rateio:'', conta_id:'', conta_nome:'', origem_lancamento:'suit_finance_ai_mobile' };
            } else if (scope === 'business') {
                colecao = 'caixa_entrada';
                registro = { _id:id, data, tipo:'servico', descricao, venda:valorSeguro, custo:0, lucro:valorSeguro, desconto:0, taxa:0,
                    valor_liquido:valorSeguro, categoria:categoria || 'Outras receitas', forma_pagamento:'', observacao:'Lançamento criado pelo SUIT FINANCE AI Mobile',
                    recorrente:false, status:pago?'confirmado':'pendente', tipo_entrada_financeira:'empresarial', origem_lancamento:'suit_finance_ai_mobile' };
            } else {
                colecao = 'finance_personal_transactions';
                registro = { _id:id, tipo:'income', data, descricao, valor:valorSeguro, categoria:categoria || 'Outras receitas',
                    status:pago?'recebido':'pendente', origem_lancamento:'suit_finance_ai_mobile' };
            }
            const salvo = await remoteSalvar(colecao, registro);
            if (!salvo) return enviarJson(res, 503, { sucesso:false, erro:'Não foi possível salvar no banco compartilhado.' });
            return enviarJson(res, 201, { sucesso:true, colecao, dados:salvo });
        }
        if (req.method === 'GET' && pathname === '/api/mobile/clientes') {
            const q = String(url.searchParams.get('q') || '').trim().toLocaleLowerCase('pt-BR').slice(0, 100);
            const clientes = await remoteBuscar('clientes');
            const filtrados = (clientes || []).filter(c => !q || [c.nome, c.telefone, c.email, c.cpf].some(v => String(v || '').toLocaleLowerCase('pt-BR').includes(q)));
            return enviarJson(res, 200, { sucesso: true, dados: filtrados.slice(0, 100) });
        }
        if (req.method === 'POST' && pathname === '/api/mobile/clientes') {
            const body = await lerJson(req);
            const cliente = {
                nome: String(body.nome || '').trim().slice(0, 120),
                telefone: String(body.telefone || '').trim().slice(0, 30),
                email: String(body.email || '').trim().slice(0, 120),
                cpf: String(body.cpf || '').trim().slice(0, 20),
                endereco: String(body.endereco || '').trim().slice(0, 200)
            };
            if (!cliente.nome || !cliente.telefone) return enviarJson(res, 400, { sucesso: false, erro: 'Nome e telefone são obrigatórios.' });
            const existentes = await remoteBuscar('clientes');
            const cpf = cliente.cpf.replace(/\D/g, '');
            if (cpf && (existentes || []).some(c => String(c.cpf || '').replace(/\D/g, '') === cpf)) return enviarJson(res, 409, { sucesso: false, erro: 'Já existe um cliente com este CPF.' });
            cliente._id = 'cli_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
            cliente.data_cadastro = new Date().toISOString();
            const salvo = await remoteSalvar('clientes', cliente);
            return enviarJson(res, 201, { sucesso: true, dados: salvo });
        }
        if (req.method === 'POST' && pathname === '/api/mobile/orcamentos') {
            const body = await lerJson(req);
            const clienteId = String(body.clienteId || '').slice(0, 100);
            const clientes = await remoteBuscar('clientes') || [];
            const cliente = clientes.find(c => String(c._id) === clienteId);
            if (!cliente) return enviarJson(res, 400, { sucesso: false, erro: 'Selecione um cliente cadastrado antes de salvar o orçamento.' });
            const aparelho = String(body.aparelho || '').trim().slice(0, 60);
            const maoObra = Number(body.mao_obra);
            const extras = Number(body.extras || 0);
            if (!aparelho || !Number.isFinite(maoObra) || maoObra < 0 || !Number.isFinite(extras) || extras < 0) {
                return enviarJson(res, 400, { sucesso: false, erro: 'Informe o aparelho, a mão de obra e custos extras válidos.' });
            }
            const agora = new Date().toISOString();
            const orcamento = {
                _id: 'orc_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
                cliente: cliente.nome, clienteId: cliente._id, telefone: cliente.telefone || '', email: cliente.email || '',
                cpf: cliente.cpf || '', endereco: cliente.endereco || '', aparelho,
                marca: String(body.marca || '').trim().slice(0, 80), modelo: String(body.modelo || '').trim().slice(0, 100),
                serie: String(body.serie || '').trim().slice(0, 100), cor: String(body.cor || '').trim().slice(0, 50),
                status: 'pendente', pagamento: 'nao_pago', mao_obra: Math.round(maoObra * 100) / 100,
                pecas: 0, custo_pecas_manual: false, extras: Math.round(extras * 100) / 100,
                valor: Math.round((maoObra + extras) * 100) / 100, lucro: Math.round((maoObra) * 100) / 100,
                defeito: String(body.defeito || '').trim().slice(0, 1500),
                servico: String(body.servico || '').trim().slice(0, 1500), diagnostico: String(body.diagnostico || '').trim().slice(0, 1500),
                marcasUso: String(body.marcasUso || '').trim().slice(0, 1000), pecas_usadas: [], pecas_baixadas: false,
                assinatura: null, data: agora, os: 'OS-' + Date.now().toString().slice(-4),
                historico_status: [{ de: null, para: 'pendente', em: agora, usuario: 'SUIT TECH Mobile' }],
                origem: 'mobile'
            };
            const salvo = await remoteSalvar('vendas', orcamento);
            return enviarJson(res, 201, { sucesso: true, dados: salvo });
        }
        if (req.method === 'PUT' && pathname.startsWith('/api/mobile/clientes/')) {
            const id = decodeURIComponent(pathname.slice('/api/mobile/clientes/'.length));
            if (!id || id.length > 100) return enviarJson(res, 400, { sucesso: false, erro: 'Identificador inválido.' });
            const body = await lerJson(req);
            const atual = (await remoteBuscar('clientes')).find(c => String(c._id) === id);
            if (!atual) return enviarJson(res, 404, { sucesso: false, erro: 'Cliente não encontrado.' });
            const atualizado = { ...atual,
                nome: String(body.nome ?? atual.nome).trim().slice(0, 120),
                telefone: String(body.telefone ?? atual.telefone).trim().slice(0, 30),
                email: String(body.email ?? atual.email).trim().slice(0, 120),
                cpf: String(body.cpf ?? atual.cpf).trim().slice(0, 20),
                endereco: String(body.endereco ?? atual.endereco).trim().slice(0, 200)
            };
            if (!atualizado.nome || !atualizado.telefone) return enviarJson(res, 400, { sucesso: false, erro: 'Nome e telefone são obrigatórios.' });
            const salvo = await remoteAtualizar('clientes', id, atualizado);
            return enviarJson(res, 200, { sucesso: true, dados: salvo });
        }
    }
    return enviarJson(res, 404, { sucesso: false, erro: 'Rota não encontrada.' });
}
const mobilePairAttempts = new Map();
function iniciarGatewayMobile() {
    if (mobileServer) return;
    carregarDispositivosConfiaveis();
    gerarCodigoPareamento();
    mobileServer = http.createServer((req, res) => {
        Promise.resolve(tratarMobile(req, res)).catch(error => {
            console.error('[SUIT MOBILE]', error);
            if (!res.headersSent) enviarJson(res, 500, { sucesso: false, erro: 'Falha ao processar solicitação.' });
            else res.destroy();
        });
    });
    mobileServer.on('error', error => console.error('[SUIT MOBILE] Gateway:', error.message));
    mobileServer.listen(MOBILE_PORT, '127.0.0.1');
}
function pararGatewayMobile() {
    if (mobileServer) { mobileServer.close(); mobileServer = null; }
    mobilePairCode = null; mobilePairExpiresAt = 0; mobilePairAttempts.clear();
}
ipcMain.handle('mobile-gateway-status', async () => ({
    ativo: !!mobileServer && mobileServer.listening,
    autenticado: !!supabaseUser && !!supabaseWorkspaceId,
    codigo: mobilePairCode && Date.now() < mobilePairExpiresAt ? mobilePairCode : null,
    expiraEm: mobilePairExpiresAt,
    porta: MOBILE_PORT
}));
ipcMain.handle('mobile-gateway-novo-codigo', async () => {
    if (!supabaseUser || !supabaseWorkspaceId) return { sucesso: false, erro: 'Entre no SUIT-TECH e conecte ao Supabase primeiro.' };
    if (!mobileServer || !mobileServer.listening) iniciarGatewayMobile();
    gerarCodigoPareamento();
    return { sucesso: true, codigo: mobilePairCode, expiraEm: mobilePairExpiresAt };
});


// O último estado fica guardado no processo principal para que a tela de
// Ferramentas consiga recuperar o resultado mesmo se a checagem ocorrer antes
// de o usuário abrir essa página.
let estadoAtualizacao = { status: 'inicializando', versaoAtual: app.getVersion(), versaoNova: null, mensagem: '' };

function enviarStatusAtualizacao(status, dados = {}) {
    estadoAtualizacao = { ...estadoAtualizacao, status, ...dados, atualizadoEm: new Date().toISOString() };
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('atualizacao-status', estadoAtualizacao);
}

function configurarAtualizador() {
    autoUpdater.autoDownload = false; // o usuário escolhe quando baixar
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.on('checking-for-update', () => enviarStatusAtualizacao('verificando'));
    autoUpdater.on('update-available', info => enviarStatusAtualizacao('disponivel', { versao: info.version, versaoNova: info.version }));
    autoUpdater.on('update-not-available', info => enviarStatusAtualizacao('atualizado', { versao: info.version, versaoNova: null }));
    autoUpdater.on('download-progress', progress => enviarStatusAtualizacao('baixando', { percentual: Math.round(progress.percent), velocidade: progress.bytesPerSecond }));
    autoUpdater.on('update-downloaded', info => enviarStatusAtualizacao('baixado', { versao: info.version, versaoNova: info.version }));
    autoUpdater.on('error', error => enviarStatusAtualizacao('erro', { mensagem: error.message || 'Falha ao consultar o servidor de atualizações.' }));
}

ipcMain.handle('atualizacao-info', async () => ({
    versaoAtual: app.getVersion(),
    empacotado: app.isPackaged,
    estado: estadoAtualizacao
}));
ipcMain.handle('atualizacao-verificar', async () => {
    if (!app.isPackaged) return { sucesso: false, ambiente: 'desenvolvimento', versaoAtual: app.getVersion(), mensagem: 'Atualizações só funcionam na versão instalada pelo instalador.' };
    try {
        const resultado = await autoUpdater.checkForUpdates();
        return { sucesso: true, versaoAtual: app.getVersion(), versaoNova: estadoAtualizacao.status === 'disponivel' ? (estadoAtualizacao.versaoNova || resultado?.updateInfo?.version || null) : null, estado: estadoAtualizacao };
    } catch (error) {
        enviarStatusAtualizacao('erro', { mensagem: error.message });
        return { sucesso: false, versaoAtual: app.getVersion(), erro: error.message };
    }
});
ipcMain.handle('atualizacao-baixar', async () => {
    if (!app.isPackaged) return { sucesso: false, erro: 'Instale a versão Windows para baixar atualizações.' };
    if (estadoAtualizacao.status !== 'disponivel') return { sucesso: false, erro: 'Não há uma atualização disponível para baixar. Verifique novamente.' };
    try { await autoUpdater.downloadUpdate(); return { sucesso: true }; }
    catch (error) { enviarStatusAtualizacao('erro', { mensagem: error.message }); return { sucesso: false, erro: error.message }; }
});
ipcMain.handle('atualizacao-instalar', async () => {
    if (!app.isPackaged) return { sucesso: false, erro: 'Instalação disponível apenas na versão instalada.' };
    if (estadoAtualizacao.status !== 'baixado') return { sucesso: false, erro: 'O download ainda não foi concluído.' };
    autoUpdater.quitAndInstall(false, true);
    return { sucesso: true };
});


function remoteRecord(row) {
    const dados = row && row.data && typeof row.data === 'object' ? { ...row.data } : {};
    if (!dados._id) dados._id = row.legacy_id;
    return dados;
}

async function getWorkspaceForUser(userId) {
    const { data, error } = await supabase
        .from('workspace_members')
        .select('workspace_id,role')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Usuário sem workspace vinculado no Supabase.');
    return { id: data.workspace_id, role: data.role || 'user' };
}

async function remoteBuscar(colecao) {
    if (!supabaseUser || !supabaseWorkspaceId) return null;
    const { data, error } = await supabase
        .from('records')
        .select('legacy_id,data')
        .eq('workspace_id', supabaseWorkspaceId)
        .eq('collection', colecao)
        .order('created_at', { ascending: true });
    if (error) throw error;
    return (data || []).map(remoteRecord);
}

async function remoteSalvar(colecao, dados) {
    if (!supabaseUser || !supabaseWorkspaceId) return null;
    const lista = Array.isArray(dados) ? dados : [dados];
    const linhas = lista.map(item => {
        const registro = { ...(item || {}) };
        if (!registro._id) registro._id = 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        if (!registro.data_criacao) registro.data_criacao = new Date().toISOString();
        return {
            workspace_id: supabaseWorkspaceId,
            collection: colecao,
            legacy_id: String(registro._id),
            data: registro,
            created_by: supabaseUser.id
        };
    });
    const { data, error } = await supabase
        .from('records')
        .upsert(linhas, { onConflict: 'workspace_id,collection,legacy_id' })
        .select('legacy_id,data');
    if (error) throw error;
    return Array.isArray(dados) ? (data || []).map(remoteRecord) : remoteRecord((data || [])[0] || linhas[0]);
}

async function remoteAtualizar(colecao, id, dados) {
    if (!supabaseUser || !supabaseWorkspaceId) return null;
    const registro = { ...(dados || {}), _id: id, data_atualizacao: new Date().toISOString() };
    const { data, error } = await supabase
        .from('records')
        .update({ data: registro, created_by: supabaseUser.id })
        .eq('workspace_id', supabaseWorkspaceId)
        .eq('collection', colecao)
        .eq('legacy_id', String(id))
        .select('legacy_id,data')
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Item não encontrado no Supabase.');
    return remoteRecord(data);
}

async function remoteDeletar(colecao, id) {
    if (!supabaseUser || !supabaseWorkspaceId) return null;
    const { error } = await supabase
        .from('records')
        .delete()
        .eq('workspace_id', supabaseWorkspaceId)
        .eq('collection', colecao)
        .eq('legacy_id', String(id));
    if (error) throw error;
    return true;
}

ipcMain.handle('supabase-login', async (event, email, password) => {
    try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        supabaseUser = data.user;
        const workspace = await getWorkspaceForUser(supabaseUser.id);
        supabaseWorkspaceId = workspace.id;
        iniciarGatewayMobile();
        return {
            sucesso: true,
            usuario: { id: supabaseUser.id, email: supabaseUser.email },
            workspaceId: supabaseWorkspaceId,
            workspaceRole: workspace.role
        };
    } catch (error) {
        supabaseUser = null;
        supabaseWorkspaceId = null;
        await supabase.auth.signOut().catch(() => {});
        return { sucesso: false, erro: error.message };
    }
});

ipcMain.handle('supabase-logout', async () => {
    await supabase.auth.signOut().catch(() => {});
    supabaseUser = null;
    supabaseWorkspaceId = null;
    pararGatewayMobile();
    return { sucesso: true };
});

ipcMain.handle('supabase-status', async () => ({
    configurado: true,
    autenticado: !!supabaseUser,
    workspaceId: supabaseWorkspaceId
}));

ipcMain.handle('supabase-crud', async (event, operacao, colecao, payload) => {
    try {
        if (!supabaseUser || !supabaseWorkspaceId) return { remoto: false };
        if (operacao === 'buscar') return { remoto: true, dados: await remoteBuscar(colecao) };
        if (operacao === 'salvar') return { remoto: true, dados: await remoteSalvar(colecao, payload) };
        if (operacao === 'atualizar') return { remoto: true, dados: await remoteAtualizar(colecao, payload.id, payload.dados) };
        if (operacao === 'deletar') return { remoto: true, dados: await remoteDeletar(colecao, payload.id) };
        return { remoto: false, erro: 'Operação desconhecida' };
    } catch (error) {
        return { remoto: true, sucesso: false, erro: error.message };
    }
});

// ============================================
// PASTA DE BACKUP (userData)
// ============================================
function getBackupDir() {
    const userData = app.getPath('userData');
    const backupDir = path.join(userData, 'backup');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    return backupDir;
}

// ============================================
// HANDLERS IPC
// ============================================

// Salvar arquivo (backup)
ipcMain.handle('salvar-arquivo', async (event, pasta, nome, conteudo) => {
    try {
        let dir = pasta;
        if (!dir || dir === '') {
            dir = getBackupDir();
        }
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        const caminhoCompleto = path.join(dir, nome);
        fs.writeFileSync(caminhoCompleto, conteudo, 'utf8');
        return { sucesso: true, caminho: caminhoCompleto };
    } catch (erro) {
        console.error('Erro ao salvar arquivo:', erro);
        return { sucesso: false, erro: erro.message };
    }
});

// LER ARQUIVO (NOVO - necessário para o modo rede)
ipcMain.handle('ler-arquivo', async (event, caminho) => {
    try {
        if (!fs.existsSync(caminho)) {
            return { sucesso: false, erro: 'Arquivo não encontrado' };
        }
        const conteudo = fs.readFileSync(caminho, 'utf8');
        return { sucesso: true, conteudo };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

// Abrir pasta no explorador
ipcMain.handle('abrir-pasta', async (event, caminho) => {
    try {
        let dir = caminho;
        if (!dir || dir === 'imagens') {
            dir = path.join(app.getPath('userData'), 'fotos');
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }
        if (!fs.existsSync(dir)) {
            return { sucesso: false, erro: 'Pasta não encontrada' };
        }
        shell.openPath(dir);
        return { sucesso: true };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

// Configuração de rede
ipcMain.handle('config-ler', async () => {
    try {
        const configPath = path.join(app.getPath('userData'), 'config.json');
        if (fs.existsSync(configPath)) {
            const dados = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            return { sucesso: true, dados };
        } else {
            return { sucesso: true, dados: { modo: 'local', caminhoRede: '' } };
        }
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

ipcMain.handle('config-salvar', async (event, config) => {
    try {
        const configPath = path.join(app.getPath('userData'), 'config.json');
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
        return { sucesso: true };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

ipcMain.handle('config-testar', async (event, caminho) => {
    try {
        if (!caminho) throw new Error('Caminho vazio');
        if (fs.existsSync(caminho)) {
            return { sucesso: true, mensagem: 'Caminho acessível' };
        } else {
            return { sucesso: false, erro: 'Caminho não encontrado' };
        }
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

ipcMain.handle('get-backup-path', async () => {
    return getBackupDir();
});

// ============================================
// FUNÇÕES PARA FOTOS (ANEXOS)
// ============================================
function getFotosDir(os) {
    const base = path.join(app.getPath('userData'), 'fotos', os);
    if (!fs.existsSync(base)) {
        fs.mkdirSync(base, { recursive: true });
    }
    return base;
}

ipcMain.handle('listar-fotos', async (event, os) => {
    try {
        const dir = getFotosDir(os);
        const files = fs.readdirSync(dir).filter(f => /\.(jpg|jpeg|png|gif|bmp)$/i.test(f));
        const fotos = files.map(f => ({
            nome: f,
            caminho: path.join(dir, f),
            data: fs.statSync(path.join(dir, f)).mtime.toISOString()
        }));
        return { sucesso: true, fotos };
    } catch (erro) {
        return { sucesso: false, erro: erro.message, fotos: [] };
    }
});

ipcMain.handle('salvar-foto', async (event, os, dataUrl) => {
    try {
        const dir = getFotosDir(os);
        const nome = `foto_${Date.now()}.jpg`;
        const caminho = path.join(dir, nome);
        const base64 = dataUrl.split(',')[1];
        const buffer = Buffer.from(base64, 'base64');
        fs.writeFileSync(caminho, buffer);
        return { sucesso: true, caminho };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

ipcMain.handle('deletar-foto', async (event, os, nome) => {
    try {
        const dir = getFotosDir(os);
        const caminho = path.join(dir, nome);
        if (fs.existsSync(caminho)) {
            fs.unlinkSync(caminho);
            return { sucesso: true };
        } else {
            return { sucesso: false, erro: 'Foto não encontrada' };
        }
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

ipcMain.handle('abrir-pasta-anexos', async (event, os) => {
    try {
        const dir = getFotosDir(os);
        shell.openPath(dir);
        return { sucesso: true };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

// ============================================
// WHATSAPP DESKTOP
// ============================================
function localizarWhatsAppWindows() {
    if (process.platform !== 'win32') return null;
    const locais = [
        path.join(process.env.LOCALAPPDATA || '', 'WhatsApp', 'WhatsApp.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'WhatsApp', 'WhatsApp.exe'),
        path.join(process.env.PROGRAMFILES || '', 'WhatsApp', 'WhatsApp.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || '', 'WhatsApp', 'WhatsApp.exe')
    ];
    for (const local of locais) if (local && fs.existsSync(local)) return local;
    const base = path.join(process.env.LOCALAPPDATA || '', 'WhatsApp');
    if (fs.existsSync(base)) {
        const pastas = fs.readdirSync(base, { withFileTypes: true })
            .filter(item => item.isDirectory() && /^app-/i.test(item.name))
            .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
        for (const pasta of pastas) {
            const exe = path.join(base, pasta.name, 'WhatsApp.exe');
            if (fs.existsSync(exe)) return exe;
        }
    }
    return null;
}

ipcMain.handle('abrir-whatsapp-desktop', async (event, url) => {
    try {
        if (typeof url !== 'string' || !url.startsWith('whatsapp://send?')) {
            return { sucesso: false, erro: 'URL do WhatsApp inválida' };
        }

        // Usa o protocolo registrado pelo WhatsApp Desktop. Esse caminho
        // também funciona com versões instaladas pela Microsoft Store.
        try {
            await shell.openExternal(url);
            return { sucesso: true };
        } catch (erroProtocolo) {
            console.warn('Protocolo whatsapp:// indisponível:', erroProtocolo.message);
        }

        // Fallback para instalações tradicionais do WhatsApp no Windows.
        if (process.platform === 'win32') {
            const executavel = localizarWhatsAppWindows();
            if (!executavel) return { sucesso: false, erro: 'WhatsApp Desktop não encontrado' };
            return await new Promise(resolve => {
                execFile(executavel, [url], { windowsHide: true }, erro => {
                    resolve(erro ? { sucesso: false, erro: erro.message } : { sucesso: true });
                });
            });
        }
        return { sucesso: false, erro: 'WhatsApp Desktop não encontrado' };
    } catch (erro) {
        return { sucesso: false, erro: erro.message };
    }
});

// ============================================
// JANELA PRINCIPAL
// ============================================
function createWindow() {
    // Determina o caminho do preload baseado no ambiente
    let preloadPath;
    if (app.isPackaged) {
        // Em produção, o preload está na pasta resources (copiado via extraResources)
        preloadPath = path.join(process.resourcesPath, 'preload.js');
    } else {
        // Em desenvolvimento, usa o caminho relativo
        preloadPath = path.join(__dirname, 'preload.js');
    }

    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        icon: path.join(__dirname, '..', 'renderer', 'assets', 'novo_icone.ico'),
        webPreferences: {
            preload: preloadPath,
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    // Sempre exigir novo login ao iniciar o aplicativo.
    mainWindow = win;
    // Qualquer retorno à tela de login encerra a sessão remota e revoga os dispositivos móveis.
    win.webContents.on('did-navigate', (_event, url) => {
        if (String(url).includes('login.html') && supabaseUser) {
            supabase.auth.signOut().catch(() => {});
            supabaseUser = null;
            supabaseWorkspaceId = null;
            pararGatewayMobile();
        }
    });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'pages', 'login.html'));

    // Descomente para debug
    // win.webContents.openDevTools();
}

// ============================================
// INICIALIZAÇÃO (único whenReady)
// ============================================
app.whenReady().then(() => {
    getBackupDir();
    configurarAtualizador();
    createWindow();
    // Prepara runtime e modelo automaticamente em segundo plano no primeiro uso.
    if (process.platform === 'win32') setTimeout(() => { void prepararOllamaLocal(); }, 1800);
    setTimeout(() => { if (app.isPackaged) autoUpdater.checkForUpdates().catch(() => {}); }, 5000);

    // ============================================
    // FECHAMENTO AUTOMÁTICO NO PRIMEIRO DIA DO MÊS
    // ============================================
    const agora = new Date();
    if (agora.getDate() === 1) {
        const win = BrowserWindow.getAllWindows()[0];
        if (win) {
            win.webContents.on('did-finish-load', async () => {
                try {
                    // Verifica se já foi fechado este mês
                    const pendente = await win.webContents.executeJavaScript(`
                        window.api.verificarFechamentoPendente()
                    `);
                    if (pendente) {
                        // Pergunta ao usuário via dialog (Electron)
                        const { response } = await dialog.showMessageBox(win, {
                            type: 'question',
                            buttons: ['Sim', 'Não'],
                            defaultId: 0,
                            title: 'Fechamento Mensal',
                            message: '🔔 Hoje é o primeiro dia do mês!',
                            detail: 'Deseja fechar o mês anterior automaticamente? Isso arquivará todas as movimentações e limpará o caixa.'
                        });
                        if (response === 0) {
                            // Executa o fechamento
                            const resultado = await win.webContents.executeJavaScript(`
                                window.api.fecharMes()
                            `);
                            if (resultado.sucesso) {
                                dialog.showMessageBox(win, {
                                    type: 'info',
                                    title: 'Fechamento concluído',
                                    message: resultado.mensagem
                                });
                            } else {
                                dialog.showMessageBox(win, {
                                    type: 'error',
                                    title: 'Erro',
                                    message: resultado.erro
                                });
                            }
                        }
                    }
                } catch (e) {
                    console.error('Erro no fechamento automático:', e);
                }
            });
        }
    }

    // Verifica se o preload foi carregado (apenas para debug)
    setTimeout(() => {
        const win = BrowserWindow.getAllWindows()[0];
        if (win) {
            win.webContents.executeJavaScript(`
                console.log('🔍 window.electron:', typeof window.electron);
                console.log('🔍 window.api:', typeof window.api);
            `);
        }
    }, 3000);
});

app.on('before-quit', () => pararGatewayMobile());

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
