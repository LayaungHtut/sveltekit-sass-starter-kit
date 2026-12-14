import { requireFeature, requireUser } from '$lib/server/http/guards';
import { useServices } from '$lib/server/runtime';
import type { RequestHandler } from './$types';

const encoder = new TextEncoder();

/**
 * Server-Sent Events (SSE) stream for live in-app notifications.
 * Protected by `requireUser` and the `notifications` feature flag.
 */
export const GET: RequestHandler = async (event) => {
	const user = requireUser(event);
	const services = useServices();
	requireFeature('notifications');

	let cleanup: (() => void) | null = null;

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (eventName: string, data: unknown) => {
				try {
					controller.enqueue(
						encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
					);
				} catch {
					cleanup?.();
				}
			};

			// Initial handshake event so clients know the stream is live.
			send('connected', { userId: user.id });

			const unsubscribe = services.realtime.subscribe(user.id, (notification) => {
				send('notification', notification);
			});

			const heartbeat = setInterval(() => {
				try {
					controller.enqueue(encoder.encode(': ping\n\n'));
				} catch {
					cleanup?.();
				}
			}, 25_000);
			heartbeat.unref?.();

			cleanup = () => {
				clearInterval(heartbeat);
				unsubscribe();
				cleanup = null;
			};

			event.request.signal.addEventListener('abort', () => {
				cleanup?.();
				try {
					controller.close();
				} catch {
					// Already closed.
				}
			});
		},
		cancel() {
			cleanup?.();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};
