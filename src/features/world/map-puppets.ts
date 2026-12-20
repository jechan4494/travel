// Web-only DOM characters for MapLibre markers (imported only by WorldMap.web.tsx).
// Each character is a few positioned divs; frames advance with CSS steps(), so the map
// itself never re-renders for animation. Only changed properties touch the DOM.
import { Asset } from 'expo-asset';
import { Marker, type Map as MapLibre } from 'maplibre-gl';
import { clip, facingFor, rowOf, type Clip } from './character-anim';
import { extras, sheets } from './sprite-assets';
import { BASELINE, CELL, atlas } from './sprite-frames';
import type { Actor } from './stage';

const url = (module: number) => Asset.fromModule(module).uri;
const fxIcon = { hearts: extras.heart, zzz: extras.zzz, sparkles: extras.sparkle } as const;

const CSS = `
.tqc{position:absolute;width:${CELL}px;height:${BASELINE}px;pointer-events:none}
.tqc-scale{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px;transform-origin:${CELL / 2}px ${BASELINE}px;
 transform:scale(var(--tq-s,.55))}
.tqc-shadow{position:absolute;left:${CELL / 2 - 22}px;top:${BASELINE - 7}px;width:44px;height:12px;border-radius:50%;
 background:rgba(55,35,55,.3);filter:blur(.5px)}
.tqc-aux,.tqc-flip{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px;transform-origin:${CELL / 2}px ${BASELINE}px}
.tqc-flip.flip{transform:scaleX(-1)}
.tqc-sprite{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px;background-repeat:no-repeat;
 image-rendering:pixelated;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.aux-bob{animation:tqc-bob .6s ease-in-out infinite}.aux-bob-fast{animation:tqc-bob .38s ease-in-out infinite}
.aux-float{animation:tqc-bob 2s ease-in-out infinite}
@keyframes tqc-bob{50%{transform:translateY(-4px)}}
.aux-breathe{animation:tqc-breathe 2.2s ease-in-out infinite}@keyframes tqc-breathe{50%{transform:scaleY(.975)}}
.tqc-fx{position:absolute;width:26px;height:26px;opacity:0;image-rendering:pixelated;animation:tqc-rise 1.4s ease-out infinite}
.tqc-fx.b{animation-delay:.7s}
@keyframes tqc-rise{0%{opacity:0;transform:translateY(8px) scale(.6)}25%{opacity:1}100%{opacity:0;transform:translateY(-30px) scale(1.1)}}
.tqc-name{position:absolute;left:50%;top:${BASELINE + 2}px;transform:translateX(-50%);white-space:nowrap;
 font:13px/1.25 Jua,-apple-system,system-ui,sans-serif;color:#292B35;background:rgba(255,255,255,.94);
 border:2px solid var(--tq-accent,#FFC857);border-radius:9px;padding:0 7px}
.tqc-say{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px + 4px);transform:translateX(-50%);
 font:14px/1.35 Jua,-apple-system,system-ui,sans-serif;color:#292B35;background:#FFFDF6;padding:6px 10px;
 max-width:190px;width:max-content;text-align:center;border:3px solid #292B35;
 clip-path:polygon(0 4px,4px 4px,4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),
 calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px));
 animation:tqc-pop .22s ease-out}
.tqc-tail{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px - 4px);width:10px;height:10px;margin-left:-5px;
 background:#292B35;clip-path:polygon(0 0,100% 0,50% 100%)}
@keyframes tqc-pop{from{transform:translateX(-50%) scale(.6)}to{transform:translateX(-50%) scale(1)}}
.tqc-float{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px);transform:translateX(-50%);
 font:18px Jua,-apple-system,sans-serif;color:#E8A400;-webkit-text-stroke:1px #fff;text-shadow:0 2px 0 #292B35;
 white-space:nowrap;animation:tqc-up 1.6s ease-out forwards}
@keyframes tqc-up{0%{opacity:0;margin-bottom:0}15%{opacity:1}100%{opacity:0;margin-bottom:46px}}
.tq-glow{position:absolute;width:60px;height:60px;pointer-events:none}
.tq-glow i{position:absolute;inset:0;border-radius:50%;border:3px solid #FFC857;box-shadow:0 0 14px #FFC857;
 animation:tq-ring 1.6s ease-out infinite;transform:scale(.3)}
.tq-glow i:nth-child(2){animation-delay:.8s}
.tq-glow b{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:#FFC857;
 box-shadow:0 0 12px 4px rgba(255,209,102,.9)}
@keyframes tq-ring{to{transform:scale(1.25);opacity:0}}
@media (prefers-reduced-motion: reduce){.aux-bob,.aux-bob-fast,.aux-float,.aux-breathe,.tq-glow i,.tqc-fx{animation:none!important}}
${[1, 2, 3, 4, 5, 6, 8].map(n => `@keyframes tqc-steps-${n}{from{background-position-x:0}to{background-position-x:-${n * CELL}px}}`).join('\n')}
`;

export function injectPuppetCss() {
  if (document.getElementById('tq-puppets')) return;
  const style = document.createElement('style');
  style.id = 'tq-puppets';
  style.textContent = CSS;
  document.head.appendChild(style);
}

/** Character size: gentle with zoom so the pair stays readable but never dwarfs the city. */
export const puppetScale = (zoom: number) => Math.max(0.42, Math.min(0.66, 0.46 + (zoom - 14) * 0.06));

export class Puppet {
  readonly marker: Marker;
  private root: HTMLDivElement;
  private aux: HTMLDivElement;
  private flip: HTMLDivElement;
  private sprite: HTMLDivElement;
  private name: HTMLDivElement;
  private fx: HTMLImageElement[];
  private say: HTMLDivElement | null = null;
  private tail: HTMLDivElement | null = null;
  private float: HTMLDivElement | null = null;
  private key = '';
  private label = '';
  private spoken = '';
  private popped = '';

  constructor(map: MapLibre, actor: Actor, onTap: (id: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'tqc';
    this.root.innerHTML = '<div class="tqc-scale"><div class="tqc-shadow"></div><div class="tqc-aux"><div class="tqc-flip">' +
      '<div class="tqc-sprite"></div></div><img class="tqc-fx" alt=""><img class="tqc-fx b" alt=""></div></div><div class="tqc-name"></div>';
    this.aux = this.root.querySelector('.tqc-aux')!;
    this.flip = this.root.querySelector('.tqc-flip')!;
    this.sprite = this.root.querySelector('.tqc-sprite')!;
    this.name = this.root.querySelector('.tqc-name')!;
    this.fx = [...this.root.querySelectorAll<HTMLImageElement>('.tqc-fx')];
    this.fx.forEach((img, i) => { img.style.left = (i ? 20 : 84) + 'px'; img.style.top = '22px'; });
    const tap = (event: Event) => { event.stopPropagation(); onTap(actor.id); };
    this.sprite.addEventListener('click', tap);
    this.sprite.addEventListener('pointerdown', event => event.stopPropagation());
    this.marker = new Marker({ element: this.root, anchor: 'bottom', pitchAlignment: 'viewport' }).setLngLat(actor.point).addTo(map);
  }

  update(actor: Actor, mapBearing: number) {
    const facing = facingFor(actor.heading, mapBearing);
    const c: Clip = clip(actor.who, actor.action, facing);
    const key = actor.who + c.row + c.flip + c.aux + c.fx;
    if (key !== this.key) {
      this.key = key;
      const [width, height] = atlas[actor.who]._size;
      const { row } = rowOf(actor.who, c.row);
      const s = this.sprite.style;
      s.backgroundImage = `url("${url(sheets[actor.who])}")`;
      s.backgroundSize = `${width}px ${height}px`;
      s.backgroundPositionY = `-${row * CELL}px`;
      s.backgroundPositionX = '0px';
      // Restart the step animation for the new clip.
      s.animation = 'none';
      void this.sprite.offsetWidth;
      s.animation = c.count > 1
        ? `tqc-steps-${c.count} ${(c.count / c.fps).toFixed(2)}s steps(${c.count}) ${c.loop ? 'infinite' : '1 forwards'}`
        : 'none';
      this.flip.className = 'tqc-flip' + (c.flip ? ' flip' : '');
      this.aux.className = 'tqc-aux' + (c.aux === 'none' ? '' : ' aux-' + c.aux);
      this.fx.forEach(img => {
        img.style.display = c.fx === 'none' ? 'none' : '';
        if (c.fx !== 'none') img.src = url(fxIcon[c.fx]);
      });
    }
    const label = actor.name + actor.avatar.accent;
    if (label !== this.label) {
      this.label = label;
      this.name.textContent = actor.name;
      this.root.style.setProperty('--tq-accent', actor.avatar.accent);
    }
    const faded = actor.stale ? '0.45' : '';
    if (this.root.style.opacity !== faded) this.root.style.opacity = faded;
    this.speech(actor.speech?.text ?? '');
    this.pop(actor.float?.text ?? '');
  }

  private speech(text: string) {
    if (text === this.spoken) return;
    this.spoken = text;
    this.say?.remove();
    this.tail?.remove();
    this.say = this.tail = null;
    if (!text) return;
    this.say = document.createElement('div');
    this.say.className = 'tqc-say';
    this.say.textContent = text;
    this.tail = document.createElement('div');
    this.tail.className = 'tqc-tail';
    this.root.append(this.say, this.tail);
  }

  private pop(text: string) {
    if (text === this.popped) return;
    this.popped = text;
    this.float?.remove();
    this.float = null;
    if (!text) return;
    this.float = document.createElement('div');
    this.float.className = 'tqc-float';
    this.float.textContent = text;
    this.root.append(this.float);
  }

  remove() { this.marker.remove(); }
}

/** Pulsing ring for the destination being travelled to and quests in progress. */
export function glowMarker(map: MapLibre, point: [number, number]) {
  const el = document.createElement('div');
  el.className = 'tq-glow';
  el.innerHTML = '<i></i><i></i><b></b>';
  return new Marker({ element: el, anchor: 'center', pitchAlignment: 'map' }).setLngLat(point).addTo(map);
}

export const heartUrl = () => url(extras.heart);
