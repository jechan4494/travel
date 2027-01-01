// Web-only DOM characters for MapLibre markers (imported only by WorldMap.web.tsx).
// Each character is a few positioned divs; frames advance with CSS steps(), so the map
// itself never re-renders for animation. Only changed properties touch the DOM.
import { Asset } from 'expo-asset';
import { Marker, type Map as MapLibre } from 'maplibre-gl';
import { characterSvg, type Pose, type View } from '@/features/character/svg';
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
.tqc-shadow{position:absolute;left:${CELL / 2 - 24}px;top:${BASELINE - 8}px;width:48px;height:14px;border-radius:50%;
 background:radial-gradient(ellipse at center,rgba(30,45,38,.38) 0,rgba(30,45,38,.18) 55%,rgba(30,45,38,0) 72%)}
.tqc-aux,.tqc-flip{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px;transform-origin:${CELL / 2}px ${BASELINE}px}
.tqc-flip.flip{transform:scaleX(-1)}
.tqc-sprite{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px;background-repeat:no-repeat;
 pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
.aux-bob{animation:tqc-bob .6s ease-in-out infinite}.aux-bob-fast{animation:tqc-bob .38s ease-in-out infinite}
.aux-float{animation:tqc-bob 2s ease-in-out infinite}
@keyframes tqc-bob{50%{transform:translateY(-4px)}}
.aux-breathe{animation:tqc-breathe 2.2s ease-in-out infinite}@keyframes tqc-breathe{50%{transform:scaleY(.975)}}
.tqc-fx{position:absolute;width:26px;height:26px;opacity:0;animation:tqc-rise 1.4s ease-out infinite}
.tqc-fx.b{animation-delay:.7s}
@keyframes tqc-rise{0%{opacity:0;transform:translateY(8px) scale(.6)}25%{opacity:1}100%{opacity:0;transform:translateY(-30px) scale(1.1)}}
.tqc-name{position:absolute;left:50%;top:${BASELINE + 3}px;transform:translateX(-50%);white-space:nowrap;
 font:700 12px/1.3 Pretendard,-apple-system,system-ui,sans-serif;color:#25332E;background:rgba(255,255,255,.96);
 border-radius:8px;padding:2px 8px 2px 18px;box-shadow:0 2px 6px rgba(40,50,45,.18);letter-spacing:-.01em}
.tqc-name:before{content:'';position:absolute;left:7px;top:50%;width:7px;height:7px;margin-top:-3.5px;border-radius:50%;
 background:var(--tq-accent,#FF9955)}
.tqc-say{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px + 6px);transform:translateX(-50%);
 font:600 13px/1.4 Pretendard,-apple-system,system-ui,sans-serif;color:#25332E;background:#FFFFFF;padding:7px 12px;
 max-width:190px;width:max-content;text-align:center;border-radius:14px;box-shadow:0 4px 14px rgba(40,50,45,.2);
 transform-origin:50% 100%;animation:tqc-pop .26s cubic-bezier(.3,1.4,.6,1)}
.tqc-tail{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px);width:12px;height:8px;margin-left:-6px;
 background:#FFFFFF;clip-path:polygon(0 0,100% 0,50% 100%)}
@keyframes tqc-pop{from{transform:translateX(-50%) scale(.5);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
.tqc-float{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 98px);transform:translateX(-50%);
 font:19px Jua,-apple-system,sans-serif;color:#FF9955;-webkit-text-stroke:1px #fff;text-shadow:0 2px 0 #25332E;
 white-space:nowrap;animation:tqc-up 1.6s ease-out forwards}
@keyframes tqc-up{0%{opacity:0;margin-bottom:0}15%{opacity:1}100%{opacity:0;margin-bottom:46px}}
.tq-glow{position:absolute;width:60px;height:60px;pointer-events:none}
.tq-glow i{position:absolute;inset:0;border-radius:50%;border:3px solid #FF9955;box-shadow:0 0 14px rgba(255,153,85,.8);
 animation:tq-ring 1.6s ease-out infinite;transform:scale(.3)}
.tq-glow i:nth-child(2){animation-delay:.8s}
.tq-glow b{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:#FF9955;
 border:3px solid #fff;box-shadow:0 0 12px 4px rgba(255,153,85,.6)}
@keyframes tq-ring{to{transform:scale(1.25);opacity:0}}
.tqc-say.mark{font:800 26px/1 Jua,-apple-system,sans-serif;color:#fff;background:#FF9955;padding:6px 15px 7px;animation:tqc-mark .9s cubic-bezier(.3,1.5,.6,1)}
.tqc-say.mark+.tqc-tail{background:#FF9955}
@keyframes tqc-mark{0%{transform:translateX(-50%) scale(.2);opacity:0}35%{transform:translateX(-50%) translateY(-10px) scale(1.25);opacity:1}60%{transform:translateX(-50%) scale(.94)}80%{transform:translateX(-50%) translateY(-4px) scale(1.04)}100%{transform:translateX(-50%) scale(1)}}
.tq-spark,.tq-twinkle{position:absolute;width:70px;height:70px;pointer-events:none}
.tq-spark img{position:absolute;left:26px;top:26px;width:20px;height:20px;opacity:0;animation:tq-fly 1.3s ease-out 2 forwards;animation-delay:var(--d)}
@keyframes tq-fly{0%{opacity:0;transform:translate(0,0) scale(.4)}20%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(1.1)}}
.tq-twinkle img{position:absolute;width:16px;height:16px;animation:tq-twinkle 2.4s ease-in-out infinite;animation-delay:var(--d)}
@keyframes tq-twinkle{0%,100%{opacity:.15;transform:scale(.5)}50%{opacity:1;transform:scale(1.1)}}
.tq-still *{animation:none!important}.tq-still.tq-spark img{opacity:0}
.tqc-sprite.chibi{background:none!important;animation:none!important}
.tqc-sprite.chibi svg{width:${CELL}px;height:${CELL}px;overflow:visible}
.tqc-sprite.chibi .tqx-legL,.tqc-sprite.chibi .tqx-legR,.tqc-sprite.chibi .tqx-armL,.tqc-sprite.chibi .tqx-armR{transform-box:fill-box;transform-origin:50% 8%}
.tqc-sprite.chibi .tqx-body{transform-box:fill-box;transform-origin:50% 100%}
.chibi.act-walk{--tqx-t:.56s}.chibi.act-run{--tqx-t:.36s}
.chibi.act-walk .tqx-legL,.chibi.act-run .tqx-legL{animation:tqx-step var(--tqx-t) ease-in-out infinite}
.chibi.act-walk .tqx-legR,.chibi.act-run .tqx-legR{animation:tqx-step var(--tqx-t) ease-in-out calc(var(--tqx-t) / -2) infinite}
.chibi.act-walk .tqx-body,.chibi.act-run .tqx-body{animation:tqx-waddle var(--tqx-t) ease-in-out infinite}
.chibi.act-walk .tqx-armL,.chibi.act-walk .tqx-armR,.chibi.act-run .tqx-armL,.chibi.act-run .tqx-armR{animation:tqx-swing var(--tqx-t) ease-in-out infinite}
.tqc-sprite.chibi.act-jump .tqx-armL,.tqc-sprite.chibi.act-celebrate .tqx-armL{transform-origin:85% 85%}
.tqc-sprite.chibi.act-jump .tqx-armR,.tqc-sprite.chibi.act-celebrate .tqx-armR{transform-origin:15% 85%}
.chibi.act-celebrate .tqx-armL{animation:tqx-wave .34s ease-in-out infinite alternate-reverse}
.chibi.act-walk .tqx-head,.chibi.act-run .tqx-head{animation:tqx-nod .26s ease-in-out infinite alternate}
.chibi.act-idle .tqx-body{animation:tqx-breathe 2.4s ease-in-out infinite}
.tqc-sprite.chibi .tqx-eyes{transform-box:fill-box;transform-origin:50% 55%;animation:tqx-blink 4.6s infinite}
.tqc-sprite.chibi .tqx-head{transform-box:fill-box;transform-origin:50% 90%}
.chibi.act-idle .tqx-head{animation:tqx-tilt 6s ease-in-out infinite}
.chibi.act-celebrate .tqx-armR{animation:tqx-wave .34s ease-in-out infinite alternate}
@keyframes tqx-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.1)}}
@keyframes tqx-tilt{0%,100%{transform:rotate(0)}30%{transform:rotate(-3deg)}60%{transform:rotate(2deg)}}
@keyframes tqx-wave{from{transform:rotate(-14deg)}to{transform:rotate(18deg)}}
.chibi.act-jump .tqx-body,.chibi.act-celebrate .tqx-body{animation:tqx-hop .5s ease-in-out infinite alternate}
@keyframes tqx-swing{0%,100%{transform:rotate(14deg)}50%{transform:rotate(-14deg)}}
@keyframes tqx-step{0%,50%,100%{transform:none}25%{transform:translateY(-6px) rotate(6deg)}}
@keyframes tqx-waddle{0%,50%,100%{transform:none}25%{transform:translateY(-2px) rotate(3.5deg)}75%{transform:translateY(-2px) rotate(-3.5deg)}}
@keyframes tqx-nod{to{transform:translateY(-2px)}}
@keyframes tqx-breathe{50%{transform:scale(1.012,.975)}}
@keyframes tqx-hop{0%{transform:scale(1.07,.9)}35%{transform:translateY(-4px) scale(.96,1.06)}100%{transform:translateY(-11px)}}
.tqc-me{position:absolute;left:50%;top:-12px;transform:translateX(-50%);font:800 11px/1 Pretendard,-apple-system,system-ui,sans-serif;
 color:#fff;background:#397D67;border:2px solid #fff;border-radius:9px;padding:3px 7px;white-space:nowrap;
 box-shadow:0 2px 5px rgba(0,0,0,.2)}
.tqc-me:after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-4px;border:4px solid transparent;border-top-color:#397D67}
@media (prefers-reduced-motion: reduce){.chibi .tqx-legL,.chibi .tqx-legR,.chibi .tqx-armL,.chibi .tqx-armR,.chibi .tqx-head,.chibi .tqx-body,.chibi .tqx-eyes{animation:none!important}}
@media (prefers-reduced-motion: reduce){.aux-bob,.aux-bob-fast,.aux-float,.aux-breathe,.tq-glow i,.tqc-fx,.tqc-say.mark,.tq-spark img,.tq-twinkle img{animation:none!important}}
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

let pictures = 0;

export class Puppet {
  /** Starts the gradient ids in this character's picture. */
  private picture = 'm' + (++pictures);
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
  private meTag: HTMLDivElement | null = null;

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
    // A screen reader (and a keyboard) can reach each character: it opens the same card as a tap.
    this.sprite.setAttribute('role', 'button');
    this.sprite.setAttribute('tabindex', '0');
    this.sprite.setAttribute('aria-label', `${actor.me ? '나' : actor.name} 캐릭터`);
    this.sprite.addEventListener('keydown', event => { if ((event as KeyboardEvent).key === 'Enter') tap(event); });
    this.sprite.addEventListener('pointerdown', event => event.stopPropagation());
    this.marker = new Marker({ element: this.root, anchor: 'bottom', pitchAlignment: 'viewport' }).setLngLat(actor.point).addTo(map);
  }

  update(actor: Actor, mapBearing: number) {
    const facing = facingFor(actor.heading, mapBearing);
    const c: Clip = clip(actor.who, actor.action, facing);
    const look = actor.avatar.look?.base === 'chibi' ? actor.avatar.look : null;
    if (look) {
      // Layered character: one SVG per pose; limbs and breathing are CSS animations on its groups.
      const pose: Pose = actor.action === 'jump' ? 'jump' : actor.action === 'celebrate' || actor.action === 'love' ? 'cheer' : 'stand';
      const act = actor.action === 'walk' || actor.action === 'run' || actor.action === 'jump' || actor.action === 'celebrate' ? actor.action : 'idle';
      const view: View = facing === 'back' ? 'back' : facing === 'front' ? 'front' : 'side';
      const key = 'chibi' + JSON.stringify(look) + pose + act + c.fx + facing;
      if (key !== this.key) {
        this.key = key;
        const s = this.sprite.style;
        s.backgroundImage = 'none';
        s.animation = 'none';
        this.sprite.className = 'tqc-sprite chibi act-' + act;
        this.sprite.innerHTML = characterSvg(look, { pose, view, classes: true, shadow: false, id: this.picture });
        this.flip.className = 'tqc-flip' + (facing === 'left' ? ' flip' : '');
        this.aux.className = 'tqc-aux';
        this.fx.forEach(img => {
          img.style.display = c.fx === 'none' ? 'none' : '';
          if (c.fx !== 'none') img.src = url(fxIcon[c.fx]);
        });
      }
    } else if (this.sprite.classList.contains('chibi')) {
      this.sprite.className = 'tqc-sprite';
      this.sprite.innerHTML = '';
      this.key = '';
    }
    this.mark(actor.me);
    const key = actor.who + c.row + c.flip + c.aux + c.fx;
    if (!look && key !== this.key) {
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

  /** "나" over my own character, so I always find myself among several travellers. */
  private mark(me: boolean) {
    if (me === !!this.meTag) return;
    if (!me) { this.meTag?.remove(); this.meTag = null; return; }
    this.meTag = document.createElement('div');
    this.meTag.className = 'tqc-me';
    this.meTag.textContent = '나';
    this.root.querySelector('.tqc-scale')!.append(this.meTag);
  }

  private speech(text: string) {
    if (text === this.spoken) return;
    this.spoken = text;
    this.say?.remove();
    this.tail?.remove();
    this.say = this.tail = null;
    if (!text) return;
    this.say = document.createElement('div');
    this.say.className = 'tqc-say' + (/^[!?]+$/.test(text) ? ' mark' : '');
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

const sprinkle = (map: MapLibre, point: [number, number], className: string, still: boolean, stars: [left: string, top: string, vars: string][]) => {
  const el = document.createElement('div');
  el.className = className + (still ? ' tq-still' : '');
  el.setAttribute('aria-hidden', 'true');
  for (const [left, top, vars] of stars) {
    const img = document.createElement('img');
    img.alt = ''; img.src = url(extras.sparkle);
    img.style.cssText = `left:${left};top:${top};${vars}`;
    el.append(img);
  }
  return new Marker({ element: el, anchor: 'center', offset: [0, -22] }).setLngLat(point).addTo(map);
};
/** A burst over a place where something just happened. */
export const sparkMarker = (map: MapLibre, point: [number, number], still: boolean) => sprinkle(map, point, 'tq-spark', still,
  Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return ['25px', '25px', `--x:${Math.round(Math.cos(a) * 52)}px;--y:${Math.round(Math.sin(a) * 44 - 12)}px;--d:${i % 3 * 90}ms`]; }));
/** Quiet twinkling around a special place's pin. */
export const twinkleMarker = (map: MapLibre, point: [number, number], still: boolean) => sprinkle(map, point, 'tq-twinkle', still,
  [['2px', '14px', '--d:0ms'], ['52px', '4px', '--d:800ms'], ['50px', '42px', '--d:1600ms']]);

export const heartUrl = () => url(extras.heart);
