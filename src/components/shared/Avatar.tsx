import type { EntityRecord } from '@/data/db';
import { initials, personColor } from '@/features/story/storyModel';

/** Person avatar: initials on a role-coloured gradient (no photographs of real people). */
export function Avatar({ p, size = 32, ring = true, title }: { p: Pick<EntityRecord, 'name' | 'role'>; size?: number; ring?: boolean; title?: string }) {
  const c = personColor(p.role);
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      title={title ?? `${p.name}${p.role ? ` · ${p.role}` : ''}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, size * 0.36),
        background: `radial-gradient(circle at 30% 25%, ${c}, ${c}55 55%, #14141a)`,
        boxShadow: ring ? `0 0 0 2px #0d0d11, 0 0 0 3px ${c}88, 0 0 18px ${c}44` : undefined,
      }}
    >
      {initials(p.name) || '?'}
    </span>
  );
}

export function AvatarStack({ people, max = 4, size = 28 }: { people: Pick<EntityRecord, 'name' | 'role' | 'id'>[]; max?: number; size?: number }) {
  return (
    <div className="flex items-center">
      {people.slice(0, max).map((p, i) => (
        <span key={p.id} style={{ marginLeft: i ? -size * 0.28 : 0, zIndex: max - i }}>
          <Avatar p={p} size={size} />
        </span>
      ))}
      {people.length > max && <span className="mono ml-1.5 text-[10.5px] text-[var(--muted)]">+{people.length - max}</span>}
    </div>
  );
}
