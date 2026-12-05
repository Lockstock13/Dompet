let lastSeq = 0;

/**
 * Generate a collision-free monotonic numeric ID safe for same-millisecond batch inserts.
 */
export function createId() {
  const base = Date.now() * 1000;
  lastSeq = base > lastSeq ? base : lastSeq + 1;
  return lastSeq;
}
