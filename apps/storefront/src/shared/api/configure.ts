import { configureApiClient } from '@ratingo/web-core/api';
import { API_BASE_URL, SERVER_API_BASE_URL, SERVER_API_HEADERS } from '../config';

export function configureStorefrontApi(): void {
  const isServer = typeof window === 'undefined';
  configureApiClient(
    isServer
      ? { baseUrl: SERVER_API_BASE_URL, headers: SERVER_API_HEADERS }
      : { baseUrl: API_BASE_URL },
  );
}
