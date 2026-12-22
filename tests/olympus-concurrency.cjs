'use strict';
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required; this test is only for disposable PostgreSQL CI.');

async function main() {
  const setup = new Client({ connectionString: url });
  const a = new Client({ connectionString: url });
  const b = new Client({ connectionString: url });
  await setup.connect();
  await a.connect();
  await b.connect();
  const userId = '00000000-0000-4000-8000-000000000001';
  const symbol = 'R' + randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase();
  const key = 'concurrent-' + randomUUID();
  try {
    await setup.query('insert into public.olympus_paper_accounts(user_id) values ($1) on conflict (user_id) do nothing', [userId]);
    await a.query('begin');
    await b.query('begin');
    await a.query('set local role authenticated');
    await b.query('set local role authenticated');
    await a.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await b.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);

    const firstPromise = a.query(
      'select public.olympus_execute_paper_order($1, $2, $3, $4, $5) as result',
      [symbol, 'buy', 1, 10, key]
    );
    const first = (await firstPromise).rows[0].result;
    const secondPromise = b.query(
      'select public.olympus_execute_paper_order($1, $2, $3, $4, $5) as result',
      [symbol, 'buy', 1, 10, key]
    );

    await new Promise(resolve => setTimeout(resolve, 150));
    await a.query('commit');
    const second = (await secondPromise).rows[0].result;
    await b.query('commit');

    assert.equal(first.duplicate, false, 'first concurrent request must create the paper order');
    assert.equal(second.duplicate, true, 'second concurrent retry must resolve to the same idempotent order');
    assert.equal(first.order_id, second.order_id, 'concurrent retries must return one shared order ID');

    const state = await setup.query(
      `select
         (select count(*) from public.olympus_paper_orders where user_id=$1 and market_symbol=$2) as orders,
         (select count(*) from public.olympus_paper_ledger l join public.olympus_paper_orders o on o.id=l.order_id where l.user_id=$1 and o.market_symbol=$2) as ledger,
         (select cash_balance_cents from public.olympus_paper_accounts where user_id=$1) as cash`,
      [userId, symbol]
    );
    assert.equal(Number(state.rows[0].orders), 1, 'concurrent retry must not duplicate orders');
    assert.equal(Number(state.rows[0].ledger), 1, 'concurrent retry must not duplicate ledger entries');
    assert.equal(Number(state.rows[0].cash), 999000, 'paper cash must be debited exactly once');

    console.log('PASS: two concurrent authenticated sessions serialize on the account row; same-key retry produces one order, one ledger entry, and one debit.');
  } finally {
    try { await a.query('rollback'); } catch {}
    try { await b.query('rollback'); } catch {}
    await setup.query('delete from public.olympus_paper_ledger where user_id=$1 and order_id in (select id from public.olympus_paper_orders where user_id=$1 and market_symbol=$2)', [userId, symbol]);
    await setup.query('delete from public.olympus_paper_orders where user_id=$1 and market_symbol=$2', [userId, symbol]);
    await setup.query('delete from public.olympus_paper_positions where user_id=$1 and market_symbol=$2', [userId, symbol]);
    await setup.query('update public.olympus_paper_accounts set cash_balance_cents=starting_cash_cents where user_id=$1', [userId]);
    await Promise.all([setup.end(), a.end(), b.end()]);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
