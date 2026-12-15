// FIX: Removed reference to 'vite/client' to resolve TypeScript error.
// The application does not currently use features that require these type definitions.

declare const __APP_VERSION__: string;

interface ImportMeta {
  readonly env?: {
    readonly DEV?: boolean;
  };
}
