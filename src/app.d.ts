// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces.
//
// Sailor's `App.Locals` fields (user, security, contentLocale, token) are
// declared in src/lib/sailor/app.d.ts. Add only your own fields here; they
// merge with Sailor's.
declare global {
  namespace App {
    interface Error {
      /** Set by `handleError` in hooks.client.ts for unexpected errors. */
      errorId?: string;
    }
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
