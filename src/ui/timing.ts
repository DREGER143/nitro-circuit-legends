import type { UiFrame } from '../seams/ui';
import { timingGap } from './strings';

/** The interval to the first car across the same timing line, held until the next crossing. */
export class LapIntervals {
  // Kept across pause-sheet transitions, which recreate the HUD panes.
  private first = new Map<number, number>();
  private last = new Map<number, { lap: number; time: number; first: number; gap: string }>();
  private cuts = new Map<number, number>();
  private warningSeat = -1;
  private warningStart = 0;
  private warningDuration = 0;

  private explainedCut = false;
  private explainingSeat = -1;

  explainsCut(seat: number) {
    return this.explainingSeat === seat;
  }

  warning(seat: number, now: number) {
    if (seat !== this.warningSeat || this.warningDuration <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - (now - this.warningStart) / this.warningDuration));
  }

  lap(seat: number) {
    return this.last.get(seat)?.lap;
  }

  outLap(seat: number) {
    return this.cuts.get(seat);
  }

  private cross(seat: number, lap: number, time: number) {
    if (this.last.get(seat)?.lap === lap) return;
    this.first.set(lap, Math.min(time, this.first.get(lap) ?? Infinity));
    this.last.set(seat, { lap, time, first: NaN, gap: '' });
  }

  update(frame: UiFrame, moments = true) {
    if (frame.screen !== 'race' || frame.countdown > 0) {
      this.warningSeat = this.explainingSeat = -1;
      if (this.cuts.size) this.cuts.clear();
      if (this.first.size) this.first.clear();
      if (this.last.size) this.last.clear();
      return;
    }
    let dangerSeat = -1;
    for (let i = 0; i < frame.huds.length; i++) {
      const hud = frame.huds[i];
      if (hud.danger && !hud.out) dangerSeat = hud.seat;
      if (hud.lap > 1 && hud.finishTime === null) this.cross(hud.seat, hud.lap, hud.time - hud.lapTime);
    }
    if (dangerSeat !== this.explainingSeat) this.explainingSeat = -1;
    if (dangerSeat >= 0 && !this.explainedCut && !frame.paused) {
      this.explainingSeat = dangerSeat;
      this.explainedCut = true;
    }
    const clock = frame.huds[0]?.time;
    if (clock === undefined || !moments) return;
    for (let i = 0; i < frame.moments.length; i++) {
      const event = frame.moments[i];
      if (frame.switches.elimination && event.type === 'lastWarning') {
        this.warningSeat = event.seat;
        this.warningStart = clock;
        this.warningDuration = event.value;
      }
      if (frame.switches.elimination && event.type === 'eliminated') {
        const leader = frame.racers.find(r => r.position === 1);
        const leadLap = leader && this.lap(leader.seat);
        this.cuts.set(event.seat, leadLap === undefined ? frame.racers.length - event.value : leadLap - 1);
      }
      if (event.type === 'lap') this.cross(event.seat, event.value, clock);
    }
  }

  gap(seat: number) {
    const crossing = this.last.get(seat);
    if (!crossing) return '';
    const first = this.first.get(crossing.lap);
    if (first === undefined || first === crossing.time) return '';
    if (first !== crossing.first) {
      crossing.first = first;
      crossing.gap = timingGap(crossing.time, first);
    }
    return crossing.gap;
  }
}
