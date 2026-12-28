import { call } from './store.ts';

const countries = ['CZ', 'DE', 'SK', 'UK'];
const countryOf = (customer: number) => countries[customer % countries.length];

const customers = Array.from({ length: 200 }, (_, i) => ({
  customer_id: i + 1,
  name: `Customer ${i + 1}`,
  country: countryOf(i + 1),
}));

const orders = Array.from({ length: 2500 }, (_, i) => ({
  order_id: 1000 + i,
  customer_id: (i % 200) + 1,
  country: countryOf((i % 200) + 1),
  status: ['NEW', 'PAID', 'SHIPPED'][i % 3],
  amount: Number((20 + ((i * 37) % 1500) + (i % 100) / 100).toFixed(2)),
  ordered_at: new Date(Date.UTC(2026, 0, 1 + ((i * 37) % 360), i % 24, 15)).toISOString(),
}));

const token = process.env.STORE_OWN_TOKEN;
for (const [dataset, body] of Object.entries({ 'shop.customers': customers, 'shop.orders': orders })) {
  const query = { mode: 'upsert', schemaVersion: 1, failOnReject: true };
  console.log(dataset, await call('POST', `/datasets/${dataset}/records`, { query, body, token }));
}
