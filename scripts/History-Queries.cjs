const historyPageSize = 12;

function playCountMatchKey(title, artist) {
  const clean = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const name = clean(title); const performer = clean(artist);
  return name && performer ? `${name}\u0000${performer}` : '';
}

function playCountResponse(history, ledger, records, recentUnavailable = false) {
  const cutoff = history ? Date.parse(history.lastAt) : -1;
  const requested = new Map(records.map(record => [record.uri, record]));
  const exact = new Map(); const candidates = new Map();
  const requestedNames = new Set(records.map(record => playCountMatchKey(record.title, record.artist)).filter(Boolean));
  if (history) for (const track of history.tracks) {
    if (requested.has(track.uri)) exact.set(track.uri, (exact.get(track.uri) || 0) + track.plays);
    const key = playCountMatchKey(track.title, track.artist);
    if (!requestedNames.has(key)) continue;
    const prior = candidates.get(key);
    candidates.set(key, prior && prior.uri !== track.uri ? { ambiguous: true } : prior?.ambiguous ? prior : { uri: track.uri, plays: (prior?.plays || 0) + track.plays });
  }
  const recent = new Map();
  const relevant = new Set(requested.keys());
  for (const candidate of candidates.values()) if (candidate.uri) relevant.add(candidate.uri);
  for (const event of ledger.events) if ((ledger.version === 2 || event.playedAt > cutoff) && relevant.has(event.uri)) recent.set(event.uri, (recent.get(event.uri) || 0) + 1);
  const counts = {}; const matches = {};
  for (const record of records) {
    const candidate = candidates.get(playCountMatchKey(record.title, record.artist));
    const imported = exact.get(record.uri) || 0; const ownRecent = recent.get(record.uri) || 0;
    if (imported) { counts[record.uri] = imported + ownRecent; matches[record.uri] = 'exact'; }
    else if (candidate?.uri && candidate.uri !== record.uri) { counts[record.uri] = candidate.plays + (recent.get(candidate.uri) || 0) + ownRecent; matches[record.uri] = 'song'; }
    else if (ownRecent) { counts[record.uri] = ownRecent; matches[record.uri] = 'exact'; }
    else { counts[record.uri] = null; matches[record.uri] = candidate?.ambiguous ? 'ambiguous' : 'unrecorded'; }
  }
  return { counts, matches, importedThrough: history?.lastAt || null, lastSynced: ledger.lastSynced || null, recentUnavailable };
}

function historyQueryOptions(url) {
  const rawPage = url.searchParams.get('page') || '1';
  const sort = url.searchParams.get('sort') || 'plays';
  const direction = url.searchParams.get('direction') || 'desc';
  const q = (url.searchParams.get('q') || '').trim();
  if (!/^[1-9][0-9]{0,3}$/.test(rawPage) || !['plays', 'title', 'artist', 'album'].includes(sort) || !['asc', 'desc'].includes(direction) || q.length > 100) throw Object.assign(new Error('Invalid listening history filters.'), { status: 400 });
  return { page: Number(rawPage), sort, direction, q };
}

function historyBrowseResponse(history, { page = 1, sort = 'plays', direction = 'desc', q = '' } = {}, ledger = null) {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const tieBreak = (a, b) => collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist) || collator.compare(a.uri, b.uri);
  const ranked = [...history.tracks].sort((a, b) => b.plays - a.plays || tieBreak(a, b));
  const topTracks = ranked.slice(0, 5);
  const query = q.toLocaleLowerCase();
  const matching = query ? ranked.filter(track => [track.title, track.artist, track.album].some(value => value.toLocaleLowerCase().includes(query))) : ranked;
  if (sort !== 'plays' || direction !== 'desc') matching.sort((a, b) => {
    const order = sort === 'plays' ? a.plays - b.plays : collator.compare(a[sort], b[sort]);
    return (direction === 'desc' ? -order : order) || tieBreak(a, b);
  });
  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / historyPageSize));
  const currentPage = Math.min(page, pages);
  const tracks = matching.slice((currentPage - 1) * historyPageSize, currentPage * historyPageSize);
  const recentPlays = ledger ? ledger.events.filter(event => ledger.version === 2 || event.playedAt > Date.parse(history.lastAt)).length : 0;
  return { imported: true, totalPlays: history.totalPlays, recentPlays, combinedPlays: history.totalPlays + recentPlays, firstAt: history.firstAt, lastAt: history.lastAt, importedAt: history.importedAt, trackCount: history.tracks.length, topTracks, tracks, page: currentPage, perPage: historyPageSize, matches: total };
}

module.exports = { playCountResponse, historyQueryOptions, historyBrowseResponse };
