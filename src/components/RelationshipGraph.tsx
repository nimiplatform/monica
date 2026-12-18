import React, { useMemo, useState } from 'react';
import { ArrowRight, Heart, MapPin } from 'lucide-react';
import {
  getContactFullName,
  getContactInitials,
  type Contact,
  type RelationshipEdge,
} from '../crm/types';
import { ContactAvatar, TONE_HEX } from './Avatar';

interface RelationshipGraphProps {
  ownerName: string;
  contacts: readonly Contact[];
  relationships: readonly RelationshipEdge[];
  onSelectContact: (contactId: string) => void;
}

export const RelationshipGraph: React.FC<RelationshipGraphProps> = ({
  ownerName,
  contacts,
  relationships,
  onSelectContact,
}) => {
  const activeContacts = useMemo(() => contacts.filter((c) => !c.archived), [contacts]);
  const [focusedId, setFocusedId] = useState<string | null>(activeContacts[0]?.id ?? null);

  const width = 760;
  const height = 470;
  const cx = width / 2;
  const cy = height / 2;

  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const count = activeContacts.length;
    if (count === 0) return map;
    const rx = Math.min(275, 160 + count * 14);
    const ry = Math.min(175, 125 + count * 8);
    activeContacts.forEach((contact, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      map.set(contact.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    });
    return map;
  }, [activeContacts, cx, cy]);

  const activeSet = useMemo(() => new Set(activeContacts.map((c) => c.id)), [activeContacts]);

  const visibleEdges = useMemo(
    () =>
      relationships.filter(
        (r) => activeSet.has(r.fromContactId) && activeSet.has(r.toContactId),
      ),
    [relationships, activeSet],
  );

  const focusedContact = activeContacts.find((c) => c.id === focusedId) ?? null;
  const focusedConnections = useMemo(() => {
    if (!focusedContact) return [];
    return visibleEdges
      .filter(
        (e) => e.fromContactId === focusedContact.id || e.toContactId === focusedContact.id,
      )
      .map((e) => {
        const otherId =
          e.fromContactId === focusedContact.id ? e.toContactId : e.fromContactId;
        const other = activeContacts.find((c) => c.id === otherId);
        return other ? { id: e.id, other, label: e.label } : null;
      })
      .filter((x): x is { id: string; other: Contact; label: string } => Boolean(x));
  }, [focusedContact, visibleEdges, activeContacts]);

  if (activeContacts.length === 0) {
    return (
      <div
        data-testid="relationship-graph"
        className="rounded-xl border border-hairline bg-card p-10 text-center text-muted"
      >
        Add a few people to see your relationship map.
      </div>
    );
  }

  return (
    <div
      data-testid="relationship-graph"
      className="grid gap-4 lg:grid-cols-[1fr_280px]"
    >
      <div className="overflow-hidden rounded-xl border border-hairline bg-card p-3">
        <div className="mb-2 flex items-center justify-between px-2">
          <div className="text-xs font-medium text-muted">
            Click a person to highlight their circle, or open their profile
          </div>
          <div className="text-xs text-muted">
            {activeContacts.length} people · {visibleEdges.length} connections
          </div>
        </div>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Personal relationship graph"
          className="h-[440px] w-full select-none"
        >
          {/* Subtle spokes from Me to each contact */}
          {activeContacts.map((contact) => {
            const pos = positions.get(contact.id);
            if (!pos) return null;
            const isFocused = focusedId === contact.id;
            const midX = (cx + pos.x) / 2;
            const midY = (cy + pos.y) / 2;
            return (
              <g key={`spoke-${contact.id}`}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={pos.x}
                  y2={pos.y}
                  stroke="currentColor"
                  className={isFocused ? 'text-ink/40' : 'text-hairline'}
                  strokeDasharray="3 4"
                  strokeWidth={isFocused ? 1.8 : 1}
                />
                {isFocused && contact.relationshipToMe && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={-44}
                      y={-10}
                      width={88}
                      height={20}
                      rx={10}
                      fill="var(--card)"
                      stroke="var(--hairline-strong)"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="10.5"
                      fill="var(--body)"
                      fontWeight="500"
                    >
                      {contact.relationshipToMe.slice(0, 14)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Inter-contact relationship edges */}
          {visibleEdges.map((edge) => {
            const p1 = positions.get(edge.fromContactId);
            const p2 = positions.get(edge.toContactId);
            if (!p1 || !p2) return null;
            const highlighted =
              focusedId === edge.fromContactId || focusedId === edge.toContactId;
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={edge.id}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={highlighted ? 'var(--ink)' : 'var(--hairline-strong)'}
                  strokeWidth={highlighted ? 2.2 : 1.3}
                  opacity={focusedId && !highlighted ? 0.3 : 0.85}
                />
                {highlighted && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-48}
                      y={-9}
                      width={96}
                      height={18}
                      rx={9}
                      fill="var(--sunken)"
                      stroke="var(--hairline-strong)"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="10"
                      fill="var(--ink)"
                      fontWeight="500"
                    >
                      {edge.label.slice(0, 16)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Center Me node */}
          <g transform={`translate(${cx}, ${cy})`}>
            <circle
              r={30}
              fill="var(--action-primary)"
              stroke="var(--card)"
              strokeWidth={4}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fill="var(--action-primary-text)"
              fontSize="12"
              fontWeight="600"
            >
              {ownerName.slice(0, 8)}
            </text>
          </g>

          {/* Contact nodes */}
          {activeContacts.map((contact) => {
            const pos = positions.get(contact.id);
            if (!pos) return null;
            const tone = TONE_HEX[contact.tone] ?? TONE_HEX.indigo;
            const isFocused = focusedId === contact.id;
            const connectedToFocused =
              !focusedId ||
              isFocused ||
              visibleEdges.some(
                (e) =>
                  (e.fromContactId === focusedId && e.toContactId === contact.id) ||
                  (e.toContactId === focusedId && e.fromContactId === contact.id),
              );

            return (
              <g
                key={contact.id}
                data-testid={`graph-node-${contact.id}`}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => setFocusedId(contact.id)}
                onDoubleClick={() => onSelectContact(contact.id)}
                className="cursor-pointer"
                opacity={connectedToFocused ? 1 : 0.45}
              >
                {isFocused && (
                  <circle
                    r={28}
                    fill="none"
                    stroke={tone.bg}
                    strokeWidth={2.5}
                    opacity={0.45}
                  />
                )}
                <circle
                  r={22}
                  fill={tone.bg}
                  stroke="var(--card)"
                  strokeWidth={3}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize="12"
                  fontWeight="600"
                >
                  {getContactInitials(contact)}
                </text>
                <text
                  y={35}
                  textAnchor="middle"
                  fill="var(--ink)"
                  fontSize="12"
                  fontWeight={isFocused ? '600' : '500'}
                >
                  {contact.firstName}
                </text>
                <text
                  y={48}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                >
                  {contact.relationshipToMe}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Focused contact preview card */}
      <div className="flex flex-col justify-between rounded-xl border border-hairline bg-card p-4">
        {focusedContact ? (
          <div>
            <div className="flex items-start gap-3">
              <ContactAvatar contact={focusedContact} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate text-[15px] font-semibold text-ink">
                    {getContactFullName(focusedContact)}
                  </h3>
                  {focusedContact.favourite && (
                    <Heart className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
                  )}
                </div>
                <div className="text-xs text-muted">
                  {focusedContact.relationshipToMe}
                </div>
              </div>
            </div>

            {focusedContact.location && (
              <div className="mt-3 flex items-center gap-1.5 text-xs text-body">
                <MapPin className="h-3.5 w-3.5 text-muted" />
                {focusedContact.location}
              </div>
            )}

            {focusedContact.bio && (
              <p className="mt-3 text-[13px] leading-relaxed text-body">
                {focusedContact.bio}
              </p>
            )}

            <div className="mt-4 border-t border-hairline pt-3">
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
                Also knows ({focusedConnections.length})
              </div>
              {focusedConnections.length === 0 ? (
                <p className="text-xs text-muted">
                  No peer links yet. Add connections on their profile.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {focusedConnections.map(({ id, other, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFocusedId(other.id)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-hover cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ContactAvatar contact={other} size="xs" />
                        <span className="truncate text-xs font-medium text-ink">
                          {getContactFullName(other)}
                        </span>
                      </span>
                      <span className="ml-2 shrink-0 text-[11px] text-muted">{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">Select a node to inspect connections.</p>
        )}

        {focusedContact && (
          <button
            type="button"
            data-testid="graph-open-profile-btn"
            onClick={() => onSelectContact(focusedContact.id)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3 py-2 text-[13px] font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
          >
            Open profile
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
