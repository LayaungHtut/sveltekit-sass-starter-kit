/**
 * Lightweight, type-safe internationalization (i18n) with zero external runtime dependencies.
 *
 * Add new languages by extending `SUPPORTED_LOCALES`, `LOCALE_LABELS`, and `MESSAGES`.
 * Every key is checked at compile time against the English (`en`) catalogue.
 */

export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'sf_locale';

export const LOCALE_LABELS: Record<Locale, string> = {
	en: 'English',
	es: 'Español'
};

const en = {
	'nav.features': 'Features',
	'nav.architecture': 'Architecture',
	'nav.security': 'Security',
	'nav.pricing': 'Pricing',
	'nav.docs': 'Docs',
	'nav.about': 'About',
	'nav.signIn': 'Sign in',
	'nav.tryDemo': 'Try the demo app',
	'nav.terms': 'Terms of Service',
	'nav.privacy': 'Privacy Policy',
	'nav.dashboard': 'Dashboard',
	'nav.projects': 'Projects',
	'nav.members': 'Members',
	'nav.auditLog': 'Audit log',
	'nav.settings': 'Settings',
	'nav.notifications': 'Notifications',
	'nav.invitations': 'Invitations',
	'common.language': 'Language',
	'common.save': 'Save',
	'common.cancel': 'Cancel',
	'common.delete': 'Delete',
	'common.loading': 'Loading…',
	'auth.signInTitle': 'Sign in',
	'auth.signInSubtitle': 'Welcome back. Enter your details to continue.',
	'auth.orContinueWith': 'Or continue with',
	'auth.continueWith': 'Continue with {provider}',
	'auth.mfaTitle': 'Two-factor verification',
	'auth.mfaSubtitle':
		'Enter the 6-digit code from your authenticator app or one of your recovery codes.'
} as const;

export type MessageKey = keyof typeof en;

const es: Record<MessageKey, string> = {
	'nav.features': 'Funciones',
	'nav.architecture': 'Arquitectura',
	'nav.security': 'Seguridad',
	'nav.pricing': 'Precios',
	'nav.docs': 'Documentación',
	'nav.about': 'Acerca de',
	'nav.signIn': 'Iniciar sesión',
	'nav.tryDemo': 'Probar la demo',
	'nav.terms': 'Términos de servicio',
	'nav.privacy': 'Política de privacidad',
	'nav.dashboard': 'Panel',
	'nav.projects': 'Proyectos',
	'nav.members': 'Miembros',
	'nav.auditLog': 'Registro de auditoría',
	'nav.settings': 'Configuración',
	'nav.notifications': 'Notificaciones',
	'nav.invitations': 'Invitaciones',
	'common.language': 'Idioma',
	'common.save': 'Guardar',
	'common.cancel': 'Cancelar',
	'common.delete': 'Eliminar',
	'common.loading': 'Cargando…',
	'auth.signInTitle': 'Iniciar sesión',
	'auth.signInSubtitle': 'Bienvenido de nuevo. Introduce tus datos para continuar.',
	'auth.orContinueWith': 'O continuar con',
	'auth.continueWith': 'Continuar con {provider}',
	'auth.mfaTitle': 'Verificación en dos pasos',
	'auth.mfaSubtitle':
		'Introduce el código de 6 dígitos de tu aplicación autenticadora o un código de recuperación.'
};

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = { en, es };

export function isSupportedLocale(value: string | null | undefined): value is Locale {
	return Boolean(value && (SUPPORTED_LOCALES as readonly string[]).includes(value));
}

/**
 * Resolves the active locale from (1) explicit cookie, (2) Accept-Language header, (3) English.
 */
export function resolveLocale(
	cookieValue: string | null | undefined,
	acceptLanguage: string | null | undefined
): Locale {
	if (isSupportedLocale(cookieValue)) return cookieValue;
	if (acceptLanguage) {
		const candidates = acceptLanguage
			.split(',')
			.map((part) => part.split(';')[0]?.trim().toLowerCase())
			.filter(Boolean);
		for (const tag of candidates) {
			if (isSupportedLocale(tag)) return tag;
			const base = tag.split('-')[0];
			if (isSupportedLocale(base)) return base;
		}
	}
	return DEFAULT_LOCALE;
}

/** Translates a typed message key with optional `{name}` interpolation. */
export function t(
	locale: Locale,
	key: MessageKey,
	params?: Record<string, string | number>
): string {
	const dict = MESSAGES[locale] ?? MESSAGES[DEFAULT_LOCALE];
	let text = dict[key] ?? MESSAGES[DEFAULT_LOCALE][key];
	if (params) {
		for (const [k, v] of Object.entries(params)) {
			text = text.replaceAll(`{${k}}`, String(v));
		}
	}
	return text;
}
