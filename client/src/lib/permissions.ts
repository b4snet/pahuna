import { PERMISSION_CATALOG, type PermissionKey } from "@pahuna/shared";
import { useAuthStore } from "./auth-store";

export function can(permission: PermissionKey): boolean {
  return useAuthStore.getState().session?.permissions.includes(permission) ?? false;
}

export function canAny(...permissions: PermissionKey[]): boolean {
  return permissions.some((p) => can(p));
}

export interface PermissionModule {
  module: string;
  permissions: { key: string; name: string; description?: string }[];
}

export const PERMISSION_MODULES: PermissionModule[] = PERMISSION_CATALOG.reduce<
  PermissionModule[]
>((acc, permission) => {
  const existing = acc.find((m) => m.module === permission.module);
  const entry = { key: permission.key, name: permission.name, description: permission.description };
  if (existing) {
    existing.permissions.push(entry);
  } else {
    acc.push({ module: permission.module, permissions: [entry] });
  }
  return acc;
}, []);

export function onboardingComplete(session: {
  business: { config: { onboardingCompleted: boolean } | null };
}): boolean {
  return session.business.config?.onboardingCompleted ?? false;
}
