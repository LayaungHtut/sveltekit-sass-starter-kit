/**
 * Grants a plan to an organization without a payment provider (provider = "manual").
 * Useful for enterprise deals, complimentary accounts and developing plan-gated features.
 * It never talks to a payment provider and is recorded in the organization's audit log.
 *
 * Usage: npm run billing:set-plan -- --org <slug> --plan <plan-id>
 */
import { eq } from 'drizzle-orm';
import { isPlanId, PLAN_IDS } from '$lib/config/plans';
import { organizations } from '$lib/server/db/schema';
import { setPlanManually } from '$lib/server/services/billing';
import { flagValue, openDatabase, runScript } from './lib/context';

await runScript('Set plan', async () => {
	const slug = flagValue('org');
	const planId = flagValue('plan');
	if (!slug || !planId) {
		throw new Error(
			`Usage: npm run billing:set-plan -- --org <slug> --plan <${PLAN_IDS.join('|')}>`
		);
	}
	if (!isPlanId(planId))
		throw new Error(`Unknown plan "${planId}". Available: ${PLAN_IDS.join(', ')}`);

	const database = await openDatabase();
	try {
		const [organization] = await database.db
			.select({ id: organizations.id, name: organizations.name })
			.from(organizations)
			.where(eq(organizations.slug, slug));
		if (!organization) throw new Error(`No organization with slug "${slug}".`);
		await setPlanManually(database.db, organization.id, planId);
		console.log(`✔ ${organization.name} is now on the ${planId} plan (manual).`);
	} finally {
		await database.close();
	}
});
