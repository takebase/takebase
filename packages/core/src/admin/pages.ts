// The built /_admin pages of a Takebase Worker (segudesk-admin contract), read
// through its ASSETS binding and shared by the global and tenant Workers. Each
// Worker builds its own pages into public/_admin; only the serving lives here:
// - `/`: the host page, under the contract's CSP and never cached;
// - `/assets/*`: the built, hashed files, cached for a year;
// - anything else is not a page (`null`), for the Worker's own admin API.
// Both answer 404 while the pages are not built.

// The part of a Workers `Fetcher` used here, so callers and tests need no
// Workers types.
export type AdminAssets = {
	fetch: (url: URL) => Promise<Response>;
};

export const adminCsp =
	"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const immutable = "public, max-age=31536000, immutable";

const notBuilt = () =>
	Response.json({ error: { code: "not_found", message: "The admin pages are not built" } }, { status: 404 });

const builtFile = (assets: AdminAssets | null, path: string) =>
	assets ? assets.fetch(new URL(`/_admin${path}`, "https://assets.invalid")) : null;

const served = async (assets: AdminAssets | null, path: string, headers: Record<string, string>) => {
	const file = await builtFile(assets, path);
	if (!file?.ok) return notBuilt();
	const response = new Response(file.body, file);
	for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
	return response;
};

export const serveAdminPage = async (assets: AdminAssets | null, path: string): Promise<Response | null> => {
	if (path === "/") return served(assets, "/", { "content-security-policy": adminCsp, "cache-control": "no-cache" });
	if (path.startsWith("/assets/")) return served(assets, path, { "cache-control": immutable });
	return null;
};

// The built host page's module, from the Vite manifest (null until built).
export const adminEntry = async (assets: AdminAssets | null) => {
	const manifest = await builtFile(assets, "/manifest.json");
	if (!manifest?.ok) return null;
	const files = (await manifest.json()) as Record<string, { file?: string; isEntry?: boolean }>;
	return files["index.html"]?.file ?? null;
};
