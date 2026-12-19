// Сборка: src/main.jsx → js/app.js (esbuild). Запуск: npm run build | npm run watch
import { build, context } from 'esbuild';

const options = {
  entryPoints: ['src/main.jsx'],
  outfile: 'js/app.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info'
};

if (process.argv.includes('--watch')) {
  const ctx = await context(options);
  await ctx.watch();
  console.log('Слежу за src/ …');
} else {
  await build(options);
}
