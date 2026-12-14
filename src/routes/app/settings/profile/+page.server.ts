import { ValidationError } from '$lib/server/errors';
import { isFailure, parseForm, runAction } from '$lib/server/http/forms';
import { requestMeta, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import {
	AVATAR_MAX_BYTES,
	removeAvatar,
	updateAvatar,
	updateProfile
} from '$lib/server/services/account';
import { profileSchema } from '$lib/validation/auth';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireUser(event);
	return { uploadsEnabled: useServices().storage !== null, avatarMaxBytes: AVATAR_MAX_BYTES };
};

export const actions: Actions = {
	profile: async (event) => {
		const user = requireUser(event);
		const formData = await event.request.formData();
		const parsed = parseForm(profileSchema, formData);
		if (!parsed.ok) return parsed.failure;
		const result = await runAction(
			() => updateProfile(useServices(), user, parsed.data, requestMeta(event)),
			formData
		);
		if (isFailure(result)) return result;
		return { message: 'Profile updated.' };
	},

	avatar: async (event) => {
		const user = requireUser(event);
		const file = (await event.request.formData()).get('avatar');
		const result = await runAction(async () => {
			if (!(file instanceof File))
				throw new ValidationError({ avatar: ['Choose an image to upload.'] });
			return updateAvatar(useServices(), user, file, requestMeta(event));
		});
		if (isFailure(result)) return result;
		return { message: 'Profile photo updated.' };
	},

	removeAvatar: async (event) => {
		const user = requireUser(event);
		const result = await runAction(() => removeAvatar(useServices(), user, requestMeta(event)));
		if (isFailure(result)) return result;
		return { message: 'Profile photo removed.' };
	}
};
