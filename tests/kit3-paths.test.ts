import { describe, expect, it } from 'vitest';
import { kitAliases, patchTsconfig } from '../cli/kit3.js';

const vite = `import { sveltekit } from '@sveltejs/kit/vite';
export default defineConfig({
  plugins: [sailor(), sveltekit({
    adapter: adapter(),
    alias: { '$lib': 'src/lib', $components: './src/components/*', icons: 'src/icons.ts' }
  })]
});`;

describe('kitAliases', () => {
  it('reads the string entries of sveltekit({ alias })', () => {
    expect(kitAliases(vite)).toEqual([
      ['$lib', 'src/lib'],
      ['$components', './src/components/*'],
      ['icons', 'src/icons.ts']
    ]);
  });

  it('is empty without an alias', () => {
    expect(kitAliases(`sveltekit({ adapter: adapter() })`)).toEqual([]);
    expect(kitAliases('')).toEqual([]);
  });
});

describe('patchTsconfig with aliases', () => {
  const tsconfig = `{\n  "extends": "$app/tsconfig",\n  "compilerOptions": {\n    "strict": true\n  }\n}\n`;

  it("writes kit's paths for the aliases beside sailor's (webfocus)", () => {
    const { content } = patchTsconfig(tsconfig, kitAliases(vite));
    const paths = JSON.parse(content).compilerOptions.paths;
    expect(paths['$lib']).toEqual(['./src/lib']);
    expect(paths['$lib/*']).toEqual(['./src/lib/*']);
    expect(paths['$components']).toEqual(['./src/components']);
    expect(paths['$components/*']).toEqual(['./src/components/*']);
    expect(paths['icons']).toEqual(['./src/icons.ts']);
    expect(paths['icons/*']).toBeUndefined();
    expect(paths['$sailor']).toEqual(['./src/lib/sailor']);
  });

  it('keeps a path the project set itself', () => {
    const own = `{\n  "extends": "$app/tsconfig",\n  "compilerOptions": {\n    "paths": { "$lib": ["./app/lib"] }\n  }\n}\n`;
    const { content } = patchTsconfig(own, [['$lib', 'src/lib']]);
    expect(JSON.parse(content).compilerOptions.paths['$lib']).toEqual(['./app/lib']);
  });
});
