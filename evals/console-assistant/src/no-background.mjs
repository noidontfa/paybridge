// Preloaded into the API process of an Eval Run (`node --import`): no BullMQ
// job scheduler is registered and no worker runs. The fixture is a still
// picture at FIXTURE_NOW; the API's sweeps (expiry, review re-query, webhook
// inbox and delivery) run on the real clock and would change it mid-run.
import { createRequire } from 'node:module';

const require = createRequire(process.env.EVAL_API_PACKAGE_JSON);
const bullmq = require('bullmq');

bullmq.Queue.prototype.upsertJobScheduler = async function () {
  return undefined;
};
bullmq.Worker.prototype.run = function () {
  return new Promise(() => {});
};
