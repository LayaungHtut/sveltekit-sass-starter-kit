import { describe, expect, it } from 'vitest';
import { isSupportedLocale, resolveLocale, t } from '$lib/i18n';

describe('i18n', () => {
	it('validates and resolves locales from cookie, Accept-Language, or default', () => {
		expect(isSupportedLocale('en')).toBe(true);
		expect(isSupportedLocale('es')).toBe(true);
		expect(isSupportedLocale('fr')).toBe(false);

		expect(resolveLocale('es', 'en-US,en;q=0.9')).toBe('es');
		expect(resolveLocale(undefined, 'es-MX,es;q=0.9,en;q=0.8')).toBe('es');
		expect(resolveLocale('invalid', 'fr-FR,fr;q=0.9')).toBe('en');
		expect(resolveLocale(undefined, undefined)).toBe('en');
	});

	it('translates keys and interpolates parameters', () => {
		expect(t('en', 'nav.signIn')).toBe('Sign in');
		expect(t('es', 'nav.signIn')).toBe('Iniciar sesión');
		expect(t('en', 'auth.continueWith', { provider: 'Google' })).toBe('Continue with Google');
		expect(t('es', 'auth.continueWith', { provider: 'GitHub' })).toBe('Continuar con GitHub');
	});
});
