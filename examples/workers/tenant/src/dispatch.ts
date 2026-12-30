import { createOutboxService, deliverOutbox } from "@takebase/core";
import { useContext } from "./request-store.ts";

// Sends committed outbox events to realtime after the response, then prunes
// delivered events past retention; there is no cron.
export const dispatch = () => {
	const { realtime, db, waitUntil, log } = useContext();
	if (!realtime) return;
	waitUntil(
		deliverOutbox({ outbox: createOutboxService(db), adapter: realtime }).catch((error) =>
			log.error("realtime.dispatch_failed", { error }),
		),
	);
};
