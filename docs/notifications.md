# Notifications

In-app notifications with read state, plus optional email per category. Code: `src/lib/server/services/notifications.ts`; UI: the bell in the header, `/app/notifications`, and _Settings → Notifications_.

## Sending

```ts
await notifyUsers(services, [userId], {
	organizationId: ctx.organization.id, // optional; deleted with the organization
	category: 'membership', // decides the user's delivery preference
	type: 'member.role_changed', // machine-readable
	title: 'Your role in Acme Labs changed',
	body: 'Avery changed your role from Member to Admin.',
	link: '/app/acme' // internal paths only; external URLs are dropped
});
```

Call it **after** the transaction that caused the event has committed. Email failures are logged, not thrown — the action that triggered the notification already succeeded.

## Built-in notifications

| Event                                         | Recipients              | Category   |
| --------------------------------------------- | ----------------------- | ---------- |
| Invited to an organization (existing account) | Invitee                 | membership |
| Someone accepted an invitation                | Owners and admins       | membership |
| Your role changed / you were removed          | That member             | membership |
| Organization deleted                          | Its other members       | membership |
| Password changed or reset                     | The account             | security   |
| New API key created                           | Other owners and admins | security   |
| A teammate archived or deleted your project   | The project's creator   | projects   |

## Preferences

Categories are declared in `src/lib/config/notifications.ts` with defaults. Users can turn in-app and email delivery on or off per category; a missing preference row means "use the defaults".

Email notifications are only sent to **verified** addresses. Security-critical messages that are part of a flow — password-reset links, email-change confirmations, the "your email was changed" notice to the old address — are sent regardless of preferences.

## Reading

- The header bell shows the unread count; the app layout refreshes it every 60 seconds while the tab is visible, after every form submission, and when switching organizations.
- Opening a notification (`/app/notifications/[id]`) marks it read and follows its link. "Mark all as read" is on the notifications page.
- All queries are scoped to the current user: a user can never read or mark someone else's notification.

There is no real-time push in this version. For instant updates, add Server-Sent Events from a `+server.ts` endpoint or a hosted pub/sub service and call `invalidate('app:shell')` when a message arrives.

## Retention

`npm run maintenance:cleanup` deletes read notifications older than 90 days (`deleteOldReadNotifications`).

## Turning it off

`FEATURE_NOTIFICATIONS=false` hides the bell, the notifications page and preferences, and stops creating in-app notifications. Notification emails still follow the category defaults.
