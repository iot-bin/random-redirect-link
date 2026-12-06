const ts = require('typescript');

// Compile TypeScript or ESM sources to CommonJS with the root toolchain, so these
// tests do not depend on another package's node_modules.
function transpile(source, fileName) {
  return ts.transpileModule(source, {
    // A .mjs name would keep ESM syntax regardless of the module setting.
    fileName: fileName.replace(/\.mjs$/, '.js'),
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
}

module.exports = { transpile };
