import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { apiClient, AuthAPI } from '../services/api';

describe('API Client & Auth Resilience (Real Module)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    apiClient.defaults.adapter = undefined;
  });

  it('configures apiClient with a 30s default timeout and withCredentials', () => {
    expect(apiClient.defaults.timeout).toBe(30000);
    expect(apiClient.defaults.withCredentials).toBe(true);
  });

  it('attaches X-CSRF-Token on lowercase and uppercase mutating HTTP methods from sessionStorage', async () => {
    sessionStorage.setItem('csrf_token', 'tok-csrf-123');
    const capturedHeaders: Array<string | undefined> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedHeaders.push(String(config.headers?.['X-CSRF-Token'] ?? ''));
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await apiClient.post('/test/post', { a: 1 });
    await apiClient.put('/test/put', { a: 1 });
    await apiClient.delete('/test/delete');
    await apiClient.patch('/test/patch', { a: 1 });
    await apiClient.request({ method: 'POST', url: '/test/upper' });
    await apiClient.get('/test/get');

    expect(capturedHeaders.slice(0, 5)).toEqual([
      'tok-csrf-123',
      'tok-csrf-123',
      'tok-csrf-123',
      'tok-csrf-123',
      'tok-csrf-123',
    ]);
    // GET must not attach CSRF header unnecessarily
    expect(capturedHeaders[5]).toBe('');
  });

  it('clears sticky is_admin flag when a non-admin user logs in or switches product', async () => {
    // Seed sticky admin state from prior session
    sessionStorage.setItem('is_admin', 'true');
    const axiosPostSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        csrf_token: 'new-csrf',
        roles: ['production', 'qc'],
        is_admin: false,
      },
    } as never);

    const [switchOk] = await AuthAPI.switchProduct('prod_b');
    expect(switchOk).toBe(true);
    expect(axiosPostSpy).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('is_admin')).toBeNull();
    expect(sessionStorage.getItem('product_name')).toBe('prod_b');
    expect(sessionStorage.getItem('user_roles')).toBe('production,qc');
  });

  it('rejects queued 401 requests cleanly when silent /auth/refresh fails', async () => {
    const axios = (await import('axios')).default;
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'http://localhost/' },
    });

    vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('Refresh expired'));

    let callCount = 0;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      callCount += 1;
      const err = new Error('Unauthorized') as Error & {
        config: InternalAxiosRequestConfig;
        response: { status: number; data: { detail: string } };
      };
      err.config = config;
      err.response = { status: 401, data: { detail: 'Expired' } };
      throw err;
    };

    try {
      const p1 = apiClient.get('/protected/one');
      const p2 = apiClient.get('/protected/two');
      const results = await Promise.allSettled([p1, p2]);
      expect(results[0].status).toBe('rejected');
      expect(results[1].status).toBe('rejected');
      expect(callCount).toBe(2);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }
  });

  it('does not retry GET requests that fail due to a 30s timeout (ECONNABORTED)', async () => {
    let callCount = 0;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      callCount += 1;
      const err = new Error('timeout of 30000ms exceeded') as Error & {
        code: string;
        config: InternalAxiosRequestConfig;
      };
      err.code = 'ECONNABORTED';
      err.config = config;
      throw err;
    };

    await expect(apiClient.get('/admin/users')).rejects.toThrow('timeout of 30000ms exceeded');
    expect(callCount).toBe(1);
  });

  it('shares a single-flight /auth/refresh call when AuthAPI.refreshSession runs concurrently and skips within 60s', async () => {
    const axios = (await import('axios')).default;
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { csrf_token: 'csrf-rotated-1' },
    } as never);

    const [r1, r2] = await Promise.all([AuthAPI.refreshSession(), AuthAPI.refreshSession()]);
    expect(r1).toBe(true);
    expect(r2).toBe(true);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('csrf_token')).toBe('csrf-rotated-1');

    // Immediate subsequent background refresh within 60s is skipped without another POST
    const r3 = await AuthAPI.refreshSession();
    expect(r3).toBe(true);
    expect(postSpy).toHaveBeenCalledTimes(1);
  });
});
