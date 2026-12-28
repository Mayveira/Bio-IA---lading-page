const discoveryAdministrators = new Set([
  'biologiadaia@gmail.com',
  'mayla.lemos@gmail.com',
]);

export function canAdministerDiscovery(email: string | null | undefined) {
  return discoveryAdministrators.has(email?.trim().toLowerCase() ?? '');
}
