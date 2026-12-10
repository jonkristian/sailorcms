// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
  namespace App {
    interface Error {
      /** Set by `handleError` in hooks.client.ts for unexpected errors. */
      errorId?: string;
    }
    interface Locals {
      user?: {
        id: string;
        email: string;
        name: string;
        role: string;
        image?: string | null;
        preferences?: string | null;
      };
      session?: Record<string, unknown>; // Add session property for better-auth
      security: {
        hasPermission: (action: string, resource: string) => boolean;
      };
      /**
       * Resolved content locale for the current request (BCP-47, e.g. `'nb-NO'`).
       * Stamped by `handleSailorHooks` when `resolveContentLocale` is configured
       * and the resolver returned a non-null value. Undefined for admin routes
       * (which use paraglide for UI locale) and for unconfigured projects.
       */
      contentLocale?: string;
      /**
       * Set on MCP requests: the personal access token the request signed in
       * with. `security.hasPermission` is already narrowed to its scopes.
       */
      token?: { id: string; scopes: string[] };
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
