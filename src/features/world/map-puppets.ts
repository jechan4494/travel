// Web-only DOM characters for MapLibre markers (imported only by WorldMap.web.tsx).
// Each character is a few positioned divs; frames advance with CSS steps(), so the map
// itself never re-renders for animation. Only changed properties touch the DOM.
import { Asset } from 'expo-asset';
import { Marker, type Map as MapLibre } from 'maplibre-gl';
import { RUN_MS, WALK_MS, raised, stride, type Joint } from '@/features/character/move';
import { characterLayers, layerSvg, type View } from '@/features/character/svg';
import { appearanceOf, getAppearance } from '@/features/character/travel/appearance';
import { RUN_PACE, TRAVEL_CELL, directionFor, directions, frameSize, groundAnchor, motionFor, motions, poseCount, type Motion } from '@/features/character/travel/motions';
import { clip, facingFor, rowOf, type Clip, type Facing } from './character-anim';
import { extras, sheets } from './sprite-assets';
import { BASELINE, CELL, atlas } from './sprite-frames';
import type { Look } from '@/features/character/look';
import type { Actor } from './stage';

const url = (module: number) => Asset.fromModule(module).uri;
const fxIcon = { hearts: extras.heart, zzz: extras.zzz, sparkles: extras.sparkle } as const;

/** Walking and running as keyframes: 16 moments of a stride, joined evenly, are as good as a curve and cost no script. */
function gait() {
  const views: View[] = ['front', 'side'], joints: Joint[] = ['all', 'head', 'legL', 'legR', 'armL', 'armR'];
  return views.flatMap(view => [false, true].flatMap(run => joints.map(joint => {
    const name = `tqx-${run ? 'run' : 'walk'}-${view}-${joint}`;
    const frames = Array.from({ length: 17 }, (_, i) => {
      const m = stride(joint, view, i / 16, run);
      return `${i * 6.25}%{transform:translateY(${m.y.toFixed(2)}px) rotate(${m.turn.toFixed(2)}deg) scaleY(${m.long.toFixed(3)})}`;
    }).join('');
    const where = view === 'side' ? '.v-side' : ':is(.v-front,.v-back)';
    return `${where}.act-${run ? 'run' : 'walk'} .tqx-${joint}{animation:${name} ${run ? RUN_MS : WALK_MS}ms linear infinite both}@keyframes ${name}{${frames}}`;
  }))).join('\n');
}

/** The travellers' frames as keyframes. They only move across the atlas, so turning (another row) never breaks the step. */
const travelFrames = (Object.keys(motions) as Motion[]).map(name => {
  const { frames } = motions[name];
  const at = ([pose, dy]: [number, number]) => `background-position-x:${-pose * TRAVEL_CELL}px;transform:translateY(${(dy * TRAVEL_CELL / frameSize).toFixed(2)}px)`;
  return `@keyframes tqt-${name}{${frames.map((f, i) => `${i / frames.length * 100}%{${at(f)}}`).join('')}100%{${at(frames[frames.length - 1]!)}}}`;
}).join('\n');
/** A jump or a cheer plays once and is followed by standing idle. */
function travelPlay(motion: Motion, pace: number) {
  const run = (name: Motion, delay = 0) => `tqt-${name} ${Math.round(motions[name].frames.length * motions[name].frameMs * (name === 'walk' ? pace : 1))}ms step-end ${delay}ms ${motions[name].loop ? 'infinite' : '1 both'}`;
  return motions[motion].loop ? run(motion) : `${run(motion)}, ${run('idle', motions[motion].frames.length * motions[motion].frameMs)}`;
}

/** One change of movement melts into the next over this time. */
const BLEND = 180;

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
.tqc-say{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 108px + 6px);transform:translateX(-50%);
 font:600 13px/1.4 Pretendard,-apple-system,system-ui,sans-serif;color:#25332E;background:#FFFFFF;padding:7px 12px;
 max-width:190px;width:max-content;text-align:center;border-radius:14px;box-shadow:0 4px 14px rgba(40,50,45,.2);
 transform-origin:50% 100%;animation:tqc-pop .26s cubic-bezier(.3,1.4,.6,1)}
.tqc-tail{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 108px);width:12px;height:8px;margin-left:-6px;
 background:#FFFFFF;clip-path:polygon(0 0,100% 0,50% 100%)}
@keyframes tqc-pop{from{transform:translateX(-50%) scale(.5);opacity:0}to{transform:translateX(-50%) scale(1);opacity:1}}
.tqc-float{position:absolute;left:50%;bottom:calc(var(--tq-s,.55) * 108px);transform:translateX(-50%);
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
.tqc-shift{position:absolute;inset:0;transition:transform .32s cubic-bezier(.3,.7,.3,1)}
.tqc-sprite.chibi *{pointer-events:none}
.tqx,.tqx div{position:absolute;left:0;top:0;width:${CELL}px;height:${CELL}px}
.tqx,.tqx-all{transform-origin:${CELL / 2}px ${BASELINE}px}
.tqx svg{display:block;width:${CELL}px;height:${CELL}px;overflow:visible}
.tqx[class*=" "] *{animation-delay:var(--tqx-in,0s)!important}
.v-front.act-jump .arm,.v-front.act-celebrate .arm{z-index:2}
.act-idle .tqx-all{animation:tqx-breathe 3.2s ease-in-out infinite both}
.act-idle .tqx-head{animation:tqx-tilt 7s ease-in-out infinite both}
.act-jump .tqx-all{animation:tqx-hop .62s infinite both}
.act-celebrate .tqx-all{animation:tqx-hop .72s infinite both}
.act-jump .tqx-legL{transform:rotate(9deg)}.act-jump .tqx-legR{transform:rotate(-9deg)}
${(['front', 'side'] as const).map(view => (['armL', 'armR'] as const).map(arm => {
    const turn = raised(arm, view), v = view === 'side' ? '.v-side' : ':is(.v-front,.v-back)';
    return `${v}:is(.act-jump,.act-celebrate) .tqx-${arm}{transform:rotate(${turn}deg)}${v}.act-celebrate .tqx-${arm}{animation:tqx-wave-${view}-${arm} .72s ease-in-out infinite both}
@keyframes tqx-wave-${view}-${arm}{0%,100%{transform:rotate(${turn}deg)}50%{transform:rotate(${turn * 0.84}deg)}}`;
  }).join('\n')).join('\n')}
${gait()}
.tqx-eyes{animation:tqx-blink 4.8s infinite both}
@keyframes tqx-blink{0%,95%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}
@keyframes tqx-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.006,.985)}}
@keyframes tqx-tilt{0%,100%{transform:rotate(0)}30%{transform:rotate(-1.8deg)}65%{transform:rotate(1.4deg)}}
@keyframes tqx-hop{0%,100%{transform:scale(1.03,.95);animation-timing-function:cubic-bezier(.2,.7,.4,1)}45%{transform:translateY(-11px) scale(.985,1.02);animation-timing-function:cubic-bezier(.6,0,.8,.4)}}
${travelFrames}
.tqc-sprite.travel{left:${(CELL - TRAVEL_CELL) / 2}px;top:${(BASELINE - groundAnchor.y / frameSize * TRAVEL_CELL).toFixed(2)}px;width:${TRAVEL_CELL}px;height:${TRAVEL_CELL}px;pointer-events:none}
/* Only the body is touched: the empty corners of its cell lie over places people tap. */
.tqc-sprite.travel i{position:absolute;left:24%;right:24%;top:16%;bottom:12%;pointer-events:auto}
.tqc-me{position:absolute;left:50%;top:-12px;transform:translateX(-50%);font:800 11px/1 Pretendard,-apple-system,system-ui,sans-serif;
 color:#fff;background:#397D67;border:2px solid #fff;border-radius:9px;padding:3px 7px;white-space:nowrap;
 box-shadow:0 2px 5px rgba(0,0,0,.2)}
.tqc-me:after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-4px;border:4px solid transparent;border-top-color:#397D67}
@media (prefers-reduced-motion: reduce){.tqx *,.tqc-sprite.travel{animation:none!important}.tqc-shift{transition:none}}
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
export const puppetScale = (zoom: number) => Math.max(0.46, Math.min(0.72, 0.5 + (zoom - 14) * 0.065));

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
  /** How it is drawn: 'travel', 'chibi', or '' for the pixel sheets. */
  private style = '';
  /** The layered character: its figure, what is drawn on it, what it is doing and which way it looks. */
  private figure: HTMLDivElement | null = null;
  private drawn = '';
  private act = '';
  private facing: Facing | undefined;
  private shift: HTMLDivElement;
  private beside = 0;
  private label = '';
  private spoken = '';
  private popped = '';
  private meTag: HTMLDivElement | null = null;

  constructor(map: MapLibre, actor: Actor, onTap: (id: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'tqc';
    this.root.innerHTML = '<div class="tqc-shift"><div class="tqc-scale"><div class="tqc-shadow"></div><div class="tqc-aux"><div class="tqc-flip">' +
      '<div class="tqc-sprite"></div></div><img class="tqc-fx" alt=""><img class="tqc-fx b" alt=""></div></div><div class="tqc-name"></div></div>';
    this.shift = this.root.querySelector('.tqc-shift')!;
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
    this.marker = new Marker({ element: this.root, anchor: 'bottom', pitchAlignment: 'viewport',
      // Whole-pixel steps are what makes a slow walk look jerky.
      subpixelPositioning: true }).setLngLat(actor.point).addTo(map);
  }

  update(actor: Actor, mapBearing: number) {
    const facing = this.facing = facingFor(actor.heading, mapBearing, this.facing);
    const c: Clip = clip(actor.who, actor.action, facing);
    const worn = actor.avatar.look, look = worn?.base === 'chibi' ? worn : null;
    // Leaving one way of drawing for another starts from an empty figure.
    const style = worn?.base === 'travel' ? 'travel' : look ? 'chibi' : '';
    if (style !== this.style) {
      this.style = style;
      this.sprite.className = 'tqc-sprite' + (style && ' ' + style);
      this.sprite.innerHTML = style === 'travel' ? '<i></i>' : '';
      this.sprite.removeAttribute('style');
      this.flip.className = 'tqc-flip';
      this.aux.className = 'tqc-aux';
      this.figure = null; this.drawn = this.act = this.key = '';
    }
    if (worn && style === 'travel') {
      const { id, gender } = appearanceOf(worn), motion = motionFor(actor.action);
      const s = this.sprite.style, act = actor.action + c.fx, row = directions.indexOf(directionFor(facing));
      const picture = id + gender;
      if (picture !== this.drawn) {
        this.drawn = picture;
        s.backgroundImage = `url("${url(getAppearance(id, gender).atlas)}")`;
        s.backgroundSize = `${TRAVEL_CELL * poseCount}px ${TRAVEL_CELL * directions.length}px`;
      }
      s.backgroundPositionY = `${-row * TRAVEL_CELL}px`;
      if (act !== this.act) {
        this.act = act;
        // What shows when movement is turned off: the pose itself, still.
        s.backgroundPositionX = `${-motions[motion].frames[2]![0] * TRAVEL_CELL}px`;
        s.animation = 'none';
        void this.sprite.offsetWidth;
        s.animation = travelPlay(motion, actor.action === 'run' ? RUN_PACE : 1);
        this.effect(c.fx);
      }
    } else if (look) {
      const key = 'chibi' + JSON.stringify(look) + actor.action + c.fx + facing;
      if (key !== this.key) {
        this.key = key;
        this.wear(look, actor.action, facing);
        this.effect(c.fx);
      }
    }
    this.mark(actor.me);
    const key = actor.who + c.row + c.flip + c.aux + c.fx;
    if (!style && key !== this.key) {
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
      this.effect(c.fx);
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

  /** Hearts, sparkles or sleep rising beside the character. */
  private effect(fx: Clip['fx']) {
    this.fx.forEach(img => {
      img.style.display = fx === 'none' ? 'none' : '';
      if (fx !== 'none') img.src = url(fxIcon[fx]);
    });
  }

  /** Stands this many pixels to the side, sliding there when someone joins or leaves. */
  place(point: [number, number], beside: number) {
    this.marker.setLngLat(point);
    if (beside === this.beside) return;
    this.beside = beside;
    this.shift.style.transform = beside ? `translateX(${beside}px)` : '';
  }

  /**
   * The layered character. Every limb is its own small picture turned by the browser's compositor, so a step never
   * redraws anything; a change of movement melts from wherever the limbs are, and a turn keeps the stride going.
   */
  private wear(look: Look, action: Actor['action'], facing: Facing) {
    const act = action === 'walk' || action === 'run' || action === 'jump' || action === 'celebrate' ? action : action === 'love' ? 'celebrate' : 'idle';
    const view: View = facing === 'back' ? 'back' : facing === 'front' ? 'front' : 'side';
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const parts = () => this.figure ? [...this.figure.querySelectorAll<HTMLElement>('[data-j]')] : [];
    const pose = () => parts().map(el => getComputedStyle(el).transform);
    const drawn = JSON.stringify(look) + facing, turned = drawn !== this.drawn;
    const before = this.figure && !turned && act !== this.act && !calm ? pose() : null;
    const at = this.figure && turned && act === this.act ? this.figure.getAnimations({ subtree: true }).find(a => a.playState === 'running')?.currentTime ?? null : null;
    if (!this.figure) {
      this.sprite.style.backgroundImage = 'none';
      this.sprite.innerHTML = '<div class="tqx"><div class="tqx-all" data-j></div></div>';
      this.figure = this.sprite.firstElementChild as HTMLDivElement;
    }
    const all = this.figure.firstElementChild as HTMLDivElement;
    const layers = characterLayers(look, view, { cheer: act === 'celebrate' });
    if (turned) {
      const from = this.drawn;
      this.drawn = drawn;
      all.innerHTML = layers.map(layer => {
        const limb = layer.joint !== 'body', origin = `style="transform-origin:${layer.pivot[0]}px ${layer.pivot[1]}px"`;
        if (layer.part === 'eyes') return `<div class="tqx-head" data-j style="transform-origin:${layer.neck[0]}px ${layer.neck[1]}px"><div class="tqx-eyes" ${origin}>${layerSvg(layer)}</div></div>`;
        return `<div class="${limb ? 'tqx-' + layer.joint : 'tqx-trunk'}${layer.joint.startsWith('arm') ? ' arm' : ''}"${limb ? ' data-j' : ''} ${origin}>${layerSvg(layer)}</div>`;
      }).join('');
      // A quick turn on the spot, like a paper figure.
      if (from && !calm) this.aux.animate([{ transform: 'scaleX(.72)' }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
    } else if ((act === 'celebrate') !== (this.act === 'celebrate')) {
      const face = layers.findIndex(layer => layer.part === 'head' && layer.pivot && layer.face);
      if (face >= 0) all.children[face]!.innerHTML = layerSvg(layers[face]!);
    }
    this.act = act;
    this.figure.style.setProperty('--tqx-in', before ? BLEND + 'ms' : '0s');
    this.sprite.className = 'tqc-sprite chibi';
    this.figure.className = `tqx v-${view} act-${act}`;
    this.flip.className = 'tqc-flip' + (facing === 'left' ? ' flip' : '');
    this.aux.className = 'tqc-aux';
    if (at != null) for (const a of this.figure.getAnimations({ subtree: true })) a.currentTime = at;
    if (before) {
      const after = pose();
      parts().forEach((el, i) => { if (before[i] !== after[i]) el.animate([{ transform: before[i] }, { transform: after[i] }], { duration: BLEND, easing: 'ease-out' }); });
    }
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
    this.shift.append(this.say, this.tail);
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
    this.shift.append(this.float);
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
