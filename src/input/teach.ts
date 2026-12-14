// One lesson per local driver. A missed opportunity can return on the next bend or pickup.
// Only that driver's input or a successful action retires the lesson for the session.
import { HANDLING } from '../sim/handling';
import type { RaceView, ScreenView, TeachControl } from '../seams/race';

type Corner = { from: number; apex: number; angle: number };

export class Teacher {
  constructor(private readonly options: { glide?: boolean } = { glide: true }) {}
  private done = new Set<TeachControl>();
  private corners: Corner[] = [];

  setCorners(list: readonly Corner[]) {
    this.corners = list.filter(c => c.angle >= 35).sort((a, b) => a.from - b.from);
  }

  update(view: RaceView, screen: ScreenView): TeachControl | null {
    let me;
    for (const racer of view.racers) if (racer.seat === screen.seat) { me = racer; break; }
    if (!me || view.paused || me.out || me.finishTime !== null) return null;

    for (const e of view.events) {
      if (e.seat !== me.seat) continue;
      if (e.type === 'driftStart' || e.type === 'driftBurst') this.done.add('drift');
      if (e.type === 'itemUse') this.done.add('item');
      if (e.type === 'nitro' || e.type === 'glide') this.done.add(e.type);
    }
    if (Math.abs(me.held?.steer ?? 0) > 0.15) this.done.add('steer');
    if ((me.held?.brake ?? 0) > 0.1) this.done.add('brake');
    if (screen.device !== 'touch' && (me.held?.throttle ?? 0) > 0.1) this.done.add('throttle');

    const needsThrottle = screen.device !== 'touch' && !this.done.has('throttle');
    if (view.phase === 'countdown') return needsThrottle && view.countdown <= 2 ? 'throttle' : null;
    if (view.phase !== 'racing') return null;
    if (needsThrottle) return 'throttle';

    const distance = me.progress % view.lapLength;
    let corner;
    if (me.progress >= 0) for (const c of this.corners) {
      if (distance >= c.from - 70 && distance <= c.apex) { corner = c; break; }
    }
    const driving = me.speed > 8 && me.grounded;
    if (corner && !this.done.has('steer')) return 'steer';
    const s = view.settings.switches;
    if (s.items && me.item && me.itemRoll <= 0 && !this.done.has('item')) return 'item';
    if (corner && driving) {
      if (corner.angle >= 90 && me.speedNorm > 0.7 && !this.done.has('brake')) return 'brake';
      if (s.drift && me.drift.dir === 0 && !this.done.has('drift')) return 'drift';
    }
    if (this.options.glide && driving && s.drift && !this.done.has('glide') && HANDLING[view.settings.carClass].glide < 1 &&
        me.progress >= 0 && view.jumps) {
      for (const lip of view.jumps) if (lip > distance && lip - distance < 150) return 'glide';
    }
    if (!corner && s.nitro && me.nitro > 0 && !this.done.has('nitro')) return 'nitro';
    return null;
  }
}
