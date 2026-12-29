import type { Vertex } from '@/shared/ui/mascot/engine/geometry';
import { findParts, setShown, writeAttribute } from '@/shared/ui/mascot/engine/svg-part';
import type { WristPlace } from './drawn-arm';
import { carryPlane, planFlight, planeTransform, type PlanePlace } from './plane-flight';

const COMES_NEAR = 0.6;

const RELEASED = 0.5;

export class FlyingPlane {
  private readonly far: Element[];
  private readonly near: Element[];
  private readonly holdingHand: Element[];
  private readonly emptyHand: Element[];
  private takeOff?: PlanePlace;
  private fly?: (flight: number) => PlanePlace;

  constructor(art: Element) {
    this.far = findParts(art, 'far');
    this.near = findParts(art, 'near');
    this.holdingHand = findParts(art, 'farHand');
    this.emptyHand = findParts(art, 'nearHand');
  }

  draw(hand: WristPlace, { released, flight }: { released: number; flight: number }): Vertex {
    const isReleased = released > RELEASED;
    const isNear = flight > COMES_NEAR;
    const place = this.placeOf(hand, isReleased, flight);
    const transform = planeTransform(place);
    for (const plane of [...this.far, ...this.near]) writeAttribute(plane, 'transform', transform);
    for (const plane of this.far) setShown(plane, !isNear);
    for (const plane of this.near) setShown(plane, isNear);
    for (const holding of this.holdingHand) setShown(holding, !isReleased);
    for (const empty of this.emptyHand) setShown(empty, isReleased);
    return [place.x, place.y];
  }

  private placeOf(hand: WristPlace, isReleased: boolean, flight: number): PlanePlace {
    if (!isReleased || !this.takeOff) {
      this.fly = undefined;
      this.takeOff = carryPlane(hand);
    }
    if (!isReleased) return this.takeOff;
    this.fly ??= planFlight(this.takeOff);
    return this.fly(flight);
  }
}
