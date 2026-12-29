// Things Kael picks up by touching them. No drawing.

export type CollectibleType =
    | 'potion_hp' | 'potion_max' | 'gem' | 'time' | 'owl'
    | 'item_sword' | 'item_armor' | 'item_boots' | 'item_heart';

export class Collectible {
    collected = false;
    /** Seconds since it appeared, for bobbing and sparkle. */
    age: number;
    readonly width = 20;
    readonly height = 24;

    constructor(readonly x: number, readonly y: number, readonly type: CollectibleType) {
        this.age = (x * 0.013 + y * 0.007) % 6;
    }

    update(dt: number): void {
        this.age += dt;
    }

    touches(left: number, top: number, right: number, bottom: number): boolean {
        return !this.collected &&
            right > this.x - this.width / 2 && left < this.x + this.width / 2 &&
            bottom > this.y - this.height / 2 && top < this.y + this.height / 2 + 8;
    }
}
