/**
 * Catalogue of audit actions with human-readable labels. Recording an action that is not
 * listed here is a type error, which keeps the audit log's vocabulary consistent and
 * filterable. Add entries when you add auditable features.
 */
export const AUDIT_ACTIONS = {
	'auth.registered': 'Account created',
	'auth.login': 'Signed in',
	'auth.login_failed': 'Failed sign-in attempt',
	'auth.logout': 'Signed out',
	'auth.email_verified': 'Email address verified',
	'auth.email_change_requested': 'Email change requested',
	'auth.email_changed': 'Email address changed',
	'auth.password_changed': 'Password changed',
	'auth.password_reset_requested': 'Password reset requested',
	'auth.password_reset': 'Password reset',
	'auth.session_revoked': 'Session revoked',
	'auth.other_sessions_revoked': 'Signed out of other sessions',
	'auth.mfa_enabled': 'Two-factor authentication enabled',
	'auth.mfa_disabled': 'Two-factor authentication disabled',
	'auth.mfa_recovery_used': 'MFA recovery code used',
	'auth.oauth_linked': 'OAuth account linked',
	'auth.oauth_unlinked': 'OAuth account unlinked',
	'auth.oauth_login': 'Signed in with OAuth',
	'account.profile_updated': 'Profile updated',
	'account.data_exported': 'Personal data exported',
	'organization.created': 'Organization created',
	'organization.updated': 'Organization settings updated',
	'organization.deleted': 'Organization deleted',
	'organization.data_exported': 'Organization data exported',
	'member.joined': 'Member joined',
	'member.role_changed': 'Member role changed',
	'member.removed': 'Member removed',
	'member.left': 'Member left',
	'invitation.created': 'Invitation sent',
	'invitation.resent': 'Invitation resent',
	'invitation.revoked': 'Invitation revoked',
	'invitation.accepted': 'Invitation accepted',
	'invitation.declined': 'Invitation declined',
	'project.created': 'Project created',
	'project.updated': 'Project updated',
	'project.archived': 'Project archived',
	'project.restored': 'Project restored',
	'project.deleted': 'Project deleted',
	'api_key.created': 'API key created',
	'api_key.revoked': 'API key revoked',
	'billing.checkout_started': 'Checkout started',
	'billing.subscription_updated': 'Subscription updated',
	'billing.plan_set_manually': 'Plan set manually'
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export const AUDIT_ACTION_NAMES = Object.keys(AUDIT_ACTIONS) as AuditAction[];

export function isAuditAction(value: string): value is AuditAction {
	return Object.hasOwn(AUDIT_ACTIONS, value);
}

export function auditActionLabel(action: string): string {
	return isAuditAction(action) ? AUDIT_ACTIONS[action] : action;
}
