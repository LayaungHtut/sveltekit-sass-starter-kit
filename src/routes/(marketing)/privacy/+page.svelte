<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import { brand } from '$lib/config/brand';

	const lastUpdated = '2026-12-14';
</script>

<Seo
	title="Privacy Policy"
	description="How {brand.name} collects, uses, stores, and protects your personal information."
/>

<article class="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
	<header class="mb-8 space-y-2 border-b border-border pb-6">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">Privacy Policy</h1>
		<p class="text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
	</header>

	<div class="mb-8">
		<Alert variant="info" title="Starter template">
			Customize this policy to match your actual sub-processors, data-retention windows, and
			regional compliance obligations (e.g., GDPR, CCPA) before launching.
		</Alert>
	</div>

	<div class="prose max-w-none prose-neutral dark:prose-invert">
		<h2>1. Information We Collect</h2>
		<ul>
			<li>
				<strong>Account data:</strong> Name, email address, password hash (scrypt), optional profile avatar,
				and linked OAuth provider identifiers.
			</li>
			<li>
				<strong>Workspace data:</strong> Organizations, memberships, invitations, projects, and API key
				metadata (prefixes and SHA-256 hashes only).
			</li>
			<li>
				<strong>Security &amp; audit data:</strong> Session records, IP addresses, user agents, and audit
				log entries for security-sensitive actions.
			</li>
			<li>
				<strong>Billing data:</strong> Subscription status and provider identifiers. Payment card details
				are processed directly by our payment provider and are never stored on our servers.
			</li>
		</ul>

		<h2>2. How We Use Information</h2>
		<p>We use your information strictly to:</p>
		<ul>
			<li>Authenticate sessions, enforce multi-tenant permissions, and prevent abuse.</li>
			<li>Deliver transactional emails (verification, password reset, invitations, alerts).</li>
			<li>Maintain audit trails and enforce plan entitlements.</li>
		</ul>

		<h2>3. Cookies &amp; Local Storage</h2>
		<p>
			{brand.name} uses strictly necessary, <code>HttpOnly</code> session cookies for authentication and
			a lightweight preference cookie/storage key for theme and language selection. We do not use third-party
			advertising trackers.
		</p>

		<h2>4. Your Rights: Export &amp; Deletion</h2>
		<p>
			You can export your personal data (and, if you are an organization admin or owner, your
			organization’s data) in JSON format directly from Settings. You can also permanently delete
			your account from Settings; shared organization audit entries are anonymized upon account
			deletion.
		</p>

		<h2>5. Security</h2>
		<p>
			We protect credentials using scrypt password hashing, hashed session tokens, scoped API keys,
			and strict tenant isolation. See our <a href={resolve('/docs/security')}>Security guide</a> for
			technical details.
		</p>

		<h2>6. Contact</h2>
		<p>
			For privacy requests or questions, email
			<a href="mailto:{brand.supportEmail}">{brand.supportEmail}</a>. Also see our
			<a href={resolve('/terms')}>Terms of Service</a>.
		</p>
	</div>
</article>
