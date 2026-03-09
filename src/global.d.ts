/**
 * Déclarations globales pour les polyfills Node.js
 */

declare global {
  interface Window {
    Buffer: typeof Buffer;
    global: typeof globalThis;
  }
  
  var Buffer: typeof import('buffer').Buffer;
  var global: typeof globalThis;
}

export {};

