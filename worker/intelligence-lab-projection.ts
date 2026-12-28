import { HttpError, json } from './core';
import { indicators } from './intelligence-scenario';

const [governance, inventory, review] = indicators;
const inventoryTotal = 10;
const reviewTotal = 6;
const inventoryWeight = 15;
const reviewWeight = governance.target - governance.current - inventoryWeight;

export const projectionModel = {
  version: 'aurora-projecao-1',
  baseline: governance.current,
  target: governance.target,
  inventory: { baseline: inventory.current, target: inventory.target, total: inventoryTotal, weight: inventoryWeight },
  review: { baseline: review.current, target: review.target, total: reviewTotal, weight: reviewWeight },
};

function validCount(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= limit;
}

export function projectLabMaturity(data: Record<string, unknown>) {
  if (data.modelVersion !== projectionModel.version)
    throw new HttpError(409, 'O modelo mudou. Recarregue a página.');
  const { inventoried, reviewed } = data;
  if (!validCount(inventoried, inventoryTotal) || !validCount(reviewed, reviewTotal))
    throw new HttpError(400, 'Use números inteiros dentro dos limites de cada premissa.');
  const inventoryEffect = (inventoried - inventory.current) * inventoryWeight / (inventory.target - inventory.current);
  const reviewEffect = (reviewed - review.current) * reviewWeight / (review.target - review.current);
  const estimate = Math.max(0, Math.min(100, Math.round(governance.current + inventoryEffect + reviewEffect)));
  return json({
    demo: true, modelVersion: projectionModel.version, baseline: governance.current, target: governance.target,
    inventoried, reviewed, inventoryEffect, reviewEffect, estimate, gap: governance.target - estimate,
  });
}
