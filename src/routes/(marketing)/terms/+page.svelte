<script lang="ts">
	import { resolve } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import Alert from '$lib/components/ui/Alert.svelte';
	import { brand } from '$lib/config/brand';

	const lastUpdated = '2026-12-14';
</script>

<Seo
	title="Terms of Service"
	description="Terms of Service governing access to and use of {brand.name}."
/>

<article class="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
	<header class="mb-8 space-y-2 border-b border-border pb-6">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">Terms of Service</h1>
		<p class="text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
	</header>

	<div class="mb-8">
		<Alert variant="info" title="Starter template">
			Replace this template with your own legal terms reviewed by qualified counsel before accepting
			production users or payments.
		</Alert>
	</div>

	<div class="prose max-w-none prose-neutral dark:prose-invert">
		<h2>1. Acceptance of Terms</h2>
		<p>
			By creating an account or using {brand.name} (operated by {brand.copyrightHolder}), you agree
			to be bound by these Terms of Service and our
			<a href={resolve('/privacy')}>Privacy Policy</a>. If you are using {brand.name} on behalf of an
			organization, you represent that you have authority to bind that organization to these terms.
		</p>

		<h2>2. Accounts &amp; Security</h2>
		<ul>
			<li>You must provide accurate registration information and keep your credentials secure.</li>
			<li>
				You are responsible for all activity occurring under your account, organization workspaces,
				and API keys.
			</li>
			<li>
				Notify us promptly at <a href="mailto:{brand.supportEmail}">{brand.supportEmail}</a> if you suspect
				unauthorized access.
			</li>
		</ul>

		<h2>3. Acceptable Use</h2>
		<p>You agree not to:</p>
		<ul>
			<li>Violate any applicable law or infringe the rights of others.</li>
			<li>
				Attempt to bypass rate limits, authentication, tenant isolation, or security controls.
			</li>
			<li>Transmit malware, spam, or abusive automated traffic.</li>
		</ul>

		<h2>4. Subscriptions &amp; Billing</h2>
		<p>
			Paid plans renew automatically at the end of each billing cycle unless canceled via the
			billing portal prior to renewal. Plan limits and entitlements are enforced according to your
			organization’s active subscription status.
		</p>

		<h2>5. Customer Data &amp; Termination</h2>
		<p>
			You retain ownership of all data you submit to {brand.name}. You may export your personal or
			organization data at any time from Settings, and you may delete your account or organization
			subject to active-subscription and sole-owner safeguards.
		</p>

		<h2>6. Disclaimers &amp; Limitation of Liability</h2>
		<p>
			{brand.name} is provided “as is” without warranties of any kind. To the maximum extent permitted
			by law, {brand.copyrightHolder} shall not be liable for indirect, incidental, special, or consequential
			damages arising from your use of the service.
		</p>

		<h2>7. Contact</h2>
		<p>
			Questions about these terms? Contact us at
			<a href="mailto:{brand.supportEmail}">{brand.supportEmail}</a>.
		</p>
	</div>
</article>
