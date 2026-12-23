/**
 * Vitest setup file
 * Configures test environment for Node 22+ compatibility
 */

// Disable Node's experimental localStorage to avoid conflicts with jsdom
if (typeof globalThis.localStorage !== 'undefined') {
  Reflect.deleteProperty(globalThis, 'localStorage');
}

if (typeof globalThis.sessionStorage !== 'undefined') {
  Reflect.deleteProperty(globalThis, 'sessionStorage');
}
