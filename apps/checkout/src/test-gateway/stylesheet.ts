import tailwindcss from '@tailwindcss/postcss';
import type * as esbuild from 'esbuild';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import postcss, { type Plugin } from 'postcss';

/**
 * The theme gives its dark values under the `.dark` class, which a script or
 * the server has to set. The Test Gateway page has neither, so in its
 * stylesheet the same rule applies to a device set to dark.
 */
const followDeviceTheme: Plugin = {
  postcssPlugin: 'follow-device-theme',
  OnceExit(root, { AtRule, Rule }) {
    let found = false;
    root.walkRules('.dark', (rule) => {
      found = true;
      const media = new AtRule({
        name: 'media',
        params: '(prefers-color-scheme: dark)',
      });
      media.append(new Rule({ selector: ':root', nodes: rule.clone().nodes }));
      rule.replaceWith(media);
    });
    if (!found)
      throw new Error(
        'The theme has no `.dark` rule for the Test Gateway page to follow.',
      );
  },
};

/** Compiles `*.tailwind.css` files on their way into an esbuild bundle. */
export const tailwind: esbuild.Plugin = {
  name: 'tailwind',
  setup(build) {
    build.onLoad({ filter: /\.tailwind\.css$/ }, async ({ path }) => {
      const result = await postcss([
        // Classes come from the `@source`s only: the file's own folder holds no markup.
        tailwindcss({ base: dirname(path) }),
        followDeviceTheme,
      ]).process(await readFile(path, 'utf8'), { from: path });
      return {
        contents: result.css,
        loader: 'css',
        resolveDir: dirname(path),
        watchFiles: result.messages.flatMap((m) =>
          m.type === 'dependency' ? [m.file as string] : [],
        ),
      };
    });
  },
};
