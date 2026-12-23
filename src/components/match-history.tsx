import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import type { GameRecord, Level, Player } from '../state/store';
import { useColors } from '../theme';
import { sc } from '../lib/ui-scale';
import { Avatar, EmptyText, LevelBadge, List } from './ui/kit';

const WRAP = (Platform.OS === 'web' ? { overflowWrap: 'anywhere', wordBreak: 'break-word' } : {}) as TextStyle;

type Game = { no: number; partners: number[]; opponents: number[]; won: boolean | null; court?: string; at?: number };
type Partner = { id: number; games: number; wins: number; losses: number };
type Person = { id: number; name: string; level?: Level; removed: boolean; games: Game[]; partners: Partner[]; wins: number; losses: number };

/** 7:42 PM */
function clock(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Everyone who is in the session or played in it, with their games newest first and partners most-played first. */
function buildPeople(players: Player[], completed: GameRecord[]): Person[] {
  const current = new Map(players.map((p) => [p.player_id, p]));
  const oldNames = new Map<number, string>();
  for (const g of completed) for (const [id, n] of Object.entries(g.names ?? {})) oldNames.set(Number(id), n);
  const ids = new Set<number>([...current.keys(), ...completed.flatMap((g) => [...g.team1, ...g.team2])]);

  const people = [...ids].map((id): Person => {
    const p = current.get(id);
    const games: Game[] = [];
    const partners = new Map<number, Partner>();
    completed.forEach((g, i) => {
      const side = g.team1.includes(id) ? 1 : g.team2.includes(id) ? 2 : 0;
      if (!side) return;
      const mine = side === 1 ? g.team1 : g.team2;
      const won = g.winner ? g.winner === side : null;
      const others = mine.filter((x) => x !== id);
      for (const o of others) {
        const e = partners.get(o) ?? { id: o, games: 0, wins: 0, losses: 0 };
        e.games++;
        if (won === true) e.wins++;
        if (won === false) e.losses++;
        partners.set(o, e);
      }
      games.push({ no: i + 1, partners: others, opponents: side === 1 ? g.team2 : g.team1, won, court: g.court, at: g.at });
    });
    games.reverse();
    return {
      id,
      name: p?.name ?? oldNames.get(id) ?? 'Removed player',
      level: p?.level,
      removed: !p,
      games,
      partners: [...partners.values()].sort((a, b) => b.games - a.games || b.wins - a.wins),
      wins: games.filter((x) => x.won === true).length,
      losses: games.filter((x) => x.won === false).length,
    };
  });
  return people.sort((a, b) => a.name.localeCompare(b.name));
}

export function MatchHistory({ players, completed }: { players: Player[]; completed: GameRecord[] }) {
  const C = useColors();
  const people = useMemo(() => buildPeople(players, completed), [players, completed]);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const nameOf = useMemo(() => {
    const m = new Map(people.map((p) => [p.id, p.name]));
    return (id: number) => m.get(id) ?? 'Removed player';
  }, [people]);
  const toggle = (id: number) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (people.length === 0) return <List><EmptyText>No players yet. Add some in Admin.</EmptyText></List>;

  return (
    <List>
      {people.map((p, i) => {
        const isOpen = open.has(p.id) && p.games.length > 0;
        const last = i === people.length - 1;
        return (
          <View key={p.id} style={!last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
            <Pressable
              disabled={p.games.length === 0}
              onPress={() => toggle(p.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={({ pressed }) => [styles.head, pressed && { backgroundColor: C.card2 }, p.games.length === 0 && { opacity: 0.55 }]}
            >
              <Avatar id={p.id} name={p.name} level={p.level} size={32} />
              <View style={styles.main}>
                <Text style={[styles.name, WRAP, { color: C.text }]}>{p.name}</Text>
                <View style={styles.meta}>
                  {p.level ? <LevelBadge level={p.level} /> : null}
                  {p.removed ? <Text style={[styles.tag, { color: C.muted, borderColor: C.line }]}>Removed</Text> : null}
                  <Text style={[styles.stats, { color: C.muted }]}>
                    {p.games.length === 0 ? (
                      'No games yet'
                    ) : (
                      <>
                        <Text style={{ color: C.text, fontWeight: '700' }}>{p.games.length} {p.games.length === 1 ? 'game' : 'games'}</Text>
                        {'  '}
                        <Text style={{ color: C.green, fontWeight: '700' }}>{p.wins}W</Text>
                        {'  '}
                        <Text style={{ color: C.red, fontWeight: '700' }}>{p.losses}L</Text>
                      </>
                    )}
                  </Text>
                </View>
              </View>
              {p.games.length > 0 ? (
                <Text style={[styles.chev, { color: C.muted, transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }]}>▾</Text>
              ) : null}
            </Pressable>

            {isOpen ? (
              <View style={[styles.body, { backgroundColor: C.card }]}>
                {p.partners.length > 0 ? (
                  <>
                    <Text style={[styles.label, { color: C.muted }]}>TEAMMATES</Text>
                    {p.partners.map((x) => (
                      <View key={x.id} style={styles.partner}>
                        <Avatar id={x.id} name={nameOf(x.id)} size={22} />
                        <Text style={[styles.partnerName, WRAP, { color: C.text }]}>{nameOf(x.id)}</Text>
                        <Text style={[styles.stats, { color: C.muted }]}>
                          {x.games === 1 ? '1 game together' : `${x.games} games together`}
                          {'  '}
                          <Text style={{ color: C.green, fontWeight: '700' }}>{x.wins}W</Text>
                          {' '}
                          <Text style={{ color: C.red, fontWeight: '700' }}>{x.losses}L</Text>
                        </Text>
                      </View>
                    ))}
                  </>
                ) : null}

                <Text style={[styles.label, { color: C.muted, marginTop: p.partners.length ? 10 : 0 }]}>GAMES</Text>
                {p.games.map((g) => {
                  const tone = g.won == null ? C.accent : g.won ? C.green : C.red;
                  return (
                    <View key={g.no} style={[styles.game, { borderTopColor: C.line }]}>
                      <View style={styles.gameTop}>
                        <Text style={[styles.gameNo, { color: C.muted }]}>Game {g.no}</Text>
                        {g.won != null ? (
                          <Text style={[styles.result, { color: tone, borderColor: tone }]}>{g.won ? 'WON' : 'LOST'}</Text>
                        ) : null}
                        <View style={{ flex: 1 }} />
                        <Text style={[styles.when, { color: C.muted }]}>
                          {[g.court, g.at ? clock(g.at) : null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View style={styles.matchup}>
                        <TeamBox
                          label="TEAM"
                          ids={[p.id, ...g.partners]}
                          bold={p.id}
                          nameOf={nameOf}
                          tint={`${tone}22`}
                          border={tone}
                        />
                        <Text style={[styles.vs, { color: C.muted }]}>VS</Text>
                        <TeamBox label="OPPONENTS" ids={g.opponents} nameOf={nameOf} tint={C.card2} border={C.line} />
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </List>
  );
}

/** One side of a game: the players boxed together so a team reads as one unit. */
function TeamBox({ label, ids, bold, nameOf, tint, border }: {
  label: string; ids: number[]; bold?: number; nameOf: (id: number) => string; tint: string; border: string;
}) {
  const C = useColors();
  return (
    <View style={[styles.team, { backgroundColor: tint, borderColor: border }]}>
      <Text style={[styles.teamLabel, { color: C.muted }]}>{label}</Text>
      {ids.map((id) => (
        <View key={id} style={styles.teamRow}>
          <Avatar id={id} name={nameOf(id)} size={18} />
          <Text style={[styles.teamName, WRAP, { color: C.text, fontWeight: id === bold ? '800' : '600' }]}>{nameOf(id)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12 },
  main: { flex: 1, minWidth: 0, gap: 3 },
  name: { fontWeight: '700', fontSize: sc(15) },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stats: { fontSize: 12, fontVariant: ['tabular-nums'] },
  tag: { fontSize: 11, fontWeight: '700', borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  chev: { fontSize: 16, fontWeight: '800', paddingHorizontal: 4 },
  body: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10, gap: 4 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  partner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  partnerName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600' },
  game: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, paddingBottom: 2, gap: 2 },
  gameTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gameNo: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  result: { fontSize: 10, fontWeight: '900', borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  when: { fontSize: 12, fontVariant: ['tabular-nums'] },
  matchup: { flexDirection: 'row', alignItems: 'stretch', gap: 6, marginTop: 4 },
  vs: { alignSelf: 'center', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  team: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, gap: 4 },
  teamLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  teamName: { flex: 1, minWidth: 0, fontSize: 13 },
});
