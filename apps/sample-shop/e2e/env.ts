// Where the Playwright run puts everything. The API, checkout app and
// database are its own (other ports than apps/checkout's e2e run), so it never
// reuses another run's servers or data. The shop itself must listen on 5175:
// that is where the seed's shop Webhook Endpoint delivers.

const port = (name: string, fallback: number) => Number(process.env[name] ?? fallback);

export const API_PORT = port('E2E_SHOP_API_PORT', 9291);
export const CHECKOUT_PORT = port('E2E_SHOP_CHECKOUT_PORT', 3291);
export const SHOP_PORT = 5175;

export const API_URL = `http://localhost:${API_PORT}`;
export const CHECKOUT_URL = `http://localhost:${CHECKOUT_PORT}`;
export const SHOP_URL = `http://localhost:${SHOP_PORT}`;

export const DATABASE_NAME = process.env.E2E_SHOP_DATABASE_NAME ?? 'paybridge_e2e_sample_shop';
const DATABASE_SERVER =
  process.env.E2E_DATABASE_SERVER ?? 'postgresql://paybridge:paybridge@localhost:5432';
export const DATABASE_URL = `${DATABASE_SERVER}/${DATABASE_NAME}?schema=public`;
