/* SUIT FINANCE AI — memória financeira local.
 * Guarda apenas padrões de classificação; nunca grava valores, saldos ou descrições completas.
 * Os dados ficam no armazenamento local deste computador e não são enviados ao Supabase.
 */
(() => {
  const STORAGE_KEY = 'suit_finance_ai_memory_v1';
  const STOPWORDS = new Set([
    'para','pela','pelo','com','sem','uma','uns','umas','dos','das','que','por','foi','vou','hoje','ontem',
    'paguei','pagar','comprei','comprar','gastei','gastar','recebi','receber','adicione','adicionar','lancamento',
    'despesa','entrada','saida','valor','reais','real','r$','loja','empresa','empresarial','pessoal','minha','meu',
    'minhas','meus','conta','contas','produto','servico','serviço','de','da','do','e','a','o','em','no','na','ao'
  ]);

  const normalizar = value => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

  function ler() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(value) ? value.filter(item => item && Array.isArray(item.keywords)) : [];
    } catch (_) { return []; }
  }

  function salvar(items) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-80)));
      return true;
    } catch (_) { return false; }
  }

  function extrairPalavras(sourceText, description) {
    const combined = normalizar(`${sourceText || ''} ${description || ''}`);
    const words = [...new Set(combined.split(' ').filter(word =>
      word.length >= 4 && !STOPWORDS.has(word) && !/^\d+$/.test(word)
    ))];
    return words.slice(0, 4);
  }

  function aprender({ sourceText, description, category, scope, intent }) {
    const keywords = extrairPalavras(sourceText, description);
    if (!keywords.length || !category || !['business','personal'].includes(scope)) {
      return { saved: false, reason: 'insufficient_pattern' };
    }
    const items = ler();
    const key = keywords.slice().sort().join('|');
    const existing = items.find(item => item.key === key);
    if (existing) {
      existing.count = Math.min(999, Number(existing.count || 1) + 1);
      existing.category = String(category).slice(0, 70);
      existing.scope = scope;
      existing.intent = ['expense','income'].includes(intent) ? intent : existing.intent;
      existing.updatedAt = new Date().toISOString();
    } else {
      items.push({
        id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`,
        key,
        keywords,
        category: String(category).slice(0, 70),
        scope,
        intent: ['expense','income'].includes(intent) ? intent : 'expense',
        count: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
    const saved = salvar(items);
    return { saved, keywords, category, scope };
  }

  function aplicar(message, interpretation) {
    if (!interpretation || interpretation.intent === 'question') return null;
    const text = normalizar(message);
    const matches = ler().filter(rule => rule.keywords.every(word => text.includes(normalizar(word))))
      .sort((a,b) => (b.keywords.length - a.keywords.length) || (Number(b.count || 0) - Number(a.count || 0)));
    const best = matches[0];
    if (!best) return null;
    interpretation.category = best.category;
    interpretation.scope = best.scope;
    return { category: best.category, scope: best.scope, keywords: best.keywords };
  }

  function remover(id) {
    return salvar(ler().filter(item => item.id !== id));
  }

  function renderizar() {
    const list = document.getElementById('ai-memory-list');
    const count = document.getElementById('ai-memory-count');
    if (!list || !count) return;
    const items = ler().sort((a,b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    count.textContent = String(items.length);
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'ai-memory-empty';
      empty.textContent = 'Ainda não aprendi nenhuma preferência. Confirme lançamentos para ensinar suas classificações.';
      list.appendChild(empty);
      return;
    }
    items.forEach(rule => {
      const row = document.createElement('div');
      row.className = 'ai-memory-rule';
      const info = document.createElement('div');
      const pattern = document.createElement('strong');
      pattern.textContent = rule.keywords.join(' + ');
      const detail = document.createElement('span');
      detail.textContent = `${rule.category} • ${rule.scope === 'business' ? 'Empresarial' : 'Pessoal'} • ${rule.count || 1} confirmação(ões)`;
      info.append(pattern, detail);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ai-memory-remove';
      remove.textContent = 'Esquecer';
      remove.title = 'Apagar esta preferência memorizada';
      remove.addEventListener('click', () => { remover(rule.id); renderizar(); });
      row.append(info, remove);
      list.appendChild(row);
    });
  }

  window.SuitFinanceMemory = { learn: aprender, apply: aplicar, list: ler, render: renderizar };
  document.addEventListener('DOMContentLoaded', renderizar);
})();
