const { buildSpotifyMix, spotifyMixTrack } = (() => {
  function mixTextKey(value){return String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim()}
  function spotifyMixTrack(track){
    if(!track||track.type&&track.type!=='track'||track.is_local||track.is_playable===false||Object.keys(track.restrictions||{}).length||!/^spotify:track:[A-Za-z0-9]{22}$/.test(track.uri||'')||typeof track.name!=='string'||!track.name.trim()||track.name.length>300)return null;
    const artists=Array.isArray(track.artists)?track.artists.slice(0,10).filter(artist=>typeof artist?.id==='string'&&/^[A-Za-z0-9]{22}$/.test(artist.id)&&typeof artist.name==='string'&&artist.name.trim()&&artist.name.length<=180):[];
    if(!artists.length||artists.length!==Math.min(track.artists.length,10))return null;
    const name=track.name.trim();const modes=['live','remix','karaoke','instrumental','acoustic','demo','sped up','slowed','tribute'].filter(mode=>new RegExp(`(?:[([]|\\s[-–—]\\s).*\\b${mode}\\b`,'i').test(name));
    const titleKey=mixTextKey(name.replace(/\s*[-(\[]\s*(?:\d{4}\s*)?remaster(?:ed)?[^)\]]*[)\]]?\s*$/i,''));
    return {uri:track.uri,title:name,artist:artists.map(artist=>artist.name).join(', '),artists:artists.map(artist=>({id:artist.id,name:artist.name})),album:typeof track.album?.name==='string'?track.album.name.slice(0,300):'Album unavailable',albumId:/^[A-Za-z0-9]{22}$/.test(track.album?.id||'')?track.album.id:'',durationMs:Number.isSafeInteger(track.duration_ms)&&track.duration_ms>0?track.duration_ms:0,modes,titleKey,isrc:/^[A-Za-z0-9]{12}$/.test(track.external_ids?.isrc||'')?track.external_ids.isrc.toUpperCase():''};
  }
  function buildSpotifyMix(seedTrack,sources,direction='balanced'){
    const seed=spotifyMixTrack(seedTrack);if(!seed)return [];
    const lead=seed.artists[0].id;
    const evidence=new Map();const discovery=new Map();const pool=[];const knownUris=new Set();const seenLists=new Set();
    for(const artist of (Array.isArray(sources?.discoveryArtists)?sources.discoveryArtists:[]).slice(0,40)){
      if(typeof artist?.id!=='string'||!/^[A-Za-z0-9]{22}$/.test(artist.id)||!['listenbrainz','discogs-style'].includes(artist.source))continue;
      if(artist.source==='discogs-style'&&(typeof artist.style!=='string'||!artist.style.trim()||artist.style.length>80||/[\u0000-\u001f\u007f]/.test(artist.style)))continue;
      if(!discovery.has(artist.id)||artist.source==='listenbrainz')discovery.set(artist.id,{source:artist.source,style:artist.source==='discogs-style'?artist.style.trim():''});
    }
    for(const list of (Array.isArray(sources?.playlists)?sources.playlists:[]).slice(0,8)){
      if(!/^[A-Za-z0-9]{22}$/.test(list?.id||'')||seenLists.has(list.id)||!Array.isArray(list.tracks))continue;seenLists.add(list.id);
      const tracks=list.tracks.slice(0,2000).map(spotifyMixTrack).filter(Boolean);
      const seedSongs=new Set(tracks.filter(track=>track.artists.some(artist=>artist.id===lead)).map(track=>track.titleKey));
      if(!tracks.some(track=>track.uri===seed.uri)&&seedSongs.size<2)continue;
      const credits=new Map();for(const track of tracks){const artist=track.artists[0].id;if(!credits.has(artist))credits.set(artist,new Set());credits.get(artist).add(track.titleKey);}
      // A very broad playlist is weak evidence of an artist relationship.
      if(credits.size>80)continue;
      for(const [artist,songs] of credits){const previous=evidence.get(artist)||{lists:0,songs:0,score:0};previous.lists++;previous.songs+=songs.size;previous.score+=Math.min(songs.size,5)/Math.max(1,credits.size);evidence.set(artist,previous);}
      pool.push(...tracks);for(const track of tracks)knownUris.add(track.uri);
    }
    const saved=(Array.isArray(sources?.savedTracks)?sources.savedTracks:[]).slice(0,10000).map(spotifyMixTrack).filter(Boolean);
    pool.push(...saved);for(const track of saved)knownUris.add(track.uri);
    pool.push(...(Array.isArray(sources?.discoveryTracks)?sources.discoveryTracks:[]).slice(0,1000).map(spotifyMixTrack).filter(Boolean));
    const candidates=pool.filter(track=>{const relation=evidence.get(track.artists[0].id);return (track.artists.some(artist=>artist.id===lead)||relation&&(relation.songs>=2||relation.lists>=2)||discovery.has(track.artists[0].id))&&track.modes.every(mode=>seed.modes.includes(mode));});
    const count=track=>Number.isSafeInteger(sources?.playCounts?.[track.uri])&&sources.playCounts[track.uri]>0?sources.playCounts[track.uri]:0;
    const familiar=track=>knownUris.has(track.uri)||count(track)>0;
    candidates.sort((a,b)=>(evidence.get(b.artists[0].id)?.score||0)-(evidence.get(a.artists[0].id)?.score||0)||count(b)-count(a)||Number(a.albumId===seed.albumId)-Number(b.albumId===seed.albumId)||a.title.localeCompare(b.title));
    const familiarCandidates=candidates.filter(familiar);const discoveryCandidates=candidates.filter(track=>!familiar(track));
    if(direction==='familiar')candidates.splice(0,candidates.length,...familiarCandidates,...discoveryCandidates);
    else if(direction==='discover')candidates.splice(0,candidates.length,...discoveryCandidates,...familiarCandidates);
    else if(familiarCandidates.length&&discoveryCandidates.length){
      candidates.length=0;let knownIndex=0;let newIndex=0;
      while(knownIndex<familiarCandidates.length||newIndex<discoveryCandidates.length){
        for(let index=0;index<2&&knownIndex<familiarCandidates.length;index++)candidates.push(familiarCandidates[knownIndex++]);
        if(newIndex<discoveryCandidates.length)candidates.push(discoveryCandidates[newIndex++]);
      }
    }
    const songKey=track=>`${track.titleKey}|${track.artists.map(artist=>artist.id).sort().join(',')}`;
    const seenUris=new Set([seed.uri]);const seenSongs=new Set([songKey(seed)]);const seenIsrc=new Set(seed.isrc?[seed.isrc]:[]);
    const selected=[{...seed,reason:'Starting song',familiar:true}];const artistCounts=new Map([[lead,1]]);const albumCounts=new Map(seed.albumId?[[seed.albumId,1]]:[]);
    while(candidates.length&&selected.length<100){
      let index=candidates.findIndex(track=>track.artists[0].id!==selected.at(-1).artists[0].id);if(index<0)index=0;
      const track=candidates.splice(index,1)[0];const primary=track.artists[0].id;const key=songKey(track);
      if(seenUris.has(track.uri)||seenSongs.has(key)||track.isrc&&seenIsrc.has(track.isrc)||(artistCounts.get(primary)||0)>=10||track.albumId&&(albumCounts.get(track.albumId)||0)>=4)continue;
      seenUris.add(track.uri);seenSongs.add(key);if(track.isrc)seenIsrc.add(track.isrc);
      artistCounts.set(primary,(artistCounts.get(primary)||0)+1);if(track.albumId)albumCounts.set(track.albumId,(albumCounts.get(track.albumId)||0)+1);
      const relation=evidence.get(primary);const related=discovery.get(primary);
      selected.push({...track,familiar:familiar(track),reason:primary===lead?'Same lead artist':track.artists.some(artist=>artist.id===lead)?'Direct collaboration with the lead artist':relation&&(relation.songs>=2||relation.lists>=2)?`Shares ${relation.lists} of your playlists with the starting artist`:related.source==='listenbrainz'?'Related artist via ListenBrainz':`Shares Discogs style: ${related.style}`});
    }
    return selected;
  }

  return { buildSpotifyMix, spotifyMixTrack };
})();
