import type { FolioApi } from '@shared/types';

declare global {
  interface Window {
    folioApi: FolioApi;
  }
}

export {};
