import { describe, it, expect } from 'vitest';
import { getPathname, isApiRoute, isPublicRoute } from '../middleware';

describe('Middleware Security Tests', () => {
  
  describe('getPathname', () => {
    it('should extract pathname from URL without query parameters', () => {
      expect(getPathname('/api/users?page=1&limit=10')).toBe('/api/users');
      expect(getPathname('/api/auth/login?redirect=/dashboard')).toBe('/api/auth/login');
    });

    it('should extract pathname from URL without fragments', () => {
      expect(getPathname('/api/users#section1')).toBe('/api/users');
      expect(getPathname('/dashboard#profile')).toBe('/dashboard');
    });

    it('should extract pathname from URL with both query and fragment', () => {
      expect(getPathname('/api/users?page=1#section1')).toBe('/api/users');
      expect(getPathname('/api/auth/user?token=abc#top')).toBe('/api/auth/user');
    });

    it('should handle URLs without query or fragment', () => {
      expect(getPathname('/api/users')).toBe('/api/users');
      expect(getPathname('/dashboard')).toBe('/dashboard');
    });

    it('should handle edge cases', () => {
      expect(getPathname('/')).toBe('/');
      expect(getPathname('')).toBe('');
      expect(getPathname('/api')).toBe('/api');
    });
  });

  describe('isApiRoute', () => {
    it('should correctly identify API routes', () => {
      expect(isApiRoute('/api')).toBe(true);
      expect(isApiRoute('/api/')).toBe(true);
      expect(isApiRoute('/api/users')).toBe(true);
      expect(isApiRoute('/api/auth/login')).toBe(true);
    });

    it('should correctly identify tenant-scoped API routes', () => {
      expect(isApiRoute('/t/company1/api')).toBe(true);
      expect(isApiRoute('/t/company1/api/')).toBe(true);
      expect(isApiRoute('/t/company1/api/users')).toBe(true);
      expect(isApiRoute('/t/company1/api/auth/login')).toBe(true);
    });

    it('should reject non-API routes', () => {
      expect(isApiRoute('/dashboard')).toBe(false);
      expect(isApiRoute('/login')).toBe(false);
      expect(isApiRoute('/user-api-data')).toBe(false); // This was vulnerable before
      expect(isApiRoute('/some/api/endpoint')).toBe(false); // This was vulnerable before
    });

    it('should reject tenant routes that are not API routes', () => {
      expect(isApiRoute('/t/company1/dashboard')).toBe(false);
      expect(isApiRoute('/t/company1/login')).toBe(false);
    });

    it('should handle edge cases', () => {
      expect(isApiRoute('/')).toBe(false);
      expect(isApiRoute('')).toBe(false);
      expect(isApiRoute('/ap')).toBe(false);
      expect(isApiRoute('/apis')).toBe(false);
    });
  });

  describe('isPublicRoute', () => {
    it('should correctly identify public routes', () => {
      expect(isPublicRoute('/api/auth/login')).toBe(true);
      expect(isPublicRoute('/api/auth/logout')).toBe(true);
      expect(isPublicRoute('/api/auth/callback')).toBe(true);
      expect(isPublicRoute('/api/auth/user')).toBe(true);
    });

    it('should correctly identify tenant-scoped public routes', () => {
      expect(isPublicRoute('/t/company1/auth/login')).toBe(true);
      expect(isPublicRoute('/t/company1/auth/logout')).toBe(true);
      expect(isPublicRoute('/t/company1/auth/callback')).toBe(true);
      expect(isPublicRoute('/t/company1/auth/user')).toBe(true);
    });

    it('should reject protected routes', () => {
      expect(isPublicRoute('/api/users')).toBe(false);
      expect(isPublicRoute('/api/employees')).toBe(false);
      expect(isPublicRoute('/api/leave-requests')).toBe(false);
    });

    it('should reject routes that contain public route substrings but are not exact matches', () => {
      // These were vulnerable with the old substring matching approach
      expect(isPublicRoute('/api/auth/login-attempt')).toBe(false);
      expect(isPublicRoute('/api/user-auth/login')).toBe(false);
      expect(isPublicRoute('/api/auth/user-profile')).toBe(false);
      expect(isPublicRoute('/api/management/auth/user/details')).toBe(false);
    });

    it('should reject tenant routes that contain public route substrings but are not exact matches', () => {
      expect(isPublicRoute('/t/company1/auth/login-attempt')).toBe(false);
      expect(isPublicRoute('/t/company1/user-auth/login')).toBe(false);
      expect(isPublicRoute('/t/company1/auth/user-profile')).toBe(false);
    });

    it('should handle edge cases', () => {
      expect(isPublicRoute('/')).toBe(false);
      expect(isPublicRoute('')).toBe(false);
      expect(isPublicRoute('/api')).toBe(false);
      expect(isPublicRoute('/auth')).toBe(false);
    });
  });

  describe('Integration tests for security vulnerabilities', () => {
    it('should prevent authentication bypass via malicious URLs', () => {
      // Test cases that could have bypassed authentication with old implementation
      const maliciousUrls = [
        '/api/secret-data?fake=/api/auth/login',
        '/api/admin/delete-user#/api/auth/user',
        '/api/user-management/auth/login/verify',
        '/api/dangerous-endpoint/auth/user/admin',
        '/some/nested/api/auth/login/fake',
        '/t/company1/api/protected-data?redirect=/api/auth/user'
      ];

      maliciousUrls.forEach(url => {
        const pathname = getPathname(url);
        if (isApiRoute(pathname)) {
          expect(isPublicRoute(pathname)).toBe(false);
        }
      });
    });

    it('should correctly handle legitimate tenant-scoped routes', () => {
      const legitimateRoutes = [
        { url: '/t/company1/auth/login', shouldBePublic: true },
        { url: '/t/company1/auth/user', shouldBePublic: true },
        { url: '/t/company1/api/users', shouldBePublic: false },
        { url: '/t/company1/api/employees', shouldBePublic: false }
      ];

      legitimateRoutes.forEach(({ url, shouldBePublic }) => {
        const pathname = getPathname(url);
        expect(isPublicRoute(pathname)).toBe(shouldBePublic);
      });
    });

    it('should handle URLs with various query parameters and fragments', () => {
      const testCases = [
        { url: '/api/auth/login?redirect=/dashboard&theme=dark', shouldBePublic: true },
        { url: '/api/auth/user?token=abc123#profile', shouldBePublic: true },
        { url: '/api/users?page=1&limit=10#table', shouldBePublic: false },
        { url: '/t/company1/auth/login?invite=true', shouldBePublic: true },
        { url: '/t/company1/api/employees?department=hr#list', shouldBePublic: false }
      ];

      testCases.forEach(({ url, shouldBePublic }) => {
        const pathname = getPathname(url);
        if (isApiRoute(pathname)) {
          expect(isPublicRoute(pathname)).toBe(shouldBePublic);
        }
      });
    });
  });
});