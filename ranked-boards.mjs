import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

// External rebuilds overlay the template on a staging copy. Read the real destination's history.
export async function publishedBoards(templateDir, args = process.argv.slice(2)) {
  const { values } = parseArgs({ args, options: { out: { type: 'string' } }, strict: false, allowPositionals: true });
  const file = resolve(values.out ?? templateDir, 'catalogue.json');
  try {
    const listing = JSON.parse(await readFile(file, 'utf8')).apps[0];
    return listing.leaderboards ?? [];
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Exporting a made game to an empty directory also copies its app identity.
    const source = JSON.parse(await readFile(resolve(templateDir, 'catalogue.json'), 'utf8')).apps[0];
    return source.type === 'GAME' ? source.leaderboards ?? [] : [];
  }
}

export const BOARD_LIMIT = 64;
export const UNRANKED_NOTICE = `These rules play unranked because a new competition would exceed the ${BOARD_LIMIT}-board limit. Return to rules that already have a board to rank again.`;

// Reserve the entire set for a variant (a cup can need several). Never remove published keys.
export function setRankedBoards(app, active, previous = app.leaderboards ?? [], { retireInactive = false, stock } = {}) {
  const boards = new Map(previous.map(board => [board.key, board]));
  const additions = new Set(active.map(board => board.key).filter(key => !boards.has(key)));
  const full = additions.size > 0 && boards.size + additions.size > BOARD_LIMIT;
  // Some templates reserve a stock alias for legacy standings. Give the requested rules priority.
  if (stock && active.length && !boards.has(stock.key) && boards.size + additions.size < BOARD_LIMIT)
    boards.set(stock.key, stock);
  if (!full && retireInactive) {
    const keys = new Set(active.map(board => board.key));
    for (const [key, board] of boards) {
      if (!keys.has(key)) boards.set(key, { ...board, status: 'RETIRED' });
    }
  }
  for (const board of active) {
    const prior = boards.get(board.key);
    if (prior && (prior.scoreType !== board.scoreType || prior.sort !== board.sort))
      throw new Error('Incompatible published leaderboard: ' + board.key);
    if (!full && !prior) boards.set(board.key, board);
    else if (!full && prior?.status === 'RETIRED') {
      const { status, ...reactivated } = prior;
      boards.set(board.key, reactivated);
    }
  }
  if (boards.size) app.leaderboards = [...boards.values()];
  else delete app.leaderboards;
  const first = !full && boards.get(active[0]?.key);
  if (first && first.status !== 'RETIRED') app.challenge = { leaderboard: first.key };
  else delete app.challenge;
  return full ? UNRANKED_NOTICE : undefined;
}
