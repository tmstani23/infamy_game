import { GAME_TRACKS } from './menu_music.js';
import { normalizeAudioSettings,readAudioSettings } from './audio_settings.js';

// One streamed element for the whole match; no full-song WebAudio buffers.
// Songs (2026-11-30, Settings, Audio): skip() plays the next song now, playTrack(file) a chosen one; settings.playlist
// (song files) limits the shuffle to those songs, empty shuffles them all (the default). subscribe(fn) gets status changes.
// a song's name for the menus: its title when it is plain letters, else from its file name (UI rule: no special characters)
export const songName=t=>/^[A-Za-z0-9 ',.-]+$/.test(t?.title||'')?t.title:String(t?.file||'').replace(/^.*\//,'').replace(/\.[a-z0-9]+$/i,'').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

export function createGameMusic({audio=new Audio(),settings=readAudioSettings(),tracks=GAME_TRACKS,
  random=Math.random,events=globalThis,doc=globalThis.document,onChange=()=>{}}={}){
  let prefs=normalizeAudioSettings(settings),bag=[],current=-1,closed=false,blocked=false,version=0;
  const failed=new Set(),listeners=new Set();
  const pool=()=>{const all=tracks.map((_,i)=>i).filter(i=>!failed.has(i)),pick=all.filter(i=>prefs.playlist.includes(tracks[i].file));return pick.length?pick:all;};
  audio.loop=false;audio.preload='metadata';
  const level=()=>prefs.musicEnabled&&!prefs.muted?prefs.master*prefs.music:0;
  const status=()=>({track:tracks[current],playing:!audio.paused,enabled:prefs.musicEnabled,blocked,unavailable:failed.size>=tracks.length,playlist:[...prefs.playlist]});
  const publish=()=>{if(closed)return;const s=status();onChange(s);for(const fn of listeners)fn(s);};
  async function play(){
    if(closed||!level()||doc?.hidden||failed.size>=tracks.length)return;
    const started=version;audio.volume=level();
    try{await audio.play();if(started!==version)return;if(closed||!level()||doc?.hidden){audio.pause();return;}blocked=false;}
    catch(error){if(closed||started!==version)return;if(error?.name==='NotAllowedError')blocked=true;else if(error?.name!=='AbortError'){errorTrack();return;}}
    publish();
  }
  function next(){
    if(closed||failed.size>=tracks.length){audio.pause();publish();return;}
    if(!bag.length){
      bag=pool();
      for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
      if(bag.length>1&&bag[0]===current)[bag[0],bag[1]]=[bag[1],bag[0]];
    }
    do{current=bag.shift();}while(failed.has(current)&&bag.length);
    if(failed.has(current)){bag=[];next();return;}
    load();
  }
  function load(){version++;audio.src='../assets/music/'+tracks[current].file;audio.load();void play();publish();}
  function errorTrack(){if(closed)return;failed.add(current);bag=bag.filter(i=>!failed.has(i));next();}
  function retry(){if(audio.paused)void play();}
  function visibility(){if(doc.hidden)audio.pause();else retry();}
  function stop(){
    if(closed)return;closed=true;version++;
    audio.removeEventListener('ended',next);audio.removeEventListener('error',errorTrack);
    for(const type of ['playing','pause'])audio.removeEventListener(type,publish);
    events.removeEventListener('pointerdown',retry,true);events.removeEventListener('keydown',retry,true);
    events.removeEventListener('pagehide',stop);doc?.removeEventListener('visibilitychange',visibility);
    audio.pause();audio.removeAttribute('src');audio.load();bag=[];
  }
  audio.addEventListener('ended',next);audio.addEventListener('error',errorTrack);
  for(const type of ['playing','pause'])audio.addEventListener(type,publish);
  events.addEventListener('pointerdown',retry,true);events.addEventListener('keydown',retry,true);
  events.addEventListener('pagehide',stop);doc?.addEventListener('visibilitychange',visibility);
  next();
  return {status,stop,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    skip(){if(!closed)next();},
    playTrack(file){const i=tracks.findIndex(t=>t.file===file);if(closed||i<0||failed.has(i))return false;current=i;bag=bag.filter(j=>j!==i);load();return true;},
    setSettings(value){if(closed)return;const was=prefs.playlist.join('|');prefs=normalizeAudioSettings(value);if(prefs.playlist.join('|')!==was)bag=[];audio.volume=level();if(!level())audio.pause();else retry();publish();}};
}
