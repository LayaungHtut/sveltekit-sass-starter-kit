/**
 * Real-time notification pub/sub hub.
 *
 * Uses an in-process EventTarget-like listener map by default (zero dependencies, works with
 * PGlite and single-node deployments). For multi-instance deployments, swap this implementation
 * for PostgreSQL `LISTEN/NOTIFY` or Redis pub/sub behind the same `NotificationBus` interface.
 */

export interface RealtimeNotificationEvent {
	type: 'notification';
	title: string;
	body: string;
	link: string | null;
	category: string;
	createdAt: string;
}

export type NotificationListener = (event: RealtimeNotificationEvent) => void;

export interface NotificationBus {
	subscribe(userId: string, listener: NotificationListener): () => void;
	publish(userId: string, event: RealtimeNotificationEvent): void;
	listenerCount(userId?: string): number;
}

export function createNotificationBus(): NotificationBus {
	const listeners = new Map<string, Set<NotificationListener>>();

	return {
		subscribe(userId, listener) {
			let set = listeners.get(userId);
			if (!set) {
				set = new Set();
				listeners.set(userId, set);
			}
			set.add(listener);
			return () => {
				const current = listeners.get(userId);
				if (!current) return;
				current.delete(listener);
				if (current.size === 0) listeners.delete(userId);
			};
		},

		publish(userId, event) {
			const set = listeners.get(userId);
			if (!set) return;
			for (const listener of set) {
				try {
					listener(event);
				} catch {
					// Listener failures must never affect other subscribers or the caller.
				}
			}
		},

		listenerCount(userId) {
			if (userId) return listeners.get(userId)?.size ?? 0;
			let total = 0;
			for (const set of listeners.values()) total += set.size;
			return total;
		}
	};
}
