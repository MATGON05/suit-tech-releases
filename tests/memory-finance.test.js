const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const store = new Map();
const context = {
  window: {},
  localStorage: {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, value)
  },
  document: { addEventListener() {}, getElementById() { return null; } },
  Date, Math, Set, String, Array, JSON
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/renderer/js/memoria-financeira.js', 'utf8'), context);
const memory = context.window.SuitFinanceMemory;

let result = memory.learn({
  sourceText: 'Paguei R$ 180 de energia elétrica da loja',
  description: 'Conta de energia elétrica',
  category: 'Energia elétrica', scope: 'business', intent: 'expense'
});
assert.strictEqual(result.saved, true, 'deve guardar preferência confirmada');

const interpreted = { intent: 'expense', category: 'Outras despesas', scope: 'unknown' };
const applied = memory.apply('Paguei a conta de energia elétrica', interpreted);
assert.ok(applied, 'deve encontrar preferência por palavras-chave');
assert.strictEqual(interpreted.category, 'Energia elétrica');
assert.strictEqual(interpreted.scope, 'business');

const before = memory.list().length;
memory.learn({ sourceText: 'Paguei R$ 200 de energia elétrica da loja', description: 'Conta de energia elétrica', category: 'Energia elétrica', scope: 'business', intent: 'expense' });
assert.strictEqual(memory.list().length, before, 'preferência repetida deve atualizar a existente');
assert.strictEqual(memory.list()[0].count, 2, 'deve incrementar contador de confirmações');

console.log('OK: testes de memória financeira passaram.');
