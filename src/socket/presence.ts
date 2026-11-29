const OFFLINE_GRACE_MS = 3000;

const sockets = new Map<string, Set<string>>();

const offlineTimers = new Map<string, NodeJS.Timeout>();

export function isOnline(userId: string): boolean {
  return (sockets.get(userId)?.size ?? 0) > 0;
}

export function onlineAmong(userIds: string[]): string[] {
  return userIds.filter(isOnline);
}

export function addConnection(userId: string, socketId: string): boolean {
  const pending = offlineTimers.get(userId);
  if (pending) {
    clearTimeout(pending);
    offlineTimers.delete(userId);
  }

  const set = sockets.get(userId) ?? new Set<string>();
  const becameOnline = set.size === 0 && pending === undefined;

  set.add(socketId);
  sockets.set(userId, set);
  return becameOnline;
}

export function removeConnection(
  userId: string,
  socketId: string,
  onOffline: () => void,
): void {
  const set = sockets.get(userId);
  if (!set) return;

  set.delete(socketId);
  if (set.size > 0) return;

  sockets.delete(userId);
  offlineTimers.set(
    userId,
    setTimeout(() => {
      offlineTimers.delete(userId);
      if (!isOnline(userId)) onOffline();
    }, OFFLINE_GRACE_MS),
  );
}
