// Lets Node's test runner load app modules that import siblings without the .ts extension
// (Metro and TypeScript resolve them; plain Node needs the hint).
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});
