import { dataProvider } from './dataProvider';

export async function getVisitorStats() {
  return await dataProvider.getVisitorStats();
}

export async function recordVisitor(payload, options = undefined) {
  return await dataProvider.recordVisitor(payload, options);
}

